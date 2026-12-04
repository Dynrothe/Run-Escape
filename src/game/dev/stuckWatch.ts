// Dev only: notices enemies that should be coming for a hero but aren't getting anywhere, for the
// dev server's debug view (devView.ts) and scripts/dev/stuck-monsters.ts. It only reads the sim,
// so watching a run never changes how it plays. Nothing in the game imports it: the debug view
// loads it behind import.meta.env.DEV, so a build leaves it out (scripts/dev/check-dev-leaks.ts
// checks).
import type { Sim } from "../core/Sim";
import type { Enemy } from "../core/entities";
import { isCircleFree } from "../core/world/Collision";

// Why it isn't moving: pressed against the map (a wall, a fence, scenery) or held up by the other
// enemies round it. A guess from where it stands, not from what the sim did.
export type StuckCause = "wall" | "crowd";

// One enemy's time stuck, from when it stopped getting anywhere until it moved, died or the
// watch ended
export type StuckEpisode = {
    uid: number;
    enemyId: string;
    name: string;
    radius: number;
    // Where it was when it was first seen stuck, in world tiles
    x: number;
    y: number;
    // The raid room it was in (1 is the first), or undefined off a raid
    room?: number;
    // The run's clock as it got stuck, and how long it stayed (counting the time it took to
    // notice)
    atSeconds: number;
    seconds: number;
    cause: StuckCause;
    // How far it was from the nearest hero, in tiles, and where that hero stood: the way the
    // enemy was trying to go
    distance: number;
    heroX?: number;
    heroY?: number;
};

export type StuckWatchOptions = {
    // How long an enemy has to stay within `move` tiles of one spot to count as stuck
    seconds?: number;
    move?: number;
    // Enemies this close to a hero (past their edges) have got there, and aren't stuck
    near?: number;
    // Held up this close to a hero is queueing for them, not stuck: the crowd round a hero who
    // stands still packs in, and pushes the outer ones against whatever's there
    queue?: number;
    // Bosses stand still on purpose (windups, channels, keeping their distance), so they're left
    // out unless asked for
    bosses?: boolean;
};

// Where an enemy settled, and since when
type Anchor = { x: number; y: number; tick: number; episode?: StuckEpisode };

const TICKS_PER_SECOND = 50;

export class StuckWatch {
    readonly seconds: number;
    readonly move: number;
    readonly near: number;
    readonly queue: number;
    readonly bosses: boolean;
    // Finished episodes, and those still going (which finish() closes)
    readonly episodes: StuckEpisode[] = [];
    private readonly anchors = new Map<number, Anchor>();
    // The tick of the last step, to start over when a run's restarted
    private lastTick = -1;
    private lastSim?: Sim;

    constructor(options: StuckWatchOptions = {}) {
        this.seconds = options.seconds ?? 2;
        this.move = options.move ?? 0.5;
        this.near = options.near ?? 2;
        this.queue = options.queue ?? 6;
        this.bosses = options.bosses ?? false;
    }

    // Once a tick, after sim.step()
    step(sim: Sim): void {
        if (sim !== this.lastSim || sim.tick < this.lastTick) {
            this.reset();
            this.lastSim = sim;
        }
        if (sim.tick === this.lastTick) {
            return;
        }
        this.lastTick = sim.tick;
        const seen = new Set<number>();
        for (const enemy of sim.enemies) {
            if (enemy.dead) {
                continue;
            }
            seen.add(enemy.uid);
            let anchor = this.anchors.get(enemy.uid);
            if (!anchor) {
                this.anchors.set(enemy.uid, { x: enemy.x, y: enemy.y, tick: sim.tick });
                continue;
            }
            const moved = Math.hypot(enemy.x - anchor.x, enemy.y - anchor.y);
            const distance = this.heroGap(sim, enemy);
            if (moved > this.move || !this.watched(enemy) || distance <= this.near) {
                this.close(anchor, sim);
                anchor = { x: enemy.x, y: enemy.y, tick: sim.tick };
                this.anchors.set(enemy.uid, anchor);
                continue;
            }
            if (anchor.episode) {
                anchor.episode.seconds = (sim.tick - anchor.tick) / TICKS_PER_SECOND;
                continue;
            }
            if (sim.tick - anchor.tick >= this.seconds * TICKS_PER_SECOND) {
                if (distance <= this.queue || this.brawling(sim, enemy)) {
                    // In the queue round a hero, or fighting: starts over, so it's asked again later
                    anchor.x = enemy.x;
                    anchor.y = enemy.y;
                    anchor.tick = sim.tick;
                    continue;
                }
                const cause = this.cause(sim, enemy);
                anchor.episode = {
                    uid: enemy.uid,
                    enemyId: enemy.def.id,
                    name: enemy.def.name,
                    radius: enemy.radius,
                    x: round(enemy.x),
                    y: round(enemy.y),
                    room: sim.map.raid ? sim.raidRoom + 1 : undefined,
                    atSeconds: round(anchor.tick / TICKS_PER_SECOND),
                    seconds: (sim.tick - anchor.tick) / TICKS_PER_SECOND,
                    cause,
                    distance: round(distance),
                    ...this.nearestHero(sim, enemy),
                };
                this.episodes.push(anchor.episode);
            }
        }
        // Gone (died, vanished between rooms): whatever it was in is over
        for (const [uid, anchor] of this.anchors) {
            if (!seen.has(uid)) {
                this.close(anchor, sim);
                this.anchors.delete(uid);
            }
        }
    }

    // The enemies stuck right now, by uid
    stuckNow(): Map<number, StuckEpisode> {
        const now = new Map<number, StuckEpisode>();
        for (const [uid, anchor] of this.anchors) {
            if (anchor.episode) {
                now.set(uid, anchor.episode);
            }
        }
        return now;
    }

    // Ends every episode still going, at the sim's current tick
    finish(sim: Sim): void {
        for (const anchor of this.anchors.values()) {
            this.close(anchor, sim);
        }
    }

    reset(): void {
        this.anchors.clear();
        this.episodes.length = 0;
        this.lastTick = -1;
    }

    // Whether it ought to be on its way: walkers only, not one standing still on purpose
    private watched(enemy: Enemy): boolean {
        const def = enemy.def;
        return (
            !def.stationary &&
            // Walks through walls
            !def.ghost &&
            // Not after the hero: off to heal (Pest Control's spinners), away from them (the Scar's
            // light leeches, Castle Wars' flag carrier), or round a boss
            !def.heals &&
            !def.flees &&
            !def.circles &&
            (this.bosses || !enemy.boss) &&
            // Kept to its own spot (an Awakened invader)
            !enemy.pocket &&
            enemy.frozen === 0 &&
            !enemy.staggered &&
            !enemy.jump
        );
    }

    // Tiles from its edge to the nearest standing hero's, or Infinity with nobody up. A shooter
    // that's in range has got where it's going.
    private nearestHero(sim: Sim, enemy: Enemy): { heroX?: number; heroY?: number } {
        let best: { heroX?: number; heroY?: number } = {};
        let bestSq = Infinity;
        for (const hero of sim.heroes) {
            const d = (hero.player.x - enemy.x) ** 2 + (hero.player.y - enemy.y) ** 2;
            if (sim.isUp(hero) && d < bestSq) {
                bestSq = d;
                best = { heroX: round(hero.player.x), heroY: round(hero.player.y) };
            }
        }
        return best;
    }

    private heroGap(sim: Sim, enemy: Enemy): number {
        let best = Infinity;
        for (const hero of sim.heroes) {
            if (!sim.isUp(hero)) {
                continue;
            }
            const gap =
                Math.hypot(hero.player.x - enemy.x, hero.player.y - enemy.y) -
                enemy.radius -
                hero.player.radius;
            best = Math.min(best, gap);
        }
        const shot = enemy.def.shot;
        return shot && best <= shot.range ? 0 : best;
    }

    // A faction's enemy up against another faction's is fighting it (the God Wars Dungeon's
    // armies, Castle Wars' teams), as it's meant to, not stuck. Only asked of one that's about to
    // count, so it costs nothing a tick.
    private brawling(sim: Sim, enemy: Enemy): boolean {
        const faction = enemy.def.faction;
        if (!faction) {
            return false;
        }
        return sim.enemies.some(
            (other) =>
                !other.dead &&
                other.def.faction !== undefined &&
                other.def.faction !== faction &&
                Math.hypot(other.x - enemy.x, other.y - enemy.y) <
                    other.radius + enemy.radius + 0.5,
        );
    }

    // Touching the map's collision, or only other enemies
    private cause(sim: Sim, enemy: Enemy): StuckCause {
        const grid = enemy.def.flies ? sim["getMoveGrid"](enemy.def) : sim.grid;
        return isCircleFree(grid, enemy.x, enemy.y, enemy.radius + 0.15) ? "crowd" : "wall";
    }

    private close(anchor: Anchor, sim: Sim): void {
        if (anchor.episode) {
            anchor.episode.seconds = round((sim.tick - anchor.tick) / TICKS_PER_SECOND);
            anchor.episode = undefined;
        }
    }
}

// How long stuck episodes add up to, per enemy kind, worst first: for the CLI's table and JSON
export type StuckSummary = {
    enemyId: string;
    name: string;
    radius: number;
    episodes: number;
    wall: number;
    crowd: number;
    totalSeconds: number;
    longestSeconds: number;
};

export function summarise(episodes: readonly StuckEpisode[]): StuckSummary[] {
    const byEnemy = new Map<string, StuckSummary>();
    for (const episode of episodes) {
        let row = byEnemy.get(episode.enemyId);
        if (!row) {
            row = {
                enemyId: episode.enemyId,
                name: episode.name,
                radius: episode.radius,
                episodes: 0,
                wall: 0,
                crowd: 0,
                totalSeconds: 0,
                longestSeconds: 0,
            };
            byEnemy.set(episode.enemyId, row);
        }
        row.episodes++;
        row[episode.cause]++;
        row.totalSeconds = round(row.totalSeconds + episode.seconds);
        row.longestSeconds = Math.max(row.longestSeconds, episode.seconds);
    }
    return [...byEnemy.values()].sort((a, b) => b.totalSeconds - a.totalSeconds);
}

function round(value: number): number {
    return Math.round(value * 10) / 10;
}
