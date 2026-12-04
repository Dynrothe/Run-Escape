// Why enemies got stuck, map by map: reads a sim-report.ts --json file and, for each stuck
// episode (with where the nearest hero stood), works out which of four it was (or unknown, for
// an episode that doesn't say where the hero was):
//   beyond  the hero can be reached, but only by a way round longer than the flow field's window,
//           so the enemy walks straight at them into whatever's between (Sim's fallback)
//   sealed  the enemy's somewhere that doesn't connect to the hero at all
//   wall    the flow field does reach it, but it's pressed on scenery: something the field's
//           steps pass that its circle can't (the stuck monsters view shows the field's steps)
//   crowd   the flow field reaches it, and only other enemies are holding it up
// Each map's worst hotspots get their own line; the map's split is from its longest episodes
// (--sample of them, as each needs a search of the whole arena from its hero).
//
//   bun run tsx scripts/dev/sim-report.ts --maps barrows --json > report.json
//   bun run tsx scripts/dev/hotspot-causes.ts report.json
//   bun run tsx scripts/dev/hotspot-causes.ts report.json --top 8 --sample 600 --json
import { readFileSync } from "node:fs";

import { getMap } from "../../src/game/content/maps";
import { ArenaGrid } from "../../src/game/core/world/ArenaGrid";
import { loadRegionData } from "../game/collision-snapshot";
import { fieldTarget, newField, walkFrom } from "./flow-reach";
import { fail } from "./simRuns";

type Cause = "beyond" | "sealed" | "wall" | "crowd" | "unknown";
const CAUSES: Cause[] = ["beyond", "sealed", "wall", "crowd", "unknown"];
const NONE = (): Record<Cause, number> => ({ beyond: 0, sealed: 0, wall: 0, crowd: 0, unknown: 0 });
// As stuckReport.ts's hotspots
const HOT_CELL = 4;

type Episode = {
    map: string;
    character: string;
    seed: number;
    name: string;
    x: number;
    y: number;
    seconds: number;
    heroX?: number;
    heroY?: number;
    // What it was touching (stuckWatch.ts)
    cause: "wall" | "crowd";
};
type Hotspot = { map: string; x: number; y: number; seconds: number; most: string[] };
type Report = {
    reports: {
        map: string;
        runs: unknown[];
        hotspots: { monsters: Hotspot[] };
        stuck: { monsters: Episode[] };
    }[];
};

function main(): void {
    const argv = process.argv.slice(2);
    let top = 5;
    let sample = 400;
    let json = false;
    let file: string | undefined;
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === "--top") {
            top = Number(argv[++i]);
        } else if (argv[i] === "--sample") {
            sample = Number(argv[++i]);
        } else if (argv[i] === "--json") {
            json = true;
        } else if (!argv[i].startsWith("--")) {
            file = argv[i];
        } else {
            fail(`Unknown option ${argv[i]} (see the top of scripts/dev/hotspot-causes.ts)`);
        }
    }
    if (!file || !(top > 0) || !(sample > 0)) {
        fail("Usage: hotspot-causes.ts <sim-report --json file> [--top n] [--sample n] [--json]");
    }
    const report: Report = JSON.parse(readFileSync(file, "utf8"));
    const results = report.reports.map((r) => analyse(r, top, sample));
    if (json) {
        console.log(JSON.stringify(results, null, 2));
        return;
    }
    const all = NONE();
    for (const r of results) {
        console.log(
            `\n${r.map}: enemies stuck ${r.secondsPerRun} s a run; of the ${r.sampledSeconds} s ` +
                `sampled: ${share(r.byCause)}`,
        );
        for (const h of r.hotspots) {
            console.log(
                `  ${h.x}, ${h.y}: ${h.seconds} s, ${h.cause}` +
                    (h.walk !== undefined ? ` (${h.walk} steps round)` : "") +
                    ` - ${h.most.join(", ")}` +
                    (h.hero ? `; hero at ${h.hero.join(", ")}` : ""),
            );
        }
        for (const cause of CAUSES) {
            all[cause] += r.byCause[cause];
        }
    }
    console.log(`\nAll maps, of the sampled seconds: ${share(all)}`);
}

function share(by: Record<Cause, number>): string {
    const total = CAUSES.reduce((sum, c) => sum + by[c], 0) || 1;
    return CAUSES.filter((c) => by[c] > 0)
        .map((c) => `${c} ${Math.round((100 * by[c]) / total)}%`)
        .join(", ");
}

function analyse(r: Report["reports"][number], top: number, sample: number) {
    const map = getMap(r.map);
    const grid = new ArenaGrid(loadRegionData(map));
    const field = newField();
    // One search per hero tile, for every episode round it
    const walks = new Map<string, (x: number, y: number) => number | undefined>();
    const classify = (e: Episode): { cause: Cause; walk?: number } => {
        if (e.heroX === undefined || e.heroY === undefined) {
            return { cause: "unknown" };
        }
        // From the tile the game's field works out from, which isn't the hero's when that's solid
        const { x: hx, y: hy } = fieldTarget(grid, e.heroX, e.heroY);
        const ex = Math.floor(e.x);
        const ey = Math.floor(e.y);
        const key = `${hx},${hy}`;
        let walk = walks.get(key);
        if (!walk) {
            walk = walkFrom(grid, map.arena, hx, hy);
            walks.set(key, walk);
        }
        if (field.targetX !== hx || field.targetY !== hy) {
            field.update(grid, hx, hy);
        }
        const steps = walk(ex, ey);
        return {
            cause: field.isReachable(ex, ey) ? e.cause : steps === undefined ? "sealed" : "beyond",
            walk: steps,
        };
    };
    const episodes = r.stuck.monsters;
    const longest = [...episodes].sort((a, b) => b.seconds - a.seconds).slice(0, sample);
    const byCause = NONE();
    for (const e of longest) {
        byCause[classify(e).cause] += e.seconds;
    }
    const hotspots = r.hotspots.monsters.slice(0, top).map((h) => {
        // Its episodes: those in its square
        const inside = episodes.filter(
            (e) =>
                Math.floor(e.x / HOT_CELL) === Math.floor(h.x / HOT_CELL) &&
                Math.floor(e.y / HOT_CELL) === Math.floor(h.y / HOT_CELL),
        );
        const by = NONE();
        let example: { walk?: number; hero?: number[] } = {};
        for (const e of inside.sort((a, b) => b.seconds - a.seconds)) {
            const c = classify(e);
            by[c.cause] += e.seconds;
            if (!example.hero && e.heroX !== undefined) {
                example = { walk: c.walk, hero: [e.heroX, e.heroY!] };
            }
        }
        const cause = CAUSES.reduce((a, b) => (by[b] > by[a] ? b : a));
        return { x: h.x, y: h.y, seconds: h.seconds, most: h.most, cause, byCause: by, ...example };
    });
    const total = episodes.reduce((sum, e) => sum + e.seconds, 0);
    return {
        map: r.map,
        secondsPerRun: Math.round(total / Math.max(1, r.runs.length)),
        sampledSeconds: Math.round(longest.reduce((sum, e) => sum + e.seconds, 0)),
        byCause,
        hotspots,
    };
}

main();
