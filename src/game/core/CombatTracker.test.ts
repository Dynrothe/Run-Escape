import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
    COMBAT_TASKS,
    COMBAT_TASK_BY_ID,
    CombatReason,
    canTrackOn,
    describeCombatReason,
} from "../content/combatTasks";
import { getEnemy } from "../content/enemies";
import { HARD_PRESET } from "../content/invocations";
import { TOMBS_SUPPLY_ITEMS } from "../content/items";
import { MAP_BY_ID } from "../content/maps";
import { emptyStats } from "../content/types";
import { CombatTracker } from "./CombatTracker";
import { HeroOptions, Sim, SimOptions, TICKS_PER_SECOND } from "./Sim";
import { PassiveState, SimEvent } from "./entities";
import { fm } from "./fmath";
import { syncHash } from "./lockstep";
import { SaveData, createSave } from "./save";
import { makeGrid } from "./world/testGrid";

// The Combat Achievements tracker: what completes a task and what spoils it, that it's only ever
// there for a solo run that counts, and that it watches without changing anything (the run's
// hash is the same with it as without).

function openField(): string[] {
    const size = 72;
    const rows: string[] = [];
    for (let y = 0; y < size; y++) {
        let row = "";
        for (let x = 0; x < size; x++) {
            const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1;
            row += edge ? "#" : ".";
        }
        rows.push(row);
    }
    return rows;
}

function createSim(mapId: string, options: Partial<SimOptions> = {}): Sim {
    return new Sim({
        grid: makeGrid(openField(), 1000, 1000),
        mapId,
        characterId: "warrior",
        metaStats: emptyStats(),
        seed: 1,
        spawnX: 1036.5,
        spawnY: 1036.5,
        ...options,
    });
}

function track(sim: Sim, save: SaveData = createSave()): CombatTracker {
    const tracker = CombatTracker.forRun(sim, save);
    expect(tracker).toBeDefined();
    return tracker!;
}

const at = { x: 0, y: 0 };
const spawned = (enemyId: string): SimEvent => ({
    type: "bossSpawned",
    enemyId,
    name: enemyId,
    message: "",
    finalBoss: false,
    ...at,
});
const killed = (enemyId: string): SimEvent => ({
    type: "kill",
    enemyUid: 1,
    enemyId,
    boss: true,
    ...at,
});
const hit = (enemyId: string, attack?: string): SimEvent => ({
    type: "playerHit",
    amount: 3,
    enemyId,
    elite: false,
    attack,
});
const stage = (enemyId: string, phase: number, s: "hp" | "finale" = "hp"): SimEvent => ({
    type: "bossStage",
    enemyId,
    phase,
    stage: s,
    message: "",
    ...at,
});

const ids = (tasks: readonly { id: string }[]) => tasks.map((t) => t.id);

describe("which runs it follows", () => {
    test("a solo run, for the tasks on its map not done yet", () => {
        const save = createSave();
        save.combatTasks.push("wise_guy");
        const tasks = ids(track(createSim("lumbridge"), save).tasks);
        expect(tasks).toContain("bite_proof");
        expect(tasks).toContain("first_blood");
        expect(tasks).not.toContain("wise_guy");
        // Another map's, and the ones the run's mode can't do
        expect(tasks).not.toContain("objection");
        expect(tasks).not.toContain("hardened");
        expect(tasks).not.toContain("round_two");
        // A boss fight has no visitors to rob you
        expect(tasks).toContain("stand_and_deliver");
        expect(ids(track(createSim("zachariah")).tasks)).not.toContain("stand_and_deliver");
    });

    test("a co-op run, for co-op's tasks alone, and a solo run none of them", () => {
        const party: HeroOptions[] = ["warrior", "wizard"].map((characterId) => ({
            name: characterId,
            characterId,
            metaStats: emptyStats(),
        }));
        const coop = ids(track(createSim("lumbridge", { party })).tasks);
        expect(coop).toContain("strength_in_numbers");
        expect(coop).toContain("helping_hand");
        expect(coop).not.toContain("first_blood");
        expect(coop.every((id) => COMBAT_TASK_BY_ID.get(id)!.coop)).toBe(true);
        // Melee and magic: two styles, not three
        expect(coop).toContain("mixed_company");
        expect(coop).not.toContain("triple_threat");
        // Another map's
        expect(coop).not.toContain("shared_nightmare");
        expect(ids(track(createSim("zachariah", { party })).tasks)).toContain("joint_ruling");
        const solo = ids(track(createSim("lumbridge")).tasks);
        expect(solo.some((id) => COMBAT_TASK_BY_ID.get(id)!.coop)).toBe(false);
    });

    test("nor the raid test, or a fun map", () => {
        const testing = createSim("theatre_of_blood", { testing: { raidRoomSeconds: 120 } });
        expect(CombatTracker.forRun(testing, createSave())).toBe(undefined);
        expect(
            CombatTracker.forRun(createSim("grand_exchange", { endless: true }), createSave()),
        ).toBe(undefined);
    });
});

describe("a rolled raid", () => {
    test("leaves out the tasks of the rooms it skips, and Challenge Mode none", () => {
        const sim = createSim("chambers_of_xeric");
        const skipped = sim.map.raid!.rooms.filter((_, i) => sim.raidSkipped[i]);
        const tasks = ids(track(sim).tasks);
        const hard = ids(track(createSim("chambers_of_xeric", { hard: true })).tasks);
        let checked = 0;
        for (const room of skipped) {
            const its = COMBAT_TASKS.filter(
                (task) =>
                    (task.goal.kind === "kill" && task.goal.bossIds.includes(room.boss ?? "")) ||
                    (task.goal.kind === "cleanPuzzle" && task.goal.puzzle === room.puzzle?.kind),
            ).map((task) => task.id);
            for (const id of its) {
                expect(tasks).not.toContain(id);
                expect(hard).toContain(id);
                checked++;
            }
        }
        expect(checked).toBeGreaterThan(0);
    });
});

describe("boss kills", () => {
    test("Shayzien Specialist waits on Challenge Mode's third shaman, the first's id again", () => {
        const sim = createSim("chambers_of_xeric", { hard: true });
        const tracker = track(sim);
        const third = sim["spawnBoss"](getEnemy("cox_lizardman_shaman"), "boss", 20)!;
        tracker.observe(sim, [spawned("cox_lizardman_shaman")]);
        tracker.observe(sim, [killed("cox_lizardman_shaman")]);
        expect(ids(tracker.observe(sim, [killed("cox_lizardman_shaman_2")]))).not.toContain(
            "shayzien_specialist",
        );
        third.dead = true;
        expect(ids(tracker.observe(sim, [killed("cox_lizardman_shaman")]))).toContain(
            "shayzien_specialist",
        );
    });

    test("the Vanguards: all three without drifting apart, and all three within ten seconds", () => {
        const vanguards = ["vanguard_ranged", "vanguard_magic", "vanguard_melee"];
        const sim = createSim("chambers_of_xeric");
        const tracker = track(sim);
        tracker.observe(sim, [spawned("vanguard_melee")]);
        const done: string[] = [];
        for (const id of vanguards) {
            done.push(...ids(tracker.observe(sim, [killed(id)])));
            sim.tick += 4 * TICKS_PER_SECOND;
        }
        expect(done).toContain("perfectly_balanced");
        expect(done).toContain("together_well_fall");
        expect(done.indexOf("perfectly_balanced")).toBe(done.length - 2);

        // Drifting apart spoils one, and too long between the first and last the other
        const slow = createSim("chambers_of_xeric");
        const late = track(slow);
        late.observe(slow, [spawned("vanguard_melee")]);
        late.observe(slow, [{ type: "bossesDrifted" }]);
        const missed: string[] = [];
        for (const id of vanguards) {
            missed.push(...ids(late.observe(slow, [killed(id)])));
            slow.tick += 6 * TICKS_PER_SECOND;
        }
        expect(missed).not.toContain("perfectly_balanced");
        expect(missed).not.toContain("together_well_fall");
    });

    test("Count Draynor killed without him hitting you is Bite-Proof; a hit spoils it", () => {
        const clean = createSim("lumbridge");
        const tracker = track(clean);
        expect(tracker.observe(clean, [spawned("count_draynor")])).toEqual([]);
        // Anyone else's hits don't count
        expect(tracker.observe(clean, [hit("zombie")])).toEqual([]);
        expect(ids(tracker.observe(clean, [killed("count_draynor")]))).toEqual(["bite_proof"]);
        expect(tracker.done).toEqual(["bite_proof"]);

        const hurt = createSim("lumbridge");
        const spoilt = track(hurt);
        spoilt.observe(hurt, [spawned("count_draynor")]);
        spoilt.observe(hurt, [hit("count_draynor")]);
        expect(spoilt.observe(hurt, [killed("count_draynor")])).toEqual([]);
        expect(spoilt.done).toEqual([]);
    });

    test("a speed kill counts from the boss's arrival, in the sim's ticks", () => {
        const sim = createSim("lumbridge");
        const tracker = track(sim);
        tracker.observe(sim, [spawned("wise_old_man")]);
        sim.tick += 61 * TICKS_PER_SECOND;
        expect(tracker.observe(sim, [killed("wise_old_man")])).toEqual([]);

        const quick = createSim("lumbridge");
        const fast = track(quick);
        fast.observe(quick, [spawned("wise_old_man")]);
        quick.tick += 59 * TICKS_PER_SECOND;
        expect(ids(fast.observe(quick, [killed("wise_old_man")]))).toEqual(["wise_guy"]);
    });

    test("Zachariah's tasks go by the damage each of his attacks did", () => {
        const sim = createSim("zachariah");
        const tracker = track(sim);
        const hero = sim.heroes[0];
        tracker.observe(sim, [spawned("justiciar_zachariah")]);
        expect(ids(tracker.observe(sim, [stage("justiciar_zachariah", 2)]))).toEqual([
            "court_in_session",
        ]);
        // A lunge lands, and his lightning; the rest of what he does never does
        hero.damageByAttack["Lunge (following)"] = 4;
        hero.damageByAttack["Lightning"] = 2;
        hero.damageByAttack["Crossbow rows"] = 5;
        tracker.observe(sim, []);
        const done = ids(tracker.observe(sim, [killed("justiciar_zachariah")]));
        expect(done).toContain("unbound");
        expect(done).toContain("in_the_owls_shadow");
        expect(done).not.toContain("objection");
        expect(done).not.toContain("checkmate");
    });

    test("the verdict's ice barrage isn't a lunge, though a lunge follows it", () => {
        const sim = createSim("zachariah");
        const tracker = track(sim);
        tracker.observe(sim, [spawned("justiciar_zachariah")]);
        sim.heroes[0].damageByAttack["Ice barrage, then lunge"] = 3;
        expect(ids(tracker.observe(sim, [killed("justiciar_zachariah")]))).toContain("objection");
    });

    test("Close Counsel's seconds are the sim's, however often it looks between ticks", () => {
        const counsel = (outFor: number) => {
            const sim = createSim("zachariah");
            const tracker = track(sim);
            const boss = sim["spawnBoss"](getEnemy("justiciar_zachariah"), "finalBoss", 20)!;
            tracker.observe(sim, sim.takeEvents());
            // Well out of Saradomin Strike's reach
            const player = sim.heroes[0].player;
            player.x = boss.x + 20;
            player.y = boss.y;
            // Caskets, items and the fight's button between ticks: no time goes by
            for (let i = 0; i < 5 * TICKS_PER_SECOND; i++) {
                tracker.observe(sim, []);
            }
            sim.tick += outFor * TICKS_PER_SECOND;
            tracker.observe(sim, []);
            return ids(tracker.observe(sim, [killed("justiciar_zachariah")]));
        };
        expect(counsel(2)).toContain("close_counsel");
        expect(counsel(4)).not.toContain("close_counsel");
    });

    test("Zachariah stuck in a pillar, and three Smites while his guard's down", () => {
        const sim = createSim("zachariah");
        const tracker = track(sim);
        const guard = (cause: string, stunned = true): SimEvent => ({
            type: "bossGuard",
            enemyId: "justiciar_zachariah",
            stunned,
            cause,
            ...at,
        });
        tracker.observe(sim, [spawned("justiciar_zachariah")]);
        // A miss of his own only opens him up
        expect(ids(tracker.observe(sim, [guard("Lunge", false)]))).toEqual([]);
        expect(ids(tracker.observe(sim, [guard("Pillar")]))).toEqual(["stuck_in_the_stone"]);
        const smite = (opened: boolean): SimEvent => ({
            type: "ability",
            abilityId: "smite",
            enemyId: "justiciar_zachariah",
            sound: -1,
            opened,
            ...at,
        });
        // One while his guard's up doesn't count
        tracker.observe(sim, [smite(true), smite(false), smite(true)]);
        expect(tracker.done).not.toContain("contempt_of_court");
        expect(ids(tracker.observe(sim, [smite(true)]))).toEqual(["contempt_of_court"]);
    });

    test("Zachariah's hard tasks only on hard mode, as the hard run's won", () => {
        const hard = (sim: Sim) => {
            const tracker = track(sim);
            tracker.observe(sim, [spawned("justiciar_zachariah")]);
            sim.state = "victory";
            return ids(tracker.observe(sim, [killed("justiciar_zachariah")]));
        };
        const normal = hard(createSim("zachariah"));
        expect(normal).toContain("objection");
        expect(normal).not.toContain("beyond_reproach");
        expect(normal).not.toContain("flawless_verdict");
        const onHard = hard(createSim("zachariah", { hard: true }));
        expect(onHard).toContain("beyond_reproach");
        expect(onHard).toContain("flawless_verdict");
    });

    test("damage done before the boss arrived doesn't count against it", () => {
        const sim = createSim("zachariah");
        const tracker = track(sim);
        sim.heroes[0].damageByAttack["Lunge"] = 10;
        tracker.observe(sim, [spawned("justiciar_zachariah")]);
        expect(ids(tracker.observe(sim, [killed("justiciar_zachariah")]))).toContain("objection");
    });

    // Hurt by this attack, by this much
    function hurt(sim: Sim, attack: string, amount: number): void {
        const hero = sim.heroes[0];
        hero.damageTaken += amount;
        hero.damageByAttack[attack] = (hero.damageByAttack[attack] ?? 0) + amount;
    }

    test("a sleepwalker reaching The Nightmare spoils Sweet Dreams, a hit while cursed Insomniac", () => {
        const sim = createSim("halloween");
        const tracker = track(sim);
        tracker.observe(sim, [spawned("the_nightmare")]);
        tracker.observe(sim, [{ type: "bossAbsorbBlast", absorbed: 0, ...at }]);
        // Cursed, and only what no one can dodge lands meanwhile; then a hit once it's worn off
        sim.applyPlayerEffect({ kind: "curse", attacks: 3 });
        tracker.observe(sim, sim.takeEvents());
        hurt(sim, "Sleepwalkers", 1);
        tracker.observe(sim, []);
        hurt(sim, "Parasites", 9);
        tracker.observe(sim, []);
        sim.heroes[0].curse = undefined;
        tracker.observe(sim, [{ type: "playerCursed", cursed: false }]);
        hurt(sim, "Melee", 10);
        tracker.observe(sim, []);
        expect(ids(tracker.observe(sim, [killed("the_nightmare")]))).toEqual([
            "sweet_dreams",
            "insomniac",
        ]);

        const fed = createSim("halloween");
        const other = track(fed);
        other.observe(fed, [spawned("the_nightmare")]);
        other.observe(fed, [{ type: "bossAbsorbBlast", absorbed: 2, ...at }]);
        fed.applyPlayerEffect({ kind: "curse", attacks: 3 });
        other.observe(fed, fed.takeEvents());
        hurt(fed, "Melee", 2);
        other.observe(fed, []);
        expect(ids(other.observe(fed, [killed("the_nightmare")]))).toEqual([]);
    });

    test("Wide Awake watches her last stand's claws and dream, from her last stand", () => {
        const sim = createSim("phosani");
        const tracker = track(sim);
        tracker.observe(sim, [spawned("phosanis_nightmare")]);
        hurt(sim, "Grasping Claws (random)", 12);
        tracker.observe(sim, [stage("phosanis_nightmare", 4, "finale")]);
        // The sleepwalkers she opens it with blast whatever's done
        hurt(sim, "Sleepwalkers (more)", 2);
        tracker.observe(sim, []);
        expect(ids(tracker.observe(sim, [killed("phosanis_nightmare")]))).toContain("wide_awake");

        const late = createSim("phosani");
        const clawed = track(late);
        clawed.observe(late, [stage("phosanis_nightmare", 4, "finale")]);
        hurt(late, "The dream's lattice", 4);
        clawed.observe(late, []);
        expect(ids(clawed.observe(late, [killed("phosanis_nightmare")]))).not.toContain(
            "wide_awake",
        );
    });

    test("Dreamless lets through only her sleepwalkers' blast and parasites, none let through", () => {
        const won = (sim: Sim, events: SimEvent[] = []) => {
            const tracker = track(sim);
            sim.state = "victory";
            return ids(tracker.observe(sim, events));
        };
        const clean = createSim("phosani", { hard: true });
        hurt(clean, "Sleepwalkers", 3);
        hurt(clean, "Parasites", 13);
        expect(won(clean)).toContain("dreamless");
        const grazed = createSim("phosani", { hard: true });
        hurt(grazed, "Parasites", 13);
        hurt(grazed, "Melee", 1);
        expect(won(grazed)).not.toContain("dreamless");
        const fed = createSim("phosani", { hard: true });
        expect(won(fed, [{ type: "bossAbsorbBlast", absorbed: 1, ...at }])).not.toContain(
            "dreamless",
        );
    });

    test("an egg's parasite healing Phosani spoils Parasite-Free; anything else doesn't", () => {
        const heal = (enemyId: string, healerId = "phosani_parasite_weak"): SimEvent => ({
            type: "enemyHealed",
            enemyId,
            healerId,
        });
        const sim = createSim("phosani");
        const tracker = track(sim);
        tracker.observe(sim, [spawned("phosanis_nightmare")]);
        tracker.observe(sim, [heal("phosani_totem_charging")]);
        // One that burst out of the player, beside her: too quick to stop
        tracker.observe(sim, [heal("phosanis_nightmare", "phosani_parasite")]);
        expect(ids(tracker.observe(sim, [killed("phosanis_nightmare")]))).toContain(
            "parasite_free",
        );

        const fed = createSim("phosani");
        const other = track(fed);
        other.observe(fed, [spawned("phosanis_nightmare")]);
        other.observe(fed, [heal("phosanis_nightmare")]);
        expect(ids(other.observe(fed, [killed("phosanis_nightmare")]))).not.toContain(
            "parasite_free",
        );
    });

    test("Barrows brothers each killed before the next rises is Brotherly Haste", () => {
        const brothers = ["torag", "karil", "guthan", "ahrim", "verac"];
        const sim = createSim("barrows");
        const tracker = track(sim);
        let done: string[] = [];
        for (const id of brothers) {
            tracker.observe(sim, [spawned(id)]);
            done = ids(tracker.observe(sim, [killed(id)]));
        }
        expect(done).toEqual(["brotherly_haste"]);

        const slow = createSim("barrows");
        const late = track(slow);
        late.observe(slow, [spawned("torag")]);
        late.observe(slow, [spawned("karil")]);
        for (const id of brothers) {
            late.observe(slow, [killed(id)]);
        }
        expect(late.done).not.toContain("brotherly_haste");
    });

    test("the Inferno's three Jads must fall within seconds of each other", () => {
        const sim = createSim("inferno");
        const tracker = track(sim);
        tracker.observe(sim, [killed("jaltok_jad_finale")]);
        sim.tick += 4 * TICKS_PER_SECOND;
        tracker.observe(sim, [killed("jaltok_jad_finale")]);
        sim.tick += 4 * TICKS_PER_SECOND;
        expect(ids(tracker.observe(sim, [killed("jaltok_jad_finale")]))).toEqual([
            "triple_jeopardy",
        ]);
    });

    test("Fire in the Hole sees a dip below half put right in the same tick (a revive)", () => {
        const sim = createSim("inferno", { hard: true });
        const tracker = track(sim);
        expect(status(tracker, sim, "fire_in_the_hole").state).toBe("on");
        sim.revivesLeft = 1;
        sim.player.invulnerable = 0;
        sim["damagePlayer"](sim.player.maxHp * 2, "goblin", false, undefined, true);
        expect(sim.player.hp).toBe(sim.player.maxHp);
        tracker.observe(sim, sim.takeEvents());
        expect(status(tracker, sim, "fire_in_the_hole")).toMatchObject({
            state: "failed",
            reason: { kind: "hpBelow", percent: 50 },
        });
    });
});

describe("the rest", () => {
    test("a kill count adds the run's kills to what's banked", () => {
        const save = createSave();
        save.combatProgress.recurring_nightmare = 4;
        const sim = createSim("phosani");
        const tracker = track(sim, save);
        expect(tracker.observe(sim, [killed("phosanis_nightmare")])).toEqual([]);
        sim.enemyKills.phosanis_nightmare = 1;
        expect(ids(tracker.observe(sim, [killed("phosanis_nightmare")]))).toContain(
            "recurring_nightmare",
        );
    });

    test("a won run's rules, checked as it's won, and nothing after", () => {
        const sim = createSim("lumbridge");
        const tracker = track(sim);
        const passive: PassiveState = { id: "attack", level: 1, value: 1 };
        sim.heroes[0].passives.push(passive);
        expect(tracker.observe(sim, [{ type: "equip", itemId: "x", coins: 0 }])).toEqual([]);
        sim.state = "victory";
        const done = ids(tracker.observe(sim, []));
        expect(done).toContain("first_blood");
        expect(done).toContain("one_track_mind");
        expect(done).toContain("no_take_backs");
        expect(done).not.toContain("purist");
        expect(done).not.toContain("naked_ambition");
        // Once it's over the tracker's done with it
        expect(tracker.observe(sim, [spawned("count_draynor"), killed("count_draynor")])).toEqual(
            [],
        );
    });

    test("the Highwayman's coins back, and three evolutions", () => {
        const sim = createSim("lumbridge");
        const tracker = track(sim);
        expect(
            ids(
                tracker.observe(sim, [{ type: "coinsReturned", enemyId: "highwayman", amount: 5 }]),
            ),
        ).toEqual(["stand_and_deliver"]);
        sim.heroes[0].evolutionsMade.push("a", "b", "c");
        expect(ids(tracker.observe(sim, []))).toEqual(["evolutionary"]);
    });
});

const status = (tracker: CombatTracker, sim: Sim, id: string) =>
    tracker.statuses(sim).find((s) => s.task.id === id)!;
// A status with its reason as the player reads it
const said = <T extends { reason?: CombatReason }>(s: T) => ({
    ...s,
    reason: s.reason && describeCombatReason(s.reason),
});

describe("where each task's got, for the HUD and pause menu", () => {
    test("a hit spoils Bite-Proof by name, once: it's failed, and said so once", () => {
        const sim = createSim("lumbridge");
        const tracker = track(sim);
        expect(status(tracker, sim, "bite_proof").state).toBe("on");
        tracker.observe(sim, [spawned("count_draynor")]);
        tracker.observe(sim, [hit("count_draynor")]);
        expect(said(status(tracker, sim, "bite_proof"))).toMatchObject({
            state: "failed",
            reason: "hit by Count Draynor",
        });
        expect(tracker.takeFailed().map(said)).toEqual([
            { task: expect.objectContaining({ id: "bite_proof" }), reason: "hit by Count Draynor" },
        ]);
        tracker.observe(sim, [hit("count_draynor")]);
        expect(tracker.takeFailed()).toEqual([]);
    });

    test("an attack avoided by name says which landed (playerHit's attack)", () => {
        const sim = createSim("zachariah");
        const tracker = track(sim);
        tracker.observe(sim, [spawned("justiciar_zachariah")]);
        sim.heroes[0].damageByAttack["Lunges"] = 4;
        tracker.observe(sim, [hit("justiciar_zachariah", "Lunges")]);
        expect(said(status(tracker, sim, "objection"))).toMatchObject({
            state: "failed",
            reason: "hit by Lunges",
        });
        expect(status(tracker, sim, "unbound").state).toBe("on");
    });

    test("a boss that comes again (an endless round) can be done again", () => {
        const sim = createSim("lumbridge", { endless: true });
        const tracker = track(sim);
        tracker.observe(sim, [spawned("count_draynor")]);
        tracker.observe(sim, [hit("count_draynor")]);
        tracker.observe(sim, [killed("count_draynor")]);
        expect(status(tracker, sim, "bite_proof").state).toBe("failed");
        tracker.observe(sim, [spawned("count_draynor")]);
        expect(status(tracker, sim, "bite_proof").state).toBe("on");
        expect(ids(tracker.observe(sim, [killed("count_draynor")]))).toContain("bite_proof");
        expect(status(tracker, sim, "bite_proof").state).toBe("done");
    });

    test("a win's rules fail as they're broken, not only once it's won", () => {
        const sim = createSim("lumbridge");
        const tracker = track(sim);
        sim.heroes[0].weapons.push({ ...sim.heroes[0].weapons[0] });
        sim.heroes[0].skips = 1;
        tracker.observe(sim, []);
        expect(said(status(tracker, sim, "one_track_mind"))).toMatchObject({
            state: "failed",
            reason: "took a second weapon",
        });
        expect(said(status(tracker, sim, "no_take_backs"))).toMatchObject({
            state: "failed",
            reason: "rerolled, skipped or banished",
        });
        expect(status(tracker, sim, "purist").state).toBe("on");
        expect(ids(tracker.takeFailed().map((f) => f.task)).sort()).toEqual([
            "no_take_backs",
            "one_track_mind",
        ]);
    });

    test("counts show how far they've got: Smites, kills", () => {
        const zach = createSim("zachariah");
        const tracker = track(zach);
        tracker.observe(zach, [
            {
                type: "ability",
                abilityId: "smite",
                enemyId: "justiciar_zachariah",
                sound: -1,
                opened: true,
                ...at,
            },
        ]);
        expect(status(tracker, zach, "contempt_of_court").progress).toEqual({ done: 1, of: 3 });
        expect(status(tracker, zach, "objection").progress).toBeUndefined();

        const save = createSave();
        save.combatProgress.recurring_nightmare = 2;
        const phosani = createSim("phosani");
        const nightmare = track(phosani, save);
        phosani.enemyKills.phosanis_nightmare = 1;
        expect(status(nightmare, phosani, "recurring_nightmare").progress).toEqual({
            done: 3,
            of: 5,
        });
    });
});

describe("Jack of All Styles, over runs", () => {
    test("a campaign win earns its adventurer's style, and the last style does it", () => {
        const sim = createSim("lumbridge");
        const tracker = track(sim);
        sim.state = "victory";
        expect(ids(tracker.observe(sim, []))).not.toContain("jack_of_all_styles");
        expect(tracker.earned).toEqual(["jack_of_all_styles:melee"]);
        expect(
            tracker.statuses(sim).find((s) => s.task.id === "jack_of_all_styles")!.progress,
        ).toEqual({ done: 1, of: 3 });

        const save = createSave();
        save.combatProgress["jack_of_all_styles:ranged"] = 1;
        save.combatProgress["jack_of_all_styles:magic"] = 1;
        const last = createSim("barrows");
        const lastTracker = track(last, save);
        last.state = "victory";
        expect(ids(lastTracker.observe(last, []))).toContain("jack_of_all_styles");
    });

    test("not from a loss, an endless run or a boss fight", () => {
        const lost = createSim("lumbridge");
        const tracker = track(lost);
        lost.state = "dead";
        tracker.observe(lost, []);
        expect(tracker.earned).toEqual([]);
        expect(ids(track(createSim("lumbridge", { endless: true })).tasks)).not.toContain(
            "jack_of_all_styles",
        );
        expect(ids(track(createSim("zachariah")).tasks)).not.toContain("jack_of_all_styles");
    });
});

describe("the Theatre's perfect tasks", () => {
    function hurt(sim: Sim, attack: string, amount: number): void {
        const hero = sim.heroes[0];
        hero.damageTaken += amount;
        hero.damageByAttack[attack] = (hero.damageByAttack[attack] ?? 0) + amount;
    }

    // A room's boss arriving and dying, hurt by this attack of its on the way if given
    function room(sim: Sim, tracker: CombatTracker, bossId: string, attack?: string): string[] {
        tracker.observe(sim, [spawned(bossId)]);
        if (attack) {
            hurt(sim, attack, 3);
            tracker.observe(sim, [hit(bossId, attack)]);
        }
        return ids(tracker.observe(sim, [killed(bossId)]));
    }

    test("Perfect Maiden: her kill with no damage at all, from anything", () => {
        const sim = createSim("theatre_of_blood");
        expect(room(sim, track(sim), "maiden_of_sugadinti")).toContain("perfect_maiden");

        const bitten = createSim("theatre_of_blood");
        const tracker = track(bitten);
        tracker.observe(bitten, [spawned("maiden_of_sugadinti")]);
        bitten.heroes[0].damageTaken += 1;
        tracker.observe(bitten, [hit("blood_spawn")]);
        expect(said(status(tracker, bitten, "perfect_maiden")).reason).toBe("hit by Blood spawn");
        expect(ids(tracker.observe(bitten, [killed("maiden_of_sugadinti")]))).not.toContain(
            "perfect_maiden",
        );
    });

    test("Theatre Perfectionist: each of them in one run, done before or not, and the win", () => {
        const save = createSave();
        // Done in earlier runs, but they count again here
        save.combatTasks.push("rain_check", "dry_feet");
        const sim = createSim("theatre_of_blood");
        const tracker = track(sim, save);
        expect(ids(tracker.tasks)).not.toContain("rain_check");
        room(sim, tracker, "maiden_of_sugadinti");
        room(sim, tracker, "tob_pestilent_bloat");
        room(sim, tracker, "tob_sotetseg");
        room(sim, tracker, "xarpus");
        const perfectionist = () =>
            tracker.statuses(sim).find((s) => s.task.id === "theatre_perfectionist")!;
        expect(perfectionist().progress).toEqual({ done: 4, of: 5 });
        expect(room(sim, tracker, "tob_verzik_vitur")).not.toContain("theatre_perfectionist");
        sim.state = "victory";
        expect(ids(tracker.observe(sim, []))).toContain("theatre_perfectionist");

        const hurtOnce = createSim("theatre_of_blood");
        const spoilt = track(hurtOnce);
        room(hurtOnce, spoilt, "maiden_of_sugadinti");
        room(hurtOnce, spoilt, "tob_pestilent_bloat", "Falling flesh");
        expect(said(status(spoilt, hurtOnce, "theatre_perfectionist"))).toMatchObject({
            state: "failed",
            reason: "Rain Check: hit by Falling flesh",
        });
    });
});

describe("Act II and after", () => {
    test("a button counts only where it lands on the boss", () => {
        const sim = createSim("awakened_duke");
        const tracker = track(sim);
        const kindle = (enemyId: string, opened: boolean): SimEvent => ({
            type: "ability",
            abilityId: "kindle",
            enemyId,
            sound: -1,
            opened,
            ...at,
        });
        // A flare that caught no one, twice, and one while his guard was up
        tracker.observe(sim, [kindle("", false), kindle("", false)]);
        tracker.observe(sim, [kindle("awakened_duke", false)]);
        expect(status(tracker, sim, "kindled_spirit").progress).toEqual({ done: 0, of: 3 });
        tracker.observe(sim, [kindle("awakened_duke", true), kindle("awakened_duke", true)]);
        expect(ids(tracker.observe(sim, [kindle("awakened_duke", true)]))).toEqual([
            "kindled_spirit",
        ]);
    });

    test("a win's set-up decides which runs follow it: remixes, points, an awakened boss", () => {
        const followed = (mapId: string, options: Partial<SimOptions> = {}) =>
            ids(track(createSim(mapId, options)).tasks);
        const plain = followed("lumbridge");
        expect(plain).not.toContain("remixed");
        expect(plain).not.toContain("rude_awakening");
        expect(plain).not.toContain("invoker");

        expect(followed("lumbridge", { remixes: ["overgrown"] })).toContain("remixed");
        expect(followed("lumbridge", { remixes: ["overgrown"] })).not.toContain(
            "four_on_the_floor",
        );
        const all = createSim("lumbridge", { remixes: ["overgrown", "shadow", "frozen", "dark"] });
        const tracker = track(all);
        all.state = "victory";
        const done = ids(tracker.observe(all, []));
        expect(done).toContain("remixed");
        expect(done).toContain("four_on_the_floor");

        expect(followed("lumbridge", { awakened: true })).toContain("rude_awakening");

        const hard = createSim("desert", { invocations: HARD_PRESET });
        expect(hard.invocationPoints).toBeGreaterThanOrEqual(100);
        expect(hard.invocationPoints).toBeLessThan(200);
        const onHard = ids(track(hard).tasks);
        expect(onHard).toContain("invoker");
        expect(onHard).not.toContain("raising_the_stakes");
    });

    test("freezing solid spoils Warm Blooded", () => {
        const sim = createSim("ghorrock");
        const tracker = track(sim);
        tracker.observe(sim, []);
        expect(status(tracker, sim, "warm_blooded").state).toBe("on");
        tracker.observe(sim, [{ type: "frozenSolid", hero: 0 }]);
        expect(said(status(tracker, sim, "warm_blooded"))).toMatchObject({
            state: "failed",
            reason: "froze solid",
        });
    });

    test("an artefact lost to Ocellus spoils Keeper of Relics, and says so once", () => {
        const sim = createSim("ocellus", { characterId: "archivist" });
        const tracker = track(sim);
        const [first, second] = sim.artefacts;
        const artefact = (artefactId: string, taken: boolean): SimEvent => ({
            type: "artefact",
            artefactId,
            taken,
        });
        first.state = "taken";
        tracker.observe(sim, [artefact(first.def.id, true)]);
        expect(status(tracker, sim, "keeper_of_relics")).toMatchObject({
            state: "on",
            progress: { done: 1, of: 4 },
        });
        tracker.takeFailed();
        second.state = "lost";
        tracker.observe(sim, [artefact(second.def.id, false)]);
        expect(said(status(tracker, sim, "keeper_of_relics"))).toMatchObject({
            state: "failed",
            reason: "an artefact was lost",
        });
        expect(tracker.takeFailed().map((f) => f.task.id)).toContain("keeper_of_relics");
    });

    test("invaders count on the maps they invade, one of each over runs", () => {
        const guard = COMBAT_TASK_BY_ID.get("home_guard")!;
        expect(canTrackOn(guard, MAP_BY_ID.get("desert")!)).toBe(true);
        expect(canTrackOn(guard, MAP_BY_ID.get("lumbridge")!)).toBe(false);

        const save = createSave();
        save.combatProgress["home_guard:invading_vardorvis"] = 1;
        save.combatProgress["home_guard:invading_whisperer"] = 1;
        save.combatProgress["home_guard:invading_duke"] = 1;
        const sim = createSim("desert");
        const tracker = track(sim, save);
        // Another of one already counted is no further on
        sim.enemyKills.invading_duke = 1;
        tracker.observe(sim, [killed("invading_duke")]);
        expect(status(tracker, sim, "home_guard").progress).toEqual({ done: 3, of: 4 });
        sim.enemyKills.invading_leviathan = 1;
        expect(ids(tracker.observe(sim, [killed("invading_leviathan")]))).toContain("home_guard");
    });
});

describe("the Tombs of Amascut", () => {
    // On a path, in its room (through its barrier, unless waiting in the safe corridor): beaten
    // if done is set
    function enter(sim: Sim, path: string, done?: number, started = true): void {
        sim.tombsPath = path;
        sim.tombsRoom = { doneTick: done, started } as Sim["tombsRoom"];
    }

    test("a puzzle room beaten without a mistake is perfect; a mistake spoils it", () => {
        const sim = createSim("tombs_of_amascut");
        const tracker = track(sim);
        enter(sim, "het");
        // Another room's mistake isn't this one's
        tracker.observe(sim, [{ type: "tombsMistake", path: "crondis" }]);
        expect(status(tracker, sim, "perfect_het").state).toBe("on");
        enter(sim, "het", sim.tick);
        expect(ids(tracker.observe(sim, []))).toEqual(["perfect_het"]);

        const spilt = createSim("tombs_of_amascut");
        const spoilt = track(spilt);
        enter(spilt, "crondis");
        spoilt.observe(spilt, [{ type: "tombsMistake", path: "crondis" }]);
        enter(spilt, "crondis", spilt.tick);
        expect(ids(spoilt.observe(spilt, []))).not.toContain("perfect_crondis");
        expect(said(status(spoilt, spilt, "perfect_crondis"))).toMatchObject({
            state: "failed",
            reason: "made a mistake in the room",
        });
    });

    test("the crabs cleared with no orb wasted once a crystal's lit; a waste spoils it", () => {
        // The room as the sim keeps it, solved once done
        const enter = (sim: Sim, done: boolean) => {
            sim.raidPuzzle = { kind: "crabs", done } as Sim["raidPuzzle"];
        };
        const sim = createSim("chambers_of_xeric");
        const tracker = track(sim);
        enter(sim, false);
        expect(status(tracker, sim, "playing_with_lasers").state).toBe("on");
        enter(sim, true);
        expect(ids(tracker.observe(sim, []))).toEqual(["playing_with_lasers"]);

        const wasted = createSim("chambers_of_xeric");
        const spoilt = track(wasted);
        enter(wasted, false);
        spoilt.observe(wasted, [{ type: "raidPuzzleMistake", puzzle: "crabs" }]);
        enter(wasted, true);
        expect(ids(spoilt.observe(wasted, []))).not.toContain("playing_with_lasers");
        expect(status(spoilt, wasted, "playing_with_lasers").state).toBe("failed");
    });

    test("a wipe starts the room over: a mistake before it doesn't spoil the next attempt", () => {
        const sim = createSim("tombs_of_amascut");
        const tracker = track(sim);
        enter(sim, "apmeken");
        tracker.observe(sim, [{ type: "tombsMistake", path: "apmeken" }]);
        expect(status(tracker, sim, "perfect_apmeken").state).toBe("failed");
        // A mistake in the tick they wipe was the attempt that ended
        enter(sim, "apmeken", undefined, false);
        tracker.observe(sim, [{ type: "tombsMistake", path: "apmeken" }]);
        expect(status(tracker, sim, "perfect_apmeken").state).toBe("on");
        enter(sim, "apmeken");
        tracker.observe(sim, []);
        enter(sim, "apmeken", sim.tick);
        expect(ids(tracker.observe(sim, []))).toEqual(["perfect_apmeken"]);
    });

    test("a path cleared, and a death or a supply spoiling the raid's rules", () => {
        const sim = createSim("tombs_of_amascut");
        const tracker = track(sim);
        expect(ids(tracker.tasks)).toContain("pathfinder");
        // Only at a raid level that high
        expect(ids(tracker.tasks)).not.toContain("movin_on_up");
        sim.tombsPathsDone.push("apmeken");
        // A room's points, which the Tombs never counts as earned, spend nothing
        sim.heroes[0].raidPoints += 400;
        expect(ids(tracker.observe(sim, []))).toContain("pathfinder");
        expect(status(tracker, sim, "spiritless").state).toBe("on");
        const supply = TOMBS_SUPPLY_ITEMS[0].id;
        tracker.observe(sim, [{ type: "itemUsed", itemId: supply, ...at }]);
        expect(said(status(tracker, sim, "spiritless")).reason).toBe("used a supply");
        expect(status(tracker, sim, "hardcore_tombs").state).toBe("on");
        sim.tombsDeaths = 1;
        tracker.observe(sim, []);
        expect(said(status(tracker, sim, "hardcore_tombs")).reason).toBe("died");
    });

    test("a mistake in a puzzle room is said, and changes nothing", () => {
        const sim = createSim("tombs_of_amascut");
        sim.tombsPath = "crondis";
        sim.tombsRoom = { crondis: { water: [0] } } as unknown as Sim["tombsRoom"];
        sim["crondisSpill"]();
        expect(sim.takeEvents()).toContainEqual({ type: "tombsMistake", path: "crondis" });
    });
});

// A party of these, as the player at focus sees it: every player's game runs this same sim
function createParty(mapId: string, characters: string[], focus = 0, seed = 1): Sim {
    return createSim(mapId, {
        seed,
        characterId: "",
        focus,
        party: characters.map((characterId, i) => ({
            name: `${characterId}${i}`,
            characterId,
            metaStats: emptyStats(),
        })),
    });
}

// Steps every copy of a party's sim a tick, each tracker watching its own copy's events
function stepAll(sims: Sim[], trackers: CombatTracker[]): string[][] {
    return sims.map((sim, i) => {
        sim.step();
        return ids(trackers[i].observe(sim, sim.takeEvents()));
    });
}

// Puts a hero with no ring of life on 1 hitpoint and poisoned, in every copy, so they go down
function poison(sims: Sim[], index: number): void {
    for (const sim of sims) {
        const hero = sim.heroes[index];
        hero.revivesLeft = 0;
        hero.player.hp = 1;
        hero.player.poisonDamage = 5;
        hero.player.poisonEnd = sim.tick + TICKS_PER_SECOND + 1;
    }
}

// Stands one hero over another, still, in every copy
function standOver(sims: Sim[], index: number, downed: number): void {
    for (const sim of sims) {
        const hero = sim.heroes[index];
        const them = sim.heroes[downed];
        hero.player.x = hero.player.prevX = them.player.x + 0.5;
        hero.player.y = hero.player.prevY = them.player.y;
        hero.moveX = hero.moveY = 0;
    }
}

describe("co-op", () => {
    // Each player's own game: the same sim, seen from each hero
    function bothPlayers(mapId = "lumbridge"): { sims: Sim[]; trackers: CombatTracker[] } {
        const sims = [0, 1].map((focus) => createParty(mapId, ["warrior", "wizard"], focus));
        return { sims, trackers: sims.map((sim) => track(sim)) };
    }

    test("a revive is done for both players, the one brought back too", () => {
        const { sims, trackers } = bothPlayers();
        poison(sims, 1);
        const done: string[][] = [[], []];
        for (let i = 0; i < 2 * TICKS_PER_SECOND && !sims[0].heroes[1].down; i++) {
            stepAll(sims, trackers).forEach((each, p) => done[p].push(...each));
        }
        expect(sims.map((sim) => sim.heroes[1].down)).toEqual([true, true]);
        // Down: All Standing's gone, named for who went down
        for (const [p, sim] of sims.entries()) {
            expect(said(status(trackers[p], sim, "all_standing"))).toMatchObject({
                state: "failed",
                reason: "wizard1 went down",
            });
        }
        standOver(sims, 0, 1);
        for (let i = 0; i < 6 * TICKS_PER_SECOND && sims[0].heroes[1].down; i++) {
            stepAll(sims, trackers).forEach((each, p) => done[p].push(...each));
        }
        expect(sims[0].heroes[1].down).toBe(false);
        for (const each of done) {
            expect(each).toContain("helping_hand");
            expect(each).toContain("quick_hands");
            expect(each).not.toContain("back_on_your_feet");
        }
        expect(trackers[0].done).toEqual(trackers[1].done);
        expect(status(trackers[1], sims[1], "back_on_your_feet").progress).toEqual({
            done: 1,
            of: 2,
        });
    });

    test("a revive long after going down isn't Quick Hands'", () => {
        const { sims, trackers } = bothPlayers();
        poison(sims, 1);
        for (let i = 0; i < 2 * TICKS_PER_SECOND && !sims[0].heroes[1].down; i++) {
            stepAll(sims, trackers);
        }
        // Kept away for a while
        for (const sim of sims) {
            sim.heroes[0].player.x = sim.heroes[1].player.x + 10;
        }
        for (let i = 0; i < 6 * TICKS_PER_SECOND; i++) {
            stepAll(sims, trackers);
        }
        standOver(sims, 0, 1);
        const done: string[] = [];
        for (let i = 0; i < 6 * TICKS_PER_SECOND && sims[0].heroes[1].down; i++) {
            done.push(...stepAll(sims, trackers)[1]);
        }
        expect(done).toContain("helping_hand");
        expect(done).not.toContain("quick_hands");
    });

    test("a boss's damage, by who dealt it", () => {
        const sim = createParty("lumbridge", ["wizard", "wizard"]);
        sim["spawnBosses"](getEnemy("wise_old_man"), "boss", undefined);
        for (const hero of sim.heroes) {
            hero.player.x = sim.heroes[0].player.x;
            hero.player.y = sim.heroes[0].player.y;
        }
        for (let i = 0; i < 20 * TICKS_PER_SECOND && !sim.runOver; i++) {
            sim.step();
        }
        for (const hero of sim.heroes) {
            expect(hero.bossDamage.wise_old_man ?? 0).toBeGreaterThan(0);
        }
    });

    test("Pulling Their Weight wants each player's share, of every copy, once it's all down", () => {
        const sim = createParty("lumbridge", ["warrior", "wizard"]);
        const tracker = track(sim);
        const [a, b] = sim.heroes;
        const copies = sim["spawnBosses"](getEnemy("wise_old_man"), "boss", undefined);
        expect(copies.length).toBe(2);
        tracker.observe(sim, sim.takeEvents());
        // 90 to 10: short of half of an even split (25%)
        a.bossDamage.wise_old_man = 90;
        b.bossDamage.wise_old_man = 10;
        for (const copy of copies) {
            copy.dead = true;
        }
        expect(ids(tracker.observe(sim, [killed("wise_old_man")]))).toEqual([]);
        expect(said(status(tracker, sim, "pulling_their_weight"))).toMatchObject({
            state: "failed",
            reason: "wizard1 dealt only 10% of the damage",
        });
        // The next one, 70 to 40 of it: done, but not till its second copy's down too
        const next = sim["spawnBosses"](getEnemy("wise_old_man"), "boss", undefined);
        tracker.observe(sim, sim.takeEvents());
        expect(status(tracker, sim, "pulling_their_weight").state).toBe("on");
        a.bossDamage.wise_old_man = 160;
        b.bossDamage.wise_old_man = 40;
        next[0].dead = true;
        expect(ids(tracker.observe(sim, [killed("wise_old_man")]))).toEqual([]);
        next[1].dead = true;
        expect(ids(tracker.observe(sim, [killed("wise_old_man")]))).toEqual([
            "pulling_their_weight",
        ]);
    });

    test("a boss that goes unkilled is let go, and the next one's watched", () => {
        const sim = createParty("lumbridge", ["warrior", "wizard"]);
        const tracker = track(sim);
        const gone = sim["spawnBosses"](getEnemy("highwayman"), "boss", undefined);
        tracker.observe(sim, sim.takeEvents());
        // Off with the coins: no kill, and nothing left up
        for (const copy of gone) {
            copy.dead = true;
        }
        tracker.observe(sim, []);
        const next = sim["spawnBosses"](getEnemy("wise_old_man"), "boss", undefined);
        tracker.observe(sim, sim.takeEvents());
        sim.heroes[0].bossDamage.wise_old_man = 50;
        sim.heroes[1].bossDamage.wise_old_man = 50;
        for (const copy of next) {
            copy.dead = true;
        }
        expect(ids(tracker.observe(sim, [killed("wise_old_man")]))).toEqual([
            "pulling_their_weight",
        ]);
    });

    test("Joint Ruling's spoilt by anyone going down while he's up", () => {
        const sim = createParty("zachariah", ["warrior", "warrior"]);
        const tracker = track(sim);
        const boss = sim["spawnBoss"](getEnemy("justiciar_zachariah"), "finalBoss", 20)!;
        tracker.observe(sim, sim.takeEvents());
        expect(status(tracker, sim, "joint_ruling").state).toBe("on");
        tracker.observe(sim, [{ type: "heroDown", hero: 1 }]);
        expect(said(status(tracker, sim, "joint_ruling"))).toMatchObject({
            state: "failed",
            reason: "warrior1 went down",
        });
        for (const hero of sim.heroes) {
            hero.bossDamage.justiciar_zachariah = 50;
        }
        boss.dead = true;
        // An even split, so Pulling Their Weight's done, but not Joint Ruling
        expect(ids(tracker.observe(sim, [killed("justiciar_zachariah")]))).toEqual([
            "pulling_their_weight",
        ]);
    });

    test("leaves a party's hash as it is, tick for tick, on every player's copy", () => {
        const run = (tracked: boolean) => {
            const sim = createParty("lumbridge", ["warrior", "wizard"], 1, 7);
            sim["spawnBoss"](getEnemy("wise_old_man"), "boss", 20);
            const tracker = tracked ? track(sim) : undefined;
            const hashes: string[] = [];
            for (let i = 0; i < 60 * TICKS_PER_SECOND && !sim.runOver; i++) {
                for (const h of sim.heroes) {
                    if (h.pendingLevelUps > 0) {
                        sim.as(h.index, () => sim.choose(0));
                    }
                    if (h.chests.length > 0) {
                        sim.as(h.index, () => sim.resolveChest("take"));
                    }
                    if (sim.offer?.hero === h.index) {
                        sim.as(h.index, () => sim.leaveEvent());
                    }
                    const angle = (sim.tick / TICKS_PER_SECOND) * 0.5 + h.index;
                    sim.setInput(h.index, fm.cos(angle), fm.sin(angle));
                }
                sim.step();
                const events = sim.takeEvents();
                const before = JSON.stringify(events);
                tracker?.observe(sim, events);
                expect(JSON.stringify(events)).toBe(before);
                hashes.push(`${syncHash(sim)}:${before.length}`);
            }
            return hashes;
        };
        expect(run(true)).toEqual(run(false));
    }, 60000);
});

// Plays a seeded run in circles, taking every first choice, and folds the sim's hash and each
// tick's events into one number. With a tracker, it watches every tick's events as the game's
// would.
function play(sim: Sim, seconds: number, tracker?: CombatTracker): string[] {
    const hashes: string[] = [];
    for (let i = 0; i < seconds * TICKS_PER_SECOND && !sim.runOver; i++) {
        if (sim.pendingLevelUps > 0) {
            sim.choose(0);
        }
        if (sim.chests.length > 0) {
            sim.resolveChest("take");
        }
        if (sim.offer) {
            sim.leaveEvent();
        }
        const angle = (sim.tick / TICKS_PER_SECOND) * 0.5;
        sim.step(fm.cos(angle), fm.sin(angle));
        const events = sim.takeEvents();
        const before = JSON.stringify(events);
        tracker?.observe(sim, events);
        expect(JSON.stringify(events)).toBe(before);
        hashes.push(`${syncHash(sim)}:${before.length}`);
    }
    return hashes;
}

describe("watching only", () => {
    test("leaves a seeded run's hash as it is, tick for tick", () => {
        const options = { seed: 7, characterId: "wizard" };
        const make = () => {
            const sim = createSim("lumbridge", options);
            sim.metaStats.maxHp = 5;
            sim.metaStats.armor = 5;
            sim.updateStats();
            // A boss from the start, so the tracker has a fight to watch
            sim["spawnBoss"](getEnemy("wise_old_man"), "boss", 20);
            return sim;
        };
        const without = play(make(), 90);
        const sim = make();
        const tracker = track(sim);
        expect(tracker.tasks.length).toBeGreaterThan(3);
        expect(play(sim, 90, tracker)).toEqual(without);
        // It saw the fight through
        expect(sim.bossKills.map((k) => k.enemyId)).toContain("wise_old_man");
        expect(tracker.done).toContain("wise_guy");
    }, 60000);

    // The game shows it every batch it drains, through handleEvents. One drained any other way
    // would hide what's in it, as a Smite's kill between ticks once was.
    test("is shown every batch of events the game drains", () => {
        const source = readFileSync(join(__dirname, "../client/GameClient.ts"), "utf8");
        const drains = source.split("\n").filter((line) => line.includes("takeEvents()"));
        expect(drains.length).toBeGreaterThan(0);
        for (const line of drains) {
            expect(line.trim()).toBe("this.handleEvents(sim, sim.takeEvents());");
        }
        expect(source).toMatch(/handleEvents\(sim: Sim, [^{]*\{[^}]*this\.observeCombat\(/);
    });
});
