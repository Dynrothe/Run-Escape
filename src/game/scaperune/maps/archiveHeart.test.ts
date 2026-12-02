import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

import { GAME_CACHE_NAME } from "../../cache";
import { ARCHIVE_HEART_FLOOR } from "../../content/archiveHeart";
import { lintFloor } from "../../core/floorLint";
import { SOLID_FLAGS } from "../../core/world/ArenaGrid";
import { findReachable, getCollisionFlags } from "../collision";
import { MAP_SQUARE_SIZE, createTileGrid, writeLocs, writeTerrain } from "../format";
import { BuildContext, getRecipeArena } from "../recipe";
import {
    ARCHIVE_CHARS,
    ARCHIVE_HEART,
    ARCHIVE_HEART_BOSS_ARENA,
    ARCHIVE_HEART_RECIPE,
    GATE,
    SOLID_LOCS,
    WALK_THROUGH,
    buildArchiveHeart,
    countArchiveTiles,
} from "./archiveHeart";
import { ARCHIVE_ROOM_CHARS, ARCHIVE_WALL_LOCS, RIFT_CHARS } from "./ocellusArchive";

// It builds without the cache, as the Owl's Court does: what blocks and how big it is is all the
// build asks, and the recipe's table says
const sizes = new Map(SOLID_LOCS.map(([id, sizeX, sizeY]) => [id, { sizeX, sizeY }]));
const walkThrough = new Set(WALK_THROUGH);
const emptySquare = (() => {
    const grid = createTileGrid(64, 64);
    return { terrain: writeTerrain(grid, 0, 0), locs: writeLocs(grid, 0, 0) };
})();
const context: BuildContext = {
    maps: { getTerrainData: () => emptySquare.terrain, getLocData: () => emptySquare.locs },
    locs: (id) => ({
        name: String(id),
        ...(sizes.get(id) ?? { sizeX: 1, sizeY: 1 }),
        clipType: walkThrough.has(id) ? 0 : 2,
        blocksProjectile: !walkThrough.has(id),
        drawn: true,
    }),
};

describe("the Archive's Heart", () => {
    const map = buildArchiveHeart(context);
    const { grid } = map;
    const size = ARCHIVE_HEART_RECIPE.squaresX * MAP_SQUARE_SIZE;
    const sizeY = ARCHIVE_HEART_RECIPE.squaresY * MAP_SQUARE_SIZE;
    const base = ARCHIVE_HEART_RECIPE.margin * MAP_SQUARE_SIZE;
    const flags = getCollisionFlags(grid, context.locs);
    const solid = (x: number, y: number) =>
        (flags[base + x + (base + y) * size] & SOLID_FLAGS) !== 0;
    const { start, middle, box, ascii, islands, gates, platform, heart, bridge, vaultBox } =
        ARCHIVE_HEART;
    const { archive, rift } = ARCHIVE_HEART;
    const charAt = (x: number, y: number) => ascii[box.y1 - y]?.[x - box.x0] ?? ".";
    const reachFrom = (from: { x: number; y: number }) => {
        const reached = findReachable(
            flags,
            size,
            sizeY,
            { x0: 0, y0: 0, x1: size - 1, y1: sizeY - 1 },
            base + from.x,
            base + from.y,
        );
        return (x: number, y: number) => reached[base + x + (base + y) * size] === 1;
    };
    const reachable = reachFrom(start);

    it("lays its floor over the box, a row a string, mirrored east to west", () => {
        expect(ascii.length).toBe(box.y1 - box.y0 + 1);
        for (const row of ascii) {
            expect(row.length).toBe(box.x1 - box.x0 + 1);
        }
        // East and west mirror each other, but for what says which side it's on, and where a
        // quadrant's slices or its tiles of ours are (the real room's slices go round the same way
        // each, so a tile of their edges lies in a straight's aprons on one side only)
        const side = (ch: string) =>
            ch
                .replace(/[EFGMNOPQRSTU]/, "q")
                .replace(/[acik]/, "q")
                .replace(/[bdjl]/, "q")
                .replace(/[ACIK]/, "Q")
                .replace(/[BDJL]/, "Q")
                .replace(/[WXYZ]/, "R")
                .replace(/[mv]/, "5")
                .replace(/[ox]/, "6")
                .replace(/[py]/, "7")
                .replace(/[24]/, "s")
                .replace(/[ew]/, "z");
        for (let y = vaultBox.y0; y <= vaultBox.y1; y++) {
            for (let dx = 0; dx <= middle.x - vaultBox.x0; dx++) {
                const west = side(charAt(middle.x - dx, y));
                const east = side(charAt(middle.x + dx, y));
                expect(`${middle.x - dx},${y} ${west}`).toBe(`${middle.x - dx},${y} ${east}`);
            }
        }
    });

    it("is the real Archive's quadrants and straights round the Heart, on a plateau of ours", () => {
        const counts = countArchiveTiles();
        expect(platform.x1 - platform.x0 + 1).toBe(31);
        expect(counts[ARCHIVE_CHARS.heart]).toBe(25);
        for (const s of ["n", "e", "s", "w"] as const) {
            // The straight, 3 wide and 10 long, two stones of 3 by 2 on it; our tiles from it in to
            // the Heart's stairs
            const straight = [...ARCHIVE_CHARS.straight[s]].reduce((n, ch) => n + counts[ch], 0);
            expect(straight + counts[ARCHIVE_CHARS.stone[s]]).toBe(30);
            expect(counts[ARCHIVE_CHARS.stone[s]]).toBe(12);
            expect(counts[ARCHIVE_CHARS.seam[s]]).toBe(9);
        }
        for (const c of ["ne", "nw", "se", "sw"] as const) {
            // Two slices, 87 tiles (one its ruin's), as the real room's
            const slices = [...ARCHIVE_CHARS.slice[c]].reduce((n, ch) => n + counts[ch], 0);
            expect(slices + counts[ARCHIVE_CHARS.ruin[c]]).toBe(87);
        }
        // The phase 4 disc is all our own tiles: the rings take it in tile rings
        const pieces = new RegExp(
            `[${Object.values(ARCHIVE_CHARS.slice).join("")}${Object.values(ARCHIVE_CHARS.straight).join("")}]`,
        );
        for (let y = middle.y - 6; y <= middle.y + 6; y++) {
            for (let x = middle.x - 6; x <= middle.x + 6; x++) {
                if (Math.hypot(x - middle.x, y - middle.y) <= 5.5) {
                    expect(`${x},${y} ${pieces.test(charAt(x, y))}`).toBe(`${x},${y} false`);
                }
            }
        }
        expect(charAt(middle.x, platform.y1)).toBe(ARCHIVE_CHARS.straight.n[2]);
        for (let x = heart.x0; x <= heart.x1; x++) {
            expect(charAt(x, heart.y0)).toBe(ARCHIVE_CHARS.heart);
        }
    });

    it("has four islands of 7 by 7, apart from the platform, with their scenery blocked", () => {
        for (const island of Object.values(islands)) {
            expect(island.x1 - island.x0 + 1).toBe(7);
            expect(island.y1 - island.y0 + 1).toBe(7);
            const mx = (island.x0 + island.x1) >> 1;
            const my = (island.y0 + island.y1) >> 1;
            expect(solid(mx, my)).toBe(false);
            // Not walked to from the start: only a gate's (to come) gets there
            expect(reachable(mx, my)).toBe(false);
        }
        const scenery = ascii.join("").replace(/[^IJKL]/g, "").length;
        // A brazier and two shelves of 3 each
        expect(scenery).toBe(4 * 7);
        for (let y = box.y0; y <= box.y1; y++) {
            for (let x = box.x0; x <= box.x1; x++) {
                if ("IJKL".includes(charAt(x, y))) {
                    expect(solid(x, y)).toBe(true);
                }
            }
        }
    });

    it("walks from the Vault's bridge to the whole of its platform, and nowhere else", () => {
        expect(reachable(start.x, start.y)).toBe(true);
        for (let y = vaultBox.y0; y <= vaultBox.y1; y++) {
            for (let x = vaultBox.x0; x <= vaultBox.x1; x++) {
                const ch = charAt(x, y);
                const onFoot = ch !== "." && !/[ijklIJKL]/.test(ch);
                expect(`${x},${y} ${ch} ${reachable(x, y)}`).toBe(`${x},${y} ${ch} ${onFoot}`);
            }
        }
        expect(charAt(start.x, start.y)).toBe(ARCHIVE_CHARS.bridge);
        expect(bridge.y1 + 1).toBe(platform.y0);
        // and none of the Archive or the Rift
        expect(reachable(archive.middle.x, archive.middle.y)).toBe(false);
        expect(reachable(rift.start.x, rift.start.y)).toBe(false);
    });

    it("has the Archive and the Rift far off the Vault, and each other, in their own squares", () => {
        // Rows of void between their boxes (each its floor and a tile round it; the Archive's its
        // walls too): more than a phone's or a desktop's camera sees past the edge it's at
        expect(rift.box.y0 - vaultBox.y1).toBeGreaterThan(30);
        expect(archive.box.y0 - rift.box.y1).toBeGreaterThan(30);
        expect(Math.floor(archive.middle.y / MAP_SQUARE_SIZE)).toBe(3);
        expect(Math.floor(middle.y / MAP_SQUARE_SIZE)).toBe(0);
        for (let y = box.y0; y <= box.y1; y++) {
            for (let x = box.x0; x <= box.x1; x++) {
                const ch = charAt(x, y);
                const inVault = y <= vaultBox.y1;
                const inRift = y >= rift.box.y0 && y <= rift.box.y1;
                const inArchive = y >= archive.box.y0;
                if (ch !== ".") {
                    expect(`${x},${y} ${[inVault, inRift, inArchive].filter(Boolean).length}`).toBe(
                        `${x},${y} 1`,
                    );
                }
            }
        }
    });

    it("is the real Archive's centre, slices and straights in the Archive, round, no pillars", () => {
        const counts = countArchiveTiles();
        const R = ARCHIVE_ROOM_CHARS;
        expect(counts[R.centre]).toBe(25);
        for (const c of ["ne", "nw", "se", "sw"] as const) {
            // Two slices, 87 tiles (the pillars that stood on two of them gone: design 16.10)
            const slices = [...R.slice[c]].reduce((n, ch) => n + counts[ch], 0);
            expect(slices).toBe(87);
        }
        for (const s of ["n", "e", "s", "w"] as const) {
            expect([...R.straight[s]].reduce((n, ch) => n + counts[ch], 0)).toBe(30);
        }
        // Round: nothing of it further than its rim from the middle, and its straights' ends there
        const ours = new RegExp(
            `[${Object.values(ARCHIVE_CHARS)
                .flatMap((v) => (typeof v === "string" ? [v] : Object.values(v)))
                .join("")
                .replace(/[.r]/g, "")}${RIFT_CHARS}]`,
        );
        for (let y = archive.box.y0; y <= archive.box.y1; y++) {
            for (let x = archive.box.x0; x <= archive.box.x1; x++) {
                const ch = charAt(x, y);
                if (ch === "." || ch === R.bridge) {
                    continue;
                }
                expect(ours.test(ch)).toBe(false);
                expect(Math.hypot(x - archive.middle.x, y - archive.middle.y)).toBeLessThanOrEqual(
                    archive.rim + 0.5,
                );
            }
        }
        expect(charAt(archive.middle.x, archive.middle.y + archive.reach)).toBe(R.straight.n[2]);
        // The real room's walls round it, over the void, and its braziers
        const walls = Object.values(ARCHIVE_WALL_LOCS);
        expect(grid.locs.filter((l) => walls.includes(l.id))).toHaveLength(15);
        for (const b of archive.braziers) {
            expect(charAt(b.x, b.y)).toBe(".");
        }
        // Its braziers and the Rift's aren't the map's: they stand by the floor and fall with it
        // (FloorDef.riders); only the Vault's islands' are laid
        const inBox = (
            r: { x0: number; y0: number; x1: number; y1: number },
            x: number,
            y: number,
        ) => x >= base + r.x0 && x <= base + r.x1 && y >= base + r.y0 && y <= base + r.y1;
        const braziers = grid.locs.filter((l) => l.id === 62894 || l.id === 62895);
        expect(braziers).toHaveLength(8);
        expect(
            braziers.some((l) => inBox(archive.box, l.x, l.y) || inBox(rift.box, l.x, l.y)),
        ).toBe(false);
        expect(ARCHIVE_HEART_FLOOR.riders).toHaveLength(8);
    });

    it("walks the Archive from its start, all of it, and the Rift end to end, apart", () => {
        const inArchive = reachFrom(archive.start);
        const inRift = reachFrom(rift.start);
        for (let y = box.y0; y <= box.y1; y++) {
            for (let x = box.x0; x <= box.x1; x++) {
                const ch = charAt(x, y);
                const archiveFloor = y >= archive.box.y0 && ch !== ".";
                const riftFloor = RIFT_CHARS.includes(ch) && ch !== ".";
                expect(`${x},${y} ${ch} ${inArchive(x, y)}`).toBe(
                    `${x},${y} ${ch} ${archiveFloor}`,
                );
                expect(`${x},${y} ${ch} ${inRift(x, y)}`).toBe(`${x},${y} ${ch} ${riftFloor}`);
            }
        }
        expect(inRift(rift.end.x, rift.end.y)).toBe(true);
    });

    it("pairs a gate on each diagonal face with one off its island, each with an open mouth", () => {
        expect(gates.map((g) => g.corner).sort()).toEqual(["ne", "nw", "se", "sw"]);
        for (const pair of gates) {
            for (const gate of [pair.rim, pair.island]) {
                expect(charAt(gate.x, gate.y)).toBe(".");
                expect(
                    grid.locs.some(
                        (l) => l.id === GATE && l.x === base + gate.x && l.y === base + gate.y,
                    ),
                ).toBe(true);
                expect(solid(gate.mouth.x, gate.mouth.y)).toBe(false);
            }
            expect(reachable(pair.rim.mouth.x, pair.rim.mouth.y)).toBe(true);
            expect(/[ijkl]/.test(charAt(pair.island.mouth.x, pair.island.mouth.y))).toBe(true);
        }
    });

    it("stands where the map says, its boss arena the platform", () => {
        const arena = getRecipeArena(ARCHIVE_HEART_RECIPE);
        expect(ARCHIVE_HEART.origin).toEqual({ x: arena.baseX, y: arena.baseY });
        expect(ARCHIVE_HEART_BOSS_ARENA).toEqual({
            baseX: arena.baseX + platform.x0,
            baseY: arena.baseY + platform.y0,
            size: 31,
        });
    });

    it("passes the floor's checks but for its islands, and fits a phone at rest", () => {
        const lint = lintFloor(ARCHIVE_HEART_FLOOR, {
            x: start.x - box.x0,
            y: start.y - box.y0,
        });
        // The islands are reached by their gates, which the floor's checks don't know; the Archive
        // and the Rift are pieces of their own, the fight's other places. Its estimate of the
        // busiest is all three places' tiles, which no camera sees at once (the phone's measured
        // in the game, a place at a time: docs/design/ocellus.md 16.7 to 16.9)
        expect(
            lint.warnings.filter((w) => !/pieces|can't be reached|at its busiest/.test(w)),
        ).toEqual([]);
        expect(lint.warnings.join(" ")).toContain("7 pieces");
        expect(lint.triangles.rest).toBeLessThan(69000);
        // From each place's start all of that place is reached and nothing else: the three
        // between them, and the Vault's islands (by their gates), are all of it
        const reach = (from: { x: number; y: number }) => {
            const text = lintFloor(ARCHIVE_HEART_FLOOR, {
                x: from.x - box.x0,
                y: from.y - box.y0,
            }).warnings.join(" ");
            const [, unreached, total] = /(\d+) of (\d+) tiles can't be reached/.exec(text)!;
            return { reached: Number(total) - Number(unreached), total: Number(total) };
        };
        const counts = countArchiveTiles();
        const tiles = (chars: string) => [...chars].reduce((n, ch) => n + (counts[ch] ?? 0), 0);
        const [inArchive, inRift, inVault] = [archive.start, rift.start, start].map(reach);
        expect(inRift.reached).toBe(tiles(RIFT_CHARS));
        expect(inArchive.reached + inRift.reached + inVault.reached + tiles("ijkl")).toBe(
            inVault.total,
        );
    });
});

describe.skipIf(!existsSync(`caches/${GAME_CACHE_NAME}`))("the Archive's Heart's loc table", () => {
    it("matches the cache", async () => {
        const { stdout } = await promisify(execFile)(
            process.execPath,
            ["--import", "tsx", "scripts/scaperune/check-solid-locs.ts"],
            { encoding: "utf8", timeout: 120000 },
        );
        expect(stdout).toContain("The Archive's Heart's loc table matches the cache");
    }, 130000);
});
