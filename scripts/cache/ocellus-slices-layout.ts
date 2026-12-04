// Lays out the Archive's slices prototype (content/ocellusSlices.ts) from the real room's pieces,
// and writes src/game/content/ocellusSlicesLayout.ts: the floor's ascii, a character a tile, and
// where each piece goes. Needs the cache. Run it again after changing the layout below:
//
//   bun run scripts/cache/ocellus-slices-layout.ts
//
// The real room (map square 64,88, level 1) is a circle of eight slices (WALLKIT_ARCHIVE03_SLICE01
// and its mirror _M, 9 by 12), two to each quadrant, a straight (3 by 11) between each pair of
// quadrants out from the centre (5 by 5 on a 3 by 3 loc). Each quadrant breaks as three pieces
// of its own (SLICE_COLLAPSE_<quadrant>_01 to 03), placed unturned: found here by their raised
// rims, they cover its two slices exactly. A straight breaks as its STRAIGHT_COLLAPSE (cracking)
// and then its CRACK_EMPTY (collapsing), on its own footprint, unturned, as their animations
// turn them.
//
// Ours keeps each piece as the real room has it, moved: the quadrants pushed out along their
// diagonals over the void, the straights out from the centre, a plateau of our own tiles round
// the centre with a ruined pillar at each corner, and a bridge of our tiles (a ramp) from each
// quadrant to each straight beside it. A tile's floor where three of its four quarters are the
// piece's flat top; a quadrant's tile is the part's that covers most of it.
import fs from "node:fs";

import { GAME_CACHE_NAME } from "../../src/game/cache";
import { CacheSystem } from "../../src/rs/cache/CacheSystem";
import { getCacheLoaderFactory } from "../../src/rs/cache/loader/CacheLoaderFactory";
import { LocModelLoader } from "../../src/rs/config/loctype/LocModelLoader";
import { LocModelType } from "../../src/rs/config/loctype/LocModelType";
import { loadCache, loadCacheInfos } from "./load-util";

const OUT = "src/game/content/ocellusSlicesLayout.ts";

const cacheInfo = loadCacheInfos().find((c) => c.name === GAME_CACHE_NAME)!;
const loaded = loadCache(cacheInfo);
const factory = getCacheLoaderFactory(cacheInfo, CacheSystem.fromFiles(loaded.type, loaded.files));
const models = factory.getModelLoader();
const locs = factory.getLocTypeLoader();
const seqs = factory.getSeqTypeLoader();
const locModels = new LocModelLoader(
    locs,
    models,
    factory.getTextureLoader(),
    seqs,
    factory.getSeqFrameLoader(),
    factory.getSkeletalSeqLoader(),
);

// Half tiles
const C = 64;

type Loc = { loc: number; x: number; y: number; turn: number };

// The real room's pieces (square-64-88's dump), as the map places them
const SLICE = 62924;
const SLICE_M = 62925;
const STRAIGHTS = [62927, 62928];
const CENTRE = 62955;
type Quadrant = "sw" | "nw" | "ne" | "se";
const REAL: Record<Quadrant, { whole: Loc[]; parts: Loc[]; seq: number }> = {
    sw: {
        whole: [
            { loc: SLICE, x: 21, y: 28, turn: 0 },
            { loc: SLICE_M, x: 18, y: 31, turn: 1 },
        ],
        // inner, then the outer two
        parts: [
            { loc: 62939, x: 23, y: 33, turn: 0 },
            { loc: 62937, x: 21, y: 28, turn: 0 },
            { loc: 62938, x: 18, y: 32, turn: 0 },
        ],
        seq: 15030,
    },
    nw: {
        whole: [
            { loc: SLICE, x: 18, y: 43, turn: 1 },
            { loc: SLICE_M, x: 21, y: 43, turn: 2 },
        ],
        parts: [
            { loc: 62942, x: 23, y: 42, turn: 0 },
            { loc: 62940, x: 18, y: 43, turn: 0 },
            { loc: 62941, x: 22, y: 49, turn: 0 },
        ],
        seq: 15031,
    },
    ne: {
        whole: [
            // the real room has the _OFFSET slice here, a tile north: the same, without its offset
            { loc: SLICE, x: 33, y: 43, turn: 2 },
            { loc: SLICE_M, x: 33, y: 43, turn: 3 },
        ],
        parts: [
            { loc: 62945, x: 32, y: 42, turn: 0 },
            { loc: 62943, x: 33, y: 49, turn: 0 },
            { loc: 62944, x: 39, y: 43, turn: 0 },
        ],
        seq: 15032,
    },
    se: {
        whole: [
            { loc: SLICE, x: 33, y: 31, turn: 3 },
            { loc: SLICE_M, x: 33, y: 28, turn: 0 },
        ],
        parts: [
            { loc: 62948, x: 32, y: 33, turn: 0 },
            { loc: 62946, x: 39, y: 31, turn: 0 },
            { loc: 62947, x: 33, y: 28, turn: 0 },
        ],
        seq: 15033,
    },
};
type Straight = "n" | "e" | "s" | "w";
// Each straight, and what it breaks as: its cracking loc and seq (CRACKING_IDLE), then its empty
// loc collapsing (CRACKING_COLLAPSING). 01 to 04 are south, west, north and east, by which end
// their animations put the rim at.
const REAL_STRAIGHTS: Record<
    Straight,
    { whole: Loc; crack: number; idle: number; empty: number; collapse: number }
> = {
    s: {
        whole: { loc: STRAIGHTS[0], x: 30, y: 28, turn: 0 },
        crack: 62929,
        idle: 15038,
        empty: 62933,
        collapse: 15042,
    },
    w: {
        whole: { loc: STRAIGHTS[1], x: 18, y: 40, turn: 1 },
        crack: 62930,
        idle: 15039,
        empty: 62934,
        collapse: 15043,
    },
    n: {
        whole: { loc: STRAIGHTS[0], x: 30, y: 44, turn: 2 },
        crack: 62931,
        idle: 15040,
        empty: 62935,
        collapse: 15044,
    },
    e: {
        whole: { loc: STRAIGHTS[1], x: 34, y: 40, turn: 3 },
        crack: 62932,
        idle: 15041,
        empty: 62936,
        collapse: 15045,
    },
};
const REAL_CENTRE: Loc = { loc: CENTRE, x: 30, y: 40, turn: 2 };

// Ours, in the real room's tiles: how far each moves, and the heights (tiles)
const PUSH: Record<Quadrant, [number, number]> = {
    sw: [-3, -3],
    nw: [-3, 3],
    ne: [3, 3],
    se: [3, -3],
};
const STRAIGHT_PUSH: Record<Straight, [number, number]> = {
    n: [0, 2],
    e: [2, 0],
    s: [0, -2],
    w: [-2, 0],
};
const LEVEL = 0.5;
const HEIGHT: Record<Quadrant, number> = { sw: -0.25, nw: 1, ne: 1.25, se: 0 };
// The plateau round the centre (both ends in), and its ruins
const PLATEAU = { x0: 27, y0: 37, x1: 35, y1: 45 };
const RUINS = [
    [27, 37],
    [35, 37],
    [27, 45],
    [35, 45],
];
// The bridges: from each quadrant to each straight beside it, 3 wide, this many tiles out from
// the plateau's edge along the straight
const BRIDGE_OUT = 3;
// The floor's box in the real room's tiles (both ends in): everything, and a tile round it
const BOX = { x0: 13, y0: 23, x1: 49, y1: 59 };

// A model's top, as half tile cells from its origin: 1 its flat top (within a third of a tile of
// the highest flat), 2 its raised rim
function topCells(modelId: number): Map<string, number> {
    const md: any = models.getModel(modelId);
    const X = md.verticesX;
    const Y = md.verticesY;
    const Z = md.verticesZ;
    const out = new Map<string, number>();
    for (let f = 0; f < md.faceCount; f++) {
        const a = md.indices1[f];
        const b = md.indices2[f];
        const c = md.indices3[f];
        const ux = X[b] - X[a];
        const uy = Y[b] - Y[a];
        const uz = Z[b] - Z[a];
        const vx = X[c] - X[a];
        const vy = Y[c] - Y[a];
        const vz = Z[c] - Z[a];
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        if (Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1) < 0.8) {
            continue;
        }
        const d = (Z[b] - Z[c]) * (X[a] - X[c]) + (X[c] - X[b]) * (Z[a] - Z[c]);
        if (d === 0) {
            continue;
        }
        const gx0 = Math.floor(Math.min(X[a], X[b], X[c]) / C);
        const gx1 = Math.floor(Math.max(X[a], X[b], X[c]) / C);
        const gz0 = Math.floor(Math.min(Z[a], Z[b], Z[c]) / C);
        const gz1 = Math.floor(Math.max(Z[a], Z[b], Z[c]) / C);
        for (let gx = gx0; gx <= gx1; gx++) {
            for (let gz = gz0; gz <= gz1; gz++) {
                const px = (gx + 0.5) * C;
                const pz = (gz + 0.5) * C;
                const l1 = ((Z[b] - Z[c]) * (px - X[c]) + (X[c] - X[b]) * (pz - Z[c])) / d;
                const l2 = ((Z[c] - Z[a]) * (px - X[c]) + (X[a] - X[c]) * (pz - Z[c])) / d;
                const l3 = 1 - l1 - l2;
                if (l1 < -0.01 || l2 < -0.01 || l3 < -0.01) {
                    continue;
                }
                const y = l1 * Y[a] + l2 * Y[b] + l3 * Y[c];
                if (y < -900 || y > -700) {
                    continue;
                }
                const k = gx + "," + gz;
                const cls = y < -800 ? 2 : 1;
                out.set(k, Math.max(out.get(k) ?? 0, cls));
            }
        }
    }
    return out;
}

function size(locId: number): [number, number] {
    const l = locs.load(locId);
    return [l.sizeX, l.sizeY];
}

// A loc's top on the world grid, as half tile cells (world tiles * 2): the map's way, turned a
// quarter clockwise each turn ((x, z) to (z, -x)), centred on its footprint
function placeTop(at: Loc): Map<string, number> {
    const l: any = locs.load(at.loc);
    const modelId = (l.models as number[][]).flat()[0];
    const [sx, sy] = at.turn & 1 ? [l.sizeY, l.sizeX] : [l.sizeX, l.sizeY];
    const cx = at.x * 128 + sx * 64;
    const cz = at.y * 128 + sy * 64;
    const out = new Map<string, number>();
    for (const [k, cls] of topCells(modelId)) {
        const [gx, gz] = k.split(",").map(Number);
        let x = (gx + 0.5) * C;
        let z = (gz + 0.5) * C;
        for (let i = 0; i < at.turn; i++) {
            const t = x;
            x = z;
            z = -t;
        }
        out.set(Math.floor((cx + x) / C) + "," + Math.floor((cz + z) / C), cls);
    }
    return out;
}

// Tiles (real room) where three of the four quarters are flat top
function floorTiles(tops: Map<string, number>[]): Map<string, number[]> {
    const counts = new Map<string, number[]>();
    tops.forEach((top, n) => {
        for (const [k, cls] of top) {
            if (cls !== 1) {
                continue;
            }
            const [hx, hz] = k.split(",").map(Number);
            const t = Math.floor(hx / 2) + "," + Math.floor(hz / 2);
            const c = counts.get(t) ?? new Array(tops.length).fill(0);
            c[n]++;
            counts.set(t, c);
        }
    });
    for (const [t, c] of counts) {
        if (c.reduce((a, b) => a + b, 0) < 3) {
            counts.delete(t);
        }
    }
    return counts;
}

// When a fall's pieces have dropped away: the first frame with under a third of what was at the
// top still there, in seconds
function droppedAt(locId: number, seqId: number): number {
    const lt = locs.load(locId);
    const seq: any = seqs.load(seqId);
    let t = 0;
    let first = -1;
    for (let fr = 0; fr < seq.frameIds.length; fr++) {
        const m: any = locModels.getModelAnimated(lt, LocModelType.NORMAL, 0, seqId, fr);
        let up = 0;
        for (let i = 0; i < m.verticesCount; i++) {
            if (Math.abs(m.verticesY[i]) < 128) {
                up++;
            }
        }
        if (first < 0) {
            first = up;
        } else if (up < first / 3) {
            return Math.round((t / 50) * 100) / 100;
        }
        t += seq.frameLengths[fr] || 1;
    }
    return t / 50;
}

const shift = (at: Loc, [dx, dy]: [number, number]): Loc => ({ ...at, x: at.x + dx, y: at.y + dy });
const W = BOX.x1 - BOX.x0 + 1;
const H = BOX.y1 - BOX.y0 + 1;
const rows: string[][] = Array.from({ length: H }, () => new Array(W).fill("."));
const heights: number[][] = Array.from({ length: H }, () => new Array(W).fill(LEVEL));
const set = (x: number, y: number, ch: string, h?: number) => {
    const lx = x - BOX.x0;
    const ly = y - BOX.y0;
    if (lx < 0 || ly < 0 || lx >= W || ly >= H) {
        throw new Error(`${x},${y} is out of the box`);
    }
    rows[ly][lx] = ch;
    if (h !== undefined) {
        heights[ly][lx] = h;
    }
};
const get = (x: number, y: number) => rows[y - BOX.y0]?.[x - BOX.x0] ?? ".";
// Floor tiles from the box's south-west corner, and world tiles are the floor's x0, y0 on
const local = (at: Loc) => ({ ...at, x: at.x - BOX.x0, y: at.y - BOX.y0 });

const QUADRANT_CHARS: Record<Quadrant, string> = { sw: "abc", nw: "def", ne: "ghi", se: "jkl" };
// A straight's three bands, from the centre out: they go one after another, as its collapse runs
// out along it (seconds into CRACKING_COLLAPSING each band's dropped, from bands.ts's probe)
const STRAIGHT_CHARS: Record<Straight, string> = { n: "NOQ", e: "EFG", s: "STU", w: "WXY" };
const BAND_AT = [0.3, 0.6, 1];
const pieces: unknown[] = [];

for (const q of Object.keys(REAL) as Quadrant[]) {
    const real = REAL[q];
    const parts = real.parts.map((at) => shift(at, PUSH[q]));
    const whole = real.whole.map((at) => shift(at, PUSH[q]));
    const tiles = floorTiles(parts.map(placeTop));
    const wholeTiles = floorTiles(whole.map(placeTop));
    let differ = 0;
    for (const t of tiles.keys()) {
        if (!wholeTiles.has(t)) {
            differ++;
        }
    }
    for (const t of wholeTiles.keys()) {
        if (!tiles.has(t)) {
            differ++;
        }
    }
    for (const [t, c] of tiles) {
        const [x, y] = t.split(",").map(Number);
        set(x, y, QUADRANT_CHARS[q][c.indexOf(Math.max(...c))], HEIGHT[q]);
    }
    const at = parts.map((part) => droppedAt(part.loc, real.seq));
    console.log(
        `${q}: ${tiles.size} tiles (${differ} differ from its whole slices'), parts fall ${at.join(" / ")} s in`,
    );
    pieces.push({
        name: q,
        group: `quadrant_${q}`,
        height: HEIGHT[q],
        whole: whole.map((w) => ({ ...local(w), size: size(w.loc) })),
        parts: parts.map((part, i) => ({
            group: `quadrant_${q}_${i}`,
            fall: { ...local(part), size: size(part.loc), seq: real.seq, at: at[i] },
        })),
        // the inner part's tiles first, the outer two's as long after as their pieces fall after
        fall: parts.map((_, i) => ({
            kind: "drop",
            group: `quadrant_${q}_${i}`,
            forever: true,
            delay: Math.round((at[i] - Math.min(...at)) * 100) / 100,
        })),
    });
}

for (const s of Object.keys(REAL_STRAIGHTS) as Straight[]) {
    const real = REAL_STRAIGHTS[s];
    const whole = shift(real.whole, STRAIGHT_PUSH[s]);
    const tiles = floorTiles([placeTop(whole)]);
    // Its tiles' distance from the centre, cut in three
    const out = [...tiles.keys()].map((t) => {
        const [x, y] = t.split(",").map(Number);
        return { x, y, d: Math.abs(x - 31) + Math.abs(y - 41) };
    });
    const near = Math.min(...out.map((t) => t.d));
    const far = Math.max(...out.map((t) => t.d));
    for (const t of out) {
        const band = Math.min(2, Math.floor(((t.d - near) / (far - near + 1)) * 3));
        set(t.x, t.y, STRAIGHT_CHARS[s][band], LEVEL);
    }
    // The cracking and the empty are its footprint unturned (their animations turn them)
    const crack = { loc: real.crack, x: whole.x, y: whole.y, turn: 0 };
    const empty = { loc: real.empty, x: whole.x, y: whole.y, turn: 0 };
    console.log(
        `straight ${s}: ${tiles.size} tiles, gone ${droppedAt(real.empty, real.collapse)} s in`,
    );
    pieces.push({
        name: `straight ${s}`,
        group: `straight_${s}`,
        height: LEVEL,
        whole: [{ ...local(whole), size: size(whole.loc) }],
        parts: [
            {
                group: `straight_${s}`,
                warn: { ...local(crack), size: size(crack.loc), seq: real.idle },
                fall: {
                    ...local(empty),
                    size: size(empty.loc),
                    seq: real.collapse,
                    at: BAND_AT[0],
                },
            },
        ],
        fall: BAND_AT.map((at, band) => ({
            kind: "drop",
            group: `straight_${s}_${band}`,
            forever: true,
            delay: Math.round((at - BAND_AT[0]) * 100) / 100,
        })),
    });
}

// The plateau, then the centre over it, and the ruins at its corners
for (let y = PLATEAU.y0; y <= PLATEAU.y1; y++) {
    for (let x = PLATEAU.x0; x <= PLATEAU.x1; x++) {
        if (get(x, y) === ".") {
            set(x, y, "p", LEVEL);
        }
    }
}
const centreTiles = floorTiles([placeTop(REAL_CENTRE)]);
for (const t of centreTiles.keys()) {
    const [x, y] = t.split(",").map(Number);
    set(x, y, "H", LEVEL);
}
pieces.push({
    name: "centre",
    group: "heart",
    height: LEVEL,
    whole: [{ ...local(REAL_CENTRE), size: size(REAL_CENTRE.loc) }],
    parts: [],
});
for (const [x, y] of RUINS) {
    set(x, y, "R", LEVEL);
}

// The bridges: across the void from a straight's side to the quadrant beside it, a ramp from the
// straight's level to the quadrant's, 3 wide, BRIDGE_OUT tiles past the plateau's edge
type Ramp = { x0: number; y0: number; x1: number; y1: number; height: number; ramp?: string };
const ramps: Ramp[] = [];
const ADJ: [Quadrant, Straight][] = [
    ["sw", "s"],
    ["sw", "w"],
    ["nw", "w"],
    ["nw", "n"],
    ["ne", "n"],
    ["ne", "e"],
    ["se", "e"],
    ["se", "s"],
];
const QSIGN: Record<Quadrant, [number, number]> = {
    sw: [-1, -1],
    nw: [-1, 1],
    ne: [1, 1],
    se: [1, -1],
};
for (const [q, s] of ADJ) {
    const [qx, qy] = QSIGN[q];
    const chars = QUADRANT_CHARS[q];
    const along = s === "n" || s === "s" ? "y" : "x";
    // Across the straight: the way to the quadrant (x for a north-south straight)
    const mid = { x: 31, y: 41 };
    const lane: [number, number][] = [];
    for (let k = -1; k <= 1; k++) {
        // the lane's three rows, BRIDGE_OUT past the plateau's edge
        const out =
            along === "y"
                ? (qy > 0 ? PLATEAU.y1 : PLATEAU.y0) + qy * (BRIDGE_OUT + 1 + k)
                : (qx > 0 ? PLATEAU.x1 : PLATEAU.x0) + qx * (BRIDGE_OUT + 1 + k);
        lane.push(along === "y" ? [mid.x, out] : [out, mid.y]);
    }
    // Walk from the straight's side out towards the quadrant, over the void
    const step = along === "y" ? [qx, 0] : [0, qy];
    const span: [number, number][][] = [];
    for (const [sx, sy] of lane) {
        let x = sx;
        let y = sy;
        while (STRAIGHT_CHARS[s].includes(get(x, y))) {
            x += step[0];
            y += step[1];
        }
        const gap: [number, number][] = [];
        while (get(x, y) === "." && gap.length < 8) {
            gap.push([x, y]);
            x += step[0];
            y += step[1];
        }
        if (!chars.includes(get(x, y))) {
            throw new Error(
                `the ${q}-${s} bridge from ${sx},${sy} meets ${get(x, y)} at ${x},${y}`,
            );
        }
        span.push(gap);
    }
    const from = LEVEL;
    const to = HEIGHT[q];
    const dir =
        to === from
            ? undefined
            : along === "y"
              ? qx > 0 === to > from
                  ? "east"
                  : "west"
              : qy > 0 === to > from
                ? "north"
                : "south";
    for (const gap of span) {
        gap.forEach(([x, y], i) => {
            const h = from + ((to - from) * (i + 0.5)) / gap.length;
            set(x, y, "r", h);
            ramps.push({
                x0: x - BOX.x0,
                y0: y - BOX.y0,
                x1: x - BOX.x0,
                y1: y - BOX.y0,
                height: h,
                ramp: dir,
            });
        });
    }
    console.log(`bridge ${q}-${s}: ${span.map((g) => g.length).join("/")} tiles across`);
}

const ascii = rows.map((row) => row.join("")).reverse();
console.log(ascii.join("\n"));

const header = `// Written by scripts/cache/ocellus-slices-layout.ts (the cache's pieces, laid out): don't edit.
// The Archive's slices prototype's floor (content/ocellusSlices.ts), in floor tiles from its
// box's south-west corner: its ascii (north row first) and where its pieces go.
import type { FloorPieceDef } from "./types";
`;
const body = `
export const OCELLUS_SLICES_SIZE = { x: ${W}, y: ${H} };
// Where the real room's centre tile is, in the box (the room's tile 31, 41)
export const OCELLUS_SLICES_MIDDLE = { x: ${31 - BOX.x0}, y: ${41 - BOX.y0} };
// a, b, c: the south-west quadrant's parts (inner, outer south, outer west); d to f north-west's;
// g to i north-east's; j to l south-east's. NOQ, EFG, STU, WXY the straights' bands from the\n// centre out; H the centre; p the plateau;
// R its ruins; r the bridges
export const OCELLUS_SLICES_ASCII: string[] = ${JSON.stringify(ascii, null, 4)};
export const OCELLUS_SLICES_LEVEL = ${LEVEL};
export const OCELLUS_SLICES_HEIGHTS: Record<string, number> = ${JSON.stringify({ ...Object.fromEntries((Object.keys(HEIGHT) as Quadrant[]).flatMap((q) => [...QUADRANT_CHARS[q]].map((ch) => [ch, HEIGHT[q]]))) })};
export const OCELLUS_SLICES_RAMPS: { x0: number; y0: number; x1: number; y1: number; height: number; ramp?: "north" | "east" | "south" | "west" }[] = ${JSON.stringify(ramps)};
export const OCELLUS_SLICES_PIECES: FloorPieceDef[] = ${JSON.stringify(pieces, null, 4)};
`;
fs.writeFileSync(OUT, header + body);
console.log(`wrote ${OUT}`);

// ---- The kit as the real room has it, for Ocellus's arena (scaperune/maps/archiveHeart.ts) ----
//
// Each quadrant and straight where the real room has it, in tiles from the room's centre tile
// (31, 41): its floor tiles (the part or band each is) and its locs. The arena moves each as one.
const KIT_OUT = "src/game/scaperune/maps/archiveSlices.ts";
const CENTRE_TILE = { x: 31, y: 41 };
const rel = (at: Loc) => ({ ...at, x: at.x - CENTRE_TILE.x, y: at.y - CENTRE_TILE.y });
const kitQuadrants: Record<string, unknown> = {};
for (const q of Object.keys(REAL) as Quadrant[]) {
    const real = REAL[q];
    const tiles = floorTiles(real.parts.map(placeTop));
    const at = real.parts.map((part) => droppedAt(part.loc, real.seq));
    kitQuadrants[q] = {
        tiles: [...tiles]
            .map(([t, c]) => {
                const [x, y] = t.split(",").map(Number);
                return [x - CENTRE_TILE.x, y - CENTRE_TILE.y, c.indexOf(Math.max(...c))];
            })
            .sort((a, b) => a[1] - b[1] || a[0] - b[0]),
        whole: real.whole.map((w) => ({ ...rel(w), size: size(w.loc) })),
        parts: real.parts.map((part, i) => ({
            ...rel(part),
            size: size(part.loc),
            seq: real.seq,
            at: at[i],
        })),
    };
}
const kitStraights: Record<string, unknown> = {};
for (const s of Object.keys(REAL_STRAIGHTS) as Straight[]) {
    const real = REAL_STRAIGHTS[s];
    const tiles = floorTiles([placeTop(real.whole)]);
    const out = [...tiles.keys()].map((t) => {
        const [x, y] = t.split(",").map(Number);
        return { x, y, d: Math.abs(x - CENTRE_TILE.x) + Math.abs(y - CENTRE_TILE.y) };
    });
    const near = Math.min(...out.map((t) => t.d));
    const far = Math.max(...out.map((t) => t.d));
    kitStraights[s] = {
        tiles: out
            .map((t) => [
                t.x - CENTRE_TILE.x,
                t.y - CENTRE_TILE.y,
                Math.min(2, Math.floor(((t.d - near) / (far - near + 1)) * 3)),
            ])
            .sort((a, b) => a[1] - b[1] || a[0] - b[0]),
        whole: { ...rel(real.whole), size: size(real.whole.loc) },
        crack: {
            ...rel({ ...real.whole, loc: real.crack, turn: 0 }),
            size: size(real.crack),
            seq: real.idle,
        },
        empty: {
            ...rel({ ...real.whole, loc: real.empty, turn: 0 }),
            size: size(real.empty),
            seq: real.collapse,
            at: BAND_AT[0],
        },
    };
}
const kit = `// Written by scripts/cache/ocellus-slices-layout.ts (the cache's pieces as the real room has them):
// don't edit. The Fractured Archive's floor kit for Ocellus's arena (archiveHeart.ts): each
// quadrant (two slices, breaking as its three SLICE_COLLAPSE pieces) and straight (cracking, then
// collapsing) where the real room (map square 64,88) has it, in tiles from the room's centre tile.
// tiles: [x, y, part] (a quadrant's part: 0 the inner piece, 1 and 2 the outer; a straight's
// band, 0 to 2 from the centre out). A loc's x and y are its footprint's south-west tile, its size
// unturned. at: seconds into its seq its piece has dropped away.

export type ArchiveKitLoc = {
    loc: number;
    x: number;
    y: number;
    turn: number;
    size: [number, number];
    seq?: number;
    at?: number;
};
export type ArchiveKitQuadrant = {
    tiles: [number, number, number][];
    whole: ArchiveKitLoc[];
    parts: (ArchiveKitLoc & { seq: number; at: number })[];
};
export type ArchiveKitStraight = {
    tiles: [number, number, number][];
    whole: ArchiveKitLoc;
    crack: ArchiveKitLoc & { seq: number };
    empty: ArchiveKitLoc & { seq: number; at: number };
};

// Seconds into a straight's CRACKING_COLLAPSING each band's dropped away, from the centre out
export const ARCHIVE_STRAIGHT_BANDS = ${JSON.stringify(BAND_AT)};
export const ARCHIVE_KIT_QUADRANTS: Record<"sw" | "nw" | "ne" | "se", ArchiveKitQuadrant> = ${JSON.stringify(kitQuadrants)};
export const ARCHIVE_KIT_STRAIGHTS: Record<"n" | "e" | "s" | "w", ArchiveKitStraight> = ${JSON.stringify(kitStraights)};
export const ARCHIVE_KIT_CENTRE: ArchiveKitLoc = ${JSON.stringify({ ...rel(REAL_CENTRE), size: size(REAL_CENTRE.loc) })};
`;
fs.writeFileSync(KIT_OUT, kit);
console.log(`wrote ${KIT_OUT}`);
