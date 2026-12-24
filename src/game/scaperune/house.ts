import { getCutWall, isHouseWall } from "../../rs/config/loctype/LocOverrides";
import { HOUSE_CELLS, HOUSE_STYLE_BY_ID, HouseSide } from "../content/house";
import { HOUSE_MAP_X, HOUSE_MAP_Y, HOUSE_SQUARES } from "../content/houseMap";
import { HousePlan, PlacedRoom, getPiece, getRoomSide, roomAt } from "../core/house";
import { Ground } from "./Ground";
import { BIOMES, BiomeId } from "./biomes";
import { getLocBlocking, getLocSize } from "./collision";
import { dressGround } from "./dress";
import { MAP_SQUARE_SIZE, PlacedLoc, TileGrid } from "./format";
import { LOC_FLOOR_DECORATION, LOC_NORMAL, LOC_WALL, LOC_WALL_CORNER } from "./mapBuild";
import { createFractal, createNoise, createRng } from "./noise";
import { cutPrefab, rotatePrefab } from "./prefab";
import type { BuildContext } from "./recipe";

// Builds a player-owned house (content/house.ts) as a map of its own (content/houseMap.ts): each room cut from OSRS's
// own room templates in the house's building style, turned, its furniture in place of the
// template's markers, its doorways opened or walled up, and the country round it. It's built again
// each time something's changed (client/HouseSession.ts), so the land's scenery goes by a seed and
// the plot's size alone, and never moves as rooms do.

const SIZE = HOUSE_SQUARES * MAP_SQUARE_SIZE;
export const ROOM_TILES = 8;
// The plan's south-west corner, in grid tiles: it's in the middle of the middle square
export const PLAN_X = MAP_SQUARE_SIZE + (MAP_SQUARE_SIZE - HOUSE_CELLS * ROOM_TILES) / 2;
export const PLAN_Y = PLAN_X;

const LAND_BIOMES: Readonly<Record<string, BiomeId>> = {
    rimmington: "meadow",
    pollnivneach: "desert",
    trollweiss: "snow",
    brimhaven: "jungle",
    auburnvale: "autumn",
    prifddinas: "elven",
};

// A slot as it's built, for picking it on screen and standing by it. World tiles.
export type HouseSpot = {
    cellX: number;
    cellY: number;
    slotId: string;
    // The piece in it, if any
    pieceId?: string;
    // The middle of what fills it, and the tiles across it
    x: number;
    y: number;
    size: number;
};

export type BuiltHouse = {
    grid: TileGrid;
    spots: HouseSpot[];
    // World tiles
    spawn: { x: number; y: number };
    // Whether something solid stands on a world tile. Walls and fences aren't counted.
    isFilled(x: number, y: number): boolean;
};

export type HouseBuildOptions = {
    // Leaves OSRS's own ghostly markers in the empty slots, as its building mode does
    markers?: boolean;
};

const toWorldX = (x: number) => HOUSE_MAP_X * MAP_SQUARE_SIZE + x;
const toWorldY = (y: number) => HOUSE_MAP_Y * MAP_SQUARE_SIZE + y;

const DOOR_MARKER = /^Door hotspot$/;
const WINDOW_MARKER = /^Window( space)?$/;
// Markers for what a house here doesn't have: stairs, a tip jar, the way between two rings
const MARKER = /(space|hotspot|rack)$|^Nothing$/i;

// Rotation is the side a wall stands on
const WALL_SIDES: readonly HouseSide[] = ["west", "north", "east", "south"];
// A tile over, on each of those sides
const SIDE_STEPS = [
    [-1, 0],
    [0, 1],
    [1, 0],
    [0, -1],
] as const;

// The ground of the lot, in height units, with nothing under the house
const GROUND_HEIGHT = 40;
const LAND_SEED = 6151;
// Tiles from the plot to the first trees, and to where the ground starts to rise
const TREES_FROM = 3;
const HILLS_FROM = 10;

type Slotted = { slotId: string; pieceId?: string };

export function buildHouse(
    plan: HousePlan,
    context: BuildContext,
    options: HouseBuildOptions = {},
): BuiltHouse {
    const ground = new Ground(SIZE, SIZE);
    const land = BIOMES[LAND_BIOMES[plan.land] ?? "meadow"];
    layLand(ground, land.ground);

    const spots: HouseSpot[] = [];
    for (const placed of plan.rooms) {
        spots.push(...buildRoom(ground, plan, placed, context, options));
    }
    cutHiddenWalls(ground.grid, context);
    const spawn = findSpawn(ground, plan);
    settleOnLand(ground, growLand(plan, context), context);

    return {
        grid: ground.grid,
        spots,
        spawn: { x: toWorldX(spawn.x), y: toWorldY(spawn.y) },
        isFilled(x, y) {
            const gx = Math.floor(x) - toWorldX(0);
            const gy = Math.floor(y) - toWorldY(0);
            return !ground.inside(gx, gy) || ground.occupied[ground.tile(gx, gy)] !== 0;
        },
    };
}

// ---- Rooms ----

function buildRoom(
    ground: Ground,
    plan: HousePlan,
    placed: PlacedRoom,
    context: BuildContext,
    { markers = false }: HouseBuildOptions,
): HouseSpot[] {
    const { room, turn } = placed;
    const style = HOUSE_STYLE_BY_ID.get(plan.style)!;
    const [mapY, chunkX, chunkY] = room.chunk;
    const template = cutPrefab(
        context.maps,
        style.mapX * MAP_SQUARE_SIZE + chunkX * ROOM_TILES,
        mapY * MAP_SQUARE_SIZE + chunkY * ROOM_TILES,
        ROOM_TILES,
        ROOM_TILES,
        { plane: style.level },
    );

    // The furniture first, so that it's turned with the room by its own size
    const slotted: (Slotted | undefined)[] = [];
    const locs: PlacedLoc[] = [];
    for (const loc of template.locs) {
        // The levels over this one are other styles' rooms
        if (loc.level !== 0) {
            continue;
        }
        const slot = room.slots.find(({ spots }) => spots.includes(loc.id));
        if (slot) {
            const piece = getPiece(slot, placed.slots[slot.id]);
            const id = typeof piece?.locs === "number" ? piece.locs : piece?.locs[loc.id];
            if (id !== undefined) {
                locs.push({ ...loc, id });
                slotted.push({ slotId: slot.id, pieceId: piece!.id });
            } else if (markers && !piece) {
                locs.push(loc);
                slotted.push({ slotId: slot.id });
            }
            continue;
        }
        const { name } = context.locs(loc.id);
        const isOpening = DOOR_MARKER.test(name) || WINDOW_MARKER.test(name);
        // A garden's own tufts of grass give way to the land's
        if (isOpening ? room.outdoors : MARKER.test(name) || room.outdoors) {
            continue;
        }
        locs.push(loc);
        slotted.push(undefined);
    }
    template.locs = locs;
    const turned = rotatePrefab(template, turn, context.locs);

    const baseX = PLAN_X + placed.x * ROOM_TILES;
    const baseY = PLAN_Y + placed.y * ROOM_TILES;
    if (!room.outdoors) {
        layFloor(ground, turned, baseX, baseY);
    } else {
        reserve(ground, baseX, baseY);
    }

    const filled = new Map<string, { pieceId?: string; tiles: [number, number][] }>();
    turned.locs.forEach((loc, i) => {
        const at = slotted[i];
        const id = at ? loc.id : getOpening(loc, plan, placed, context);
        if (id === undefined) {
            return;
        }
        const put = { ...loc, id, x: baseX + loc.x, y: baseY + loc.y };
        const info = context.locs(id);
        ground.grid.locs.push(put);
        if (getLocBlocking(put.type, info) === "tiles") {
            ground.occupy(put, info);
        }
        if (at) {
            const [w, h] = getLocSize(put, info);
            const entry = filled.get(at.slotId) ?? { pieceId: at.pieceId, tiles: [] };
            entry.tiles.push([put.x, put.y], [put.x + w, put.y + h]);
            filled.set(at.slotId, entry);
        }
    });

    return [...filled].map(([slotId, { pieceId, tiles }]) => {
        const xs = tiles.map(([x]) => x);
        const ys = tiles.map(([, y]) => y);
        const [x0, x1, y0, y1] = [
            Math.min(...xs),
            Math.max(...xs),
            Math.min(...ys),
            Math.max(...ys),
        ];
        return {
            cellX: placed.x,
            cellY: placed.y,
            slotId,
            pieceId,
            x: toWorldX((x0 + x1) / 2),
            y: toWorldY((y0 + y1) / 2),
            size: Math.max(x1 - x0, y1 - y0),
        };
    });
}

// What stands where a template has a doorway or a window, by what's on the other side: nothing in
// a doorway that leads somewhere, and no window into the next room
function getOpening(
    loc: PlacedLoc,
    plan: HousePlan,
    placed: PlacedRoom,
    context: BuildContext,
): number | undefined {
    const { name } = context.locs(loc.id);
    const isDoor = DOOR_MARKER.test(name);
    if (!isDoor && !WINDOW_MARKER.test(name)) {
        return loc.id;
    }
    const { wall, window } = HOUSE_STYLE_BY_ID.get(plan.style)!;
    const side = WALL_SIDES[loc.rotation];
    if (isDoor) {
        return getRoomSide(plan, placed, side) === "wall" ? wall : undefined;
    }
    const [dx, dy] = SIDE_STEPS[loc.rotation];
    const next = roomAt(plan, placed.x + dx, placed.y + dy);
    return next && !next.room.outdoors ? wall : window;
}

// Leaves out what other walls hide of each wall: its outer side, with the next room's wall against
// it, and its ends, where the wall goes on past them. Nothing on screen changes, and a house has a
// half to a quarter of the triangles.
function cutHiddenWalls(grid: TileGrid, context: BuildContext): void {
    // The sides of tiles with a wall on them
    const walls = new Set<string>();
    const keyOf = (x: number, y: number, side: number) => `${x},${y},${side & 3}`;
    // A corner is its own side's wall and the next one's round
    const sidesOf = ({ type, rotation }: PlacedLoc) =>
        type === LOC_WALL ? [rotation] : type === LOC_WALL_CORNER ? [rotation, rotation + 1] : [];
    // Fences and hedges aren't walls: only what a building style's own walls hide counts
    const isWall = (loc: PlacedLoc) => isHouseWall(loc.id) && sidesOf(loc).length > 0;
    for (const loc of grid.locs) {
        if (isWall(loc)) {
            sidesOf(loc).forEach((side) => walls.add(keyOf(loc.x, loc.y, side)));
        }
    }
    for (const loc of grid.locs) {
        if (!isWall(loc)) {
            continue;
        }
        const sides = sidesOf(loc);
        const outer = sides.every((side) => {
            const [dx, dy] = SIDE_STEPS[side & 3];
            return walls.has(keyOf(loc.x + dx, loc.y + dy, side + 2));
        });
        // Along a straight wall both ways, and off each arm of a corner
        const goesOn = (side: number, along: number) => {
            const [dx, dy] = SIDE_STEPS[along & 3];
            return walls.has(keyOf(loc.x + dx, loc.y + dy, side));
        };
        const { rotation } = loc;
        if (loc.type === LOC_WALL) {
            const ends = goesOn(rotation, rotation + 1) && goesOn(rotation, rotation - 1);
            loc.id = getCutWall(loc.id, { ends, outer });
        } else if (outer && goesOn(rotation, rotation - 1) && goesOn(rotation + 1, rotation + 2)) {
            loc.id = getCutWall(loc.id, { ends: true, outer });
        }
    }
}

function layFloor(ground: Ground, room: TileGrid, baseX: number, baseY: number): void {
    const from = room.levels[0];
    const to = ground.level0;
    for (let y = 0; y < ROOM_TILES; y++) {
        for (let x = 0; x < ROOM_TILES; x++) {
            const i = x + y * room.sizeX;
            const j = ground.tile(baseX + x, baseY + y);
            to.overlays[j] = from.overlays[i];
            to.shapes[j] = from.shapes[i];
            to.rotations[j] = from.rotations[i];
            to.flags[j] = from.flags[i];
            ground.footprint[j] = 1;
            ground.reserved[j] = 1;
        }
    }
}

function reserve(ground: Ground, baseX: number, baseY: number): void {
    for (let y = 0; y < ROOM_TILES; y++) {
        for (let x = 0; x < ROOM_TILES; x++) {
            ground.reserved[ground.tile(baseX + x, baseY + y)] = 1;
        }
    }
}

// In the first garden, by its south side, or as near there as there's an open tile
function findSpawn(ground: Ground, plan: HousePlan): { x: number; y: number } {
    const garden = plan.rooms.find(({ room }) => room.id === "garden") ?? plan.rooms[0];
    const baseX = PLAN_X + garden.x * ROOM_TILES;
    const baseY = PLAN_Y + garden.y * ROOM_TILES;
    const middle = (ROOM_TILES - 1) / 2;
    let best = { x: baseX + 4, y: baseY + 1 };
    let bestDistance = Infinity;
    for (let y = 0; y < ROOM_TILES; y++) {
        for (let x = 0; x < ROOM_TILES; x++) {
            const distance = Math.abs(x - middle) + Math.abs(y - 1) * 1.5;
            if (!ground.occupied[ground.tile(baseX + x, baseY + y)] && distance < bestDistance) {
                best = { x: baseX + x, y: baseY + y };
                bestDistance = distance;
            }
        }
    }
    return { x: best.x + 0.5, y: best.y + 0.5 };
}

// ---- The country round it ----

// Tiles outside the plot, 0 on it
function getPlotDistance(plot: number, x: number, y: number): number {
    const first = ((HOUSE_CELLS - plot) / 2) * ROOM_TILES;
    const last = first + plot * ROOM_TILES;
    const dx = Math.max(PLAN_X + first - x, x + 1 - (PLAN_X + last), 0);
    const dy = Math.max(PLAN_Y + first - y, y + 1 - (PLAN_Y + last), 0);
    return Math.hypot(dx, dy);
}

// Its ground, in patches, rising into low hills away from the biggest plot there is: buying land
// mustn't move a hill
function layLand(ground: Ground, floors: readonly number[]): void {
    const { underlays } = ground.level0;
    const patches = createNoise(LAND_SEED, 2);
    for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
            const at = Math.floor(patches(x / 9, y / 9) * floors.length);
            underlays[ground.tile(x, y)] = floors[Math.min(Math.max(at, 0), floors.length - 1)];
        }
    }
    const hills = createFractal(LAND_SEED + 1, 3, 0.5);
    for (let y = 0; y <= SIZE; y++) {
        for (let x = 0; x <= SIZE; x++) {
            const away = Math.max(getPlotDistance(HOUSE_CELLS, x, y) - HILLS_FROM, 0);
            const rise = Math.min(away / 30, 1) * (18 + hills(x / 26, y / 26) * 34);
            ground.setHeight(x, y, GROUND_HEIGHT + rise);
        }
    }
}

// All that grows on the land with no house on it, only its plot kept clear of trees. It's grown
// apart from the house, so that a room put up or turned changes nothing but where it stands: one
// tile's roll less, and everything after it would be somewhere else.
function growLand(plan: HousePlan, context: BuildContext): readonly PlacedLoc[] {
    const ground = new Ground(SIZE, SIZE);
    const land = BIOMES[LAND_BIOMES[plan.land] ?? "meadow"];
    layLand(ground, land.ground);
    const roll = createRng(LAND_SEED + 2);
    const thick = createNoise(LAND_SEED + 3, 2);
    const plant = (list: readonly [number, number][], x: number, y: number, gap: number) => {
        const [id, tiles] = list[Math.floor(roll() * list.length)];
        const rotation = Math.floor(roll() * 4);
        const info = context.locs(id);
        const loc = { id, type: LOC_NORMAL, rotation, level: 0, x, y };
        const [w, h] = getLocSize(loc, info);
        const from = tiles + gap;
        const far = getPlotDistance(plan.plot, x, y) > TREES_FROM + tiles;
        if (far && ground.isClear(x - gap, y - gap, from + gap, from + gap)) {
            ground.place(loc, w, h);
        }
    };
    for (let y = 3; y < SIZE - 6; y += 3) {
        for (let x = 3; x < SIZE - 6; x += 3) {
            const at = { x: x + Math.floor(roll() * 3), y: y + Math.floor(roll() * 3) };
            const kind = roll();
            const density = 0.12 + 0.5 * Math.max(thick(x / 22, y / 22) - 0.35, 0);
            if (kind < density) {
                plant(land.trees, at.x, at.y, 1);
            } else if (kind < density + 0.02) {
                plant(land.rocks, at.x, at.y, 0);
            } else if (kind < density + 0.028) {
                plant(land.props, at.x, at.y, 1);
            } else if (kind < density + 0.1 && land.flowers.length > 0) {
                const id = land.flowers[Math.floor(roll() * land.flowers.length)];
                const rotation = Math.floor(roll() * 4);
                if (!ground.reserved[ground.tile(at.x, at.y)]) {
                    ground.place({ id, type: LOC_NORMAL, rotation, level: 0, ...at }, 1, 1);
                }
            }
        }
    }
    const { decor } = land;
    dressGround(ground, { seed: LAND_SEED, density: 0.7, biomeDecor: () => decor });
    return ground.grid.locs;
}

// What's grown on the land, but for what the house stands on
function settleOnLand(ground: Ground, grown: readonly PlacedLoc[], context: BuildContext): void {
    const taken = new Set<number>();
    for (const { type, x, y } of ground.grid.locs) {
        if (type === LOC_NORMAL || type === LOC_FLOOR_DECORATION) {
            taken.add(ground.tile(x, y));
        }
    }
    for (const loc of grown) {
        const i = ground.tile(loc.x, loc.y);
        if (loc.type === LOC_NORMAL) {
            const [w, h] = getLocSize(loc, context.locs(loc.id));
            if (!ground.reserved[i]) {
                ground.place(loc, w, h);
            }
        } else if (!ground.footprint[i] && !ground.occupied[i] && !taken.has(i)) {
            ground.grid.locs.push(loc);
        }
    }
}

// A room on the plan a world tile's in, as its cell
export function getCellAt(x: number, y: number): [number, number] | undefined {
    const cellX = Math.floor((x - toWorldX(PLAN_X)) / ROOM_TILES);
    const cellY = Math.floor((y - toWorldY(PLAN_Y)) / ROOM_TILES);
    return cellX >= 0 && cellY >= 0 && cellX < HOUSE_CELLS && cellY < HOUSE_CELLS
        ? [cellX, cellY]
        : undefined;
}

// The world tile a cell's south-west corner is on
export function getCellCorner(cellX: number, cellY: number): { x: number; y: number } {
    return {
        x: toWorldX(PLAN_X + cellX * ROOM_TILES),
        y: toWorldY(PLAN_Y + cellY * ROOM_TILES),
    };
}
