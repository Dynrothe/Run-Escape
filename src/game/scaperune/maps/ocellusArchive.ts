import type { FloorPieceDef, FloorUnitDef } from "../../content/types";
import {
    ARCHIVE_KIT_QUADRANTS,
    ARCHIVE_KIT_STRAIGHTS,
    ARCHIVE_STRAIGHT_BANDS,
    ArchiveKitLoc,
} from "./archiveSlices";
import { RIFT_AREA, RIFT_END, RIFT_START } from "./ocellusRift";

// Ocellus's other two places on his map (archiveHeart.ts lays all three out, far apart in one map:
// docs/design/ocellus.md, 16): the Archive, where phases 1 and 2 are fought, and the Rift, the
// chase's path of islands through the void from it to the Vault (the Heart's arena, phases 3 and 4).
//
// The Archive is the Fractured Archive's round room as the real one looks, on its real pieces but
// laid out our own way: the centre piece (the Guardian's, which hovers over it and is pinned to it)
// on a 5 by 5, a ring of our tiles round it, the real room's eight slices (as four quadrants) moved a
// tile out along their diagonals and its four straights a tile out along their seams, and a strip
// of our tiles between (the quadrant's apron). No pillars: the Guardian's beam goes through
// everything (docs/design/ocellus.md, 16.10). Round it, over the void, the real room's walls (WALLKIT_ARCHIVE02) where the real room has them, with a gap south
// for the bridge in, and its four braziers on the diagonals just off the rim, as the real room's
// are. Every quadrant and straight is a group that can fall on its own (phase 2's collapse).
//
// The Rift is the chase's path: islands through the void, forking twice, each fork a long way round
// and a short way across, to the portal out to the Vault.
//
// Tiles here are the map's arena tiles (archiveHeart.ts: the Vault's square's own, 0 to 63 from
// its south-west corner, and on north past it into the other squares).

type Rect = { x0: number; y0: number; x1: number; y1: number };
type Tile = { x: number; y: number };

// The Archive's middle tile, three squares north of the Vault's (archiveHeart.ts's MID)
const MID_X = 32;
const MID_Y = 32 + 3 * 64;
export const ARCHIVE_ROOM_MIDDLE: Tile = { x: MID_X, y: MID_Y };

// The centre, 5 by 5 (the real room's centre piece stretched over it, as the Vault's Heart is), and
// the ring of our tiles round it to this far out (but where a slice is)
const CENTRE_HALF = 2;
const CORE = 3;
// The quadrants moved out this many tiles each way along their diagonal from the real room, and
// the straights this many along their seams
const PUSH = 1;
const STRAIGHT_OUT = 1;
const SEAM_HALF = 1;
// The braziers on the diagonals, a tile off the slices' rim, as the real room's are
const BRAZIER_AT = 10;
// The bridge in from the south, 3 wide, from the south straight's end this many tiles out
const BRIDGE_LENGTH = 10;

const CORNERS = [
    { name: "ne", sx: 1, sy: 1 },
    { name: "nw", sx: -1, sy: 1 },
    { name: "se", sx: 1, sy: -1 },
    { name: "sw", sx: -1, sy: -1 },
] as const;
type Corner = (typeof CORNERS)[number]["name"];
const SEAMS = [
    { name: "n", dx: 0, dy: 1 },
    { name: "e", dx: 1, dy: 0 },
    { name: "s", dx: 0, dy: -1 },
    { name: "w", dx: -1, dy: 0 },
] as const;
type Seam = (typeof SEAMS)[number]["name"];

// A tile's character in the floor's ascii (FloorDef.ascii), the Archive's and the Rift's: letters
// the Vault's (archiveHeart.ts ARCHIVE_CHARS) don't use
export const ARCHIVE_ROOM_CHARS = {
    centre: "Ω",
    core: "Θ",
    // A quadrant's tiles of our own (its apron beside each straight)
    quadrant: { ne: "α", nw: "β", se: "γ", sw: "δ" } as Record<Corner, string>,
    // A quadrant's slices: under its inner collapse piece, and its two outer ones
    slice: { ne: "εζη", nw: "θικ", se: "λμν", sw: "ξπρ" } as Record<Corner, string>,
    // A straight's three bands from the centre out
    straight: { n: "БГД", e: "ЖЗИ", s: "ЛПФ", w: "ЦЧШ" } as Record<Seam, string>,
    // The bridge in shares the Vault's character: one group, dropped as phase 1 begins
    bridge: "r",
};

const key = (x: number, y: number) => `${x},${y}`;

// The slices: each quadrant's kit tiles moved out along its diagonal, with the part each is
const SLICE_AT = new Map<string, { corner: Corner; part: number }>();
for (const { name, sx, sy } of CORNERS) {
    for (const [x, y, part] of ARCHIVE_KIT_QUADRANTS[name].tiles) {
        SLICE_AT.set(key(x + sx * PUSH, y + sy * PUSH), { corner: name, part });
    }
}
// The straights, each moved out along its seam, with its band
const STRAIGHT_AT = new Map<string, { seam: Seam; band: number; along: number }>();
for (const { name, dx, dy } of SEAMS) {
    for (const [x, y, band] of ARCHIVE_KIT_STRAIGHTS[name].tiles) {
        const tx = x + dx * STRAIGHT_OUT;
        const ty = y + dy * STRAIGHT_OUT;
        STRAIGHT_AT.set(key(tx, ty), { seam: name, band, along: tx * dx + ty * dy });
    }
}
const STRAIGHT_END = Math.max(...[...STRAIGHT_AT.values()].map((s) => s.along));
const RIM = Math.max(
    STRAIGHT_END,
    ...[...SLICE_AT.keys()].map((k) => {
        const [x, y] = k.split(",").map(Number);
        return Math.ceil(Math.hypot(x, y));
    }),
);

const cornerOf = (dx: number, dy: number): Corner =>
    CORNERS.find((c) => Math.sign(dx) === c.sx && Math.sign(dy) === c.sy)!.name;

// An apron's tile: beside a straight, between it and the slices a tile further out from the seam.
// Its quadrant
function apronAt(dx: number, dy: number): Corner | undefined {
    for (const seam of SEAMS) {
        const along = seam.dx * dx + seam.dy * dy;
        const across = seam.dx * dy + seam.dy * dx;
        if (along <= CORE || Math.abs(across) !== SEAM_HALF + 1) {
            continue;
        }
        const edge = Math.sign(across) * (SEAM_HALF + 2);
        const ex = seam.dx * along + seam.dy * edge;
        const ey = seam.dy * along + seam.dx * edge;
        const slice = SLICE_AT.get(key(ex, ey));
        if (slice) {
            return slice.corner;
        }
    }
    return undefined;
}

// The Archive's bridge in, in tiles from its middle
const BRIDGE: Rect = {
    x0: -1,
    y0: -STRAIGHT_END - BRIDGE_LENGTH,
    x1: 1,
    y1: -STRAIGHT_END - 1,
};
const inRect = ({ x0, y0, x1, y1 }: Rect, x: number, y: number) =>
    x >= x0 && x <= x1 && y >= y0 && y <= y1;

// A tile of the Archive, in tiles from its middle
function roomCharAt(dx: number, dy: number): string {
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const C = ARCHIVE_ROOM_CHARS;
    if (inRect(BRIDGE, dx, dy)) {
        return C.bridge;
    }
    if (ax <= CENTRE_HALF && ay <= CENTRE_HALF) {
        return C.centre;
    }
    const slice = SLICE_AT.get(key(dx, dy));
    if (slice) {
        return C.slice[slice.corner][slice.part];
    }
    if (Math.max(ax, ay) <= CORE) {
        return C.core;
    }
    const straight = STRAIGHT_AT.get(key(dx, dy));
    if (straight) {
        return C.straight[straight.seam][straight.band];
    }
    const apron = apronAt(dx, dy);
    if (apron) {
        return C.quadrant[apron];
    }
    return ".";
}

// ---- The Rift: the chase's way of islands through the void (docs/design/ocellus.md, 16.3, 16.13) ----
//
// Laid afresh every run (ocellusRift.ts, FloorDef.carve): the map's floor here is the whole of
// RIFT_AREA, one character (RIFT_CHAR), of which a run keeps only its way's tiles. The start
// (where you come out of his portal) and the end (his portal out at its south edge) stand where
// they always do, 5 by 5, and the braziers over the void off their outer corners.
export const RIFT_CHAR = "\u3041";
const RIFT_PORTAL = { x: RIFT_END.x + 0.5, y: RIFT_END.y - 2 + 0.2 };
// (each off its 5 by 5's corner, and falling with that corner's tile: on)
const riftBrazier = (c: Tile, sx: number, sy: number): Tile & { on: Tile } => ({
    x: c.x + 3 * sx,
    y: c.y + 3 * sy,
    on: { x: c.x + 2 * sx, y: c.y + 2 * sy },
});
const RIFT_BRAZIERS = [
    riftBrazier(RIFT_START, -1, 1),
    riftBrazier(RIFT_START, -1, -1),
    riftBrazier(RIFT_END, 1, -1),
    riftBrazier(RIFT_END, -1, -1),
];

function riftCharAt(x: number, y: number): string {
    return inRect(RIFT_AREA, x, y) ? RIFT_CHAR : ".";
}

// ---- What the map and the fight read ----

// The Archive's floor box (its tiles, the walls over the void round it and a tile more) and the
// Rift's (its islands and the braziers off them), in arena tiles
const WALL_REACH = 23;
const ROOM_BOX: Rect = {
    x0: MID_X - WALL_REACH,
    y0: MID_Y + BRIDGE.y0 - 1,
    x1: MID_X + WALL_REACH,
    y1: MID_Y + WALL_REACH,
};
const RIFT_BOX: Rect = RIFT_AREA;

// A tile of either place, in arena tiles: "." where there's no floor (or it's another place's)
export function archivePlacesCharAt(x: number, y: number): string {
    if (inRect(ROOM_BOX, x, y)) {
        return roomCharAt(x - MID_X, y - MID_Y);
    }
    if (inRect(RIFT_BOX, x, y)) {
        return riftCharAt(x, y);
    }
    return ".";
}

// The real room's walls (TFA_WALLKIT_ARCHIVE02, the floor's level of them), where the real room
// has them round its slices, over the void: a skull-carved piece west, north and east, a filler
// either side of each, and a skull-carved corner on each diagonal. The south has the real room's
// north fillers turned round it, with the bridge between. [loc, x, y, rotation]: its footprint's
// south-west tile from the middle.
export const ARCHIVE_WALL_LOCS = {
    skull: 62901,
    corner: 62905,
    filler: 62899,
    fillerMirrored: 62900,
};
const W = ARCHIVE_WALL_LOCS;
const WALLS: [id: number, x: number, y: number, rotation: number][] = [
    [W.skull, -22, -4, 3],
    [W.filler, -22, -11, 3],
    [W.fillerMirrored, -22, 5, 1],
    [W.skull, -4, 18, 0],
    [W.filler, -11, 19, 0],
    [W.fillerMirrored, 5, 19, 2],
    [W.skull, 18, -4, 1],
    [W.filler, 19, 5, 1],
    [W.fillerMirrored, 19, -11, 3],
    [W.filler, 5, -22, 2],
    [W.fillerMirrored, -11, -22, 0],
    [W.corner, -19, -19, 3],
    [W.corner, -19, 12, 0],
    [W.corner, 12, -19, 2],
    [W.corner, 12, 12, 1],
];

// The real room's braziers (TFA_BRAZIER_GUTHIXIAN01_FINAL01, a floor decoration, and its flame),
// each turned as the real room's (drawn by the floor: ARCHIVE_RIDERS)
export const ARCHIVE_BRAZIER = 62894;
export const ARCHIVE_BRAZIER_FLAME = 62895;
const BRAZIERS = CORNERS.map(({ sx, sy }, i) => ({
    x: sx * BRAZIER_AT,
    y: sy * BRAZIER_AT,
    rotation: [2, 1, 3, 0][i],
    // The slice's tile in from it on the diagonal, whose fall it goes with
    on: { x: sx * (BRAZIER_AT - 1), y: sy * (BRAZIER_AT - 1) },
}));

// The locs the map lays for the Archive, at arena tiles: [id, type, rotation, x, y]. Its braziers
// and the Rift's aren't the map's: they stand on the floor and fall with it (ARCHIVE_RIDERS)
export function archiveRoomLocs(): [
    id: number,
    type: number,
    rotation: number,
    x: number,
    y: number,
][] {
    const LOC_NORMAL = 10;
    return WALLS.map(
        ([id, x, y, rotation]) =>
            [id, LOC_NORMAL, rotation, MID_X + x, MID_Y + y] as [
                number,
                number,
                number,
                number,
                number,
            ],
    );
}

// The braziers of the Archive and the Rift, the bowl and its flame, beside the floor's edge
// (FloorDef.riders), at arena tiles: on, the tile of the floor each falls with (the slice's in from
// it, the Rift's island's corner)
export const ARCHIVE_RIDERS: { x: number; y: number; turn: number; on: Tile }[] = [
    ...BRAZIERS.map((b) => ({
        x: MID_X + b.x,
        y: MID_Y + b.y,
        turn: b.rotation,
        on: { x: MID_X + b.on.x, y: MID_Y + b.on.y },
    })),
    ...RIFT_BRAZIERS.map((b, i) => ({ x: b.x, y: b.y, turn: i, on: b.on })),
];

// The Archive's big pieces (FloorDef.pieces), in arena tiles: each quadrant's two slices breaking
// as its three collapse pieces (a_slice_<corner>_0 to 2), each straight cracking and collapsing
// band by band (a_straight_<seam>_0 to 2). A quadrant falls with its apron (a_quadrant_<corner>).
const placed = <T extends ArchiveKitLoc>(at: T, dx: number, dy: number) => {
    const { x, y, size, ...rest } = at;
    return { ...rest, size, x: MID_X + x + dx, y: MID_Y + y + dy };
};
export function archiveRoomPieces(height: number): FloorPieceDef[] {
    return [
        ...CORNERS.map(({ name, sx, sy }): FloorPieceDef => {
            const kit = ARCHIVE_KIT_QUADRANTS[name];
            const [dx, dy] = [sx * PUSH, sy * PUSH];
            return {
                name: `Archive ${name} quadrant`,
                group: `a_slice_${name}`,
                height,
                whole: kit.whole.map((at) => placed(at, dx, dy)),
                parts: kit.parts.map((part, i) => ({
                    group: `a_slice_${name}_${i}`,
                    fall: placed(part, dx, dy),
                })),
                fall: [{ kind: "drop", group: `a_quadrant_${name}`, forever: true }],
            };
        }),
        ...SEAMS.map(({ name, dx, dy }): FloorPieceDef => {
            const kit = ARCHIVE_KIT_STRAIGHTS[name];
            const [ox, oy] = [dx * STRAIGHT_OUT, dy * STRAIGHT_OUT];
            return {
                name: `Archive ${name} straight`,
                group: `a_straight_${name}`,
                height,
                whole: [placed(kit.whole, ox, oy)],
                parts: [
                    {
                        group: `a_straight_${name}`,
                        warn: placed(kit.crack, ox, oy),
                        fall: placed(kit.empty, ox, oy),
                    },
                ],
                fall: ARCHIVE_STRAIGHT_BANDS.map((at, band) => ({
                    kind: "drop" as const,
                    group: `a_straight_${name}_${band}`,
                    forever: true,
                    delay: Math.round((at - ARCHIVE_STRAIGHT_BANDS[0]) * 100) / 100,
                })),
            };
        }),
    ];
}
export const ARCHIVE_ROOM_UNITS: FloorUnitDef[] = [
    ...CORNERS.map(({ name }) => {
        const parts = ARCHIVE_KIT_QUADRANTS[name].parts;
        const first = Math.min(...parts.map((p) => p.at));
        return {
            group: `a_slice_${name}`,
            stages: parts.map((part, i) => ({
                group: `a_slice_${name}_${i}`,
                after: Math.round((part.at - first) * 100) / 100,
            })),
        };
    }),
    ...SEAMS.map(({ name }) => ({
        group: `a_straight_${name}`,
        stages: ARCHIVE_STRAIGHT_BANDS.map((at, band) => ({
            group: `a_straight_${name}_${band}`,
            after: Math.round((at - ARCHIVE_STRAIGHT_BANDS[0]) * 100) / 100,
        })),
    })),
];

// What the map and the fight read of the Archive and the Rift, in arena tiles
export const ARCHIVE_ROOM = {
    middle: ARCHIVE_ROOM_MIDDLE,
    // The floor's reach out from the middle (the straights' ends), and its rim's furthest tile
    reach: STRAIGHT_END,
    rim: RIM,
    // The boss's square: the room's floor
    platform: {
        x0: MID_X - RIM,
        y0: MID_Y - RIM,
        x1: MID_X + RIM,
        y1: MID_Y + RIM,
    },
    centre: {
        x0: MID_X - CENTRE_HALF,
        y0: MID_Y - CENTRE_HALF,
        x1: MID_X + CENTRE_HALF,
        y1: MID_Y + CENTRE_HALF,
    },
    bridge: {
        x0: MID_X + BRIDGE.x0,
        y0: MID_Y + BRIDGE.y0,
        x1: MID_X + BRIDGE.x1,
        y1: MID_Y + BRIDGE.y1,
    },
    // Where the player starts: the bridge's south end
    start: { x: MID_X, y: MID_Y + BRIDGE.y0 + 2 },
    braziers: BRAZIERS.map((b) => ({ x: MID_X + b.x, y: MID_Y + b.y })),
    box: ROOM_BOX,
};
export const ARCHIVE_RIFT = {
    start: RIFT_START,
    end: RIFT_END,
    box: RIFT_BOX,
    // The portal out (world tiles' fraction: its middle); the braziers off the start and the end
    portal: RIFT_PORTAL,
    braziers: RIFT_BRAZIERS.map(({ x, y }) => ({ x, y })),
};
