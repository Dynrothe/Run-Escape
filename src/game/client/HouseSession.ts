import type { MapViewer } from "../../mapviewer/MapViewer";
import type { CustomMapSquare, CustomMapSquares } from "../../rs/map/CustomMapFileLoader";
import type { HousePlotDef, HouseUse } from "../content/house";
import { getFurniture } from "../content/houseFurniture";
import { HOUSE_MAP_X, HOUSE_MAP_Y, HOUSE_SQUARES } from "../content/houseMap";
import { HOUSE_ROOM_BY_ID } from "../content/houseRooms";
import {
    HousePlan,
    PiecePlace,
    PlacedRoom,
    getCutOffRooms,
    getHousePlan,
    getRoomDoors,
    roomAt,
} from "../core/house";
import type { SharedHouse } from "../core/houseCode";
import { getWayTiles, turnPiece } from "../core/housePlacing";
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
import type { HouseBuilder, HouseHandView } from "./HouseBuilder";
import { HouseResidents } from "./HouseResidents";

// Walking round a player-owned house: yours, or one from a code. GameClient runs it as it runs a
// map with nothing on it (content/houseMap.ts); this is which house it is, what's being done to it,
// and putting its squares in the world, again each time something's changed.

// A window over the house. build is its owner's, visit a guest's.
export type HouseWindow = "build" | "visit" | "feast" | "comfort";

// Something being tried before it's paid for: a building style, the country round the house, more
// land, or a room on an empty cell, with its furniture. A piece of furniture is in the builder's
// hand meanwhile (HouseBuilder.ts).
export type HousePreview =
    | { kind: "style"; id: string }
    | { kind: "land"; id: string }
    | { kind: "plot"; id: HousePlotDef["size"] }
    | { kind: "room"; id: string; x: number; y: number; turn: number };

// A house with what's being tried in it
export function withPreview(plan: HousePlan, preview: HousePreview | undefined): HousePlan {
    if (preview?.kind !== "room") {
        return preview ? { ...plan, [preview.kind]: preview.id } : plan;
    }
    const { id, x, y, turn } = preview;
    const room = HOUSE_ROOM_BY_ID.get(id)!;
    return { ...plan, rooms: [...plan.rooms, { room, x, y, turn, pieces: room.furnished }] };
}

// Something in reach that does something
export type HouseNear = {
    // Its room's cell of the plan, and its place in the room's furniture
    x: number;
    y: number;
    piece: number;
    use?: HouseUse;
    comfort?: string;
};

// What the UI has of it
export type HouseView = {
    // Someone else's
    shared?: SharedHouse;
    // As it's drawn, with what's being tried
    plan: HousePlan;
    window?: HouseWindow;
    preview?: HousePreview;
    // The cell of the plan the player's in
    cell?: readonly [x: number, y: number];
    near?: HouseNear;
    // Being built again
    building: boolean;
    // The furniture being moved, the piece that's picked, and whether there's a change to undo
    hand?: HouseHandView;
    picked?: PiecePlace;
    canUndo: boolean;
};

// Tiles past a piece's edge it's in reach from
const REACH = 1.5;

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
    // houses, if it came from there. builder: for your own.
    constructor(
        readonly shared?: SharedHouse,
        readonly listedId?: string,
        readonly builder?: HouseBuilder,
    ) {}

    get mine(): boolean {
        return this.shared === undefined;
    }

    // The house as it's to be drawn
    getPlan(save: SaveData): HousePlan {
        const plan = this.shared?.plan ?? getHousePlan(save.house!);
        return withPreview(plan, this.preview);
    }

    // And as it's to be built: without the piece that's in hand
    getBuiltPlan(save: SaveData): HousePlan {
        const plan = this.getPlan(save);
        return this.builder?.getPlan(plan) ?? plan;
    }

    // Builds it and puts it in the world. The ids of the squares that came out different.
    async install(mapViewer: MapViewer, plan: HousePlan): Promise<number[]> {
        const context = createBuildContext(mapViewer.mapFileLoader, mapViewer.locTypeLoader);
        const built = buildHouse(plan, context);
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
            const distance = Math.hypot(
                Math.max(spot.x - x, 0, x - spot.x - spot.w),
                Math.max(spot.y - y, 0, y - spot.y - spot.h),
            );
            if (does && distance < nearest) {
                nearest = distance;
                near = does;
            }
        }
        return near;
    }

    private getDoing(plan: HousePlan, spot: HouseSpot): HouseNear | undefined {
        const { cellX: x, cellY: y, piece } = spot;
        const placed = roomAt(plan, x, y)?.pieces[piece];
        const furniture = placed && getFurniture(placed[0]);
        if (!furniture) {
            return undefined;
        }
        const comfort = furniture.piece.grade ? furniture.kind.comfort : undefined;
        // A guest rests with a comfort, and leaves the rest alone
        const use = this.mine ? furniture.kind.use : undefined;
        return use || comfort ? { x, y, piece, use, comfort } : undefined;
    }

    // Where to stand to be in a room: by its south side, as the camera looks north
    getStanding(plan: HousePlan, x: number, y: number): { x: number; y: number } {
        const corner = getCellCorner(x, y);
        const at = { x: corner.x + ROOM_TILES / 2, y: corner.y + ROOM_TILES / 2 - 1 };
        // One with no way in can still be furnished: GameClient.openHouseWindow sees them out of it
        return this.getWayOut(plan, at.x, at.y, this.window === "build") ?? at;
    }

    // For someone standing where there's no way on, the nearest place there is one: furniture all
    // round them, or a room with no way back to the garden (not while it's being built). Undefined where
    // they can walk on.
    getWayOut(
        plan: HousePlan,
        x: number,
        y: number,
        building = false,
    ): { x: number; y: number } | undefined {
        const cell = getCellAt(x, y);
        const placed = cell && roomAt(plan, cell[0], cell[1]);
        if (!placed) {
            return undefined;
        }
        if (!building && getCutOffRooms(plan).includes(placed)) {
            return this.built?.spawn;
        }
        const { room, turn, pieces } = placed;
        const corner = getCellCorner(placed.x, placed.y);
        const isOnWay = getWayTiles(
            getRoomDoors(room, turn),
            pieces.map((piece) => turnPiece(piece, turn)),
            room.outdoors,
        );
        if (isOnWay(Math.floor(x - corner.x), Math.floor(y - corner.y))) {
            return undefined;
        }
        let nearest: { x: number; y: number } | undefined;
        let distance = Infinity;
        for (let i = 0; i < ROOM_TILES * ROOM_TILES; i++) {
            const [tx, ty] = [i % ROOM_TILES, Math.floor(i / ROOM_TILES)];
            const at = { x: corner.x + tx + 0.5, y: corner.y + ty + 0.5 };
            const away = Math.hypot(at.x - x, at.y - y);
            if (isOnWay(tx, ty) && away < distance) {
                nearest = at;
                distance = away;
            }
        }
        return nearest;
    }

    getView(plan: HousePlan, x: number, y: number): HouseView {
        const { shared, window, preview, near, building, builder } = this;
        return {
            shared,
            plan,
            window,
            preview,
            cell: getCellAt(x, y),
            near,
            building,
            hand: builder?.getHandView(),
            picked: builder?.picked,
            canUndo: builder?.canUndo ?? false,
        };
    }
}

function middle({ x, y }: PlacedRoom): { x: number; y: number } {
    const corner = getCellCorner(x, y);
    return { x: corner.x + ROOM_TILES / 2, y: corner.y + ROOM_TILES / 2 };
}
