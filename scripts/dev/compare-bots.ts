// Compares the balance bot at another commit with the bot in this checkout: both play the same
// maps, adventurers and seeds with simulate-run.ts, and it prints, by map and adventurer, how each
// did and what killed it, flagging what got worse. For changing the bot's play
// (scripts/game/botSteer.ts) without making it worse anywhere.
//
//   bun run tsx scripts/dev/compare-bots.ts --maps morytania --env "META=max ARMOURY=max"
//   bun run tsx scripts/dev/compare-bots.ts --ref release-0.39.0 --maps lumbridge,barrows --seeds 6
//   bun run tsx scripts/dev/compare-bots.ts --maps barrows --json > compare.json
//
// Options:
//   --ref <commit>        the bot to compare with (release-0.39.0 by default)
//   --maps <a,b>          maps, one process each per bot (lumbridge by default)
//   --characters <a,b>    adventurers (warrior,wizard,ranger by default: one of each style)
//   --seeds <n>           seeds each (5 by default; a bot change wants 5 or more, as 3 is noisy)
//   --env "<A=1 B=2>"     simulate-run.ts's settings for both (META=max ARMOURY=max for a later map)
//   --minutes <m>         cap each run at m minutes (for endless maps; runs end at their own
//                         time otherwise)
//   --jobs <n>            processes at once (all the machine's cores but two by default): each
//                         adventurer's seed is played on its own, as one process would play it
//   --json                the numbers as JSON on stdout, for agents
//
// With STUCK=1 in --env (both bots need it: a ref from before it was added has no stuck lines),
// it also compares how long enemies were stuck on scenery a run ("monsters stuck s").
//
// Each metric is old → new, marked + when clearly better, ! when clearly worse (by more than twice
// the two bots' standard errors together), ~ when the difference is within the seeds' noise. A
// bot change should leave no !, and more seeds turn ~ into one or the other.
//
// Only scripts/game/ is taken from --ref (into a folder there that's removed after): the game's
// code is this checkout's for both, so what differs is the bot's play, not the game. The old bot's
// runs are kept in caches/bot-compare/ for the same settings: delete it after changing the game.
// To try the new bot with other numbers, --env 'BOT_TUNE={"engagePack":3}' (botSteer.ts tuning).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import {
    MARKS,
    METRICS,
    Run,
    SimArgs,
    Summary,
    change,
    fail,
    parseRuns,
    parseSimArgs,
    play,
    summarise,
    topKillers,
} from "./simRuns";

// The ref's scripts/game/, in a folder inside it, so what it imports from outside (the game's
// src/, scripts/cache/) is this checkout's: one level further up, so those imports are rewritten
function exportRef(name: string): { dir: string; ref: string } {
    // A release branch is often only the remote's in a clone
    const ref = [name, `origin/${name}`].find((candidate) => {
        try {
            execFileSync("git", ["rev-parse", "--verify", "--quiet", candidate], {
                stdio: "ignore",
            });
            return true;
        } catch {
            return false;
        }
    });
    if (!ref) {
        fail(`No commit ${name} or origin/${name}: git fetch, or give --ref`);
    }
    const sha = execFileSync("git", ["rev-parse", "--short", ref], { encoding: "utf8" }).trim();
    const dir = join("scripts", "game", `.bot-${sha}`);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const files = execFileSync("git", ["ls-tree", "--name-only", ref, "scripts/game/"], {
        encoding: "utf8",
    })
        .split("\n")
        .filter((f) => f.endsWith(".ts"));
    for (const file of files) {
        const text = execFileSync("git", ["show", `${ref}:${file}`], { encoding: "utf8" });
        writeFileSync(
            join(dir, file.slice("scripts/game/".length)),
            // Everything it imports from outside scripts/game/ is a level further up
            text.replace(/(from |import\()"\.\.\//g, '$1"../../'),
        );
    }
    return { dir, ref };
}

// The old bot's runs only change with its commit, this checkout's game (src/, committed or not,
// which they play on) and the settings, so they're kept in caches/bot-compare/ (gitignored) and
// played again only for something new. BOT_TUNE is the new bot's, so it's left out of the key.
function playOld(dir: string, ref: string, map: string, args: SimArgs): Promise<string> {
    const sha = execFileSync("git", ["rev-parse", ref], { encoding: "utf8" }).trim();
    const game = createHash("sha1")
        .update(execFileSync("git", ["rev-parse", "HEAD:src"], { encoding: "utf8" }))
        .update(execFileSync("git", ["diff", "HEAD", "--", "src"]))
        .digest("hex");
    const env = Object.entries(args.env)
        .filter(([key]) => key !== "BOT_TUNE")
        .map(([k, v]) => `${k}=${v}`)
        .sort()
        .join(" ");
    const key = `${sha}|${game}|${map}|${args.characters.join(",")}|${args.seeds}|${env}`;
    const file = join(
        "caches",
        "bot-compare",
        `${createHash("sha1").update(key).digest("hex")}.txt`,
    );
    if (existsSync(file)) {
        return Promise.resolve(readFileSync(file, "utf8"));
    }
    return play(join(dir, "simulate-run.ts"), map, args).then((out) => {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, out);
        return out;
    });
}

// A table column's width
const COLUMN = 20;

// The metrics both sides have (monsters stuck only with STUCK=1 on both)
function shown(before: Summary, after: Summary): typeof METRICS {
    return METRICS.filter((m) => change(before, after, m) !== undefined);
}

async function main(): Promise<void> {
    let refName = "release-0.39.0";
    const args = parseSimArgs(
        process.argv.slice(2),
        "scripts/dev/compare-bots.ts",
        (flag, value) => {
            if (flag === "--ref") {
                refName = value();
                return true;
            }
            return false;
        },
    );
    const log = args.json ? console.error : console.log;
    const { dir, ref } = exportRef(refName);
    log(
        `Old bot: ${ref} (${dir}); new: this checkout. ${args.seeds} seeds each, ${args.jobs} at once.`,
    );
    try {
        const started = performance.now();
        const outputs = await Promise.all(
            args.maps.flatMap((map) => [
                playOld(dir, ref, map, args).then((out) => ({
                    map,
                    bot: "old",
                    out,
                })),
                play("scripts/game/simulate-run.ts", map, args).then((out) => ({
                    map,
                    bot: "new",
                    out,
                })),
            ]),
        );
        const report = args.maps.map((map) => {
            const runsOf = (bot: string) =>
                parseRuns(outputs.find((o) => o.map === map && o.bot === bot)!.out);
            const oldRuns = runsOf("old");
            const newRuns = runsOf("new");
            const rows = ["all", ...args.characters].map((character) => {
                const pick = (runs: Run[]) =>
                    character === "all" ? runs : runs.filter((r) => r.character === character);
                const before = summarise(pick(oldRuns));
                const after = summarise(pick(newRuns));
                const changes = Object.fromEntries(
                    shown(before, after).map((metric) => [
                        metric.label,
                        change(before, after, metric)!,
                    ]),
                );
                const worse = Object.keys(changes).filter((label) => changes[label] === "worse");
                return { character, before, after, changes, worse };
            });
            return { map, env: args.env, rows };
        });
        if (args.json) {
            console.log(JSON.stringify({ ref, seeds: args.seeds, report }, null, 2));
            return;
        }
        console.log(
            "\nEach is old → new: + clearly better, ! clearly worse (more than twice the runs' " +
                "spread), ~ within the seeds' noise.",
        );
        for (const { map, rows } of report) {
            console.log(
                `\n${map} ${Object.entries(args.env)
                    .map(([k, v]) => `${k}=${v}`)
                    .join(" ")}`,
            );
            const metrics = shown(rows[0].before, rows[0].after);
            console.log(
                "  " +
                    "".padEnd(10) +
                    metrics.map(({ label }) => label.padStart(COLUMN)).join("") +
                    "  clearly worse",
            );
            for (const { character, before, after, changes, worse } of rows) {
                console.log(
                    "  " +
                        character.padEnd(10) +
                        metrics
                            .map(({ key, label }) =>
                                `${before[key]} → ${after[key]} ${MARKS[changes[label]]}`.padStart(
                                    COLUMN,
                                ),
                            )
                            .join("") +
                        "  " +
                        (worse.length ? worse.join(", ") : "-"),
                );
            }
            for (const { character, before, after } of rows.filter((r) => r.character !== "all")) {
                console.log(
                    `  ${character} killed by: old ${topKillers(before.killedBy)} | ` +
                        `new ${topKillers(after.killedBy)}`,
                );
            }
        }
        log(
            `\nDone in ${Math.round((performance.now() - started) / 1000)} s. --json for the data.`,
        );
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
