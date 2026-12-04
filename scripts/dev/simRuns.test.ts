import { describe, expect, it } from "vitest";

import { METRICS, change, parseRuns, summarise } from "./simRuns";

// simulate-run.ts's lines as it prints them, a death's damage line before its run's
const OUTPUT = `
warrior seed 1
  damage taken in the last 30s: count_draynor 40, skeleton (elite) 4, skeleton 2
  stuck: monsters 3 times 12.5s (wall 2, crowd 1), longest Zombie at 3210.5, 3220 6s; bot 1s
warrior seed 1: died at 7:30, level 20, 900 kills, 120 coins, 3 caskets, 1 power-ups, stuck 2s (0.1ms per tick)

warrior seed 2
  stuck: monsters 0 times 0s (wall 0, crowd 0); bot 0s
warrior seed 2: VICTORY at 15:00, level 40, 3000 kills, 600 coins, 9 caskets, 4 power-ups, stuck 0s (0.1ms per tick)
`;

describe("parseRuns", () => {
    it("reads each run, what killed it and how long enemies were stuck", () => {
        const runs = parseRuns(OUTPUT);
        expect(runs).toHaveLength(2);
        expect(runs[0]).toMatchObject({
            character: "warrior",
            seed: 1,
            end: "died",
            seconds: 450,
            level: 20,
            kills: 900,
            coins: 120,
            caskets: 3,
            stuck: 2,
            monsterStuck: 12.5,
            monsterStuckTimes: 3,
        });
        // An elite's damage counts with its kind's
        expect(runs[0].killedBy).toEqual({ count_draynor: 40, skeleton: 6 });
        expect(runs[1]).toMatchObject({ end: "won", seconds: 900, monsterStuck: 0, killedBy: {} });
    });

    it("leaves enemies' stuck time out when the runs weren't watched", () => {
        const runs = parseRuns(OUTPUT.replace(/ {2}stuck: .*\n/g, ""));
        expect(runs.every((run) => run.monsterStuck === undefined)).toBe(true);
        expect(summarise(runs).monsterStuck).toBeUndefined();
        const monsters = METRICS.find((m) => m.key === "monsterStuck")!;
        expect(change(summarise(runs), summarise(parseRuns(OUTPUT)), monsters)).toBeUndefined();
    });
});

describe("change", () => {
    const seconds = METRICS.find((m) => m.key === "seconds")!;
    const runsOf = (lives: number[]) =>
        lives.map((s, i) => ({
            character: "warrior",
            seed: i + 1,
            end: "died" as const,
            seconds: s,
            level: 1,
            kills: 0,
            coins: 0,
            caskets: 0,
            stuck: 0,
            killedBy: {},
        }));

    it("calls a gap within the runs' spread noise, and one well past it better or worse", () => {
        const before = summarise(runsOf([300, 500, 400, 600]));
        expect(change(before, summarise(runsOf([320, 520, 420, 620])), seconds)).toBe("noise");
        expect(change(before, summarise(runsOf([900, 1000, 950, 1050])), seconds)).toBe("better");
        expect(change(before, summarise(runsOf([100, 120, 110, 130])), seconds)).toBe("worse");
    });
});
