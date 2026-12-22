import {
    FAST_COINS,
    FAST_CROWD,
    FAST_SPAWN_MAX_DISTANCE,
    FAST_SPAWN_MIN_DISTANCE,
} from "../content/fast";
import { HARD_COINS } from "../content/hard";
import { emptyStats } from "../content/types";
import { Sim, TICKS_PER_SECOND } from "./Sim";
import { makeGrid } from "./world/testGrid";

function openField(): string[] {
    const size = 72;
    const rows: string[] = [];
    for (let y = 0; y < size; y++) {
        const edge = y === 0 || y === size - 1;
        rows.push(edge ? "#".repeat(size) : "#" + ".".repeat(size - 2) + "#");
    }
    return rows;
}

// With no weapons, so nothing dies and no level up stops the clock
function createSim(fast: boolean, mapId = "lumbridge", hard = false): Sim {
    const sim = new Sim({
        grid: makeGrid(openField(), 1000, 1000),
        mapId,
        characterId: "warrior",
        metaStats: emptyStats(),
        seed: 1,
        spawnX: 1036.5,
        spawnY: 1036.5,
        fast,
        hard,
    });
    sim.weapons = [];
    return sim;
}

// Steps it for so many seconds, the player kept alive and standing still. Returns the most
// enemies about at once, and how far from the player each one was as it turned up.
function run(sim: Sim, seconds: number): { most: number; distances: number[] } {
    let most = 0;
    const seen = new Set<unknown>();
    const distances: number[] = [];
    for (let i = 0; i < seconds * TICKS_PER_SECOND; i++) {
        sim.player.hp = sim.player.maxHp;
        sim.step(0, 0);
        most = Math.max(most, sim.enemies.length);
        for (const enemy of sim.enemies) {
            if (!seen.has(enemy)) {
                seen.add(enemy);
                if (!enemy.boss && !enemy.elite) {
                    distances.push(Math.hypot(enemy.x - sim.player.x, enemy.y - sim.player.y));
                }
            }
        }
    }
    return { most, distances };
}

describe("fast mode", () => {
    test("the waves are twice the crowd", () => {
        const normal = run(createSim(false), 90).most;
        const fast = run(createSim(true), 90).most;
        expect(fast).toBeGreaterThanOrEqual(Math.floor(normal * FAST_CROWD) - 1);
    });

    test("wave monsters turn up just off the screen, not well off it", () => {
        const normal = run(createSim(false), 30).distances;
        const fast = run(createSim(true), 30).distances;
        expect(fast.length).toBeGreaterThan(0);
        // A monster takes a step in the tick it turns up
        for (const distance of fast) {
            expect(distance).toBeGreaterThanOrEqual(FAST_SPAWN_MIN_DISTANCE - 1);
            expect(distance).toBeLessThanOrEqual(FAST_SPAWN_MAX_DISTANCE + 1);
        }
        // Nearer than a normal run's, on the whole
        const mean = (list: number[]) => list.reduce((sum, d) => sum + d, 0) / list.length;
        expect(mean(fast)).toBeLessThan(mean(normal) - 1);
    });

    test("its coins are worth less, on hard too", () => {
        expect(FAST_COINS).toBeLessThan(1);
        expect(createSim(false).coinScale).toBe(1);
        expect(createSim(true).coinScale).toBeCloseTo(FAST_COINS);
        expect(createSim(true, "lumbridge", true).coinScale).toBeCloseTo(HARD_COINS * FAST_COINS);
    });

    test("its run says it was fast; a map with no waves isn't", () => {
        expect(createSim(true).getResult().fast).toBe(true);
        expect(createSim(false).getResult().fast).toBeUndefined();
        const fight = createSim(true, "phosani");
        expect(fight.fast).toBe(false);
        expect(fight.getResult().fast).toBeUndefined();
    });
});
