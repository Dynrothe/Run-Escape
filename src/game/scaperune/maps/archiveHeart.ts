import type { FloorPieceDef, FloorUnitDef } from "../../content/types";
import { Ground } from "../Ground";
import { SealRegion, assertReachable, sealFrom } from "../collision";
import { MAP_SQUARE_SIZE, TILE_BLOCKED } from "../format";
import type { GeneratedMap } from "../generator";
import { LOC_FLOOR_DECORATION, LOC_NORMAL } from "../mapBuild";
import { BuildContext, MapPoint, MapRecipe } from "../recipe";
import {
    ARCHIVE_KIT_QUADRANTS,
    ARCHIVE_KIT_STRAIGHTS,
    ARCHIVE_STRAIGHT_BANDS,
    ArchiveKitLoc,
} from "./archiveSlices";
import {
    ARCHIVE_RIFT,
    ARCHIVE_ROOM,
    ARCHIVE_ROOM_UNITS,
    ARCHIVE_WALL_LOCS,
    archivePlacesCharAt,
    archiveRoomLocs,
    archiveRoomPieces,
} from "./ocellusArchive";
import { digFloorPit } from "./wardensFloor";

// The Archive's Heart: where Ocellus fights to take Guthix's place (content/ocellus.ts,
// docs/design/ocellus.md, 5). Our own arena, built from the Fractured Archive's real floor, its
// pieces moved apart (archiveSlices.ts has them as the real room, map square 64,88, lays them):
// - The Heart, a 5 by 5 dais in the middle (the real room's centre piece), up stairs on all four
//   sides, on a plateau of our own tiles round it (the phase 4 disc is in it).
// - Four quadrants, each the real room's two slices (9 by 12), breaking as their three collapse
//   pieces, moved out along their diagonal (PUSH) so the plateau's clear of them.
// - The seams north, south, east and west: the real straights (3 by 11), moved out to start past
//   the plateau, and our tiles from them in to the Heart's stairs. Stepping stones cross each
//   straight twice. Between a straight and the quadrants either side, a strip of our tiles (its
//   apron), the quadrant's.
// - Four islands, 7 by 7, four tiles of void off its diagonals, each with its shelves, a brazier
//   and a gate, its twin on the quadrant's rim across the gap.
// - The bridge in from the south, where the player starts, up to the south straight's end.
// - The rest is the void: black, nothing drawn.
//
// Everything walked on is a floor the game draws and moves (MapDef.floor, FloorDef; the fight's
// floor is in content/archiveHeart.ts), as the Wardens' is: a bridge of the hidden floor on level 1
// over a pit, and what the fight takes away falls into it. The floor's tiles are this file's
// ARCHIVE_HEART.ascii, one character a tile, so the content can name its parts as groups; the
// slices and straights are big pieces over their tiles (FloorDef.pieces, ARCHIVE_HEART.pieces).
// Scenery stands on level 1 too, on the bridge, as the Wardens' last platform does.
//
// Arena tiles below are the arena square's own, 0 to 63 from its south-west corner, which is what
// ARCHIVE_HEART exports. The grid has a square of void round it.

// Three places far apart in one map (docs/design/ocellus.md, 16): the Vault (this file's arena, the
// Heart's) in the first square, the Rift's path in the two north of it, and the Archive
// (ocellusArchive.ts) in the next, with a square of void round them all
const MAP_X = 90;
const MAP_Y = 80;
const SQUARES_X = 3;
const SQUARES_Y = 6;
const MARGIN = 1;
const SIZE_X = SQUARES_X * MAP_SQUARE_SIZE;
const SIZE_Y = SQUARES_Y * MAP_SQUARE_SIZE;
// The grid tile of arena tile 0,0
const A = MARGIN * MAP_SQUARE_SIZE;

// The floor stands this high over its pit, nine tiles deep, as the Wardens' does
const FLOOR_HEIGHT = 200;
const PIT_HEIGHT = 56;

type Rect = { x0: number; y0: number; x1: number; y1: number };
type Tile = { x: number; y: number };

// The arena's middle tile, the Heart's: everything's laid out about it
const MID = 32;
// The Heart: 5 by 5 in the middle, and its stairs the ring round it
const HEART_HALF = 2;
const STAIRS = HEART_HALF + 1;
// The seams: 3 wide, the straights' width
const SEAM_HALF = 1;
// Our tiles round the Heart, this many out each way (but where a quadrant's slices are): the
// plateau, with the phase 4 disc (5.5 round) in it
const PLATEAU = 5;
// Each quadrant moved out this many tiles each way along its diagonal from where the real room
// has it, so its slices clear the disc; each straight this many along its seam
const PUSH = 2;
const STRAIGHT_OUT = 3;
// The stepping stones across each straight: 2 tiles along it, its width across, from these tiles
// out from the middle
const STONES_AT = [8, 12];
const STONE_LENGTH = 2;
// The aprons: our tiles between a straight and the quadrant beside it, this far either side of
// the seam's middle (the quadrant's edge is a tile further)
const APRON = [SEAM_HALF + 1, SEAM_HALF + PUSH];
// The islands, 7 by 7, this far out past the rim's tile on the diagonal (four tiles of void
// between, the gates in the two at their ends, as build F's). Their inner corners are in the
// platform's square: check-maps takes a tile any region reaches as not stranded. A tile further
// out took the careful bot from 32% to 41% (docs/design/ocellus.md, 5.4)
const ISLAND = 7;
const ISLAND_GAP = 5;

// The quadrants and islands, by the diagonal they're on: x and y signs from the middle
const CORNERS = [
    { name: "ne", sx: 1, sy: 1 },
    { name: "nw", sx: -1, sy: 1 },
    { name: "se", sx: 1, sy: -1 },
    { name: "sw", sx: -1, sy: -1 },
] as const;
export type ArchiveCorner = (typeof CORNERS)[number]["name"];
// The seams, by the way they run from the Heart
const SEAMS = [
    { name: "n", dx: 0, dy: 1 },
    { name: "e", dx: 1, dy: 0 },
    { name: "s", dx: 0, dy: -1 },
    { name: "w", dx: -1, dy: 0 },
] as const;
export type ArchiveSeam = (typeof SEAMS)[number]["name"];

// A tile's character in ARCHIVE_HEART.ascii: what it is, for the floor's rules
export const ARCHIVE_CHARS = {
    void: ".",
    heart: "H",
    // A quadrant's tiles of our own (its aprons, its quarter of the plateau and the Heart's
    // stairs), and the diagonal spoke of the rose through them
    quadrant: { ne: "a", nw: "b", se: "c", sw: "d" } as Record<ArchiveCorner, string>,
    spoke: { ne: "A", nw: "B", se: "C", sw: "D" } as Record<ArchiveCorner, string>,
    // A quadrant's slices: under its inner collapse piece, and its two outer ones
    slice: { ne: "EFG", nw: "MNO", se: "PQR", sw: "STU" } as Record<ArchiveCorner, string>,
    // A seam's tiles of our own (from the Heart's stairs out to its straight), its straight's three
    // bands from the centre out, and its stepping stones
    seam: { n: "n", e: "e", s: "s", w: "w" } as Record<ArchiveSeam, string>,
    straight: { n: "fgh", e: "mop", s: "qtu", w: "vxy" } as Record<ArchiveSeam, string>,
    stone: { n: "1", e: "2", s: "3", w: "4" } as Record<ArchiveSeam, string>,
    // An island's floor, and the tiles its scenery stands on (blocked)
    island: { ne: "i", nw: "j", se: "k", sw: "l" } as Record<ArchiveCorner, string>,
    scenery: { ne: "I", nw: "J", se: "K", sw: "L" } as Record<ArchiveCorner, string>,
    // A quadrant's ruin: one of the Archive's pillars still standing on it (blocked)
    ruin: { ne: "W", nw: "X", se: "Y", sw: "Z" } as Record<ArchiveCorner, string>,
    bridge: "r",
};

// The ruins: one pillar on each quadrant's slices, this many tiles out from the middle east or
// west and north or south (between the Rending Charge's spokes, off the diagonal the gates are on)
const RUIN_AT = { x: 5, y: 9 };

// The heights, in tiles (FloorDef.levels). Round the Heart one level, the plateau (the phase 4
// disc is in it, so his chains and the Beam can be stepped off any way), and the Heart a dais on
// it, up stairs on each of its sides. The north quadrants and straight a fifth of a tile higher,
// the south ones a fifth lower, the straights east and west at the plateau's (causeways), their
// aprons ramps between: every step a fifth of a tile or less (FloorDef.step), so nothing's a ledge
// till the Archive breaks up (build F's lesson: ledges cut the dodges of phases 1 and 2). Once the
// seams fall, the stones and the Heart's stairs are the only ways between quadrants. The islands
// are stacks at heights of their own (the map's ground under them, ISLAND_RAISE).
// docs/design/ocellus.md, 5.
const LEVEL = { south: 0.55, plateau: 0.75, north: 0.95, heart: 0.95 };
const ISLAND_RAISE: Record<ArchiveCorner, number> = { ne: 2.25, nw: 1.5, se: -0.5, sw: -1 };
// Map height units a tile
const HEIGHT_UNITS = 16;

const key = (x: number, y: number) => x + y * 64;

// The slices: each quadrant's kit tiles moved out along its diagonal, with the part each is
const SLICE_AT = new Map<number, { corner: ArchiveCorner; part: number }>();
for (const { name, sx, sy } of CORNERS) {
    for (const [x, y, part] of ARCHIVE_KIT_QUADRANTS[name].tiles) {
        SLICE_AT.set(key(MID + x + sx * PUSH, MID + y + sy * PUSH), { corner: name, part });
    }
}
// The straights: each moved out along its seam, with the band each tile is
const STRAIGHT_AT = new Map<number, { seam: ArchiveSeam; band: number; along: number }>();
for (const { name, dx, dy } of SEAMS) {
    for (const [x, y, band] of ARCHIVE_KIT_STRAIGHTS[name].tiles) {
        const tx = MID + x + dx * STRAIGHT_OUT;
        const ty = MID + y + dy * STRAIGHT_OUT;
        STRAIGHT_AT.set(key(tx, ty), {
            seam: name,
            band,
            along: (tx - MID) * dx + (ty - MID) * dy,
        });
    }
}
// How far out each straight runs (its last tile), and the floor's reach
const STRAIGHT_END = Math.max(...[...STRAIGHT_AT.values()].map((s) => s.along));
// The rim's tile on each diagonal (as far out as a slice reaches on it): the gate's mouth
const RIM_DIAGONAL = Math.max(
    ...[...SLICE_AT.keys()]
        .map((k) => ({ x: (k % 64) - MID, y: Math.floor(k / 64) - MID }))
        .filter((t) => t.x === t.y && t.x > 0)
        .map((t) => t.x),
);

// The platform: every tile of the arena but the bridge and the islands, in its square
const PLATFORM: Rect = {
    x0: MID - STRAIGHT_END,
    y0: MID - STRAIGHT_END,
    x1: MID + STRAIGHT_END,
    y1: MID + STRAIGHT_END,
};
// The bridge: 3 wide up the middle, from its south end to the south straight's (over its rim)
const BRIDGE: Rect = { x0: MID - 1, y0: PLATFORM.y0 - 10, x1: MID + 1, y1: PLATFORM.y0 - 1 };
// The islands' near corner, out on the diagonal
const ISLAND_NEAR = MID + RIM_DIAGONAL + ISLAND_GAP;
// The Vault's floor box, both ends in: the islands, the bridge and the platform, with a tile of
// void round them for what stands at their edges
const VAULT_BOX: Rect = {
    x0: 2 * MID - ISLAND_NEAR - ISLAND,
    y0: Math.min(BRIDGE.y0, 2 * MID - ISLAND_NEAR - ISLAND + 1) - 1,
    x1: ISLAND_NEAR + ISLAND,
    y1: ISLAND_NEAR + ISLAND,
};

// The floor's box: the Vault's, the Rift's and the Archive's (ocellusArchive.ts), and the void
// between them
const BOX: Rect = {
    x0: Math.min(VAULT_BOX.x0, ARCHIVE_ROOM.box.x0, ARCHIVE_RIFT.box.x0),
    y0: VAULT_BOX.y0,
    x1: Math.max(VAULT_BOX.x1, ARCHIVE_ROOM.box.x1, ARCHIVE_RIFT.box.x1),
    y1: ARCHIVE_ROOM.box.y1,
};

// The Vault's bridge's south end (its own start: the fight begins in the Archive); Ocellus stands
// on the Heart
const START: Tile = { x: MID, y: BRIDGE.y0 + 2 };
// Where the player's put on the Vault as the fight moves there: on its south-west quadrant's
// slices, south of the Heart (not on the south straight: phase 3's Sundering drops it at once)
const VAULT_ARRIVE: Tile = { x: MID - 4, y: MID - 8 };

const inRect = ({ x0, y0, x1, y1 }: Rect, x: number, y: number) =>
    x >= x0 && x <= x1 && y >= y0 && y <= y1;

function islandRect(sx: number, sy: number): Rect {
    const near = (s: number) => (s > 0 ? ISLAND_NEAR : 2 * MID - ISLAND_NEAR - ISLAND + 1);
    return {
        x0: near(sx),
        y0: near(sy),
        x1: near(sx) + ISLAND - 1,
        y1: near(sy) + ISLAND - 1,
    };
}

// An island's outer corner, and the tiles along its two outer edges either side of it
const islandOuter = (sx: number, sy: number): Tile => {
    const r = islandRect(sx, sy);
    return { x: sx > 0 ? r.x1 : r.x0, y: sy > 0 ? r.y1 : r.y0 };
};

// What stands on an island's outer edges, blocked: its shelves, 3 long, one along each outer edge
// from the tile next to the corner, and the brazier on the corner
function islandScenery(sx: number, sy: number): { x: number; y: number; along: "x" | "y" }[] {
    const corner = islandOuter(sx, sy);
    return [
        // Along the outer row, then the outer column, stepping in from the corner
        { x: corner.x - sx * 3, y: corner.y, along: "x" as const },
        { x: corner.x, y: corner.y - sy * 3, along: "y" as const },
    ];
}

function sceneryTiles(sx: number, sy: number): Tile[] {
    const tiles: Tile[] = [islandOuter(sx, sy)];
    for (const shelf of islandScenery(sx, sy)) {
        for (let i = -1; i <= 1; i++) {
            tiles.push(
                shelf.along === "x"
                    ? { x: shelf.x + i, y: shelf.y }
                    : { x: shelf.x, y: shelf.y + i },
            );
        }
    }
    return tiles;
}

const cornerOf = (dx: number, dy: number) =>
    CORNERS.find((c) => Math.sign(dx) === c.sx && Math.sign(dy) === c.sy)!;

// Which seam a tile's across (within its half width, out from the Heart), and how far along
function seamAt(dx: number, dy: number): { seam: ArchiveSeam; along: number } | undefined {
    for (const seam of SEAMS) {
        const along = seam.dx * dx + seam.dy * dy;
        const across = seam.dx * dy + seam.dy * dx;
        if (along > 0 && Math.abs(across) <= SEAM_HALF) {
            return { seam: seam.name, along };
        }
    }
    return undefined;
}

// An apron's tile: beside a straight, between it and the quadrant's slices, where the slices'
// edge runs beside it. Its quadrant, and its seam
function apronAt(dx: number, dy: number): { corner: ArchiveCorner; seam: ArchiveSeam } | undefined {
    for (const seam of SEAMS) {
        const along = seam.dx * dx + seam.dy * dy;
        const across = seam.dx * dy + seam.dy * dx;
        if (along <= PLATEAU || Math.abs(across) < APRON[0] || Math.abs(across) > APRON[1]) {
            continue;
        }
        // The slice a tile further out from the seam, at the same along
        const edge = Math.sign(across) * (APRON[1] + 1);
        const ex = seam.dx * along + seam.dy * edge;
        const ey = seam.dy * along + seam.dx * edge;
        const slice = SLICE_AT.get(key(MID + ex, MID + ey));
        if (slice) {
            return { corner: slice.corner, seam: seam.name };
        }
    }
    return undefined;
}

// A tile of the map's floor: the Vault's in its box, the Rift's and the Archive's in theirs
function charAt(x: number, y: number): string {
    if (!inRect(VAULT_BOX, x, y)) {
        return archivePlacesCharAt(x, y);
    }
    return vaultCharAt(x, y);
}

function vaultCharAt(x: number, y: number): string {
    const dx = x - MID;
    const dy = y - MID;
    if (inRect(BRIDGE, x, y)) {
        return ARCHIVE_CHARS.bridge;
    }
    for (const corner of CORNERS) {
        if (inRect(islandRect(corner.sx, corner.sy), x, y)) {
            const blocked = sceneryTiles(corner.sx, corner.sy).some((t) => t.x === x && t.y === y);
            return (blocked ? ARCHIVE_CHARS.scenery : ARCHIVE_CHARS.island)[corner.name];
        }
    }
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (ax <= HEART_HALF && ay <= HEART_HALF) {
        return ARCHIVE_CHARS.heart;
    }
    const seam = seamAt(dx, dy);
    // The Heart's stairs and the plateau: the seams' tiles of our own, and the quadrants'
    if (
        Math.max(ax, ay) <= STAIRS ||
        (ax <= PLATEAU && ay <= PLATEAU && !SLICE_AT.has(key(x, y)))
    ) {
        if (seam) {
            return ARCHIVE_CHARS.seam[seam.seam];
        }
        const corner = cornerOf(dx, dy).name;
        return (ax === ay ? ARCHIVE_CHARS.spoke : ARCHIVE_CHARS.quadrant)[corner];
    }
    const slice = SLICE_AT.get(key(x, y));
    if (slice) {
        if (ax === RUIN_AT.x && ay === RUIN_AT.y) {
            return ARCHIVE_CHARS.ruin[slice.corner];
        }
        return ARCHIVE_CHARS.slice[slice.corner][slice.part];
    }
    const straight = STRAIGHT_AT.get(key(x, y));
    if (straight) {
        const stone = STONES_AT.some(
            (at) => straight.along >= at && straight.along < at + STONE_LENGTH,
        );
        return stone
            ? ARCHIVE_CHARS.stone[straight.seam]
            : ARCHIVE_CHARS.straight[straight.seam][straight.band];
    }
    const apron = apronAt(dx, dy);
    if (apron) {
        return ARCHIVE_CHARS.quadrant[apron.corner];
    }
    return ARCHIVE_CHARS.void;
}

// Each quadrant's height and each seam's (its straight's, and its aprons' where they're level)
const cornerHeight = (corner: ArchiveCorner) =>
    corner.startsWith("n") ? LEVEL.north : LEVEL.south;
const SEAM_HEIGHT: Record<ArchiveSeam, number> = {
    n: LEVEL.north,
    e: LEVEL.plateau,
    s: LEVEL.south,
    w: LEVEL.plateau,
};

// A tile's height in tiles and its ramp's way up ("^" north, "v" south), on the platform and the
// bridge (FloorDef.levels); undefined off them (the islands' heights are the map's ground)
function levelAt(
    x: number,
    y: number,
): { height: number; ramp?: "^" | "v" | ">" | "<" } | undefined {
    const ch = charAt(x, y);
    if (ch === ARCHIVE_CHARS.void || Object.values(ARCHIVE_CHARS.island).includes(ch)) {
        return undefined;
    }
    // The Archive and the Rift: one level, the Vault's plateau's
    if (!inRect(VAULT_BOX, x, y)) {
        return { height: LEVEL.plateau };
    }
    if (Object.values(ARCHIVE_CHARS.scenery).includes(ch)) {
        return undefined;
    }
    const dx = x - MID;
    const dy = y - MID;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const { plateau, heart } = LEVEL;
    if (ch === ARCHIVE_CHARS.heart) {
        return { height: heart };
    }
    if (ch === ARCHIVE_CHARS.bridge) {
        return { height: SEAM_HEIGHT.s };
    }
    const stair = (plateau + heart) / 2;
    // The Heart's stairs, a step up on each side, and its corners a landing between them, so
    // they're walked round as one. The dais is a fifth of a tile up, a tenth a step, so nothing
    // round it is a ledge: three quarters up (H5), each landing stood a ledge over the plateau on
    // its two outer sides and each stair's side one over the landing, none of it drawn, and the
    // floor round the Heart's corners blocked where it looked open (H6)
    if (Math.max(ax, ay) === STAIRS) {
        if (ax === ay) {
            return { height: stair };
        }
        const ramp = ay > ax ? (dy > 0 ? "v" : "^") : dx > 0 ? "<" : ">";
        return { height: stair, ramp };
    }
    const slice = SLICE_AT.get(key(x, y));
    if (slice) {
        return { height: cornerHeight(slice.corner) };
    }
    const straight = STRAIGHT_AT.get(key(x, y));
    if (straight) {
        return { height: SEAM_HEIGHT[straight.seam] };
    }
    if (ax <= PLATEAU && ay <= PLATEAU) {
        return { height: plateau };
    }
    const apron = apronAt(dx, dy);
    if (apron) {
        const to = cornerHeight(apron.corner);
        const from = SEAM_HEIGHT[apron.seam];
        if (to === from) {
            return { height: to };
        }
        // A ramp from the causeway up or down to the slices, across its two tiles: the way up
        // is north on both sides of an east-west causeway (the north quadrants higher)
        const across = apron.seam === "e" || apron.seam === "w" ? ay : ax;
        const share = (across - APRON[0] + 0.5) / (APRON[1] - APRON[0] + 1);
        return { height: from + (to - from) * share, ramp: "^" };
    }
    return { height: plateau };
}

// The levels as FloorDef.levels has them: a character a height, and the ramps, over the box
function floorLevels(): { ascii: string[]; heights: Record<string, number>; ramps: string[] } {
    const names = "abcdefghijklmnopqrstuvwxyz";
    const byHeight = new Map<number, string>();
    const ascii: string[] = [];
    const ramps: string[] = [];
    for (let y = BOX.y1; y >= BOX.y0; y--) {
        let row = "";
        let rampRow = "";
        for (let x = BOX.x0; x <= BOX.x1; x++) {
            const level = levelAt(x, y);
            if (!level) {
                row += ".";
                rampRow += ".";
                continue;
            }
            const height = Math.round(level.height * 10000) / 10000;
            if (!byHeight.has(height)) {
                byHeight.set(height, names[byHeight.size]);
            }
            row += byHeight.get(height)!;
            rampRow += level.ramp ?? ".";
        }
        ascii.push(row);
        ramps.push(rampRow);
    }
    const heights: Record<string, number> = {};
    for (const [height, name] of byHeight) {
        heights[name] = height;
    }
    return { ascii, heights, ramps };
}

// The floor's tiles, a row a string from the north, over the box: FloorDef.ascii
function floorAscii(): string[] {
    const rows: string[] = [];
    for (let y = BOX.y1; y >= BOX.y0; y--) {
        let row = "";
        for (let x = BOX.x0; x <= BOX.x1; x++) {
            row += charAt(x, y);
        }
        rows.push(row);
    }
    return rows;
}

// The gates, a pair on each diagonal: one in the void just off the quadrant's rim on the
// diagonal, its mouth the rim's tile in front of it, and its twin in the void just off the
// island's inner corner, facing it across the gap (four void tiles between rim and island)
function gatePair(sx: number, sy: number) {
    const rimMouth = { x: MID + sx * RIM_DIAGONAL, y: MID + sy * RIM_DIAGONAL };
    const island = islandRect(sx, sy);
    const islandMouth = { x: sx > 0 ? island.x0 : island.x1, y: sy > 0 ? island.y0 : island.y1 };
    return {
        rim: { x: rimMouth.x + sx, y: rimMouth.y + sy, mouth: rimMouth },
        island: { x: islandMouth.x - sx, y: islandMouth.y - sy, mouth: islandMouth },
    };
}

// The floor's big pieces (FloorDef.pieces), in arena tiles (the content moves them to the
// world): each quadrant's two slices, breaking as its three collapse pieces over their tiles
// (slice_<corner>_0 to 2: they go together, the inner piece first within its animation); each
// straight, cracking through its warning and collapsing from the centre out, band by band
// (straight_<seam>_0 to 2)
const placed = <T extends ArchiveKitLoc>(at: T, dx: number, dy: number) => {
    const { x, y, size, ...rest } = at;
    return { ...rest, size, x: MID + x + dx, y: MID + y + dy };
};
const PIECES: FloorPieceDef[] = [
    ...CORNERS.map(({ name, sx, sy }): FloorPieceDef => {
        const kit = ARCHIVE_KIT_QUADRANTS[name];
        const [dx, dy] = [sx * PUSH, sy * PUSH];
        return {
            name: `${name} quadrant`,
            group: `slice_${name}`,
            height: cornerHeight(name),
            whole: kit.whole.map((at) => placed(at, dx, dy)),
            parts: kit.parts.map((part, i) => ({
                group: `slice_${name}_${i}`,
                fall: placed(part, dx, dy),
            })),
            fall: [{ kind: "drop", group: `quadrant_${name}`, forever: true }],
        };
    }),
    ...SEAMS.map(({ name, dx, dy }): FloorPieceDef => {
        const kit = ARCHIVE_KIT_STRAIGHTS[name];
        const [ox, oy] = [dx * STRAIGHT_OUT, dy * STRAIGHT_OUT];
        return {
            name: `${name} straight`,
            group: `straight_${name}`,
            height: SEAM_HEIGHT[name],
            whole: [placed(kit.whole, ox, oy)],
            parts: [
                {
                    group: `straight_${name}`,
                    warn: placed(kit.crack, ox, oy),
                    fall: placed(kit.empty, ox, oy),
                },
            ],
            fall: ARCHIVE_STRAIGHT_BANDS.map((at, band) => ({
                kind: "drop" as const,
                group: `straight_${name}_${band}`,
                forever: true,
                delay: Math.round((at - ARCHIVE_STRAIGHT_BANDS[0]) * 100) / 100,
            })),
        };
    }),
];
// What goes as one (FloorDef.units): a quadrant's slices, its outer pieces' tiles as long after
// its inner one's as their pieces drop after it; a straight's bands one after another from the
// centre out, as its collapse runs
const UNITS: FloorUnitDef[] = [
    ...CORNERS.map(({ name }) => {
        const parts = ARCHIVE_KIT_QUADRANTS[name].parts;
        const first = Math.min(...parts.map((p) => p.at));
        return {
            group: `slice_${name}`,
            stages: parts.map((part, i) => ({
                group: `slice_${name}_${i}`,
                after: Math.round((part.at - first) * 100) / 100,
            })),
        };
    }),
    ...SEAMS.map(({ name }) => ({
        group: `straight_${name}`,
        stages: ARCHIVE_STRAIGHT_BANDS.map((at, band) => ({
            group: `straight_${name}_${band}`,
            after: Math.round((at - ARCHIVE_STRAIGHT_BANDS[0]) * 100) / 100,
        })),
    })),
];

// What the fight reads: where everything is, in arena tiles (add origin for world tiles). The
// fight never hard-codes a tile.
export const ARCHIVE_HEART = {
    // World tile of arena tile 0,0
    origin: { x: (MAP_X + MARGIN) * MAP_SQUARE_SIZE, y: (MAP_Y + MARGIN) * MAP_SQUARE_SIZE },
    // The platform's middle tile, the Heart's: where Ocellus stands
    middle: { x: MID, y: MID },
    start: START,
    // The boss's square: the platform's
    bossArena: { x: PLATFORM.x0, y: PLATFORM.y0, size: PLATFORM.x1 - PLATFORM.x0 + 1 },
    platform: PLATFORM,
    heart: {
        x0: MID - HEART_HALF,
        y0: MID - HEART_HALF,
        x1: MID + HEART_HALF,
        y1: MID + HEART_HALF,
    },
    bridge: BRIDGE,
    islands: Object.fromEntries(CORNERS.map((c) => [c.name, islandRect(c.sx, c.sy)])) as Record<
        ArchiveCorner,
        Rect
    >,
    // Each pair's two gates (their loc's tile) and the tile in front of each, its mouth
    gates: CORNERS.map((c) => ({ corner: c.name, ...gatePair(c.sx, c.sy) })),
    // The floor's box and its tiles (FloorDef.rect and ascii), ARCHIVE_CHARS saying what each is
    box: BOX,
    ascii: floorAscii(),
    // Each tile's height and ramp (FloorDef.levels), and the heights the platform's parts stand at
    levels: floorLevels(),
    heights: LEVEL,
    // How far out the straights run, the rim on the diagonals, and where the stones are
    reach: STRAIGHT_END,
    rimDiagonal: RIM_DIAGONAL,
    stonesAt: STONES_AT,
    plateau: PLATEAU,
    ruinAt: RUIN_AT,
    islandRaise: ISLAND_RAISE,
    // The real Archive's slices and straights over their tiles, and what goes as one: the
    // Vault's, then the Archive's
    pieces: [...PIECES, ...archiveRoomPieces(LEVEL.plateau)],
    units: [...UNITS, ...ARCHIVE_ROOM_UNITS],
    // The Vault's own box, and where the fight puts the player as it moves there
    vaultBox: VAULT_BOX,
    vaultArrive: VAULT_ARRIVE,
    // The other two places (ocellusArchive.ts): the Archive, where the fight begins, and the
    // Rift's path from it
    archive: ARCHIVE_ROOM,
    rift: ARCHIVE_RIFT,
};

// MapDef.bossArena, in world tiles
export const ARCHIVE_HEART_BOSS_ARENA = {
    baseX: ARCHIVE_HEART.origin.x + ARCHIVE_HEART.bossArena.x,
    baseY: ARCHIVE_HEART.origin.y + ARCHIVE_HEART.bossArena.y,
    size: ARCHIVE_HEART.bossArena.size,
};

// The kit, as the cache's ids (ObjectID, TFA_*). The islands' shelves (SHELF_ARCHIVE01_DEFAULT01
// and 02, 1 by 3) and the brazier on its outer corner (BRAZIER_GUTHIXIAN01_FINAL01, a floor
// decoration, and its flame, BRAZIER_GUTHIXIAN_FLAME01, which burns on its own animation)
const SHELVES = [62777, 62778];
const BRAZIER = 62894;
const BRAZIER_FLAME = 62895;
// The roots of Guthix grown over the straights' ends and into the void (ROOT_GUTHIXIAN01_LARGE01
// and 02)
const ROOTS = [62769, 62770];
// The gates: OCELLUS_QUADRANT_WALL_INACTIVE, the orange one (the active is purple), 2 by 1, laid
// diagonally (type 11) along the face it's on
export const GATE = 62684;
const LOC_DIAGONAL = 11;
// What blocks, [loc id, tiles across, tiles deep] unturned: the build's sizes without the cache
type Solid = [id: number, sizeX: number, sizeY: number];
export const SOLID_LOCS: Solid[] = [
    [SHELVES[0], 1, 3],
    [SHELVES[1], 1, 3],
    [BRAZIER, 1, 1],
    [ROOTS[0], 1, 1],
    [ROOTS[1], 1, 1],
    [GATE, 2, 1],
    [BRAZIER_FLAME, 1, 1],
    // The Archive's walls (ocellusArchive.ts), over the void
    [ARCHIVE_WALL_LOCS.skull, 9, 5],
    [ARCHIVE_WALL_LOCS.corner, 8, 8],
    [ARCHIVE_WALL_LOCS.filler, 7, 4],
    [ARCHIVE_WALL_LOCS.fillerMirrored, 7, 4],
];
// Nothing stands on the void that's walked through
export const WALK_THROUGH: number[] = [];

// A loc on the floor's level (the bridge's, level 1), at an arena tile
function place(ground: Ground, id: number, type: number, rotation: number, x: number, y: number) {
    ground.grid.locs.push({ id, type, rotation, level: 1, x: A + x, y: A + y });
}

// The islands' scenery: a shelf along each outer edge facing in, and the brazier lit on the corner
function placeIslands(ground: Ground): void {
    CORNERS.forEach(({ sx, sy }, i) => {
        islandScenery(sx, sy).forEach((shelf, j) => {
            // A shelf is 1 by 3 unturned, its books facing west; a turn faces them north, two east,
            // three south. Along a row it's turned a quarter (or three): its books face the island.
            const rotation = shelf.along === "x" ? (sy > 0 ? 3 : 1) : sx > 0 ? 0 : 2;
            const sw =
                shelf.along === "x"
                    ? { x: shelf.x - 1, y: shelf.y }
                    : { x: shelf.x, y: shelf.y - 1 };
            place(ground, SHELVES[(i + j) % 2], LOC_NORMAL, rotation, sw.x, sw.y);
        });
        const corner = islandOuter(sx, sy);
        place(ground, BRAZIER, LOC_FLOOR_DECORATION, 0, corner.x, corner.y);
        place(ground, BRAZIER_FLAME, LOC_NORMAL, 0, corner.x, corner.y);
    });
}

// The roots, one either side of each straight's end, in the void past its aprons
function placeRoots(ground: Ground): void {
    const ends: [x: number, y: number, rotation: number][] = [];
    SEAMS.forEach(({ dx, dy }, rotation) => {
        for (const side of [-1, 1]) {
            const across = side * APRON[0];
            ends.push([
                MID + dx * STRAIGHT_END + dy * across,
                MID + dy * STRAIGHT_END + dx * across,
                rotation,
            ]);
        }
    });
    ends.forEach(([x, y, rotation], i) => {
        place(ground, ROOTS[i % 2], LOC_NORMAL, rotation, x, y);
    });
}

// The gates, laid along their faces: a quarter turn and the diagonal's eighth
function placeGates(ground: Ground): void {
    for (const pair of ARCHIVE_HEART.gates) {
        const c = CORNERS.find((corner) => corner.name === pair.corner)!;
        // NE and SW faces run north-west to south-east, NW and SE ones north-east to south-west
        const rotation = c.sx === c.sy ? 1 : 0;
        place(ground, GATE, LOC_DIAGONAL, rotation, pair.rim.x, pair.rim.y);
        place(ground, GATE, LOC_DIAGONAL, rotation, pair.island.x, pair.island.y);
    }
}

// The deck's corners over arena tiles x0..x1, y0..y1 (both ends in) raised (or sunk) so many
// tiles: what stands there stands that high. Only where nothing of the platform's floor shares a
// corner, as the floor's drawn at the deck's height under it.
function raiseGround(
    ground: Ground,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    tiles: number,
) {
    const corners = ground.sizeX + 1;
    const heights = ground.grid.levels[1].heights;
    for (let y = A + y0; y <= A + y1 + 1; y++) {
        for (let x = A + x0; x <= A + x1 + 1; x++) {
            const i = x + y * corners;
            // Not the box's edge, the deck's own height (0 over the ground there)
            if (heights[i] > 0) {
                heights[i] = Math.max(
                    1,
                    Math.min(255, heights[i] + Math.round(tiles * HEIGHT_UNITS)),
                );
            }
        }
    }
}

// The Archive's walls and braziers (ocellusArchive.ts), over the void round it
function placeArchive(ground: Ground): void {
    for (const [id, type, rotation, x, y] of archiveRoomLocs()) {
        place(ground, id, type, rotation, x, y);
    }
}

// The islands stand at heights of their own, with the void round them and their gates
function raiseIslands(ground: Ground): void {
    for (const { name, sx, sy } of CORNERS) {
        const r = islandRect(sx, sy);
        raiseGround(ground, r.x0 - 1, r.y0 - 1, r.x1 + 1, r.y1 + 1, ISLAND_RAISE[name]);
    }
}

const grid = (tile: Tile): Tile => ({ x: A + tile.x, y: A + tile.y });

// The platform and the bridge, one region, walked from the start; each island its own, reached
// only by its gate (a later step: for now nothing walks there)
const PLATFORM_REGION: SealRegion = {
    name: "the Archive's Heart",
    rect: {
        x0: A + PLATFORM.x0,
        y0: A + BRIDGE.y0,
        x1: A + PLATFORM.x1,
        y1: A + PLATFORM.y1,
    },
    from: grid(START),
    maxSealed: 0,
};
const ISLAND_REGIONS: SealRegion[] = CORNERS.map(({ name, sx, sy }) => {
    const r = islandRect(sx, sy);
    return {
        name: `the ${name} island`,
        rect: { x0: A + r.x0, y0: A + r.y0, x1: A + r.x1, y1: A + r.y1 },
        from: grid({ x: (r.x0 + r.x1) >> 1, y: (r.y0 + r.y1) >> 1 }),
        maxSealed: 0,
    };
});
// The Archive, walked from its start (the map's), and the Rift's path from its first island
const ARCHIVE_REGION: SealRegion = {
    name: "the Archive",
    rect: {
        x0: A + ARCHIVE_ROOM.box.x0,
        y0: A + ARCHIVE_ROOM.box.y0,
        x1: A + ARCHIVE_ROOM.box.x1,
        y1: A + ARCHIVE_ROOM.box.y1,
    },
    from: grid(ARCHIVE_ROOM.start),
    maxSealed: 0,
};
const RIFT_REGION: SealRegion = {
    name: "the Rift",
    rect: {
        x0: A + ARCHIVE_RIFT.box.x0,
        y0: A + ARCHIVE_RIFT.box.y0,
        x1: A + ARCHIVE_RIFT.box.x1,
        y1: A + ARCHIVE_RIFT.box.y1,
    },
    from: grid(ARCHIVE_RIFT.start),
    maxSealed: 0,
};
const REGIONS = [PLATFORM_REGION, ...ISLAND_REGIONS, ARCHIVE_REGION, RIFT_REGION];

// Where the game puts the player and him, and every gate's mouth, all of which must be open and
// reachable in their own region
const POINTS: MapPoint[] = [
    { name: "the start", ...grid(ARCHIVE_ROOM.start), region: ARCHIVE_REGION.name },
    { name: "the Archive's centre", ...grid(ARCHIVE_ROOM.middle), region: ARCHIVE_REGION.name },
    { name: "the Rift's start", ...grid(ARCHIVE_RIFT.start), region: RIFT_REGION.name },
    { name: "the Rift's end", ...grid(ARCHIVE_RIFT.end), region: RIFT_REGION.name },
    { name: "the Vault's bridge", ...grid(START), region: PLATFORM_REGION.name },
    { name: "the Vault's arrival", ...grid(VAULT_ARRIVE), region: PLATFORM_REGION.name },
    { name: "the Heart", ...grid(ARCHIVE_HEART.middle), region: PLATFORM_REGION.name },
    ...ARCHIVE_HEART.gates.flatMap((pair, i) => [
        {
            name: `rim gate ${pair.corner}'s mouth`,
            ...grid(pair.rim.mouth),
            region: PLATFORM_REGION.name,
        },
        {
            name: `island gate ${pair.corner}'s mouth`,
            ...grid(pair.island.mouth),
            region: ISLAND_REGIONS[i].name,
        },
    ]),
];

// Counts of what the floor's made of, for the tests
export function countArchiveTiles(): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const row of ARCHIVE_HEART.ascii) {
        for (const ch of row) {
            counts[ch] = (counts[ch] ?? 0) + 1;
        }
    }
    return counts;
}

export function buildArchiveHeart(context: BuildContext): GeneratedMap {
    const ground = new Ground(SIZE_X, SIZE_Y);
    for (let y = 0; y <= SIZE_Y; y++) {
        for (let x = 0; x <= SIZE_X; x++) {
            ground.setHeight(x, y, FLOOR_HEIGHT);
        }
    }
    // The floor's box is the bridge over the pit; past it there's no floor at all (the void)
    const sw = grid({ x: BOX.x0, y: BOX.y0 });
    const ne = grid({ x: BOX.x1, y: BOX.y1 });
    const inBox = (x: number, y: number) => x >= sw.x && x <= ne.x && y >= sw.y && y <= ne.y;
    digFloorPit(ground, sw, ne, FLOOR_HEIGHT, PIT_HEIGHT, inBox);
    // The void in the box, and the islands' scenery, are blocked on the bridge's level; the rest
    // of the grid has no floor and is blocked
    const { flags: deck } = ground.grid.levels[1];
    const { flags } = ground.level0;
    for (let y = 0; y < SIZE_Y; y++) {
        for (let x = 0; x < SIZE_X; x++) {
            const i = ground.tile(x, y);
            if (!inBox(x, y)) {
                flags[i] |= TILE_BLOCKED;
                continue;
            }
            const ch = charAt(x - A, y - A);
            if (ch === ARCHIVE_CHARS.void || Object.values(ARCHIVE_CHARS.scenery).includes(ch)) {
                deck[i] |= TILE_BLOCKED;
            }
        }
    }
    placeIslands(ground);
    placeRoots(ground);
    placeGates(ground);
    placeArchive(ground);
    raiseIslands(ground);
    const sealed = sealFrom(ground.grid, context.locs, REGIONS, {
        outside: "block",
        label: "Archive's Heart",
    });
    assertReachable(sealed, POINTS, "Archive's Heart");
    return {
        grid: ground.grid,
        footprint: ground.footprint,
        roadTiles: new Uint8Array(SIZE_X * SIZE_Y),
        lines: [],
        buildings: [],
        landmarks: [],
        passes: [],
        walkSlope: 12,
        caves: [],
        falls: [],
        waterfalls: [],
        // The floor's box is a bridge over its pit, as the Wardens' floor is: not a road's, and
        // its void and its scenery are on the deck on purpose
        designed: [{ x0: sw.x, y0: sw.y, x1: ne.x, y1: ne.y }],
        squares: [{ x0: sw.x, y0: sw.y, x1: ne.x, y1: ne.y }],
    };
}

export const ARCHIVE_HEART_RECIPE: MapRecipe = {
    id: "ocellus",
    // x 90 to 92, y 80 to 85: clear of the Owl's Court (82 to 84, 76 to 78), Vardhelm (84 to 88,
    // 80 to 85), the Ascension range (94 on, 80) and the wall sheet (92 on, 94 on): see
    // CLAUDE.md's traps
    mapX: MAP_X,
    mapY: MAP_Y,
    squaresX: SQUARES_X,
    squaresY: SQUARES_Y,
    margin: MARGIN,
    spawn: grid(ARCHIVE_ROOM.start),
    build: (context) => buildArchiveHeart(context).grid,
    detail: buildArchiveHeart,
    regions: REGIONS,
    points: POINTS,
};
