import type { MapViewer } from "../../mapviewer/MapViewer";
import type { CustomMapSquare, CustomMapSquares } from "../../rs/map/CustomMapFileLoader";
import type { HouseUse } from "../content/house";
import { HOUSE_MAP_X, HOUSE_MAP_Y, HOUSE_SQUARES } from "../content/houseMap";
import {
    HousePlan,
    PlacedRoom,
    getCutOffRooms,
    getHousePlan,
    getPiece,
    roomAt,
} from "../core/house";
import type { SharedHouse } from "../core/houseCode";
import type { SaveData } from "../core/save";
import type { ArenaGrid } from "../core/world/ArenaGrid";
import {
    BuiltHouse,
    HouseSpot,
    ROOM_TILES,
    buildHouse,
    getCellAt,
    getCellCorner,
} from "../scaperune/house";
import { createBuildContext, writeSquares } from "../scaperune/squares";
import { HouseResidents } from "./HouseResidents";

// Walking round a player-owned house: yours, or one from a code. GameClient runs it as it runs a
// map with nothing on it (content/houseMap.ts); this is which house it is, what's being done to it,
// and putting its squares in the world, again each time something's changed.

// A window over the house. build is its owner's, visit a guest's.
export type HouseWindow = "build" | "visit" | "feast" | "comfort";

// Something being tried before it's paid for: a piece in a room's slot, a building style, or the
// country round the house
export type HousePreview =
    | { kind: "piece"; x: number; y: number; slotId: string; pieceId: string }
    | { kind: "style"; id: string }
    | { kind: "land"; id: string };

// Something in reach that does something
export type HouseNear = { x: number; y: number; slotId: string; use?: HouseUse; comfort?: string };

// What the UI has of it
export type HouseView = {
    // Someone else's
    shared?: SharedHouse;
    // As it's drawn, a piece being tried in it
    plan: HousePlan;
    window?: HouseWindow;
    preview?: HousePreview;
    // The cell of the plan the player's in
    cell?: readonly [x: number, y: number];
    near?: HouseNear;
    // Being built again
    building: boolean;
};

// Tiles past a piece's edge it's in reach from
const REACH = 1.6;

// The squares in the world now: they stay when the house is left
let installed: CustomMapSquares | undefined;

const sameBytes = (a: Int8Array, b: Int8Array) =>
    a.length === b.length && a.every((byte, i) => byte === b[i]);

const sameSquare = (a: CustomMapSquare | undefined, b: CustomMapSquare) =>
    a !== undefined && sameBytes(a.terrain, b.terrain) && sameBytes(a.locs, b.locs);

export class HouseSession {
    readonly residents = new HouseResidents();
    window?: HouseWindow;
    preview?: HousePreview;
    building = false;
    near?: HouseNear;
    built?: BuiltHouse;
    private stale = false;

    // shared: someone else's house, or yours without it. listedId: where it is on the list of open
    // houses, if it came from there.
    constructor(
        readonly shared?: SharedHouse,
        readonly listedId?: string,
    ) {}

    get mine(): boolean {
        return this.shared === undefined;
    }

    // The house as it's to be drawn
    getPlan(save: SaveData): HousePlan {
        const plan = this.shared?.plan ?? getHousePlan(save.house!);
        const { preview } = this;
        if (!preview) {
            return plan;
        }
        if (preview.kind !== "piece") {
            return { ...plan, [preview.kind]: preview.id };
        }
        const { x, y, slotId, pieceId } = preview;
        return {
            ...plan,
            rooms: plan.rooms.map((room) =>
                room.x === x && room.y === y
                    ? { ...room, slots: { ...room.slots, [slotId]: pieceId } }
                    : room,
            ),
        };
    }

    // Builds it and puts it in the world. The ids of the squares that came out different.
    async install(mapViewer: MapViewer, plan: HousePlan): Promise<number[]> {
        const context = createBuildContext(mapViewer.mapFileLoader, mapViewer.locTypeLoader);
        const built = buildHouse(plan, context, { markers: this.window === "build" });
        const squares = writeSquares(built.grid, {
            mapX: HOUSE_MAP_X,
            mapY: HOUSE_MAP_Y,
            squaresX: HOUSE_SQUARES,
            squaresY: HOUSE_SQUARES,
        });
        const changed: CustomMapSquares = new Map();
        for (const [id, square] of squares) {
            if (!sameSquare(installed?.get(id), square)) {
                changed.set(id, square);
            }
        }
        if (changed.size > 0) {
            // Not known to be in till they are
            installed = undefined;
            await mapViewer.addCustomMapSquares(changed);
        }
        installed = squares;
        this.built = built;
        return [...changed.keys()];
    }

    // Runs rebuild, once more for anything that's changed meanwhile, however many times it's
    // asked to: the house on screen comes out as the last change left it
    async rebuild(rebuild: () => Promise<void>): Promise<void> {
        this.stale = true;
        if (this.building) {
            return;
        }
        this.building = true;
        try {
            while (this.stale) {
                this.stale = false;
                await rebuild();
            }
        } finally {
            this.building = false;
        }
    }

    // Who's at home, once it's built
    settle(plan: HousePlan, pets: readonly string[], grid: ArenaGrid): void {
        const middles = (id: string) => plan.rooms.filter(({ room }) => room.id === id).map(middle);
        // In the menagerie if there is one, or out in the gardens
        const homes = [...middles("menagerie"), ...middles("superior_garden")];
        this.residents.setPets(pets, homes.length > 0 ? homes : middles("garden"), grid);
        if (this.shared) {
            const room = ["throne", "parlour", "garden"].map((id) => middles(id)[0]).find(Boolean);
            this.residents.setOwner(room, grid);
        }
    }

    // The nearest piece that does something for whoever's standing here
    findNear(plan: HousePlan, x: number, y: number): HouseNear | undefined {
        let near: HouseNear | undefined;
        let nearest = REACH;
        for (const spot of this.built?.spots ?? []) {
            const does = this.getDoing(plan, spot);
            const distance = Math.hypot(spot.x - x, spot.y - y) - spot.size / 2;
            if (does && distance < nearest) {
                nearest = distance;
                near = does;
            }
        }
        return near;
    }

    private getDoing(plan: HousePlan, spot: HouseSpot): HouseNear | undefined {
        const { cellX: x, cellY: y, slotId } = spot;
        const room = roomAt(plan, x, y);
        const slot = room?.room.slots.find(({ id }) => id === slotId);
        const piece = slot && getPiece(slot, spot.pieceId);
        if (!room || !slot || !piece) {
            return undefined;
        }
        const comfort = piece.grade ? slot.comfort : undefined;
        // A guest rests with a comfort, and leaves the rest alone
        const use = this.mine ? slot.use : undefined;
        return use || comfort ? { x, y, slotId, use, comfort } : undefined;
    }

    // Where to stand to be in a room: by its south side, as the camera looks north
    getStanding(x: number, y: number): { x: number; y: number } {
        const corner = getCellCorner(x, y);
        return { x: corner.x + ROOM_TILES / 2, y: corner.y + ROOM_TILES / 2 - 1 };
    }

    // Whether someone standing here is shut in: a room with no way back to the garden
    isShutIn(plan: HousePlan, x: number, y: number): boolean {
        const cell = getCellAt(x, y);
        return (
            cell !== undefined &&
            getCutOffRooms(plan).some((room) => room.x === cell[0] && room.y === cell[1])
        );
    }

    getView(plan: HousePlan, x: number, y: number): HouseView {
        const { shared, window, preview, near, building } = this;
        return { shared, plan, window, preview, cell: getCellAt(x, y), near, building };
    }
}

function middle({ x, y }: PlacedRoom): { x: number; y: number } {
    const corner = getCellCorner(x, y);
    return { x: corner.x + ROOM_TILES / 2, y: corner.y + ROOM_TILES / 2 };
}
