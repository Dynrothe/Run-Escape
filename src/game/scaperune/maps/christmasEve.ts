import { Ground } from "../Ground";
import { getInsideTiles } from "../building";
import { assertReachable, sealFrom } from "../collision";
import { dressGround } from "../dress";
import { MAP_SQUARE_SIZE, type PlacedLoc, TILE_BLOCKED, type TileGrid } from "../format";
import type { GeneratedMap } from "../generator";
import {
    LOC_FLOOR_DECORATION,
    LOC_NORMAL,
    LOC_WALL,
    WALL_EAST,
    WALL_NORTH,
    WALL_SOUTH,
    WALL_WEST,
} from "../mapBuild";
import { type Rng, createNoise, createRng } from "../noise";
import { Placer } from "../placer";
import { type PrefabDef, PrefabKit, isDoor } from "../prefabs";
import type { BuildContext, MapPoint, MapRecipe } from "../recipe";

// Christmas Eve (content/christmas.ts, docs/design/christmas-eve.md): Santa's village in the
// snow, on the night Anti-Santa raids it.
//
// A village of Fremennik timber cottages (Rellekka's, one kit) round a square, where the great
// Wintumber tree stands among the Christmas market's stalls. Four streets lined with snowy
// hedges and lamps go out from it. The north one ends at Santa's yard, where Santa waits on a
// red carpet at the door of his hall (the 2019 Christmas event's festive hall), with the elves'
// toy workshop on one side and the post office for the letters on the other. Out past the
// village, about 50 tiles apart: the candy cane farm (north east), the Christmas tree farm
// (east), Anti-Santa's camp (south east), the snowball fort (south), the skating pond (west)
// and the elves' hamlet (north west), with snowy woods between them and round the edge.

const MAP_X = 66;
const MAP_Y = 72;
const SQUARES = 5;
const MARGIN = 1;
const SIZE = SQUARES * MAP_SQUARE_SIZE;
const ARENA_MIN = MARGIN * MAP_SQUARE_SIZE;
const ARENA_MAX = SIZE - ARENA_MIN - 1;

// Nothing solid within this of the arena's edge, a lane all round
const EDGE_LANE = 8;

const GROUND_HEIGHT = 40;
const GROUND_ROLL = 3;

// The most tiles that can be shut in, as a closed room is: the rest must reach the start
const MAX_SEALED = 300;

// Wall decoration, against a wall's face
const LOC_WALL_DECORATION = 4;

// Floors, as the map files store them: the snow biome's snow, the trodden paths (the Christmas
// event's own), the pond's ice and the camp's trampled grey
const SNOW = [58, 216];
const PATH = 199;
const ICE = 33;
const TRAMPLED = 55;

// The square: the great Wintumber tree with presents round it, the market's stalls, its tables
// under parasols with stools, benches and lamps
const GREAT_TREE = 46539;
const SMALL_TREE = 46538;
const PRESENTS = [46467, 46468, 46469, 46470];
const TOY_STALL = 5595;
const STALLS = [630, 4278, 629, 633, 631];
const PARASOL_TABLE = 46497;
const STOOL = 39137;
const FESTIVE_TABLE = 46495;
const BENCH = 46494;
// The lantern hangs east of its post unturned, and turns clockwise. It hangs over the road.
const LAMP = 11468;
const LANTERN_TURNS: Record<Facing, number> = { east: 0, south: 1, west: 2, north: 3 };
// Santa's yard: the red carpet to his door, the elves' workbenches and toys, sleds being
// loaded, the post's crates
const CARPET = { middle: 46461, end: 46466, edge: 46462, corner: 46464, cornerOther: 46465 };
const WORKBENCHES = [6791, 6792, 6793, 6794, 6795];
const TOY_BOXES = [18798, 18799, 18800, 18801, 18802, 18803];
// Toy bricks and toy weapons, lying about the workshop's floor
const FLOOR_TOYS = [2725, 2726];
const SLED = 40892;
const HOPPERS = [46446, 46448];
const CRATE = 5107;
// The candy cane farm: canes in rows, the fence round each field, and what's walked over
const CANES = [55919, 55921, 55923, 55925, 55927, 55929];
const CANE_FENCE = [55931, 55932];
const CANE_CRATE = 55965;
const GINGERBREAD = [46449, 46450, 46451, 46452];
// The Christmas tree farm and the woods: snowy evergreens, and the wood's own trees past them
const FIR = 46510;
const BIG_FIR = 46509;
const SNOWY_BUSH = 46511;
const TREES = [1330, 1331, 1332];
const FENCE = 4246;
// Snow: hedges, snowmen, snowball piles and heaps for the fort. A hedge's end piece fills half
// its tile, sloping down to the other half: the south east half unturned, then clockwise. The
// Christmas event turns its full sides to the hedge it ends and the path it runs along, which
// leaves its point on the path; ours turn them to the hedge and away from the path, so the
// slope faces the street and the point is behind.
const HEDGES = [46480, 46480, 46480, 46481, 46482, 46483];
const HEDGE_END = 46484;
const HEDGE_END_TURNS: Record<string, number> = {
    southeast: 0,
    southwest: 1,
    northwest: 2,
    northeast: 3,
};
const BEHIND: Record<Facing, Facing> = {
    north: "south",
    east: "west",
    south: "north",
    west: "east",
};
// Rellekka's yard fence, which runs off some cottages' corners: cut with them, it's stubs
const YARD_FENCE = 4262;
const SNOWMAN = 46516;
const SNOWBALLS = 46454;
const SNOW_HEAPS = [46522, 46523, 46524, 46525];
// Anti-Santa's camp: the portal he came through, his fire, igloos, his coal and broken canes
const PORTAL = 46442;
const CAMPFIRE = 4265;
const IGLOO = 26837;
const COAL = [46444, 46445];
const BROKEN_CANES = 55967;
// Garlands on the buildings' fronts
const GARLAND = 46506;
const HANGING_GARLAND = 46507;
// What's underfoot: snowy tufts and lumps on the snow, footprints on the paths
// Tufts of grass through the snow; not the fourth (42912), at 330 triangles
const SNOW_TUFTS = [42909, 42910, 42911];
const SNOW_LUMPS = [13412, 13413];
const SNOW_STONES = [46477, 46478, 46479];
const FOOTPRINTS = [46512, 46513];

// The village's buildings: Rellekka's cottages, one kit, and Santa's hall from the 2019
// Christmas event. Each rectangle holds one whole building: a wall can stand on the tile past
// its floor (the lodge's and byre's north walls do), so check them with check-prefabs.ts.
const VILLAGE_PREFABS: Record<string, PrefabDef> = {
    santas_hall: { worldX: 2199, worldY: 6229, sizeX: 18, sizeY: 20 },
    workshop: { worldX: 2628, worldY: 3658, sizeX: 12, sizeY: 10 },
    post_office: { worldX: 2661, worldY: 3689, sizeX: 9, sizeY: 8 },
    hut: { worldX: 2665, worldY: 3699, sizeX: 8, sizeY: 7 },
    house: { worldX: 2677, worldY: 3686, sizeX: 9, sizeY: 9 },
    cabin: { worldX: 2672, worldY: 3673, sizeX: 8, sizeY: 7 },
    croft: { worldX: 2681, worldY: 3673, sizeX: 6, sizeY: 7 },
    lodge: { worldX: 2671, worldY: 3662, sizeX: 8, sizeY: 7 },
    cot: { worldX: 2621, worldY: 3671, sizeX: 7, sizeY: 7 },
    shed: { worldX: 2625, worldY: 3650, sizeX: 7, sizeY: 7 },
    bothy: { worldX: 2638, worldY: 3648, sizeX: 8, sizeY: 7 },
    hovel: { worldX: 2653, worldY: 3649, sizeX: 7, sizeY: 6 },
    byre: { worldX: 2664, worldY: 3650, sizeX: 8, sizeY: 6 },
};

type Tile = { x: number; y: number };
// Tiles, both ends in
type Rect = { x0: number; y0: number; x1: number; y1: number };
type Facing = "north" | "east" | "south" | "west";
const FACINGS: Record<Facing, Tile> = {
    north: { x: 0, y: 1 },
    east: { x: 1, y: 0 },
    south: { x: 0, y: -1 },
    west: { x: -1, y: 0 },
};

// The square, about a screen across, and Santa's yard at the end of the north street
const SQUARE: Rect = { x0: 148, y0: 146, x1: 172, y1: 164 };
const YARD: Rect = { x0: 138, y0: 185, x1: 182, y1: 197 };
// The streets out of the square, 9 wide and kept clear, with a path down each and a hedge
// either side
type Street = { rect: Rect; along: "x" | "y" };
const STREETS: Street[] = [
    { rect: { x0: 156, y0: 165, x1: 164, y1: 184 }, along: "y" },
    { rect: { x0: 156, y0: 112, x1: 164, y1: 145 }, along: "y" },
    { rect: { x0: 108, y0: 151, x1: 147, y1: 159 }, along: "x" },
    { rect: { x0: 173, y0: 151, x1: 212, y1: 159 }, along: "x" },
];
const [NORTH_STREET, SOUTH_STREET, WEST_STREET, EAST_STREET] = STREETS.map((street) => street.rect);

// Where the run starts, south of the great tree: the tree's the first thing on screen
const START: Tile = { x: 160, y: 148 };
// The great tree, 2 by 2 from its south-west tile
const TREE: Tile = { x: 159, y: 154 };

// MapDef.bossArena, in world tiles: the square, where the fights are meant to be
const ARENA_SIZE = SQUARE.x1 - SQUARE.x0 + 1;
export const CHRISTMAS_BOSS_ARENA = {
    baseX: MAP_X * MAP_SQUARE_SIZE + SQUARE.x0,
    baseY: MAP_Y * MAP_SQUARE_SIZE + Math.floor((SQUARE.y0 + SQUARE.y1 + 1 - ARENA_SIZE) / 2),
    size: ARENA_SIZE,
};

// Santa's hall, from its south-west corner unturned, its door to the south onto his yard
const HALL: Tile = { x: 151, y: 198 };
const WORKSHOP: Tile = { x: 173, y: 199 };
const POST_OFFICE: Tile = { x: 136, y: 199 };
// Santa at his door (a MapDef prop, drawn by the game): his 3 by 3 tiles from the south-west,
// blocked here as he blocks nothing himself
const SANTA = { x: 158, y: 193, size: 3 };
// The red carpet up to him
const RED_CARPET: Rect = { x0: 158, y0: 186, x1: 160, y1: 196 };
const toWorld = (x: number, y: number) => ({
    x: MAP_X * MAP_SQUARE_SIZE + x,
    y: MAP_Y * MAP_SQUARE_SIZE + y,
});
export const CHRISTMAS_SANTA = toWorld(SANTA.x + SANTA.size / 2, SANTA.y + SANTA.size / 2);

// Santa's scribe at the post office, toys come to life in the workshop and penguins on the
// pond: props too, a tile each, in grid tiles, with the way each faces (yaw, 0 south)
const SCRIBE = { x: 147, y: 192, yaw: 0 };
const TOYS = [
    { npcId: 3649, seq: 3712, x: 176, y: 203, yaw: 0 },
    { npcId: 9252, seq: 3716, x: 181, y: 204, yaw: 256 },
    { npcId: 9254, seq: 3718, x: 179, y: 202, yaw: -512 },
];
const PENGUINS = [
    { x: 82, y: 152, yaw: 384 },
    { x: 91, y: 158, yaw: -256 },
    { x: 86, y: 150, yaw: 768 },
    { x: 95, y: 151, yaw: 0 },
];
export const CHRISTMAS_PROPS = [
    { npcId: 12602, seq: 10674, ...CHRISTMAS_SANTA },
    {
        npcId: 12601,
        seq: 808,
        yaw: SCRIBE.yaw,
        ...toWorld(SCRIBE.x + 0.5, SCRIBE.y + 0.5),
    },
    ...TOYS.map(({ npcId, seq, x, y, yaw }) => ({
        npcId,
        seq,
        yaw,
        ...toWorld(x + 0.5, y + 0.5),
    })),
    ...PENGUINS.map(({ x, y, yaw }) => ({
        npcId: 830,
        seq: 5668,
        yaw,
        ...toWorld(x + 0.5, y + 0.5),
    })),
];

// The places round the village
const POND = { x: 86, y: 155, radiusX: 12, radiusY: 8 };
const FORT: Tile = { x: 132, y: 86 };
const CAMP: Tile = { x: 222, y: 96 };
const HAMLET: Tile = { x: 96, y: 214 };
// The tree farm's fence, its gate on the west side facing the east street
const TREE_FARM: Rect = { x0: 220, y0: 132, x1: 245, y1: 178 };
// The candy cane farm's fields: canes in rows, a track round each, and a fence round that
const FIELDS: Rect[] = [
    { x0: 198, y0: 212, x1: 213, y1: 234 },
    { x0: 224, y0: 212, x1: 240, y1: 234 },
];

// The cottages: which, the way its door faces, where along the street its middle is, and the
// row (or column) its front stands on
type HouseDef = { kind: string; facing: Facing; along: number; front: number };
const HOUSES: HouseDef[] = [
    // The square's north side, either side of the north street, and its south side
    { kind: "house", facing: "south", along: 151, front: 166 },
    { kind: "lodge", facing: "south", along: 169, front: 166 },
    { kind: "cabin", facing: "north", along: 151, front: 144 },
    { kind: "bothy", facing: "north", along: 169, front: 144 },
    // The west street
    { kind: "hut", facing: "south", along: 141, front: 162 },
    { kind: "cot", facing: "south", along: 129, front: 162 },
    { kind: "byre", facing: "south", along: 117, front: 162 },
    { kind: "croft", facing: "north", along: 141, front: 148 },
    { kind: "hovel", facing: "north", along: 130, front: 148 },
    { kind: "shed", facing: "north", along: 118, front: 148 },
    // The east street
    { kind: "cot", facing: "south", along: 179, front: 162 },
    { kind: "house", facing: "south", along: 191, front: 162 },
    { kind: "hut", facing: "south", along: 203, front: 162 },
    { kind: "byre", facing: "north", along: 179, front: 148 },
    { kind: "cabin", facing: "north", along: 190, front: 148 },
    { kind: "croft", facing: "north", along: 202, front: 148 },
    // The south street
    { kind: "lodge", facing: "east", along: 129, front: 153 },
    { kind: "hovel", facing: "east", along: 117, front: 153 },
    { kind: "house", facing: "west", along: 128, front: 167 },
    { kind: "shed", facing: "west", along: 117, front: 167 },
    // The candy cane farm's farmhouse, and the elves' hamlet round its green
    { kind: "lodge", facing: "south", along: 219, front: 196 },
    { kind: "cot", facing: "south", along: 96, front: 222 },
    { kind: "hut", facing: "east", along: 214, front: 88 },
    { kind: "croft", facing: "west", along: 214, front: 104 },
    // The skate hut on the pond's north bank
    { kind: "hovel", facing: "south", along: 86, front: 170 },
];

// The tracks out of the village to each place, as lines of tiles
const TRACKS: Tile[][] = [
    // West to the pond
    [
        { x: 109, y: 155 },
        { x: 98, y: 155 },
    ],
    // South to the snowball fort, and on to the camp
    [
        { x: 160, y: 113 },
        { x: 154, y: 100 },
        { x: FORT.x + 10, y: FORT.y + 2 },
    ],
    [
        { x: 160, y: 113 },
        { x: 172, y: 102 },
        { x: 200, y: 98 },
        { x: CAMP.x - 10, y: CAMP.y + 2 },
    ],
    // East to the tree farm's gate
    [
        { x: 211, y: 155 },
        { x: TREE_FARM.x0 - 1, y: 155 },
    ],
    // Out of Santa's yard to the hamlet and the farm
    [
        { x: 139, y: 191 },
        { x: 120, y: 200 },
        { x: HAMLET.x + 6, y: HAMLET.y - 3 },
    ],
    [
        { x: 181, y: 191 },
        { x: 200, y: 194 },
        { x: 214, y: 194 },
        { x: 218, y: 207 },
    ],
];

const POINTS: MapPoint[] = [
    { name: "the start", ...START },
    { name: "in front of Santa", x: SANTA.x + 1, y: SANTA.y - 2 },
    { name: "the square's north-west corner", x: SQUARE.x0 + 8, y: SQUARE.y1 - 1 },
    { name: "the square's south-east corner", x: SQUARE.x1 - 8, y: SQUARE.y0 + 1 },
    { name: "the end of the west street", x: WEST_STREET.x0, y: 155 },
    { name: "the end of the east street", x: EAST_STREET.x1, y: 155 },
    { name: "the end of the south street", x: 160, y: SOUTH_STREET.y0 },
    { name: "the pond", x: POND.x, y: POND.y },
    { name: "the fort", ...FORT },
    { name: "the camp", x: CAMP.x, y: CAMP.y - 4 },
    { name: "the hamlet's green", x: HAMLET.x, y: HAMLET.y - 4 },
    { name: "the tree farm", x: TREE_FARM.x0 + 4, y: 155 },
    { name: "the cane farm", x: 218, y: 207 },
];

const pick = <T>(rng: Rng, from: T[]): T => from[Math.floor(rng() * from.length)];

// A pile of presents from its south-west tile, packed tight, the first filled first
const HEAP = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
    [-1, 0],
    [2, 1],
    [0, 2],
    [-1, 1],
    [1, 2],
    [2, 0],
];

const inRect = (r: Rect, x: number, y: number, pad = 0) =>
    x >= r.x0 - pad && x <= r.x1 + pad && y >= r.y0 - pad && y <= r.y1 + pad;

function inArena(x: number, y: number): boolean {
    return x >= ARENA_MIN && x <= ARENA_MAX && y >= ARENA_MIN && y <= ARENA_MAX;
}

function toEdge(x: number, y: number): number {
    return Math.min(x - ARENA_MIN, ARENA_MAX - x, y - ARENA_MIN, ARENA_MAX - y);
}

// Which way one tile is from another, along the longer way (north or south on a tie)
function facingTo(from: Tile, to: Tile): Facing {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (Math.abs(dx) > Math.abs(dy)) {
        return dx > 0 ? "east" : "west";
    }
    return dy > 0 ? "north" : "south";
}

function isStart(x: number, y: number): boolean {
    return Math.abs(x - START.x) <= 3 && Math.abs(y - START.y) <= 3;
}

function onPond(x: number, y: number, pad = 0): boolean {
    const dx = (x + 0.5 - POND.x) / (POND.radiusX + pad);
    const dy = (y + 0.5 - POND.y) / (POND.radiusY + pad);
    return dx * dx + dy * dy <= 1;
}

function segmentDistance(
    x: number,
    y: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
): number {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const t = Math.min(Math.max(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0), 1);
    return Math.hypot(x - x0 - dx * t, y - y0 - dy * t);
}

// How far inside a rectangle a tile corner is, with its corners rounded: over 0 inside
function insideRect(r: Rect, x: number, y: number, round: number): number {
    const halfX = (r.x1 + 1 - r.x0) / 2;
    const halfY = (r.y1 + 1 - r.y0) / 2;
    const qx = Math.abs(x - (r.x0 + halfX)) - (halfX - round);
    const qy = Math.abs(y - (r.y0 + halfY)) - (halfY - round);
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
    return round - outside;
}

type Door = { x: number; y: number; facing: Tile };
type Placed = { rect: Rect; doors: Door[]; inside: (x: number, y: number) => boolean };

class Village {
    readonly rng = createRng(2412);
    readonly ground = new Ground(SIZE, SIZE);
    readonly kit: PrefabKit;
    readonly placer: Placer;
    // The streets, square and yard, kept clear, and the paths painted over them and out to the
    // places
    readonly streets = new Uint8Array(SIZE * SIZE);
    readonly paths = new Uint8Array(SIZE * SIZE);
    // In front of every door, kept clear
    readonly doorways = new Uint8Array(SIZE * SIZE);

    constructor(readonly context: BuildContext) {
        this.kit = new PrefabKit(context, VILLAGE_PREFABS);
        const at = (x: number, y: number) => x + y * SIZE;
        for (const r of [SQUARE, YARD, ...STREETS.map((street) => street.rect)]) {
            for (let y = r.y0; y <= r.y1; y++) {
                for (let x = r.x0; x <= r.x1; x++) {
                    this.streets[at(x, y)] = 1;
                }
            }
        }
        this.placer = new Placer(this.ground, { rng: this.rng, locs: context.locs })
            .refuse("outside", (x, y) => !inArena(x, y))
            .refuse("lane", (x, y) => toEdge(x, y) < EDGE_LANE)
            .refuse("start", isStart)
            .refuse("street", (x, y) => this.streets[at(x, y)] === 1)
            .refuse("path", (x, y) => this.paths[at(x, y)] === 1)
            .refuse("doorway", (x, y) => this.doorways[at(x, y)] === 1)
            .refuse("pond", (x, y) => onPond(x, y, 1))
            // Where the game puts people, and a tile round it, so nothing lands on one
            .refuse("point", (x, y) =>
                POINTS.some((point) => Math.abs(point.x - x) <= 1 && Math.abs(point.y - y) <= 1),
            );
    }

    turn(): number {
        return Math.floor(this.rng() * 4);
    }

    // A loc where the ground's free, inside a building or out: for furnishing rooms, which the
    // placer keeps off
    fit(id: number, x: number, y: number, sizeX: number, sizeY: number, rotation = 0): boolean {
        const { ground } = this;
        const turned = rotation % 2 === 1;
        const w = turned ? sizeY : sizeX;
        const h = turned ? sizeX : sizeY;
        for (let ty = y; ty < y + h; ty++) {
            for (let tx = x; tx < x + w; tx++) {
                const i = ground.tile(tx, ty);
                if (
                    ground.occupied[i] ||
                    this.doorways[i] ||
                    ground.level0.flags[i] & TILE_BLOCKED
                ) {
                    return false;
                }
            }
        }
        ground.place({ id, type: LOC_NORMAL, rotation, level: 0, x, y }, w, h);
        return true;
    }

    // Marks a tile taken by a prop the game draws, as the prop blocks nothing itself
    hold(x: number, y: number): void {
        const i = this.ground.tile(x, y);
        this.ground.level0.flags[i] |= TILE_BLOCKED;
        this.ground.occupied[i] = 1;
    }

    // The turn of a building with a way out facing as asked, its door nearest the middle
    turnFacing(name: string, facing: Facing): number {
        const want = FACINGS[facing];
        let best = -1;
        let bestOff = Infinity;
        for (let turns = 0; turns < 4; turns++) {
            const { prefab, exits } = this.kit.get(name, turns);
            for (const exit of exits) {
                if (exit.outX !== want.x || exit.outY !== want.y) {
                    continue;
                }
                const off =
                    Math.abs(exit.x - prefab.sizeX / 2) + Math.abs(exit.y - prefab.sizeY / 2);
                if (off < bestOff) {
                    bestOff = off;
                    best = turns;
                }
            }
        }
        if (best < 0) {
            throw new Error(`Christmas Eve: ${name} has no way out to the ${facing}`);
        }
        return best;
    }

    // A building stood on the ground with its doors off, and what's said to be left out of it
    stamp(
        name: string,
        turns: number,
        x: number,
        y: number,
        skip?: (loc: PlacedLoc) => boolean,
    ): Placed {
        const { ground } = this;
        const { prefab, exits } = this.kit.get(name, turns);
        for (let ty = y; ty < y + prefab.sizeY; ty++) {
            for (let tx = x; tx < x + prefab.sizeX; tx++) {
                if (ground.footprint[ground.tile(tx, ty)]) {
                    throw new Error(`Christmas Eve: ${name} at ${x},${y} is on another building`);
                }
            }
        }
        ground.stamp(prefab, x, y, {
            floor: "footprint",
            feather: 4,
            flatten: true,
            keepUnderlays: true,
            skipLoc: (loc) => isDoor(this.context, loc) || (skip?.(loc) ?? false),
            locs: this.context.locs,
        });
        const rect = { x0: x, y0: y, x1: x + prefab.sizeX - 1, y1: y + prefab.sizeY - 1 };
        const doors = exits.map((exit) => ({
            x: Math.floor(x + exit.x + exit.outX * 0.5),
            y: Math.floor(y + exit.y + exit.outY * 0.5),
            facing: { x: exit.outX, y: exit.outY },
        }));
        // Three tiles out of each door kept clear
        for (const door of doors) {
            for (let step = 0; step < 4; step++) {
                for (let side = -1; side <= 1; side++) {
                    const tx = door.x + door.facing.x * step + (door.facing.y !== 0 ? side : 0);
                    const ty = door.y + door.facing.y * step + (door.facing.x !== 0 ? side : 0);
                    if (ground.inside(tx, ty)) {
                        this.doorways[ground.tile(tx, ty)] = 1;
                    }
                }
            }
        }
        // Santa's hall has the event's own decorations
        if (name !== "santas_hall") {
            this.garland(prefab, x, y);
        }
        const insideTiles = getInsideTiles(prefab);
        const inside = (tx: number, ty: number) =>
            inRect(rect, tx, ty) && insideTiles[tx - x + (ty - y) * prefab.sizeX] === 1;
        return { rect, doors, inside };
    }

    // Garlands along a building's south front, the face the camera sees: on the tile outside,
    // against its north edge
    garland(prefab: TileGrid, x: number, y: number): void {
        const inside = getInsideTiles(prefab);
        const walls = new Set<string>();
        for (const loc of prefab.locs) {
            if (loc.level === 0 && loc.type === LOC_WALL) {
                walls.add(`${loc.x},${loc.y},${loc.rotation}`);
            }
        }
        // A garland is heavy (2,520 triangles), so one every 4 tiles
        for (let px = 1; px < prefab.sizeX; px += 4) {
            for (let py = 0; py < prefab.sizeY; py++) {
                if (!inside[px + py * prefab.sizeX]) {
                    continue;
                }
                // The lowest tile indoors in this column: its south edge is the front
                const walled =
                    walls.has(`${px},${py},${WALL_SOUTH}`) ||
                    walls.has(`${px},${py - 1},${WALL_NORTH}`);
                if (walled && py > 0) {
                    this.ground.grid.locs.push({
                        id: GARLAND,
                        type: LOC_WALL_DECORATION,
                        rotation: WALL_NORTH,
                        level: 0,
                        x: x + px,
                        y: y + py - 1,
                    });
                }
                break;
            }
        }
    }

    // A cottage on a street: turned so its door faces the street, its front on that row
    house({ kind, facing, along, front }: HouseDef): Placed {
        const turns = this.turnFacing(kind, facing);
        const { prefab } = this.kit.get(kind, turns);
        const { sizeX, sizeY } = prefab;
        let x: number;
        let y: number;
        if (facing === "south" || facing === "north") {
            x = along - Math.floor(sizeX / 2);
            y = facing === "south" ? front : front - sizeY + 1;
        } else {
            y = along - Math.floor(sizeY / 2);
            x = facing === "west" ? front : front - sizeX + 1;
        }
        return this.stamp(kind, turns, x, y, (loc) => loc.id === YARD_FENCE);
    }

    // A row of snowy hedge from one tile to another, along a row or a column, with sloped ends
    // and gaps wherever it can't go (doorways, lamps). `road` is the side its path is on.
    hedge(x0: number, y0: number, x1: number, y1: number, road: Facing): void {
        const { placer, rng } = this;
        const across = y0 === y1;
        const length = across ? x1 - x0 : y1 - y0;
        const { ground } = this;
        // Which tiles of the row can take a hedge, worked out before any goes down
        const free: boolean[] = [];
        for (let step = 0; step <= length; step++) {
            const x = across ? x0 + step : x0;
            const y = across ? y0 : y0 + step;
            const i = ground.tile(x, y);
            free.push(
                inArena(x, y) &&
                    toEdge(x, y) >= EDGE_LANE &&
                    !this.doorways[i] &&
                    !ground.occupied[i] &&
                    !ground.footprint[i] &&
                    !this.streets[i] &&
                    !this.paths[i],
            );
        }
        // A run of two would be two end pieces, a notch: leave those out
        for (let step = 0; step <= length; ) {
            let end = step;
            while (end <= length && free[end]) {
                end++;
            }
            if (end - step < 3) {
                for (let i = step; i < end; i++) {
                    free[i] = false;
                }
            }
            step = end + 1;
        }
        for (let step = 0; step <= length; step++) {
            const x = across ? x0 + step : x0;
            const y = across ? y0 : y0 + step;
            if (!free[step]) {
                continue;
            }
            const before = step > 0 && free[step - 1];
            const after = step < length && free[step + 1];
            if (!before && !after) {
                continue;
            }
            // An end piece keeps its full sides to the hedge it ends and to the side away from
            // the road, and slopes down towards the road
            let id = pick(rng, HEDGES);
            let rotation = across ? (rng() < 0.5 ? 0 : 2) : rng() < 0.5 ? 1 : 3;
            if (!before || !after) {
                const rest = across ? (before ? "west" : "east") : before ? "south" : "north";
                const back = BEHIND[road];
                const [northSouth, eastWest] = across ? [back, rest] : [rest, back];
                id = HEDGE_END;
                rotation = HEDGE_END_TURNS[northSouth + eastWest];
            }
            placer.solid(id, x, y, { rotation, kind: "hedges" });
        }
    }
}

function paintGround(village: Village): void {
    const { ground } = village;
    const colour = createNoise(2413, 2);
    const roll = createNoise(2414, 2);
    const trample = createNoise(2415, 2);
    const { underlays } = ground.level0;
    for (let y = 0; y <= SIZE; y++) {
        for (let x = 0; x <= SIZE; x++) {
            ground.setHeight(x, y, GROUND_HEIGHT + roll(x / 24, y / 24) * GROUND_ROLL);
        }
    }
    for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
            const shade = colour(x / 28, y / 28);
            const band = Math.min(Math.floor(shade * SNOW.length * 1.5), SNOW.length - 1);
            // The camp's trodden snow, ragged at its edge
            const fromCamp = Math.hypot(x - CAMP.x, y - CAMP.y) + trample(x / 6, y / 6) * 8;
            underlays[ground.tile(x, y)] = fromCamp < 20 ? TRAMPLED : SNOW[band];
        }
    }
}

// The square and yard trodden all over, a path down the middle of each street, tracks out to
// the places, then the pond's ice: a tile holds one overlay
function paintFloors(village: Village): void {
    const { ground } = village;
    const cornersX = SIZE + 1;
    const path = new Float32Array(cornersX * (SIZE + 1)).fill(-9);
    const ice = new Float32Array(cornersX * (SIZE + 1)).fill(-9);
    const wander = createNoise(2416, 2);
    for (let y = 0; y <= SIZE; y++) {
        for (let x = 0; x <= SIZE; x++) {
            const at = x + y * cornersX;
            let value = Math.max(insideRect(SQUARE, x, y, 3), insideRect(YARD, x, y, 3));
            const wobble = (wander(x / 12, y / 12) - 0.5) * 2;
            for (const { rect, along } of STREETS) {
                const middle =
                    along === "x" ? (rect.y0 + rect.y1 + 1) / 2 : (rect.x0 + rect.x1 + 1) / 2;
                const off = Math.abs((along === "x" ? y : x) - middle - wobble * 0.8);
                const within =
                    along === "x"
                        ? x >= rect.x0 && x <= rect.x1 + 1
                        : y >= rect.y0 && y <= rect.y1 + 1;
                if (within) {
                    value = Math.max(value, 2.6 - off);
                }
            }
            const wide = 1.6 + wobble * 0.4;
            for (const track of TRACKS) {
                for (let i = 1; i < track.length; i++) {
                    const a = track[i - 1];
                    const b = track[i];
                    const d = segmentDistance(x, y, a.x + 0.5, a.y + 0.5, b.x + 0.5, b.y + 0.5);
                    value = Math.max(value, wide - d);
                }
            }
            path[at] = value;
            const dx = (x - POND.x) / POND.radiusX;
            const dy = (y - POND.y) / POND.radiusY;
            ice[at] = (1 - Math.hypot(dx, dy)) * Math.min(POND.radiusX, POND.radiusY);
        }
    }
    village.paths.set(ground.paintField(path, PATH, false));
    ground.paintField(ice, ICE, false);
}

// The great tree among its presents with benches round it, lamps, and the market in the
// square's corners: stalls facing in, tables under parasols with stools, festive tables
function placeSquare(village: Village): void {
    const { placer, rng } = village;
    const allow = ["street", "path"];
    const put = (id: number, x: number, y: number, rotation = 0, kind?: string) =>
        placer.solid(id, x, y, { allow, rotation, kind });
    put(GREAT_TREE, TREE.x, TREE.y, 0, "great tree");
    for (const [dx, dy] of [
        [-1, -1],
        [-1, 0],
        [-1, 2],
        [2, -1],
        [2, 1],
        [2, 2],
        [0, 2],
        [1, -1],
        [-2, 1],
        [3, 0],
    ]) {
        put(pick(rng, PRESENTS), TREE.x + dx, TREE.y + dy, village.turn(), "presents");
    }
    // Benches looking at the tree from three sides, the start's side left open
    for (const [x, y, rotation] of [
        [TREE.x - 4, TREE.y, 3],
        [TREE.x - 4, TREE.y + 1, 3],
        [TREE.x + 5, TREE.y, 1],
        [TREE.x + 5, TREE.y + 1, 1],
        [TREE.x, TREE.y + 5, 0],
        [TREE.x + 1, TREE.y + 5, 0],
    ]) {
        put(BENCH, x, y, rotation, "benches");
    }
    // Lamps at the corners round it, hanging in towards it
    for (const [x, y, facing] of [
        [TREE.x - 4, TREE.y - 3, "east"],
        [TREE.x + 5, TREE.y - 3, "west"],
        [TREE.x - 4, TREE.y + 4, "east"],
        [TREE.x + 5, TREE.y + 4, "west"],
    ] as const) {
        put(LAMP, x, y, LANTERN_TURNS[facing], "lamps");
    }
    // The north corners: stalls along the north edge facing the camera, and one on the side
    // facing in, with a table under a parasol in front
    const { x0, y0, x1, y1 } = SQUARE;
    let stall = 0;
    const nextStall = () => STALLS[stall++ % STALLS.length];
    put(TOY_STALL, x0 + 2, y1 - 1, 0, "stalls");
    put(nextStall(), x0 + 5, y1 - 1, 0, "stalls");
    put(nextStall(), x1 - 3, y1 - 1, 0, "stalls");
    put(nextStall(), x1 - 6, y1 - 1, 0, "stalls");
    put(nextStall(), x0, y1 - 4, 3, "stalls");
    put(nextStall(), x1 - 1, y1 - 4, 1, "stalls");
    for (const x of [x0 + 3, x1 - 4]) {
        put(PARASOL_TABLE, x, y1 - 5, 0, "parasol tables");
        put(STOOL, x - 1, y1 - 5, 1, "stools");
        put(STOOL, x + 2, y1 - 4, 3, "stools");
        put(STOOL, x, y1 - 6, 0, "stools");
    }
    // The south corners: festive tables of food, more parasols, a snowman each
    for (const [x, side] of [
        [x0 + 2, 1],
        [x1 - 3, -1],
    ]) {
        put(FESTIVE_TABLE, x, y0 + 1, 0, "festive tables");
        put(STOOL, x, y0, 2, "stools");
        put(STOOL, x + 1, y0, 2, "stools");
        put(PARASOL_TABLE, x + side * 3, y0 + 3, 0, "parasol tables");
        put(STOOL, x + side * 3 - 1, y0 + 3, 1, "stools");
        put(STOOL, x + side * 3 + 2, y0 + 4, 3, "stools");
        put(SNOWMAN, x - side, y0 + 6, 0, "snowmen");
    }
    // Small lit trees at the streets' mouths, either side
    for (const [x, y] of [
        [NORTH_STREET.x0 - 1, y1],
        [NORTH_STREET.x1 + 1, y1],
        [SOUTH_STREET.x0 - 1, y0],
        [SOUTH_STREET.x1 + 1, y0],
        [x0, WEST_STREET.y0 - 1],
        [x0, WEST_STREET.y1 + 1],
        [x1, EAST_STREET.y0 - 1],
        [x1, EAST_STREET.y1 + 1],
    ]) {
        put(SMALL_TREE, x, y, 0, "street trees");
    }
}

// Lamps at the streets' edges, then hedges along them, broken by the lamps and every doorway
function placeStreetEdges(village: Village): void {
    const { placer } = village;
    const every = 8;
    for (const { rect, along } of STREETS) {
        // Each side, and the way to the street from it
        const sides: { x: number; y: number; road: Facing }[] =
            along === "x"
                ? [
                      { x: 0, y: rect.y0 - 1, road: "north" },
                      { x: 0, y: rect.y1 + 1, road: "south" },
                  ]
                : [
                      { x: rect.x0 - 1, y: 0, road: "east" },
                      { x: rect.x1 + 1, y: 0, road: "west" },
                  ];
        const from = along === "x" ? rect.x0 : rect.y0;
        const to = along === "x" ? rect.x1 : rect.y1;
        for (const side of sides) {
            for (let at = from + 2; at <= to - 2; at += every) {
                const x = along === "x" ? at : side.x;
                const y = along === "x" ? side.y : at;
                if (!inRect(SQUARE, x, y, 2) && !inRect(YARD, x, y, 1)) {
                    placer.solid(LAMP, x, y, { rotation: LANTERN_TURNS[side.road], kind: "lamps" });
                }
            }
        }
    }
    for (const { rect, along } of STREETS) {
        if (along === "x") {
            village.hedge(rect.x0 + 1, rect.y0 - 1, rect.x1 - 1, rect.y0 - 1, "north");
            village.hedge(rect.x0 + 1, rect.y1 + 1, rect.x1 - 1, rect.y1 + 1, "south");
        } else {
            village.hedge(rect.x0 - 1, rect.y0 + 1, rect.x0 - 1, rect.y1 - 1, "east");
            village.hedge(rect.x1 + 1, rect.y0 + 1, rect.x1 + 1, rect.y1 - 1, "west");
        }
    }
    // The yard's south edge, either side of the north street
    village.hedge(YARD.x0 + 2, YARD.y0 - 1, NORTH_STREET.x0 - 2, YARD.y0 - 1, "north");
    village.hedge(NORTH_STREET.x1 + 2, YARD.y0 - 1, YARD.x1 - 2, YARD.y0 - 1, "north");
}

// The red carpet: its edges, corners and ends as the Christmas event lays them
function placeCarpet(village: Village): void {
    const { locs } = village.ground.grid;
    const { x0, y0, x1, y1 } = RED_CARPET;
    const lay = (id: number, x: number, y: number, rotation: number) =>
        locs.push({ id, type: LOC_FLOOR_DECORATION, rotation, level: 0, x, y });
    for (let y = y0; y <= y1; y++) {
        const end = y === y0 || y === y1;
        lay(end ? CARPET.end : CARPET.middle, x0 + 1, y, y === y0 ? 2 : y === y1 ? 0 : 2);
        if (y === y0) {
            lay(CARPET.cornerOther, x0, y, 3);
            lay(CARPET.corner, x1, y, 2);
        } else if (y === y1) {
            lay(CARPET.corner, x0, y, 0);
            lay(CARPET.cornerOther, x1, y, 1);
        } else {
            lay(CARPET.edge, x0, y, 3);
            lay(CARPET.edge, x1, y, 1);
        }
    }
}

// Santa's hall with Santa at its door on his carpet, the toy workshop east of it and the post
// office west, and what's being got ready in the yard in front of them
function placeSantasYard(village: Village): void {
    const { placer, rng } = village;
    // The hall as the event has it, but for the heavy garlands a phone can't afford: those on
    // its walls but the north (2,520 triangles each), the north one facing the camera, and the
    // ones that hang down its length (766 each), which from above lie on the floor
    village.stamp(
        "santas_hall",
        0,
        HALL.x,
        HALL.y,
        (loc) => (loc.id === GARLAND && loc.rotation !== WALL_NORTH) || loc.id === HANGING_GARLAND,
    );
    // The workshop, emptied of Rellekka's furniture and fitted out for toys
    const workshop = village.stamp(
        "workshop",
        village.turnFacing("workshop", "south"),
        WORKSHOP.x,
        WORKSHOP.y,
        (loc) => loc.type >= 4 && loc.type !== 9 && loc.type !== LOC_FLOOR_DECORATION,
    );
    const post = village.stamp(
        "post_office",
        village.turnFacing("post_office", "south"),
        POST_OFFICE.x,
        POST_OFFICE.y,
    );
    for (let ty = SANTA.y; ty < SANTA.y + SANTA.size; ty++) {
        for (let tx = SANTA.x; tx < SANTA.x + SANTA.size; tx++) {
            village.hold(tx, ty);
        }
    }
    village.hold(SCRIBE.x, SCRIBE.y);
    for (const toy of TOYS) {
        village.ground.occupied[village.ground.tile(toy.x, toy.y)] = 1;
    }
    placeCarpet(village);
    const allow = ["street", "path"];
    const put = (id: number, x: number, y: number, rotation = 0, kind?: string) =>
        placer.solid(id, x, y, { allow, rotation, kind });
    // Lit trees and lamps along the carpet
    for (const y of [RED_CARPET.y0, RED_CARPET.y0 + 4]) {
        put(SMALL_TREE, RED_CARPET.x0 - 2, y, 0, "carpet trees");
        put(SMALL_TREE, RED_CARPET.x1 + 2, y, 0, "carpet trees");
    }
    put(LAMP, RED_CARPET.x0 - 2, RED_CARPET.y0 + 8, LANTERN_TURNS.east, "lamps");
    put(LAMP, RED_CARPET.x1 + 2, RED_CARPET.y0 + 8, LANTERN_TURNS.west, "lamps");
    // Inside the workshop: benches along its walls, toy boxes and presents among them
    furnish(village, workshop, [...WORKBENCHES, ...WORKBENCHES, ...TOY_BOXES], 0.8);
    // A heap of presents round a tile, as many as fit
    const heap = (x: number, y: number, count: number, kind: string) => {
        let placed = 0;
        for (const [dx, dy] of HEAP) {
            if (placed < count && put(pick(rng, PRESENTS), x + dx, y + dy, village.turn(), kind)) {
                placed++;
            }
        }
    };
    // In front of the workshop: the toy stall, the sleds being loaded with presents, more
    // waiting in piles, toy boxes, and the elves' table
    put(TOY_STALL, 166, 195, 0, "stalls");
    put(pick(rng, TOY_BOXES), 169, 196, 0, "toy boxes");
    put(pick(rng, TOY_BOXES), 169, 194, 0, "toy boxes");
    put(SLED, 176, 190, 0, "sleds");
    heap(176, 191, 6, "sled presents");
    put(SLED, 172, 187, 1, "sleds");
    heap(173, 187, 4, "sled presents");
    heap(181, 190, 7, "present heaps");
    heap(168, 190, 4, "present heaps");
    put(pick(rng, TOY_BOXES), 180, 194, 1, "toy boxes");
    put(FESTIVE_TABLE, 183, 192, 0, "festive tables");
    put(STOOL, 182, 192, 0, "stools");
    put(STOOL, 185, 192, 0, "stools");
    put(STOOL, 184, 191, 0, "stools");
    put(SNOWMAN, 183, 187, 0, "snowmen");
    put(LAMP, 170, 192, LANTERN_TURNS.west, "lamps");
    // In front of the post office: parcels and crates at its wall, a sled of them, and the
    // scribe at a table sorting the letters
    put(CRATE, 145, 196, 0, "crates");
    put(CRATE, 146, 196, 0, "crates");
    put(CRATE, 145, 195, 0, "crates");
    heap(148, 196, 4, "parcels");
    put(FESTIVE_TABLE, SCRIBE.x - 1, SCRIBE.y - 1, 0, "festive tables");
    put(STOOL, SCRIBE.x + 1, SCRIBE.y - 1, 0, "stools");
    put(SLED, 142, 190, 0, "sleds");
    heap(142, 191, 5, "parcels");
    put(SNOWMAN, 138, 187, 0, "snowmen");
    put(LAMP, 150, 190, LANTERN_TURNS.east, "lamps");
}

// Fills a room: these along its north wall, facing into the room, and up its side walls, but
// never against its south wall, which hides what's behind it from the camera; then toys and
// presents on the floor between them
function furnish(village: Village, room: Placed, ids: number[], share: number): void {
    const { rng, ground } = village;
    const { inside } = room;
    const { x0, y0, x1, y1 } = room.rect;
    for (let y = y1; y >= y0; y--) {
        for (let x = x0; x <= x1; x++) {
            if (!inside(x, y) || rng() > share) {
                continue;
            }
            const northWall =
                !inside(x, y + 1) && !inside(x + 1, y + 1) && inside(x + 1, y) && inside(x, y - 1);
            if (northWall && village.fit(pick(rng, ids), x, y, 2, 1, 0)) {
                x += 2;
                continue;
            }
            const westWall = !inside(x - 1, y) && !inside(x - 1, y + 1);
            const eastWall = !inside(x + 1, y) && !inside(x + 1, y + 1);
            if ((westWall || eastWall) && inside(x, y + 1) && inside(x, y - 1)) {
                village.fit(pick(rng, ids), x, y, 2, 1, westWall ? 3 : 1);
            }
        }
    }
    for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
            const i = ground.tile(x, y);
            if (!inside(x, y) || ground.occupied[i] || village.doorways[i]) {
                continue;
            }
            const roll = rng();
            if (roll < 0.14) {
                ground.grid.locs.push({
                    id: pick(rng, FLOOR_TOYS),
                    type: LOC_FLOOR_DECORATION,
                    rotation: village.turn(),
                    level: 0,
                    x,
                    y,
                });
            } else if (roll < 0.22) {
                village.fit(pick(rng, PRESENTS), x, y, 1, 1, village.turn());
            }
        }
    }
}

// The cottages, each with a lamp by its front door and a snowman or a lit tree behind it
function placeHouses(village: Village): void {
    const { placer, rng } = village;
    for (const def of HOUSES) {
        const { rect, doors } = village.house(def);
        // A lamp one side of the front door, a lit tree the other side of a door at half of
        // them (each is 1,140 triangles), and presents on the step
        for (const door of doors) {
            const sideX = door.facing.y !== 0 ? 2 : 0;
            const sideY = door.facing.x !== 0 ? 2 : 0;
            // Hanging out over the step, towards the street; a back door has no street to light
            if (facingTo({ x: 0, y: 0 }, door.facing) === def.facing) {
                placer.solid(LAMP, door.x + sideX, door.y + sideY, {
                    rotation: LANTERN_TURNS[def.facing],
                    kind: "door lamps",
                });
            }
            if (rng() < 0.5) {
                placer.solid(SMALL_TREE, door.x - sideX, door.y - sideY, { kind: "door trees" });
            }
            if (rng() < 0.6) {
                const stepX = door.x + door.facing.x + sideX / 2;
                const stepY = door.y + door.facing.y + sideY / 2;
                placer.solid(pick(rng, PRESENTS), stepX, stepY, {
                    rotation: village.turn(),
                    allow: ["doorway"],
                    kind: "doorstep presents",
                });
            }
        }
        const back = FACINGS[def.facing];
        const middleX = Math.floor((rect.x0 + rect.x1) / 2);
        const middleY = Math.floor((rect.y0 + rect.y1) / 2);
        const behindX = back.x === 0 ? middleX : back.x > 0 ? rect.x0 - 2 : rect.x1 + 2;
        const behindY = back.y === 0 ? middleY : back.y > 0 ? rect.y0 - 2 : rect.y1 + 2;
        const roll = rng();
        if (roll < 0.35) {
            placer.solid(SNOWMAN, behindX, behindY, { rotation: 0, kind: "garden snowmen" });
        } else if (roll < 0.7) {
            placer.solid(SMALL_TREE, behindX, behindY, { kind: "garden trees" });
        } else {
            placer.solid(SNOWY_BUSH, behindX, behindY, { kind: "garden bushes" });
            placer.solid(SNOWY_BUSH, behindX + Math.abs(back.y), behindY + Math.abs(back.x), {
                kind: "garden bushes",
            });
        }
    }
}

// Firs and bushes between and behind the cottages, keeping off the streets and doors
function placeVillageTrees(village: Village): void {
    const { placer, rng, ground } = village;
    const near = (x: number, y: number, reach: number) => {
        for (let ty = y - reach; ty <= y + reach; ty++) {
            for (let tx = x - reach; tx <= x + reach; tx++) {
                const i = ground.tile(tx, ty);
                if (village.streets[i] || ground.footprint[i] || village.doorways[i]) {
                    return true;
                }
            }
        }
        return false;
    };
    for (let y = 104; y <= 222; y++) {
        for (let x = 102; x <= 218; x++) {
            const roll = rng();
            if (roll < 0.03 && !near(x, y, 2)) {
                placer.solid(rng() < 0.25 ? BIG_FIR : FIR, x, y, {
                    rotation: village.turn(),
                    kind: "village firs",
                });
            } else if (roll < 0.04 && !near(x, y, 1)) {
                placer.solid(SNOWY_BUSH, x, y, { kind: "village bushes" });
            }
        }
    }
}

// A field of candy canes: a cane every few tiles along each row, a track round it and a fence
// round that, with a gate in the middle of each side
function placeField(village: Village, { x0, y0, x1, y1 }: Rect): void {
    const { ground, placer, rng } = village;
    const { overlays, shapes, rotations } = ground.level0;
    const track = 2;
    for (let y = y0 - track; y <= y1 + track; y++) {
        for (let x = x0 - track; x <= x1 + track; x++) {
            if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
                continue;
            }
            const i = ground.tile(x, y);
            overlays[i] = PATH;
            shapes[i] = 0;
            rotations[i] = 0;
            ground.reserved[i] = 1;
            village.paths[i] = 1;
        }
    }
    for (let y = y0; y <= y1; y += 3) {
        for (let x = x0 + 1; x <= x1; x += 3) {
            placer.solid(pick(rng, CANES), x, y, { rotation: village.turn(), kind: "canes" });
        }
        if (rng() < 0.6) {
            const x = x0 + Math.floor(rng() * (x1 - x0));
            placer.dress(pick(rng, GINGERBREAD), x, y + 1, { type: LOC_NORMAL });
        }
    }
    const left = x0 - track - 1;
    const right = x1 + track + 1;
    const bottom = y0 - track - 1;
    const top = y1 + track + 1;
    const midX = (left + right) >> 1;
    const midY = (bottom + top) >> 1;
    const gate = 2;
    // The fence's pieces are two tiles long: across the field turned a quarter, up it as they are
    for (let x = left; x + 1 <= right; x += 2) {
        if (Math.abs(x + 1 - midX) > gate) {
            for (const y of [bottom, top]) {
                placer.solid(pick(rng, CANE_FENCE), x, y, { rotation: 1, kind: "cane fence" });
            }
        }
    }
    for (let y = bottom + 1; y + 1 <= top - 1; y += 2) {
        if (Math.abs(y + 1 - midY) > gate) {
            for (const x of [left, right]) {
                placer.solid(pick(rng, CANE_FENCE), x, y, { kind: "cane fence" });
            }
        }
    }
}

function placeCandyFarm(village: Village): void {
    const { placer, rng } = village;
    FIELDS.forEach((field) => placeField(village, field));
    placer.scatter(
        "cane crates",
        6,
        () => [200 + Math.floor(rng() * 40), 199 + Math.floor(rng() * 7)],
        (x, y) => placer.solid(CANE_CRATE, x, y, { rotation: village.turn(), gap: 1 }),
    );
    placer.solid(HOPPERS[0], 209, 200, { gap: 1, kind: "hoppers" });
    placer.solid(HOPPERS[1], 232, 201, { gap: 1, kind: "hoppers" });
}

// Young firs in rows inside a fence, the way through them on the east street's line
function placeTreeFarm(village: Village): void {
    const { ground, placer } = village;
    const { x0, y0, x1, y1 } = TREE_FARM;
    const gateY0 = 153;
    const gateY1 = 157;
    const fence = (x: number, y: number, rotation: number) => {
        ground.grid.locs.push({ id: FENCE, type: LOC_WALL, rotation, level: 0, x, y });
    };
    for (let x = x0; x <= x1; x++) {
        fence(x, y0, WALL_SOUTH);
        fence(x, y1, WALL_NORTH);
    }
    for (let y = y0; y <= y1; y++) {
        if (y < gateY0 || y > gateY1) {
            fence(x0, y, WALL_WEST);
        }
        fence(x1, y, WALL_EAST);
    }
    for (let y = y0 + 2; y + 1 <= y1 - 2; y += 4) {
        if (y + 1 >= gateY0 - 1 && y <= gateY1 + 1) {
            continue;
        }
        for (let x = x0 + 3; x + 1 <= x1 - 2; x += 4) {
            placer.solid(FIR, x, y, { rotation: village.turn(), kind: "farm firs" });
        }
    }
    placer.solid(SLED, x0 + 3, gateY1 + 2, { rotation: 1, kind: "sled" });
    // Either side of the gate, hanging over the way in
    placer.solid(LAMP, x0 + 1, gateY0 - 1, { rotation: LANTERN_TURNS.north, kind: "lamps" });
    placer.solid(LAMP, x0 + 1, gateY1 + 1, { rotation: LANTERN_TURNS.south, kind: "lamps" });
}

// The pond's ice with penguins on it, benches looking out from its north bank, lamps round it
function placePond(village: Village): void {
    const { placer, ground } = village;
    for (const { x, y } of PENGUINS) {
        ground.occupied[ground.tile(x, y)] = 1;
    }
    const bankY = POND.y + POND.radiusY + 2;
    for (let x = POND.x - 9; x <= POND.x + 9; x += 6) {
        placer.solid(BENCH, x, bankY, { rotation: 0, kind: "pond benches" });
        placer.solid(BENCH, x + 1, bankY, { rotation: 0, kind: "pond benches" });
    }
    for (const [dx, dy] of [
        [-14, 3],
        [14, 3],
        [-9, -9],
        [9, -9],
        [0, -11],
        [-14, -3],
    ]) {
        // Hanging out over the ice
        const facing = facingTo({ x: dx, y: dy }, { x: 0, y: 0 });
        placer.solid(LAMP, POND.x + dx, POND.y + dy, {
            rotation: LANTERN_TURNS[facing],
            kind: "pond lamps",
        });
    }
    placer.solid(SNOWMAN, POND.x + 13, POND.y + 7, { rotation: 0, kind: "snowmen" });
    placer.solid(SNOWMAN, POND.x - 13, POND.y - 6, { rotation: 0, kind: "snowmen" });
    placer.solid(SLED, POND.x + 5, bankY, { rotation: 0, kind: "sled" });
}

// Two walls of snow facing each other across a field, snowballs piled behind each, and
// snowmen keeping watch
function placeFort(village: Village): void {
    const { placer, rng } = village;
    const { x, y } = FORT;
    for (const [wallY, behind] of [
        [y - 6, -3],
        [y + 6, 1],
    ]) {
        for (let wx = x - 9; wx <= x + 9; wx++) {
            if (Math.abs(wx - x) === 4 || Math.abs(wx - x) === 5) {
                continue;
            }
            placer.solid(pick(rng, SNOW_HEAPS), wx, wallY, {
                rotation: village.turn(),
                kind: "fort walls",
            });
        }
        placer.solid(SNOWBALLS, x - 7, wallY + behind, { kind: "snowballs" });
        placer.solid(SNOWBALLS, x + 2, wallY + behind, { kind: "snowballs" });
        placer.solid(SNOWMAN, x - 11, wallY, { rotation: 0, kind: "snowmen" });
        placer.solid(SNOWMAN, x + 11, wallY, { rotation: 0, kind: "snowmen" });
    }
}

// The hamlet's green: a lit tree in the middle, presents and a snowman
function placeHamlet(village: Village): void {
    const { placer, rng } = village;
    placer.solid(GREAT_TREE, HAMLET.x - 1, HAMLET.y - 1, { kind: "hamlet tree" });
    placer.scatter(
        "hamlet presents",
        4,
        () => [HAMLET.x - 3 + Math.floor(rng() * 6), HAMLET.y - 3 + Math.floor(rng() * 6)],
        (x, y) => placer.solid(pick(rng, PRESENTS), x, y, { rotation: village.turn() }),
    );
    placer.solid(SNOWMAN, HAMLET.x + 5, HAMLET.y - 5, { rotation: 0, kind: "snowmen" });
    placer.solid(LAMP, HAMLET.x - 5, HAMLET.y - 4, { rotation: LANTERN_TURNS.east, kind: "lamps" });
    placer.solid(LAMP, HAMLET.x + 5, HAMLET.y + 3, { rotation: LANTERN_TURNS.west, kind: "lamps" });
    for (const [dx, dy] of [
        [-4, 2],
        [4, -2],
    ]) {
        placer.solid(BENCH, HAMLET.x + dx, HAMLET.y + dy, {
            rotation: dx < 0 ? 3 : 1,
            kind: "benches",
        });
    }
}

// The portal he came through, his fire and igloos, coal and broken canes trodden into the snow
function placeCamp(village: Village): void {
    const { placer, rng } = village;
    const { x, y } = CAMP;
    placer.solid(PORTAL, x - 2, y + 8, { gap: 1, kind: "portal" });
    placer.solid(CAMPFIRE, x - 1, y - 2, { gap: 2, kind: "campfire" });
    placer.solid(IGLOO, x - 14, y - 6, { gap: 2 });
    placer.solid(IGLOO, x + 12, y + 4, { rotation: 3, gap: 2 });
    placer.solid(IGLOO, x + 6, y - 13, { rotation: 0, gap: 2 });
    placer.scatter(
        "coal",
        14,
        () => [x - 16 + Math.floor(rng() * 32), y - 16 + Math.floor(rng() * 32)],
        (tx, ty) => placer.solid(pick(rng, COAL), tx, ty, { rotation: village.turn(), gap: 1 }),
    );
    placer.scatter(
        "broken canes",
        14,
        () => [x - 18 + Math.floor(rng() * 36), y - 18 + Math.floor(rng() * 36)],
        (tx, ty) => placer.solid(BROKEN_CANES, tx, ty, { rotation: village.turn(), gap: 1 }),
    );
    placer.scatter(
        "stolen presents",
        8,
        () => [x - 5 + Math.floor(rng() * 10), y - 6 + Math.floor(rng() * 10)],
        (tx, ty) => placer.solid(pick(rng, PRESENTS), tx, ty, { rotation: village.turn() }),
    );
}

// The places out in the country, kept clear of the woods
function isPlace(x: number, y: number): boolean {
    const near = (t: Tile, r: number) => Math.hypot(x - t.x, y - t.y) < r;
    return (
        FIELDS.some((field) => inRect(field, x, y, 6)) ||
        inRect(TREE_FARM, x, y, 3) ||
        onPond(x, y, 6) ||
        near(CAMP, 24) ||
        near(FORT, 16) ||
        near(HAMLET, 16)
    );
}

// The woods: snowy firs in clumps wherever nothing else is, thicker towards the edge, with
// bushes and snowball piles under them and clearings between
function placeWoods(village: Village): void {
    const { placer, rng } = village;
    const clump = createNoise(2418, 2);
    for (let y = ARENA_MIN; y <= ARENA_MAX; y++) {
        for (let x = ARENA_MIN; x <= ARENA_MAX; x++) {
            if (inRect({ x0: 102, y0: 104, x1: 218, y1: 222 }, x, y) || isPlace(x, y)) {
                continue;
            }
            const edge = toEdge(x, y);
            const thick = clump(x / 14, y / 14) + (edge < 20 ? 0.2 : 0);
            const roll = rng();
            if (thick > 0.55 && roll < 0.12) {
                placer.solid(rng() < 0.3 ? BIG_FIR : FIR, x, y, {
                    rotation: village.turn(),
                    kind: "firs",
                });
            } else if (thick > 0.4 && roll < 0.02) {
                placer.solid(SNOWY_BUSH, x, y, { kind: "bushes" });
            } else if (roll < 0.002) {
                placer.solid(SNOWBALLS, x, y, { kind: "snowballs" });
            } else if (roll < 0.0028) {
                placer.solid(SNOWMAN, x, y, { rotation: 0, kind: "snowmen" });
            }
        }
    }
}

// The arena's fence, and a snowy wood past it that goes on until the dark takes it
function placeBoundary(village: Village): void {
    const { ground, rng } = village;
    const fence = (x: number, y: number, rotation: number) => {
        ground.grid.locs.push({ id: FENCE, type: LOC_WALL, rotation, level: 0, x, y });
    };
    for (let along = ARENA_MIN; along <= ARENA_MAX; along++) {
        fence(along, ARENA_MIN, WALL_SOUTH);
        fence(along, ARENA_MAX, WALL_NORTH);
        fence(ARENA_MIN, along, WALL_WEST);
        fence(ARENA_MAX, along, WALL_EAST);
    }
    for (let y = 2; y < SIZE - 4; y++) {
        for (let x = 2; x < SIZE - 4; x++) {
            if (inArena(x, y) || rng() > 0.08) {
                continue;
            }
            const out = -toEdge(x, y);
            const roll = rng();
            const id = roll < 0.3 ? pick(rng, TREES) : roll < 0.75 ? BIG_FIR : FIR;
            const size = id === FIR ? 2 : 3;
            const clear =
                !inArena(x + size - 1, y) &&
                !inArena(x, y + size - 1) &&
                !inArena(x + size - 1, y + size - 1);
            // Thinner far out, where the camera only glimpses it
            if (clear && (out < 20 || rng() < 0.4) && ground.isClear(x, y, size, size)) {
                ground.place(
                    { id, type: LOC_NORMAL, rotation: Math.floor(rng() * 4), level: 0, x, y },
                    size,
                    size,
                );
            }
        }
    }
}

// Snowy tufts and lumps over the snow, footprints on the paths, as the Christmas event's
// ground has; nothing on the ice
function dressSnow(village: Village): void {
    const { ground, rng } = village;
    const { locs } = ground.grid;
    const taken = new Uint8Array(SIZE * SIZE);
    for (const { level, type, x, y } of locs) {
        if (level === 0 && (type === LOC_FLOOR_DECORATION || type === LOC_NORMAL)) {
            taken[x + y * SIZE] = 1;
        }
    }
    const { overlays, flags } = ground.level0;
    for (let y = ARENA_MIN; y <= ARENA_MAX; y++) {
        for (let x = ARENA_MIN; x <= ARENA_MAX; x++) {
            const i = ground.tile(x, y);
            if (taken[i] || ground.footprint[i] || flags[i] & TILE_BLOCKED || overlays[i] === ICE) {
                continue;
            }
            const roll = rng();
            let ids: number[] | undefined;
            if (overlays[i] === PATH) {
                ids = roll < 0.16 ? FOOTPRINTS : roll < 0.2 ? SNOW_LUMPS : undefined;
            } else {
                // Tufts are 70 to 130 triangles, lumps 18 to 38: mostly lumps, for a phone
                ids =
                    roll < 0.12
                        ? SNOW_TUFTS
                        : roll < 0.32
                          ? SNOW_LUMPS
                          : roll < 0.35
                            ? SNOW_STONES
                            : undefined;
            }
            if (ids) {
                locs.push({
                    id: pick(rng, ids),
                    type: LOC_FLOOR_DECORATION,
                    rotation: village.turn(),
                    level: 0,
                    x,
                    y,
                });
            }
        }
    }
}

// Blocks what's outside, checks every place can be reached, and dresses the ground last of all
function finish(village: Village): void {
    const { context, ground } = village;
    const level = ground.grid.levels[0];
    for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
            if (!inArena(x, y)) {
                level.flags[x + y * SIZE] |= TILE_BLOCKED;
            }
        }
    }
    const rect = { x0: ARENA_MIN, y0: ARENA_MIN, x1: ARENA_MAX, y1: ARENA_MAX };
    const sealed = sealFrom(
        ground.grid,
        context.locs,
        [{ name: "the village", rect, from: START, maxSealed: MAX_SEALED }],
        { label: "Christmas Eve" },
    );
    assertReachable(sealed, POINTS, "Christmas Eve");
    dressSnow(village);
    // Footprints on the paths, lumps of snow off them
    const { overlays } = ground.level0;
    dressGround(ground, {
        seed: 2417,
        density: 1,
        biomeDecor: (x, y) => (overlays[ground.tile(x, y)] === PATH ? FOOTPRINTS : SNOW_LUMPS),
    });
    // The ice is swept clean
    const { locs } = ground.grid;
    let kept = 0;
    for (const loc of locs) {
        const onIce =
            loc.type === LOC_FLOOR_DECORATION && overlays[ground.tile(loc.x, loc.y)] === ICE;
        if (!onIce) {
            locs[kept++] = loc;
        }
    }
    locs.length = kept;
}

function buildDetail(context: BuildContext): GeneratedMap {
    const village = new Village(context);
    paintGround(village);
    paintFloors(village);
    placeSantasYard(village);
    placeHouses(village);
    placeSquare(village);
    placeStreetEdges(village);
    placeVillageTrees(village);
    placeCandyFarm(village);
    placeTreeFarm(village);
    placePond(village);
    placeFort(village);
    placeHamlet(village);
    placeCamp(village);
    placeWoods(village);
    placeBoundary(village);
    finish(village);
    const { ground } = village;
    return {
        grid: ground.grid,
        footprint: ground.footprint,
        roadTiles: new Uint8Array(SIZE * SIZE),
        lines: [],
        buildings: [],
        landmarks: [],
        passes: [],
        walkSlope: 12,
        caves: [],
        falls: [],
        waterfalls: [],
    };
}

export const CHRISTMAS_EVE: MapRecipe = {
    id: "christmas",
    mapX: MAP_X,
    mapY: MAP_Y,
    squaresX: SQUARES,
    squaresY: SQUARES,
    margin: MARGIN,
    spawn: START,
    build: (context) => buildDetail(context).grid,
    detail: buildDetail,
    points: POINTS,
};
