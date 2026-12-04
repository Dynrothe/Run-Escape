// What the sim tools in scripts/dev/ share: their options, playing simulate-run.ts in parallel,
// reading its run lines back, and summing them up with how much a number is luck. Used by
// compare-bots.ts (two bots side by side) and sim-report.ts (one bot, everything it did).
import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";

export type SimArgs = {
    maps: string[];
    characters: string[];
    seeds: number;
    // simulate-run.ts's settings (META=max ARMOURY=max, DODGE=1, BOT_TUNE=...)
    env: Record<string, string>;
    jobs: number;
    json: boolean;
    // Each run's length cap in minutes (simulate-run.ts's third argument), for endless maps
    minutes?: number;
};

export const SIM_DEFAULTS: SimArgs = {
    maps: ["lumbridge"],
    characters: ["warrior", "wizard", "ranger"],
    seeds: 5,
    env: {},
    // Leaves a couple of cores for the rest of the machine
    jobs: Math.max(1, availableParallelism() - 2),
    json: false,
};

// The options every sim tool takes. own() handles a tool's own (true when it did); anything left
// is an error naming the tool's file, where its options are listed.
export function parseSimArgs(
    argv: string[],
    file: string,
    own: (flag: string, value: () => string) => boolean = () => false,
): SimArgs {
    const args: SimArgs = { ...SIM_DEFAULTS, env: {} };
    for (let i = 0; i < argv.length; i++) {
        const flag = argv[i];
        const value = () => argv[++i] ?? fail(`${flag} needs a value`);
        if (flag === "--maps") {
            args.maps = value().split(",");
        } else if (flag === "--characters") {
            args.characters = value().split(",");
        } else if (flag === "--seeds") {
            args.seeds = Number(value());
            if (!(args.seeds > 0)) {
                fail("--seeds takes a number over 0");
            }
        } else if (flag === "--env") {
            for (const pair of value().split(/\s+/).filter(Boolean)) {
                const [key, ...rest] = pair.split("=");
                args.env[key] = rest.join("=");
            }
        } else if (flag === "--jobs") {
            args.jobs = Number(value());
            if (!(args.jobs >= 1)) {
                fail("--jobs takes a number from 1");
            }
        } else if (flag === "--minutes") {
            args.minutes = Number(value());
            if (!(args.minutes > 0)) {
                fail("--minutes takes a number over 0");
            }
        } else if (flag === "--json") {
            args.json = true;
        } else if (!own(flag, value)) {
            fail(`Unknown option ${flag} (see the top of ${file})`);
        }
    }
    return args;
}

export function fail(message: string): never {
    console.error(message);
    process.exit(2);
}

// One run's line from simulate-run.ts, what hurt it in its last 30 seconds if it died, and with
// STUCK=1 how long enemies were stuck on scenery in it
export type Run = {
    character: string;
    seed: number;
    end: "won" | "died" | "timed out";
    seconds: number;
    level: number;
    kills: number;
    coins: number;
    caskets: number;
    // The bot's own pinned seconds (the run line's "stuck")
    stuck: number;
    killedBy: Record<string, number>;
    monsterStuck?: number;
    monsterStuckTimes?: number;
};

const RUN_LINE =
    /^(\w+) seed (\d+): (VICTORY|died|timed out) at (\d+):(\d+), level (\d+), (\d+) kills, (\d+) coins, (\d+) caskets.*stuck (\d+)s/;
const DEATH_LINE = /^ {2}damage taken in the last 30s: (.*)$/;
const STUCK_LINE = /^ {2}stuck: monsters (\d+) times ([\d.]+)s/;

export function parseRuns(output: string): Run[] {
    const runs: Run[] = [];
    // A death's damage line (and STUCK=1's line) comes before its run's line, or after it in
    // some modes: it belongs to the nearest run that has none yet
    let pendingDeath: Record<string, number> | undefined;
    let pendingStuck: { times: number; seconds: number } | undefined;
    for (const line of output.split("\n")) {
        const run = RUN_LINE.exec(line);
        const death = DEATH_LINE.exec(line);
        const stuck = STUCK_LINE.exec(line);
        if (death) {
            const hurt: Record<string, number> = {};
            for (const part of death[1].split(", ")) {
                const at = part.lastIndexOf(" ");
                const enemy = part.slice(0, at).replace(" (elite)", "");
                hurt[enemy] = (hurt[enemy] ?? 0) + Number(part.slice(at + 1));
            }
            const last = runs[runs.length - 1];
            if (last && last.end === "died" && Object.keys(last.killedBy).length === 0) {
                last.killedBy = hurt;
            } else {
                pendingDeath = hurt;
            }
        } else if (stuck) {
            pendingStuck = { times: Number(stuck[1]), seconds: Number(stuck[2]) };
        } else if (run) {
            const end = run[3] === "VICTORY" ? "won" : (run[3] as "died" | "timed out");
            runs.push({
                character: run[1],
                seed: Number(run[2]),
                end,
                seconds: Number(run[4]) * 60 + Number(run[5]),
                level: Number(run[6]),
                kills: Number(run[7]),
                coins: Number(run[8]),
                caskets: Number(run[9]),
                stuck: Number(run[10]),
                killedBy: end === "died" && pendingDeath ? pendingDeath : {},
                monsterStuck: pendingStuck?.seconds,
                monsterStuckTimes: pendingStuck?.times,
            });
            pendingDeath = undefined;
            pendingStuck = undefined;
        }
    }
    return runs;
}

// simulate-run.ts plays its runs one after another, so they're split: a process for each
// adventurer and seed (FROM= is its first seed), at most --jobs at once over everything a tool
// plays. Each run is its own seed's whatever process plays it, so the output, put back in the
// order one process prints it (adventurer by adventurer, seed by seed), is the same. unitEnv adds
// settings of a process's own (a STUCK_JSON file each).
export function play(
    script: string,
    map: string,
    args: SimArgs,
    unitEnv: (character: string, seed: number) => Record<string, string> = () => ({}),
): Promise<string> {
    const first = Number(args.env.FROM ?? 1);
    const seeds = Array.from({ length: args.seeds }, (_, i) => first + i);
    // The gauntlet's runs are seeds only: it plays its own adventurers
    const characters = args.env.GAUNTLET === "1" ? [args.characters.join(",")] : args.characters;
    const units = characters.flatMap((character) =>
        seeds.map(
            (seed) => () => playOne(script, map, args, character, seed, unitEnv(character, seed)),
        ),
    );
    return Promise.all(units.map((unit) => slot(args.jobs, unit))).then((outs) => outs.join(""));
}

function playOne(
    script: string,
    map: string,
    args: SimArgs,
    characters: string,
    seed: number,
    extra: Record<string, string>,
): Promise<string> {
    return new Promise((resolve, reject) => {
        const extraArgs = args.minutes !== undefined ? [String(args.minutes)] : [];
        const child = spawn("bun", ["run", "tsx", script, characters, "1", ...extraArgs], {
            env: { ...process.env, ...args.env, ...extra, MAP: map, FROM: String(seed) },
        });
        let out = "";
        child.stdout.on("data", (chunk) => (out += chunk));
        child.stderr.on("data", (chunk) => (out += chunk));
        child.on("error", reject);
        child.on("close", (code) =>
            code === 0
                ? resolve(out)
                : reject(
                      new Error(
                          `${script} on ${map}, ${characters} seed ${seed}: exit ${code}\n${out}`,
                      ),
                  ),
        );
    });
}

// At most `jobs` processes at once, the rest waiting their turn
let running = 0;
const waiting: (() => void)[] = [];
function slot<T>(jobs: number, task: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        const start = () => {
            running++;
            task()
                .then(resolve, reject)
                .finally(() => {
                    running--;
                    waiting.shift()?.();
                });
        };
        if (running < jobs) {
            start();
        } else {
            waiting.push(start);
        }
    });
}

export type Summary = {
    runs: number;
    won: number;
    timedOut: number;
    seconds: number;
    level: number;
    kills: number;
    coins: number;
    caskets: number;
    stuck: number;
    // Seconds and times enemies were stuck on scenery a run (STUCK=1), undefined without it
    monsterStuck?: number;
    monsterStuckTimes?: number;
    // Damage in deaths' last 30 seconds, added up, by enemy
    killedBy: Record<string, number>;
    // Each metric's standard error over the runs (wins and full time as shares of the runs), to
    // tell a real change from a seed's luck
    error: Record<string, number>;
};

// Higher is better but for the stuck ones. monsterStuck only shows where the runs had STUCK=1.
export const METRICS: { key: keyof Summary; label: string; lowerIsBetter?: boolean }[] = [
    { key: "won", label: "wins" },
    { key: "timedOut", label: "full time" },
    { key: "seconds", label: "survived s" },
    { key: "level", label: "level" },
    { key: "kills", label: "kills" },
    { key: "coins", label: "coins" },
    { key: "caskets", label: "caskets" },
    { key: "stuck", label: "bot stuck s", lowerIsBetter: true },
    { key: "monsterStuck", label: "monsters stuck s", lowerIsBetter: true },
];

// A run's value for a metric: wins and full time 1 or 0, so their mean is a share
function value(run: Run, key: string): number | undefined {
    return key === "won"
        ? Number(run.end === "won")
        : key === "timedOut"
          ? Number(run.end === "timed out")
          : (run[key as keyof Run] as number | undefined);
}

function standardError(values: number[]): number {
    if (values.length < 2) {
        return 0;
    }
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1);
    return Math.sqrt(variance / values.length);
}

export function summarise(runs: Run[]): Summary {
    const mean = (key: keyof Run) =>
        runs.length ? runs.reduce((sum, run) => sum + (run[key] as number), 0) / runs.length : 0;
    const killedBy: Record<string, number> = {};
    for (const run of runs) {
        for (const [enemy, amount] of Object.entries(run.killedBy)) {
            killedBy[enemy] = (killedBy[enemy] ?? 0) + amount;
        }
    }
    const watched = runs.length > 0 && runs.every((run) => run.monsterStuck !== undefined);
    return {
        runs: runs.length,
        won: runs.filter((r) => r.end === "won").length,
        timedOut: runs.filter((r) => r.end === "timed out").length,
        seconds: Math.round(mean("seconds")),
        level: Math.round(mean("level") * 10) / 10,
        kills: Math.round(mean("kills")),
        coins: Math.round(mean("coins")),
        caskets: Math.round(mean("caskets") * 10) / 10,
        stuck: Math.round(mean("stuck") * 10) / 10,
        monsterStuck: watched ? Math.round(mean("monsterStuck") * 10) / 10 : undefined,
        monsterStuckTimes: watched ? Math.round(mean("monsterStuckTimes") * 10) / 10 : undefined,
        killedBy,
        error: Object.fromEntries(
            METRICS.map(({ key }) => [
                key,
                standardError(
                    runs.map((run) => value(run, key)).filter((v): v is number => v !== undefined),
                ),
            ]),
        ),
    };
}

// How a metric moved: clearly better or worse (by more than twice the two runs' spread together,
// counting wins and full time as shares), or within the seeds' noise. Undefined when either side
// hasn't got it (monsterStuck without STUCK=1).
export type Change = "better" | "worse" | "noise" | "same";
export function change(
    before: Summary,
    after: Summary,
    metric: (typeof METRICS)[number],
): Change | undefined {
    if (before[metric.key] === undefined || after[metric.key] === undefined) {
        return undefined;
    }
    const share = metric.key === "won" || metric.key === "timedOut";
    const a = share
        ? (before[metric.key] as number) / Math.max(1, before.runs)
        : (before[metric.key] as number);
    const b = share
        ? (after[metric.key] as number) / Math.max(1, after.runs)
        : (after[metric.key] as number);
    if (a === b) {
        return "same";
    }
    const noise = 2 * Math.hypot(before.error[metric.key], after.error[metric.key]);
    if (Math.abs(b - a) <= noise) {
        return "noise";
    }
    return (metric.lowerIsBetter ? b < a : b > a) ? "better" : "worse";
}

// After each number: clearly better, clearly worse, or a difference within the seeds' noise
export const MARKS: Record<Change, string> = { better: "+", worse: "!", noise: "~", same: " " };

// The enemies that did the most damage in deaths' last 30 seconds, for a line
export function topKillers(killedBy: Record<string, number>, count = 4): string {
    return (
        Object.entries(killedBy)
            .sort((a, b) => b[1] - a[1])
            .slice(0, count)
            .map(([enemy, amount]) => `${enemy} ${amount}`)
            .join(", ") || "-"
    );
}
