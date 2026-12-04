import { describe, expect, it } from "vitest";

import type { Sim } from "../core/Sim";
import { makeGrid } from "../core/world/testGrid";
import { StuckWatch, summarise } from "./stuckWatch";

// Just what the watch reads of a sim: a hero at (112.5, 205.5) in an open 20 x 10 field with an
// object on every tile of x = 104
function fakeSim() {
    const rows = Array.from({ length: 10 }, () => "....#...............");
    const grid = makeGrid(rows, 100, 200);
    const player = { x: 112.5, y: 205.5, radius: 0.3 };
    return {
        tick: 0,
        grid,
        map: { id: "test" },
        raidRoom: 0,
        heroes: [{ player }],
        isUp: () => true,
        enemies: [] as ReturnType<typeof enemy>[],
    };
}

function enemy(uid: number, x: number, y: number) {
    return {
        uid,
        x,
        y,
        radius: 0.4,
        dead: false,
        boss: false,
        frozen: 0,
        def: { id: "goblin", name: "Goblin" },
    };
}

function run(sim: ReturnType<typeof fakeSim>, watch: StuckWatch, ticks: number, move?: () => void) {
    for (let i = 0; i < ticks; i++) {
        sim.tick++;
        move?.();
        watch.step(sim as unknown as Sim);
    }
}

describe("StuckWatch", () => {
    it("finds an enemy pressed against a wall far from the hero", () => {
        const sim = fakeSim();
        // Against the west side of the object (it fills x 104.2 to 104.8), 8 tiles off
        sim.enemies.push(enemy(1, 103.8, 205.5));
        const watch = new StuckWatch({ seconds: 2 });
        run(sim, watch, 150);
        expect(watch.episodes).toHaveLength(1);
        expect(watch.episodes[0].cause).toBe("wall");
        expect(watch.stuckNow().has(1)).toBe(true);
        watch.finish(sim as unknown as Sim);
        expect(watch.episodes[0].seconds).toBe(3);
    });

    it("doesn't count one that keeps moving, or one standing next to the hero", () => {
        const sim = fakeSim();
        const walker = enemy(1, 101.5, 202.5);
        sim.enemies.push(walker, enemy(2, 113.4, 205.5));
        const watch = new StuckWatch({ seconds: 2 });
        run(sim, watch, 300, () => {
            walker.x += 0.02;
        });
        expect(watch.episodes).toEqual([]);
    });

    it("leaves out the queue round the hero, and bosses unless asked", () => {
        const sim = fakeSim();
        const boss = { ...enemy(2, 101.5, 208.5), boss: true };
        // 3 tiles off: queueing
        sim.enemies.push(enemy(1, 116, 205.5), boss);
        const watch = new StuckWatch();
        run(sim, watch, 300);
        expect(watch.episodes).toEqual([]);
        const withBosses = new StuckWatch({ bosses: true });
        run(sim, withBosses, 300);
        expect(withBosses.episodes.map((e) => [e.uid, e.cause])).toEqual([[2, "crowd"]]);
    });

    it("leaves out what isn't after the hero, and a faction's enemy fighting another's", () => {
        const sim = fakeSim();
        const leech = { ...enemy(1, 103.8, 205.5), def: { id: "leech", name: "Leech", flees: {} } };
        const zamorak = {
            ...enemy(2, 101.5, 208.5),
            def: { id: "z", name: "Z", faction: "zamorak" },
        };
        const saradomin = {
            ...enemy(3, 101.5, 209.2),
            def: { id: "s", name: "S", faction: "saradomin" },
        };
        sim.enemies.push(leech, zamorak, saradomin);
        const watch = new StuckWatch();
        run(sim, watch, 300);
        expect(watch.episodes).toEqual([]);
        // Apart, the same two are stuck like anything else
        saradomin.y = 202;
        const apart = new StuckWatch();
        run(sim, apart, 300);
        expect(apart.episodes.map((e) => e.uid).sort()).toEqual([2, 3]);
    });

    it("sums episodes by enemy, longest first", () => {
        const summary = summarise(
            [
                { enemyId: "a", name: "A", seconds: 2, cause: "wall" },
                { enemyId: "b", name: "B", seconds: 5, cause: "crowd" },
                { enemyId: "a", name: "A", seconds: 4, cause: "crowd" },
            ].map((e, uid) => ({
                ...e,
                uid,
                radius: 0.4,
                x: 0,
                y: 0,
                atSeconds: 0,
                distance: 9,
            })) as never,
        );
        expect(
            summary.map((row) => [
                row.enemyId,
                row.episodes,
                row.wall,
                row.crowd,
                row.totalSeconds,
            ]),
        ).toEqual([
            ["a", 2, 1, 1, 6],
            ["b", 1, 0, 1, 5],
        ]);
    });
});
