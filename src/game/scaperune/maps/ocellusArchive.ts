import type { FloorPieceDef, FloorUnitDef } from "../../content/types";
import {
    ARCHIVE_KIT_QUADRANTS,
    ARCHIVE_KIT_STRAIGHTS,
    ARCHIVE_STRAIGHT_BANDS,
    ArchiveKitLoc,
} from "./archiveSlices";

// Ocellus's other two places on his map (archiveHeart.ts lays all three out, far apart in one map:
// docs/design/ocellus.md, 16): the Archive, where phases 1 and 2 are fought, and the Rift, the
// chase's path of islands through the void from it to the Vault (the Heart's arena, phases 3 and 4).
//
// The Archive is the Fractured Archive's round room as the real one looks, on its real pieces but
// laid out our own way: the centre piece (the Guardian's, which hovers over it and is pinned to it)
// on a 5 by 5, a ring of our tiles round it, the real room's eight slices (as four quadrants) moved a
// tile out along their diagonals and its four straights a tile out along their seams, a strip of
// our tiles between (the quadrant's apron), and eight of the Archive's pillars standing on the
// slices between the spokes, for cover from a line (the Guardian's Hyper Beam). Round it, over the
// void, the real room's walls (WALLKIT_ARCHIVE02) where the real room has them, with a gap south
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
// The pillars on the slices, between the spokes (22.5 degrees off a seam), this far out
const PILLAR_AT = [
    [3, 7],
    [7, 3],
] as const;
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
    pillar: "Ψ",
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

const PILLARS: Tile[] = CORNERS.flatMap(({ sx, sy }) =>
    PILLAR_AT.map(([x, y]) => ({ x: sx * x, y: sy * y })),
);
for (const p of PILLARS) {
    if (!SLICE_AT.has(key(p.x, p.y))) {
        throw new Error(`The Archive's pillar at ${p.x},${p.y} isn't on a slice`);
    }
}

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
    if (PILLARS.some((p) => p.x === dx && p.y === dy)) {
        return C.pillar;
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

// ---- The Rift: the chase's path of islands through the void (docs/design/ocellus.md, 16.3) ----
//
// From the Archive's end (north) to the Vault's (south), through the void: a trunk of islands with
// two forks, each a long way round a bend and a short way straight across (a diagonal, more debris
// falling on it), meeting again. The trunk's and a long way's islands are 3 or 4 tiles along the
// way and 3 to 5 across, each a neck of rocks (3 across) from the last; the junctions and bends 5 by
// 5; a short way's islands 4 by 4, a staircase each sharing a corner with the next. Each island is
// a group of its own (rift_<n>, its character RIFT_CHARS[n]), in the order laid, and falls whole.

// What a way through is: the trunk, or a fork's long way round or short way across
export type RiftWay = "trunk" | "long" | "short";
export type RiftIsland = {
    index: number;
    char: string;
    way: RiftWay;
    // A fork, a bend or where two ways meet (5 by 5)
    junction: boolean;
    // Its middle tile, and its tiles (a tile two islands' rects share is the first's), of which
    // the necks (a rock a tile) between it and the last, or the next
    x: number;
    y: number;
    rects: Rect[];
    necks: Rect[];
};

// The junctions' and bends' middles: from the start, the first fork, its long way's bend and where
// its two ways meet; the second bend, the second fork, its long way's bend and where they meet;
// the last island, with the portal at its south edge
const RIFT_START: Tile = { x: 16, y: 158 };
const RIFT_FORK_1: Tile = { x: 26, y: 158 };
const RIFT_BEND_1: Tile = { x: 48, y: 158 };
const RIFT_MEET_1: Tile = { x: 48, y: 140 };
const RIFT_BEND_2: Tile = { x: 48, y: 130 };
const RIFT_FORK_2: Tile = { x: 30, y: 130 };
const RIFT_BEND_3: Tile = { x: 12, y: 130 };
const RIFT_MEET_2: Tile = { x: 12, y: 108 };
const RIFT_END: Tile = { x: 12, y: 98 };
// A short way's ends: off its fork's side away from the long way, into its meeting's
const RIFT_SHORT_1 = { from: { x: 28, y: 154 }, to: { x: 44, y: 142 } };
const RIFT_SHORT_2 = { from: { x: 31, y: 126 }, to: { x: 17, y: 109 } };
// A short way's islands, so many tiles across, no more than this far apart either way (so each
// shares 2 by 2 or more with the next)
const RIFT_STEP_SIZE = 4;
const RIFT_STEP_APART = 2;
// The trunk's and a long way's islands' widths across, in turn
const RIFT_WIDTHS = [5, 3, 4, 5, 4, 3];

const RIFT_LAID: Omit<RiftIsland, "index" | "char">[] = [];
const square5 = (c: Tile): Rect => ({ x0: c.x - 2, y0: c.y - 2, x1: c.x + 2, y1: c.y + 2 });
// The neck into the next junction, from the run before it: the junction's own
let riftNeck: Rect | undefined;
function riftJunction(c: Tile, way: RiftWay): void {
    const necks = riftNeck ? [riftNeck] : [];
    RIFT_LAID.push({ way, junction: true, x: c.x, y: c.y, rects: [square5(c), ...necks], necks });
    riftNeck = undefined;
}

// The islands along a straight way from one 5 by 5 to the next (a row or a column), each a neck
// of a tile then 3 or 4 tiles of island, filling it exactly, and a neck into the next
function riftRun(from: Tile, to: Tile, way: RiftWay): void {
    const dx = Math.sign(to.x - from.x);
    const dy = Math.sign(to.y - from.y);
    const length = Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
    // The tiles between the two, less the last neck: islands of a neck and 3 or 4
    const fill = length - 6;
    const count = Math.floor(fill / 4);
    if (count < 1 || fill > count * 5) {
        throw new Error(`The Rift's run ${from.x},${from.y} to ${to.x},${to.y} doesn't fit`);
    }
    let longer = fill - count * 4;
    // Tiles along from the first's middle; across, from the way's line
    let at = 3;
    const rect = (a0: number, a1: number, c0: number, c1: number): Rect =>
        dx !== 0
            ? {
                  x0: Math.min(from.x + dx * a0, from.x + dx * a1),
                  x1: Math.max(from.x + dx * a0, from.x + dx * a1),
                  y0: from.y + c0,
                  y1: from.y + c1,
              }
            : {
                  x0: from.x + c0,
                  x1: from.x + c1,
                  y0: Math.min(from.y + dy * a0, from.y + dy * a1),
                  y1: Math.max(from.y + dy * a0, from.y + dy * a1),
              };
    for (let i = 0; i < count; i++) {
        const along = longer-- > 0 ? 4 : 3;
        const width = RIFT_WIDTHS[(RIFT_LAID.length + i) % RIFT_WIDTHS.length];
        const lo = -Math.floor((width - 1) / 2);
        const neck = rect(at, at, -1, 1);
        const body = rect(at + 1, at + along, lo, lo + width - 1);
        const middle = at + 1 + (along - 1) / 2;
        RIFT_LAID.push({
            way,
            junction: false,
            x: Math.round(from.x + dx * middle + (dx === 0 ? lo + (width - 1) / 2 : 0)),
            y: Math.round(from.y + dy * middle + (dy === 0 ? lo + (width - 1) / 2 : 0)),
            rects: [neck, body],
            necks: [neck],
        });
        at += along + 1;
    }
    // The neck into the next, its own
    riftNeck = rect(at, at, -1, 1);
}

// A short way's staircase of islands across, from one end to the other, both of them islands
function riftAcross(from: Tile, to: Tile): void {
    const steps = Math.ceil(
        Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) / RIFT_STEP_APART,
    );
    const half = RIFT_STEP_SIZE / 2;
    for (let i = 0; i <= steps; i++) {
        const x = Math.round(from.x + ((to.x - from.x) * i) / steps);
        const y = Math.round(from.y + ((to.y - from.y) * i) / steps);
        RIFT_LAID.push({
            way: "short",
            junction: false,
            x,
            y,
            rects: [{ x0: x - half, y0: y - half, x1: x + half - 1, y1: y + half - 1 }],
            necks: [],
        });
    }
}

riftJunction(RIFT_START, "trunk");
riftRun(RIFT_START, RIFT_FORK_1, "trunk");
riftJunction(RIFT_FORK_1, "trunk");
riftRun(RIFT_FORK_1, RIFT_BEND_1, "long");
riftJunction(RIFT_BEND_1, "long");
riftRun(RIFT_BEND_1, RIFT_MEET_1, "long");
riftAcross(RIFT_SHORT_1.from, RIFT_SHORT_1.to);
riftJunction(RIFT_MEET_1, "trunk");
riftRun(RIFT_MEET_1, RIFT_BEND_2, "trunk");
riftJunction(RIFT_BEND_2, "trunk");
riftRun(RIFT_BEND_2, RIFT_FORK_2, "trunk");
riftJunction(RIFT_FORK_2, "trunk");
riftRun(RIFT_FORK_2, RIFT_BEND_3, "long");
riftJunction(RIFT_BEND_3, "long");
riftRun(RIFT_BEND_3, RIFT_MEET_2, "long");
riftAcross(RIFT_SHORT_2.from, RIFT_SHORT_2.to);
riftJunction(RIFT_MEET_2, "trunk");
riftRun(RIFT_MEET_2, RIFT_END, "trunk");
riftJunction(RIFT_END, "trunk");

// Each island's character: hiragana from ぁ, one a code unit
export const RIFT_ISLANDS: RiftIsland[] = RIFT_LAID.map((island, index) => ({
    ...island,
    index,
    char: String.fromCharCode(0x3041 + index),
}));
export const RIFT_CHARS = RIFT_ISLANDS.map((island) => island.char).join("");

// Each tile's island, the first laid that has it
const RIFT_AT = new Map<string, RiftIsland>();
for (const island of RIFT_ISLANDS) {
    for (const r of island.rects) {
        for (let y = r.y0; y <= r.y1; y++) {
            for (let x = r.x0; x <= r.x1; x++) {
                if (!RIFT_AT.has(key(x, y))) {
                    RIFT_AT.set(key(x, y), island);
                }
            }
        }
    }
}

function riftCharAt(x: number, y: number): string {
    return RIFT_AT.get(key(x, y))?.char ?? ".";
}

// Where Ocellus stands ahead of you through the chase, in turn: the first fork, the first meeting,
// the second fork, the second meeting and the last island; the portal's middle, its tile's south
// edge's middle; and the braziers over the void off the bends' outer corners
const RIFT_PERCHES: Tile[] = [RIFT_FORK_1, RIFT_MEET_1, RIFT_FORK_2, RIFT_MEET_2, RIFT_END];
const RIFT_PORTAL = { x: RIFT_END.x + 0.5, y: RIFT_END.y - 2 + 0.2 };
const RIFT_BRAZIERS: Tile[] = [
    { x: RIFT_BEND_1.x + 3, y: RIFT_BEND_1.y + 3 },
    { x: RIFT_BEND_2.x + 3, y: RIFT_BEND_2.y - 3 },
    { x: RIFT_BEND_3.x - 3, y: RIFT_BEND_3.y + 3 },
    { x: RIFT_START.x - 3, y: RIFT_START.y + 3 },
];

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
const RIFT_RECTS = [
    ...RIFT_ISLANDS.flatMap((island) => island.rects),
    ...RIFT_BRAZIERS.map((b) => ({ x0: b.x, y0: b.y, x1: b.x, y1: b.y })),
];
const RIFT_BOX: Rect = {
    x0: Math.min(...RIFT_RECTS.map((r) => r.x0)) - 1,
    y0: Math.min(...RIFT_RECTS.map((r) => r.y0)) - 1,
    x1: Math.max(...RIFT_RECTS.map((r) => r.x1)) + 1,
    y1: Math.max(...RIFT_RECTS.map((r) => r.y1)) + 1,
};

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
// each turned as the real room's
export const ARCHIVE_BRAZIER = 62894;
export const ARCHIVE_BRAZIER_FLAME = 62895;
const BRAZIERS = CORNERS.map(({ sx, sy }, i) => ({
    x: sx * BRAZIER_AT,
    y: sy * BRAZIER_AT,
    rotation: [2, 1, 3, 0][i],
}));

// The locs the map lays for the Archive and the Rift, at arena tiles: [id, type, rotation, x, y]
export function archiveRoomLocs(): [
    id: number,
    type: number,
    rotation: number,
    x: number,
    y: number,
][] {
    const LOC_NORMAL = 10;
    const LOC_FLOOR_DECORATION = 22;
    return [
        ...WALLS.map(
            ([id, x, y, rotation]) =>
                [id, LOC_NORMAL, rotation, MID_X + x, MID_Y + y] as [
                    number,
                    number,
                    number,
                    number,
                    number,
                ],
        ),
        ...[
            ...BRAZIERS.map((b) => ({ ...b, x: MID_X + b.x, y: MID_Y + b.y })),
            ...RIFT_BRAZIERS.map((b, i) => ({ ...b, rotation: i })),
        ].flatMap(({ x, y, rotation }) => [
            [ARCHIVE_BRAZIER, LOC_FLOOR_DECORATION, rotation, x, y] as [
                number,
                number,
                number,
                number,
                number,
            ],
            [ARCHIVE_BRAZIER_FLAME, LOC_NORMAL, 0, x, y] as [
                number,
                number,
                number,
                number,
                number,
            ],
        ]),
    ];
}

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
    pillars: PILLARS.map((p) => ({ x: MID_X + p.x, y: MID_Y + p.y })),
    braziers: BRAZIERS.map((b) => ({ x: MID_X + b.x, y: MID_Y + b.y })),
    box: ROOM_BOX,
};
export const ARCHIVE_RIFT = {
    islands: RIFT_ISLANDS,
    start: RIFT_START,
    end: RIFT_END,
    box: RIFT_BOX,
    // Where Ocellus stands ahead of you, in turn; the portal out (world tiles' fraction: its
    // middle); the braziers off the bends
    perches: RIFT_PERCHES,
    portal: RIFT_PORTAL,
    braziers: RIFT_BRAZIERS,
};
