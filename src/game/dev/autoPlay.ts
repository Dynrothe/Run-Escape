// Dev only: the dev menu's Auto play. The balance bot plays the hero in the browser: each tick it
// asks the bot's own steering (scripts/game/botSteer.ts, tombsBot.ts, bossReads.ts, which
// simulate-run.ts plays with) where to go, in the order simulate-run.ts's loop does: the Tombs'
// rooms, a hero's own buttons, then a boss fight's moves or the waves' (bones, crowds, and what a
// boss marks on the ground), every 5 ticks, with a wiggle when it's stuck against something.
// It plays dodging (DODGE=1) and pressing a fight's button (SMITE), with no reaction delay.
import { pressButton } from "../../../scripts/game/bossReads";
import {
    botMove,
    fightMove,
    kitPlan,
    setBotMap,
    uncursed,
    useKit,
} from "../../../scripts/game/botSteer";
import { tombsMove, useItems } from "../../../scripts/game/tombsBot";
import type { Sim } from "../core/Sim";

export class AutoPlay {
    private sim?: Sim;
    private move = { x: 0, y: 0 };
    private lastX = 0;
    private lastY = 0;
    private stuckTicks = 0;
    // Which way the hero's heading, turned towards the bot's move a little each tick
    private heading = { x: 0, y: 0 };

    // The move for this tick, before sim.step(). Also uses the hero's items and buttons, as the bot
    // does, straight on the sim (a solo run's, which is all the menu lets it play).
    step(sim: Sim): { x: number; y: number } {
        if (sim !== this.sim) {
            this.sim = sim;
            setBotMap(sim.map, sim.grid);
            this.move = { x: 0, y: 0 };
            this.lastX = sim.player.x;
            this.lastY = sim.player.y;
            this.stuckTicks = 0;
            this.heading = { x: 0, y: 0 };
        }
        if (sim.tick % 25 === 0) {
            useItems(sim);
        }
        const planned = tombsMove(sim);
        const kit = planned ? undefined : kitPlan(sim);
        if (planned) {
            this.move = planned;
        } else if (kit) {
            this.move = kit.move;
            useKit(sim, kit);
        } else if (sim.tick % 5 === 0) {
            const moved = Math.hypot(sim.player.x - this.lastX, sim.player.y - this.lastY);
            this.move = fightMove(sim) ?? botMove(sim);
            // Stuck against a wall: wiggle sideways for a moment
            this.stuckTicks = moved < 0.05 ? this.stuckTicks + 5 : 0;
            if (this.stuckTicks > 15) {
                const side = (sim.tick / 50) % 2 < 1 ? 1 : -1;
                this.move = { x: -this.move.y * side, y: this.move.x * side };
            }
            this.lastX = sim.player.x;
            this.lastY = sim.player.y;
        }
        pressButton(sim, false);
        return uncursed(sim, this.turn(this.move, this.enemyNear(sim)));
    }

    private enemyNear(sim: Sim): boolean {
        const player = sim.player;
        return sim.enemies.some(
            (enemy) =>
                !enemy.dead &&
                Math.hypot(enemy.x - player.x, enemy.y - player.y) - enemy.radius < BACK_NEAR,
        );
    }

    // Turns the heading towards where the bot wants to go by at most MAX_TURN a tick, so the hero
    // arcs round as a person on a keyboard or stick does rather than snapping to each new
    // decision. Only the browser's Auto play does: simulate-run.ts plays the bot's moves as they
    // are, so its numbers don't change. Starting and stopping aren't slowed, nor turning nearly
    // straight back with an enemy close (BACK_NEAR): out of its reach comes first. Every turn back
    // taken at once made it no smoother; none at all cost it runs.
    private turn(want: { x: number; y: number }, near: boolean): { x: number; y: number } {
        const length = Math.hypot(want.x, want.y);
        const had = Math.hypot(this.heading.x, this.heading.y);
        if (length < 1e-6 || had < 1e-6) {
            this.heading = { x: want.x, y: want.y };
            return this.heading;
        }
        const angle = Math.atan2(want.y, want.x);
        const from = Math.atan2(this.heading.y, this.heading.x);
        let delta = angle - from;
        delta = Math.atan2(Math.sin(delta), Math.cos(delta));
        if (near && Math.abs(delta) > BACK_TURN) {
            this.heading = { x: want.x, y: want.y };
            return this.heading;
        }
        const step = Math.max(-MAX_TURN, Math.min(MAX_TURN, delta));
        const to = from + step;
        this.heading = { x: Math.cos(to) * length, y: Math.sin(to) * length };
        return this.heading;
    }
}

// Radians a tick the heading turns at most (about 90 degrees in a fifth of a second)
const MAX_TURN = Math.PI / 20;
// A turn of more than this is taken at once: getting out of something comes first
const BACK_TURN = (Math.PI * 5) / 6;
// Within this many tiles of an enemy, a turn back is taken at once
const BACK_NEAR = 2.5;
