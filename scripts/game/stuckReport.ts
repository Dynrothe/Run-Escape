// STUCK=1 in simulate-run.ts: where things get stuck on a map's scenery, over every run. Enemies by
// the dev menu's stuck watch (src/game/dev/stuckWatch.ts: stayed in one spot short of every hero),
// the bot by its own pinned ticks (pressing on and getting nowhere). Each run gets a line, and the
// end the spots (HOT_CELL tiles square, in world tiles) where most time was lost, enemies and the
// bot apart, to look at in the dev menu's Stuck monsters view. STUCK_JSON=file writes all of it,
// every episode with its run, for agents and for comparing before and after a change.
//
// It only reads the sim, so a run plays the same with it on (simulate-run.ts's output is the same
// but for its lines).
import { writeFileSync } from "node:fs";

import type { Sim } from "../../src/game/core/Sim";
import { StuckEpisode, StuckWatch, summarise } from "../../src/game/dev/stuckWatch";

// Tiles a side of a hotspot's square
const HOT_CELL = 4;
// Hotspots printed of each kind
const HOT_SHOWN = 8;
const TICKS_PER_SECOND = 50;

type RunInfo = { map: string; character: string; seed: number };
type BotPin = RunInfo & { x: number; y: number; seconds: number };
type MonsterEpisode = RunInfo & StuckEpisode;
type RunTotals = RunInfo & {
    monsterEpisodes: number;
    monsterSeconds: number;
    botPinnedSeconds: number;
};
export type Hotspot = {
    map: string;
    // The square's middle, in world tiles
    x: number;
    y: number;
    seconds: number;
    episodes: number;
    runs: number;
    // Enemy kinds (or for the bot, the adventurers) that lost the most time there
    most: string[];
};

export class StuckReport {
    readonly runs: RunTotals[] = [];
    readonly monsters: MonsterEpisode[] = [];
    readonly bot: BotPin[] = [];

    // Another report's runs (a STUCK_JSON file's), as if they'd been played here: for tools that
    // split runs across processes (scripts/dev/sim-report.ts)
    add(other: { runs: RunTotals[]; monsters: MonsterEpisode[]; bot: BotPin[] }): void {
        this.runs.push(...other.runs);
        this.monsters.push(...other.monsters);
        this.bot.push(...other.bot);
    }

    startRun(sim: Sim, character: string, seed: number): StuckRun {
        return new StuckRun(this, { map: sim.map.id, character, seed });
    }

    // The hotspots, over every run so far
    hotspots(): { monsters: Hotspot[]; bot: Hotspot[] } {
        return {
            monsters: hottest(this.monsters, (e) => e.name),
            bot: hottest(this.bot, (p) => p.character),
        };
    }

    print(): void {
        const { monsters, bot } = this.hotspots();
        const show = (title: string, spots: Hotspot[]) => {
            console.log(`\n${title}`);
            if (spots.length === 0) {
                console.log("  none");
            }
            for (const spot of spots.slice(0, HOT_SHOWN)) {
                console.log(
                    `  ${spot.map} ${spot.x}, ${spot.y}: ${spot.seconds}s over ${spot.episodes} ` +
                        `time(s) in ${spot.runs} run(s): ${spot.most.join(", ")}`,
                );
            }
        };
        show(`Where enemies got stuck most (${HOT_CELL}-tile squares, world tiles):`, monsters);
        show("Where the bot got stuck most:", bot);
    }

    writeJson(path: string, settings: Record<string, string | undefined>): void {
        writeFileSync(
            path,
            JSON.stringify(
                {
                    settings,
                    hotCell: HOT_CELL,
                    runs: this.runs,
                    hotspots: this.hotspots(),
                    monsters: this.monsters,
                    bot: this.bot,
                },
                null,
                2,
            ),
        );
        console.log(`\nStuck data written to ${path}`);
    }
}

// One run's watch: simulate-run.ts steps it with the sim, and tells it where the bot was pinned
export class StuckRun {
    private readonly watch = new StuckWatch();
    // The bot's pinned ticks by tile
    private readonly pins = new Map<string, { x: number; y: number; ticks: number }>();

    constructor(
        private readonly report: StuckReport,
        private readonly info: RunInfo,
    ) {}

    step(sim: Sim): void {
        this.watch.step(sim);
    }

    pinned(x: number, y: number, ticks: number): void {
        const tx = Math.floor(x);
        const ty = Math.floor(y);
        const key = `${tx},${ty}`;
        const pin = this.pins.get(key) ?? { x: tx + 0.5, y: ty + 0.5, ticks: 0 };
        pin.ticks += ticks;
        this.pins.set(key, pin);
    }

    // The run's line, and its episodes into the report
    finish(sim: Sim): void {
        this.watch.finish(sim);
        const episodes = this.watch.episodes;
        const monsterSeconds = round(episodes.reduce((sum, e) => sum + e.seconds, 0));
        const pins = [...this.pins.values()];
        const botSeconds = round(pins.reduce((sum, p) => sum + p.ticks, 0) / TICKS_PER_SECOND);
        const wall = episodes.filter((e) => e.cause === "wall").length;
        const worst = [...episodes].sort((a, b) => b.seconds - a.seconds)[0];
        const botMost = [...pins].sort((a, b) => b.ticks - a.ticks)[0];
        console.log(
            `  stuck: monsters ${episodes.length} times ${monsterSeconds}s ` +
                `(wall ${wall}, crowd ${episodes.length - wall})` +
                (worst
                    ? `, longest ${worst.name} at ${worst.x}, ${worst.y} ${worst.seconds}s`
                    : "") +
                `; bot ${botSeconds}s` +
                (botMost ? `, most at ${botMost.x}, ${botMost.y}` : ""),
        );
        this.report.runs.push({
            ...this.info,
            monsterEpisodes: episodes.length,
            monsterSeconds,
            botPinnedSeconds: botSeconds,
        });
        this.report.monsters.push(...episodes.map((e) => ({ ...this.info, ...e })));
        this.report.bot.push(
            ...pins.map((p) => ({
                ...this.info,
                x: p.x,
                y: p.y,
                seconds: round(p.ticks / TICKS_PER_SECOND),
            })),
        );
        // Each kind's totals for the run, worst first, as the stuck-monsters script prints them
        for (const row of summarise(episodes).slice(0, 3)) {
            console.log(
                `    ${row.name}: ${row.episodes} times, ${row.totalSeconds}s ` +
                    `(wall ${row.wall}, crowd ${row.crowd}), longest ${row.longestSeconds}s`,
            );
        }
    }
}

// The squares where the most seconds were lost, worst first
function hottest<T extends RunInfo & { x: number; y: number; seconds: number }>(
    items: T[],
    name: (item: T) => string,
): Hotspot[] {
    const cells = new Map<
        string,
        {
            map: string;
            cx: number;
            cy: number;
            seconds: number;
            episodes: number;
            runs: Set<string>;
            by: Map<string, number>;
        }
    >();
    for (const item of items) {
        const cx = Math.floor(item.x / HOT_CELL);
        const cy = Math.floor(item.y / HOT_CELL);
        const key = `${item.map}|${cx}|${cy}`;
        let cell = cells.get(key);
        if (!cell) {
            cell = {
                map: item.map,
                cx,
                cy,
                seconds: 0,
                episodes: 0,
                runs: new Set(),
                by: new Map(),
            };
            cells.set(key, cell);
        }
        cell.seconds += item.seconds;
        cell.episodes++;
        cell.runs.add(`${item.character}|${item.seed}`);
        cell.by.set(name(item), (cell.by.get(name(item)) ?? 0) + item.seconds);
    }
    return [...cells.values()]
        .sort((a, b) => b.seconds - a.seconds)
        .map((cell) => ({
            map: cell.map,
            x: (cell.cx + 0.5) * HOT_CELL,
            y: (cell.cy + 0.5) * HOT_CELL,
            seconds: round(cell.seconds),
            episodes: cell.episodes,
            runs: cell.runs.size,
            most: [...cell.by.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 2)
                .map(([who, seconds]) => `${who} ${round(seconds)}s`),
        }));
}

function round(value: number): number {
    return Math.round(value * 10) / 10;
}
