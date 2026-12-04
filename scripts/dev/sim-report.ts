// Everything the balance bot's runs did, in one table: plays simulate-run.ts in parallel (as
// compare-bots.ts does) with STUCK=1, and prints by map and adventurer how the runs went (wins,
// survival, level, kills, drops), what killed them, how long the bot and the enemies were stuck on
// scenery, and where. For a person to read, an agent to take as JSON, and the dev menu's Sim
// hotspots to show on the map.
//
//   bun run tsx scripts/dev/sim-report.ts --maps theatre_of_blood --env "META=max ARMOURY=max"
//   bun run tsx scripts/dev/sim-report.ts --maps lumbridge,barrows --seeds 8
//   bun run tsx scripts/dev/sim-report.ts --maps barrows --json > report.json
//
// Options (as compare-bots.ts's):
//   --maps <a,b>          maps (lumbridge by default)
//   --characters <a,b>    adventurers (warrior,wizard,ranger by default: one of each style)
//   --seeds <n>           seeds each (5 by default)
//   --env "<A=1 B=2>"     simulate-run.ts's settings (META=max ARMOURY=max, DODGE=1, BOT_TUNE=...)
//   --minutes <m>         cap each run at m minutes (for endless maps; runs end at their own
//                         time otherwise)
//   --jobs <n>            processes at once (all the machine's cores but two by default)
//   --json                the report as JSON on stdout, for agents (the table's numbers, each run,
//                         every stuck episode and the hotspots)
//
// Each number is the mean a run, ± its standard error (how far luck alone moves it: compare two
// reports' numbers only when they're further apart than that). The hotspots, each map's places
// where most time was lost to scenery (HOT_CELL squares in world tiles), are also written to
// caches/sim-report/hotspots.json, where the dev server serves them for the dev menu's Sim
// hotspots: the map's own, merged with the other maps' from earlier reports.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Hotspot, StuckReport } from "../game/stuckReport";
import {
    METRICS,
    Run,
    Summary,
    parseRuns,
    parseSimArgs,
    play,
    summarise,
    topKillers,
} from "./simRuns";

export const HOTSPOTS_FILE = join("caches", "sim-report", "hotspots.json");
// Hotspots listed a map in the table (all of them go in the JSON and the file)
const HOT_SHOWN = 5;
// A table column's width
const COLUMN = 18;

type MapReport = {
    map: string;
    rows: { character: string; summary: Summary }[];
    runs: (Run & { map: string })[];
    hotspots: { monsters: Hotspot[]; bot: Hotspot[] };
    // Every enemy's stuck episode and the bot's pinned tiles, each with its run
    stuck: Pick<StuckReport, "monsters" | "bot">;
};

async function main(): Promise<void> {
    const args = parseSimArgs(process.argv.slice(2), "scripts/dev/sim-report.ts");
    const log = args.json ? console.error : console.log;
    log(
        `${args.maps.join(", ")}: ${args.characters.join(", ")}, ${args.seeds} seeds each, ` +
            `${args.jobs} at once` +
            (Object.keys(args.env).length
                ? `, ${Object.entries(args.env)
                      .map(([k, v]) => `${k}=${v}`)
                      .join(" ")}`
                : ""),
    );
    const started = performance.now();
    // Each process writes its stuck episodes to a file of its own, put together after
    const dir = mkdtempSync(join(tmpdir(), "sim-report-"));
    try {
        const reports = await Promise.all(
            args.maps.map(async (map): Promise<MapReport> => {
                const files: string[] = [];
                const out = await play(
                    "scripts/game/simulate-run.ts",
                    map,
                    { ...args, env: { ...args.env, STUCK: "1" } },
                    (character, seed) => {
                        const file = join(dir, `${map}-${character}-${seed}.json`);
                        files.push(file);
                        return { STUCK_JSON: file };
                    },
                );
                const stuck = new StuckReport();
                for (const file of files) {
                    stuck.add(JSON.parse(readFileSync(file, "utf8")));
                }
                const runs = parseRuns(out);
                return {
                    map,
                    rows: ["all", ...args.characters].map((character) => ({
                        character,
                        summary: summarise(
                            character === "all"
                                ? runs
                                : runs.filter((r) => r.character === character),
                        ),
                    })),
                    runs: runs.map((run) => ({ map, ...run })),
                    hotspots: stuck.hotspots(),
                    stuck: { monsters: stuck.monsters, bot: stuck.bot },
                };
            }),
        );
        writeHotspots(reports, args.env);
        if (args.json) {
            console.log(
                JSON.stringify(
                    { characters: args.characters, seeds: args.seeds, env: args.env, reports },
                    null,
                    2,
                ),
            );
            return;
        }
        for (const report of reports) {
            printMap(report);
        }
        log(
            `\nDone in ${Math.round((performance.now() - started) / 1000)} s. Hotspots for the dev ` +
                `menu in ${HOTSPOTS_FILE}; --json for all of it.`,
        );
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

function printMap({ map, rows, hotspots }: MapReport): void {
    console.log(`\n${map}`);
    console.log(
        "  " +
            "".padEnd(10) +
            "runs".padStart(6) +
            METRICS.map((m) => m.label.padStart(COLUMN)).join(""),
    );
    for (const { character, summary } of rows) {
        console.log(
            "  " +
                character.padEnd(10) +
                String(summary.runs).padStart(6) +
                METRICS.map(({ key }) => cell(summary, key).padStart(COLUMN)).join(""),
        );
    }
    for (const { character, summary } of rows.filter((r) => r.character !== "all")) {
        console.log(`  ${character} killed by: ${topKillers(summary.killedBy)}`);
    }
    const show = (title: string, spots: Hotspot[]) => {
        console.log(`  ${title}`);
        if (spots.length === 0) {
            console.log("    none");
        }
        for (const spot of spots.slice(0, HOT_SHOWN)) {
            console.log(
                `    ${spot.x}, ${spot.y}: ${spot.seconds}s, ${spot.episodes} time(s) in ` +
                    `${spot.runs} run(s): ${spot.most.join(", ")}`,
            );
        }
    };
    show("enemies stuck most at (world tiles):", hotspots.monsters);
    show("bot stuck most at:", hotspots.bot);
}

// A mean ± its standard error; wins and full time as counts of the runs
function cell(summary: Summary, key: keyof Summary): string {
    const value = summary[key];
    if (value === undefined) {
        return "-";
    }
    if (key === "won" || key === "timedOut") {
        return String(value);
    }
    const error = summary.error[key] ?? 0;
    const digits = Number.isInteger(value) && error >= 1 ? 0 : 1;
    return `${value} ±${error.toFixed(digits)}`;
}

// The dev menu's Sim hotspots: each map's from its latest report, the others kept
function writeHotspots(reports: MapReport[], env: Record<string, string>): void {
    let file: { maps: Record<string, unknown> } = { maps: {} };
    try {
        file = JSON.parse(readFileSync(HOTSPOTS_FILE, "utf8"));
    } catch {
        // None yet, or unreadable: start again
    }
    for (const report of reports) {
        file.maps[report.map] = {
            when: new Date().toISOString(),
            env,
            runs: report.runs.length,
            ...report.hotspots,
        };
    }
    mkdirSync(join("caches", "sim-report"), { recursive: true });
    writeFileSync(HOTSPOTS_FILE, JSON.stringify(file, null, 2));
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
