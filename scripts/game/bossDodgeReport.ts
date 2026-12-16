// BOSS_DODGE=1 in simulate-run.ts: how readable and dodgeable each boss attack is, over every run.
// For each attack (by boss and name): how often it was used, its warning (seconds from its windup
// starting to it landing), how often it hit a hero and for how much, its biggest hit as a share of
// the hero's hitpoints, and how often it landed within a second of a different attack (when
// patterns stop being readable). Run with DODGE=1 for a hero that dodges what it can see, and
// REACT=0.25 for one a person's quarter-second late: an attack that still hits at REACT=0 had no
// safe spot or time. BOSS_DODGE_JSON=file writes it all as JSON, for agents and before/after.
//
// Bosses go by name, not id: one that changes form mid-fight (Nylocas Vasilias's colours) swaps its
// id, and a windup's use and its hits would land under different ones.
//
// It only reads the sim, so a run plays the same with it on.
import { writeFileSync } from "node:fs";

import { getEnemy } from "../../src/game/content/enemies";
import type { Sim } from "../../src/game/core/Sim";
import type { SimEvent } from "../../src/game/core/entities";

const TICKS_PER_SECOND = 50;
// Two attacks landing this close together count as overlapping
const OVERLAP_TICKS = TICKS_PER_SECOND;

export type AttackStats = {
    boss: string;
    attack: string;
    // Windups seen (attacks without a windup, bullets and the like, have only hits)
    uses: number;
    warnSeconds: number[];
    hits: number;
    damage: number;
    // Biggest single hit, as a share of the hero's hitpoints then
    worstShare: number;
    // Uses that landed within OVERLAP_TICKS of a different attack's
    overlapped: number;
};

type Landing = { tick: number; key: string };

export class BossDodgeReport {
    readonly attacks = new Map<string, AttackStats>();
    runs = 0;
    // Seconds of boss fight, summed over the runs
    fightSeconds = 0;

    startRun(): BossDodgeRun {
        this.runs++;
        return new BossDodgeRun(this);
    }

    stats(boss: string, attack: string): AttackStats {
        const key = `${boss}|${attack}`;
        let stats = this.attacks.get(key);
        if (!stats) {
            stats = {
                boss,
                attack,
                uses: 0,
                warnSeconds: [],
                hits: 0,
                damage: 0,
                worstShare: 0,
                overlapped: 0,
            };
            this.attacks.set(key, stats);
        }
        return stats;
    }

    print(): void {
        const rows = [...this.attacks.values()].sort(
            (a, b) => a.boss.localeCompare(b.boss) || b.hits - a.hits,
        );
        if (rows.length === 0) {
            console.log("\nBoss attacks: none seen");
            return;
        }
        console.log(
            `\nBoss attacks (${this.runs} runs, ${Math.round(this.fightSeconds)}s of boss fights)`,
        );
        console.log(
            "boss".padEnd(26) +
                "attack".padEnd(24) +
                "uses".padStart(6) +
                "warn s".padStart(8) +
                "hit/use".padStart(9) +
                "hits".padStart(6) +
                "dmg".padStart(8) +
                "worst%".padStart(8) +
                "overlap".padStart(9),
        );
        for (const s of rows) {
            const warn = s.warnSeconds.length
                ? (s.warnSeconds.reduce((a, b) => a + b, 0) / s.warnSeconds.length).toFixed(2)
                : "-";
            console.log(
                s.boss.slice(0, 25).padEnd(26) +
                    s.attack.slice(0, 23).padEnd(24) +
                    String(s.uses).padStart(6) +
                    warn.padStart(8) +
                    (s.uses ? (s.hits / s.uses).toFixed(2) : "-").padStart(9) +
                    String(s.hits).padStart(6) +
                    String(Math.round(s.damage)).padStart(8) +
                    `${Math.round(s.worstShare * 100)}%`.padStart(8) +
                    (s.uses ? `${Math.round((100 * s.overlapped) / s.uses)}%` : "-").padStart(9),
            );
        }
    }

    writeJson(file: string, settings: Record<string, string | undefined>): void {
        writeFileSync(
            file,
            JSON.stringify(
                {
                    settings,
                    runs: this.runs,
                    fightSeconds: this.fightSeconds,
                    attacks: [...this.attacks.values()],
                },
                null,
                2,
            ),
        );
    }
}

export class BossDodgeRun {
    // Windups already counted: enemy uid and start tick
    private readonly seen = new Set<string>();
    private readonly landings: Landing[] = [];

    constructor(private readonly report: BossDodgeReport) {}

    // After each tick, with the events it took
    observe(sim: Sim, events: readonly SimEvent[]): void {
        let fighting = false;
        for (const enemy of sim.enemies) {
            if (enemy.dead || !enemy.bossState) {
                continue;
            }
            fighting = true;
            const windup = enemy.bossState.windup;
            if (!windup) {
                continue;
            }
            const id = `${enemy.uid}|${windup.startTick}`;
            if (this.seen.has(id)) {
                continue;
            }
            this.seen.add(id);
            const stats = this.report.stats(enemy.def.name, windup.attack.name);
            stats.uses++;
            stats.warnSeconds.push((windup.landTick - windup.startTick) / TICKS_PER_SECOND);
            const key = `${enemy.def.name}|${windup.attack.name}`;
            for (const other of this.landings) {
                if (other.key !== key && Math.abs(other.tick - windup.landTick) <= OVERLAP_TICKS) {
                    stats.overlapped++;
                    break;
                }
            }
            this.landings.push({ tick: windup.landTick, key });
            // Only the last few seconds' landings can overlap a new one
            while (
                this.landings.length > 0 &&
                this.landings[0].tick < sim.tick - 10 * TICKS_PER_SECOND
            ) {
                this.landings.shift();
            }
        }
        if (fighting) {
            this.report.fightSeconds += 1 / TICKS_PER_SECOND;
        }
        for (const event of events) {
            if (event.type !== "playerHit" || event.missed || !event.attack) {
                continue;
            }
            const stats = this.report.stats(getEnemy(event.enemyId).name, event.attack);
            stats.hits++;
            stats.damage += event.amount;
            stats.worstShare = Math.max(stats.worstShare, event.amount / sim.player.maxHp);
        }
    }
}
