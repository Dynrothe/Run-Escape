// The Rift (docs/design/ocellus.md, 16.3 and 16.13): the chase's way of islands through the void,
// laid afresh for every run from the run's seed. Its floor is a box of our tiles (RIFT_AREA, the
// map's), and the run keeps only those of the way it lays here (FloorDef.carve): uneven islands of
// the Archive's stone, offset from each other and joined by necks of the gap's rocks of every
// width, from the start (north) to the portal (south), forking twice into a long way round and a
// short, narrower way across that meet again.
//
// All in arena tiles (the map's own, 0 from its south-west corner), y north.

export type RiftWay = "trunk" | "long" | "short";

export type RiftTile = {
    x: number;
    y: number;
    way: RiftWay;
    // A fork, a bend or a meeting: the way turns across it, so no debris falls on it
    junction: boolean;
    // A rock of a neck between islands, not an island's stone
    neck: boolean;
    // Which island (or neck's island) it's of, in the order laid: islands take turns lighter and
    // darker
    island: number;
};

export type RiftLayout = {
    tiles: RiftTile[];
    start: { x: number; y: number };
    end: { x: number; y: number };
    // Where he stands ahead of you, in turn: each fork, each meeting, and the end
    perches: { x: number; y: number }[];
    // The walk (as a person walks it: 8-way, a diagonal 1.41) from the start's back to the end's
    // south edge, by the short ways and by the long
    shortest: number;
    longest: number;
    // How many layouts were tried for this one
    tries: number;
};

type Tile = { x: number; y: number };
type Rect = { x0: number; y0: number; x1: number; y1: number };

// The box its tiles are in (the map's floor there), the start (where you come out of his portal)
// and the end (his portal out at its south edge): the same every run, so the map, the place and
// the portal stand where they are
export const RIFT_AREA: Rect = { x0: 8, y0: 95, x1: 52, y1: 162 };
export const RIFT_START: Tile = { x: 16, y: 158 };
export const RIFT_END: Tile = { x: 12, y: 98 };
// The start and the end, 5 by 5
const END_HALF = 2;

// The walks it keeps to: the short ways' from the start to the portal, and the long ways' a little
// more (each long way round this much longer than its short way across, both forks together)
const SHORTEST = [92, 110];
const LONGER = [8, 18];
// Tiles of void kept between a short way and the rest (but near a fork, a bend or a meeting)
const APART = 1;
const NEAR_JUNCTION = 4.5;
const TRIES = 200;

const key = (x: number, y: number) => x + "," + y;

// One try at a layout; undefined if it broke a rule
function tryLay(random: () => number): RiftLayout | undefined {
    const range = (a: number, b: number) => a + (b - a) * random();
    const int = (a: number, b: number) => Math.floor(range(a, b + 1));
    const tiles = new Map<string, RiftTile>();
    let islands = 0;
    const inArea = (x: number, y: number) =>
        x > RIFT_AREA.x0 && x < RIFT_AREA.x1 && y > RIFT_AREA.y0 && y < RIFT_AREA.y1;
    // A tile of an island or a neck: the first laid keeps it, but a neck's rock under an island
    // is the island's stone
    const put = (
        x: number,
        y: number,
        way: RiftWay,
        junction: boolean,
        neck: boolean,
        island: number,
    ) => {
        const k = key(x, y);
        const there = tiles.get(k);
        if (!there) {
            tiles.set(k, { x, y, way, junction, neck, island });
        } else if (there.neck && !neck) {
            tiles.set(k, { ...there, neck: false, island, junction: there.junction || junction });
        } else if (junction && !there.junction) {
            there.junction = true;
        }
    };
    // An island: an uneven blob round its middle, an ellipse and a lobe off it
    const blob = (c: Tile, rx: number, ry: number, way: RiftWay, junction: boolean) => {
        const island = islands++;
        const lobe = {
            x: c.x + range(-1.6, 1.6),
            y: c.y + range(-1.6, 1.6),
            r: Math.min(rx, ry) * range(0.55, 0.85),
        };
        for (let y = Math.floor(c.y - ry - 2); y <= Math.ceil(c.y + ry + 2); y++) {
            for (let x = Math.floor(c.x - rx - 2); x <= Math.ceil(c.x + rx + 2); x++) {
                const ex = (x + 0.5 - (c.x + 0.5)) / rx;
                const ey = (y + 0.5 - (c.y + 0.5)) / ry;
                const inLobe = Math.hypot(x - lobe.x, y - lobe.y) <= lobe.r;
                if (ex * ex + ey * ey <= 1 || inLobe) {
                    put(x, y, way, junction, false, island);
                }
            }
        }
        return island;
    };
    // A square island (the start and the end)
    const square = (c: Tile, way: RiftWay) => {
        const island = islands++;
        for (let y = c.y - END_HALF; y <= c.y + END_HALF; y++) {
            for (let x = c.x - END_HALF; x <= c.x + END_HALF; x++) {
                put(x, y, way, true, false, island);
            }
        }
    };
    // A neck of rocks from one middle to another, so many tiles across: every tile whose middle
    // is that near the line, and a tile at each corner the line cuts, so it's walked 4-way
    const neck = (a: Tile, b: Tile, width: number, way: RiftWay, island: number) => {
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const steps = Math.max(1, Math.ceil(length * 4));
        let last: Tile | undefined;
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const px = a.x + 0.5 + (b.x - a.x) * t;
            const py = a.y + 0.5 + (b.y - a.y) * t;
            const cx = Math.floor(px);
            const cy = Math.floor(py);
            if (last && last.x !== cx && last.y !== cy) {
                put(cx, last.y, way, false, true, island);
            }
            last = { x: cx, y: cy };
            const half = width / 2;
            for (let y = Math.floor(py - half - 1); y <= Math.ceil(py + half + 1); y++) {
                for (let x = Math.floor(px - half - 1); x <= Math.ceil(px + half + 1); x++) {
                    if (
                        (x === cx && y === cy) ||
                        (width > 1.2 && Math.hypot(x + 0.5 - px, y + 0.5 - py) <= half)
                    ) {
                        put(x, y, way, false, true, island);
                    }
                }
            }
        }
    };
    // Islands along a way through these points (the first and last junctions already laid),
    // each a neck from the last, so many tiles apart and offset from its line
    const chain = (points: Tile[], way: RiftWay) => {
        const narrow = way === "short";
        const legs: { a: Tile; b: Tile; length: number }[] = [];
        for (let k = 0; k + 1 < points.length; k++) {
            const a = points[k];
            const b = points[k + 1];
            legs.push({ a, b, length: Math.hypot(b.x - a.x, b.y - a.y) });
        }
        const total = legs.reduce((sum, leg) => sum + leg.length, 0);
        const pointAt = (d: number) => {
            for (const leg of legs) {
                if (d <= leg.length || leg === legs[legs.length - 1]) {
                    const t = Math.min(1, d / leg.length);
                    const nx = -(leg.b.y - leg.a.y) / leg.length;
                    const ny = (leg.b.x - leg.a.x) / leg.length;
                    return {
                        x: leg.a.x + (leg.b.x - leg.a.x) * t,
                        y: leg.a.y + (leg.b.y - leg.a.y) * t,
                        nx,
                        ny,
                    };
                }
                d -= leg.length;
            }
            return { ...points[points.length - 1], nx: 0, ny: 0 };
        };
        const centres: Tile[] = [points[0]];
        let d = range(3, 4.5);
        for (;;) {
            const gap = narrow ? range(3.4, 5.2) : range(4.6, 7.2);
            if (d + gap * 0.6 > total) {
                break;
            }
            const p = pointAt(d);
            const off = narrow ? range(-1.8, 1.8) : range(-1.2, 1.2);
            centres.push({ x: Math.round(p.x + p.nx * off), y: Math.round(p.y + p.ny * off) });
            d += gap;
        }
        centres.push(points[points.length - 1]);
        let island = -1;
        for (let k = 0; k < centres.length; k++) {
            const c = centres[k];
            if (k > 0 && k < centres.length - 1) {
                island = narrow
                    ? blob(c, range(1.2, 2.1), range(1.2, 2.1), way, false)
                    : blob(c, range(1.5, 2.7), range(1.5, 2.7), way, false);
            }
            if (k > 0) {
                // (a trunk's or a long way's 2 or 3 rocks across, never 1: a hero's 0.7 across
                // has to be lined up to the tile to get down a neck of one, the short ways' risk)
                const width = narrow ? [1, 1.6, 2.2, 2.2][int(0, 3)] : [2.2, 2.2, 3.1][int(0, 2)];
                neck(centres[k - 1], c, width, way, Math.max(island, 0));
            }
        }
    };
    const clampX = (x: number) => Math.max(RIFT_AREA.x0 + 4, Math.min(RIFT_AREA.x1 - 4, x));
    const junction = (c: Tile, way: RiftWay) =>
        blob(c, range(2.2, 2.8), range(2.2, 2.8), way, true);

    // The way: the start, east to the first fork; its long way round a bend, its short way
    // across; they meet, and the trunk turns south and west to the second fork; again a long way
    // and a short; they meet, and on south to the end
    const S = RIFT_START;
    const E = RIFT_END;
    const F1 = { x: S.x + int(8, 12), y: S.y + int(-2, 0) };
    const M1 = { x: int(38, 45), y: int(135, 142) };
    const F2 = { x: int(26, 34), y: int(123, 129) };
    const M2 = { x: int(11, 16), y: int(105, 111) };
    square(S, "trunk");
    square(E, "trunk");
    for (const c of [F1, M1, F2, M2]) {
        junction(c, "trunk");
    }
    chain([S, F1], "trunk");
    // The first fork: round by its north-east (east, then south) or by its south-west
    const round1 = random() < 0.5;
    // (out past the corner a little, so it's the longer)
    const B1 = round1
        ? { x: clampX(M1.x + int(1, 3)), y: Math.min(F1.y + int(0, 1), RIFT_AREA.y1 - 4) }
        : { x: clampX(F1.x - int(1, 3)), y: M1.y - int(0, 2) };
    junction(B1, "long");
    chain([F1, B1], "long");
    chain([B1, M1], "long");
    // Its short way across: off the line between them, away from the bend
    // (the line from the fork to the meeting runs north-west to south-east: off it north-east
    // or south-west)
    const away1 = round1 ? -1 : 1;
    const mid1 = {
        x: Math.round((F1.x + M1.x) / 2 + away1 * int(1, 2)),
        y: Math.round((F1.y + M1.y) / 2 + away1 * int(1, 2)),
    };
    chain([F1, mid1, M1], "short");
    // South and west to the second fork
    const C2 = { x: clampX(M1.x + int(0, 3)), y: F2.y + int(-1, 1) };
    junction(C2, "trunk");
    chain([M1, C2], "trunk");
    chain([C2, F2], "trunk");
    // The second fork: round by its west (west, then south) or by its south
    const round2 = random() < 0.5;
    const B2 = round2
        ? { x: clampX(M2.x - int(1, 3)), y: F2.y + int(0, 1) }
        : { x: clampX(F2.x + int(1, 3)), y: M2.y - int(0, 2) };
    junction(B2, "long");
    chain([F2, B2], "long");
    chain([B2, M2], "long");
    // (north-east to south-west: off it north-west or south-east)
    const away2 = round2 ? 1 : -1;
    const mid2 = {
        x: Math.round((F2.x + M2.x) / 2 + away2 * int(1, 2)),
        y: Math.round((F2.y + M2.y) / 2 - away2 * int(1, 2)),
    };
    chain([F2, mid2, M2], "short");
    chain([M2, E], "trunk");

    const list = [...tiles.values()];
    if (list.some((t) => !inArea(t.x, t.y))) {
        return undefined;
    }
    // The two ways of a fork apart but near their junctions: no tile of a short way within
    // APART of a long way's or the trunk's
    const forks = [F1, M1, F2, M2, C2, B1, B2];
    const nearJunction = (t: Tile) =>
        forks.some((c) => Math.hypot(t.x - c.x, t.y - c.y) <= NEAR_JUNCTION);
    for (const t of list) {
        if (t.way !== "short" || nearJunction(t)) {
            continue;
        }
        for (let dy = -APART; dy <= APART; dy++) {
            for (let dx = -APART; dx <= APART; dx++) {
                const o = tiles.get(key(t.x + dx, t.y + dy));
                if (o && o.way !== "short" && !nearJunction(o)) {
                    return undefined;
                }
            }
        }
    }
    // The walks by the short ways and by the long, each in its range
    const shortest = riftWalk(tiles, (n) => n.way !== "long" || nearJunction(n));
    const longest = riftWalk(tiles, (n) => n.way !== "short" || nearJunction(n));
    if (
        shortest < SHORTEST[0] ||
        shortest > SHORTEST[1] ||
        longest - shortest < LONGER[0] ||
        longest - shortest > LONGER[1]
    ) {
        return undefined;
    }
    return {
        tiles: list,
        start: S,
        end: E,
        perches: [F1, M1, F2, M2, E],
        shortest,
        longest,
        tries: 0,
    };
}

// The walk from the start's back (its north edge) to the end's south edge's middle over these
// tiles, as a person walks it (8-way, a diagonal step 1.41, never across a corner that isn't
// floor), over the tiles that may be walked; -1 if there's none
function riftWalk(tiles: Map<string, RiftTile>, may: (t: RiftTile) => boolean): number {
    const dist = new Map<string, number>();
    const open: [number, RiftTile][] = [];
    for (let x = RIFT_START.x - END_HALF; x <= RIFT_START.x + END_HALF; x++) {
        const t = tiles.get(key(x, RIFT_START.y + END_HALF))!;
        dist.set(key(x, t.y), 0);
        open.push([0, t]);
    }
    const goal = key(RIFT_END.x, RIFT_END.y - END_HALF);
    while (open.length > 0) {
        let best = 0;
        for (let k = 1; k < open.length; k++) {
            if (open[k][0] < open[best][0]) {
                best = k;
            }
        }
        const [d, t] = open.splice(best, 1)[0];
        const k = key(t.x, t.y);
        if (d > dist.get(k)!) {
            continue;
        }
        if (k === goal) {
            return Math.round(d);
        }
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) {
                    continue;
                }
                const n = tiles.get(key(t.x + dx, t.y + dy));
                if (!n || !may(n)) {
                    continue;
                }
                if (dx !== 0 && dy !== 0) {
                    const a = tiles.get(key(t.x + dx, t.y));
                    const b = tiles.get(key(t.x, t.y + dy));
                    if (!a || !b || !may(a) || !may(b)) {
                        continue;
                    }
                }
                const nd = d + (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1);
                const nk = key(n.x, n.y);
                if (nd < (dist.get(nk) ?? Infinity)) {
                    dist.set(nk, nd);
                    open.push([nd, n]);
                }
            }
        }
    }
    return -1;
}

// A layout for a run, from its random numbers (the same numbers, the same layout). It's tried
// till one keeps to the rules, which nearly all do within a few tries.
export function layRift(random: () => number): RiftLayout {
    for (let tries = 1; tries <= TRIES; tries++) {
        const laid = tryLay(random);
        if (laid) {
            return { ...laid, tries };
        }
    }
    throw new Error("The Rift: no layout kept to the rules");
}
