import { describe, expect, it } from "vitest";

import { getEnemy } from "../content/enemies";
import { emptyStats } from "../content/types";
import { Sim, TICKS_PER_SECOND } from "./Sim";
import { makeGrid } from "./world/testGrid";

// A field 150 tiles across with a wall from side to side (y = 30), but for a gap at its far west
// end: the hero north of the wall, an enemy south of it right across from them. They connect,
// but only round by the gap, past the flow field's 96-tile window, so the field has no way
// from the enemy to the hero.
const WIDTH = 150;
const HEIGHT = 60;
const WALL_Y = 30;
const HERO = { x: 1075.5, y: 1045.5 };
const ACROSS = { x: 1075.5, y: 1020.5 };

function walledField(): string[] {
    const rows: string[] = [];
    // rows[0] is the north
    for (let row = 0; row < HEIGHT; row++) {
        const y = HEIGHT - 1 - row;
        let line = "";
        for (let x = 0; x < WIDTH; x++) {
            const edge = x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1;
            const wall = y === WALL_Y && x > 3;
            line += edge || wall ? "#" : ".";
        }
        rows.push(line);
    }
    return rows;
}

function createSim(): Sim {
    const sim = new Sim({
        grid: makeGrid(walledField(), 1000, 1000),
        characterId: "warrior",
        metaStats: emptyStats(),
        seed: 1,
        spawnX: HERO.x,
        spawnY: HERO.y,
    });
    sim.devGod = true;
    return sim;
}

function spawnGoblin(sim: Sim, at: { x: number; y: number }) {
    return sim["spawnEnemy"](getEnemy("goblin"), "normal", at);
}

function seconds(sim: Sim, count: number): void {
    for (let i = 0; i < count * TICKS_PER_SECOND; i++) {
        sim.player.x = sim.player.prevX = HERO.x;
        sim.player.y = sim.player.prevY = HERO.y;
        sim.step(0, 0);
    }
}

describe("an enemy the flow field can't reach", () => {
    it("is brought round to the hero's side after a while, not at once", () => {
        const sim = createSim();
        seconds(sim, 0.1);
        expect(sim.flowField.isReachable(Math.floor(ACROSS.x), Math.floor(ACROSS.y))).toBe(false);
        const goblin = spawnGoblin(sim, ACROSS);
        expect(goblin).toBeDefined();
        seconds(sim, 2);
        // Still south of the wall, walking into it
        expect(goblin!.y).toBeLessThan(1000 + WALL_Y);
        seconds(sim, 1.5);
        expect(goblin!.dead).toBe(false);
        expect(goblin!.y).toBeGreaterThan(1000 + WALL_Y);
        expect(sim.flowField.isReachable(Math.floor(goblin!.x), Math.floor(goblin!.y))).toBe(true);
    });

    it("isn't moved when it can get there", () => {
        const sim = createSim();
        seconds(sim, 0.1);
        const goblin = spawnGoblin(sim, { x: HERO.x + 12, y: HERO.y });
        let largestJump = 0;
        for (let i = 0; i < 4 * TICKS_PER_SECOND; i++) {
            const before = { x: goblin!.x, y: goblin!.y };
            seconds(sim, 1 / TICKS_PER_SECOND);
            largestJump = Math.max(
                largestJump,
                Math.hypot(goblin!.x - before.x, goblin!.y - before.y),
            );
        }
        // Walks, never more than a fraction of a tile a tick
        expect(largestJump).toBeLessThan(0.5);
    });
});
