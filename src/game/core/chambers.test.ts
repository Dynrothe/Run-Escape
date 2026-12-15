import { afterAll, describe, expect, it } from "vitest";

import { coxMove } from "../../../scripts/game/coxBot";
import { BossGroupSeen, getRaidBossGroup } from "../client/bossGroup";
import { CHAMBERS_ENEMIES } from "../content/chambers";
import { getCharacter } from "../content/characters";
import { getRewards } from "../content/collectionLog";
import { ENEMY_BY_ID, getEnemy } from "../content/enemies";
import { MAP_BY_ID, getMap } from "../content/maps";
import { PETS, PET_BY_ID, getPetTrophy, isPetFound } from "../content/pets";
import {
    DARK_RELIC_LEVEL,
    ENHANCED_DARK_RELIC_LEVEL,
    TROPHIES,
    getTrophiesFoundForRuns,
} from "../content/trophies";
import {
    CrabColour,
    CrabsPuzzleDef,
    EnemyDef,
    IceDemonPuzzleDef,
    MapDef,
    RaidRoomDef,
    ThievingPuzzleDef,
    TightropePuzzleDef,
    emptyStats,
} from "../content/types";
import { WEAPONS, getWeaponStyle } from "../content/weapons";
import { CrabsRoom, IceDemonRoom, Sim, TICKS_PER_SECOND, ThievingRoom, TightropeRoom } from "./Sim";
import { createSave, isHardUnlocked } from "./save";
import { makeGrid } from "./world/testGrid";
import { runXpForLevel } from "./xp";

// The Chambers of Xeric's bosses, each on an open field with its room's rules moved onto it

function field(): string[] {
    const size = 60;
    return Array.from({ length: size }, (_, y) =>
        Array.from({ length: size }, (_, x) =>
            x === 0 || y === 0 || x === size - 1 || y === size - 1 ? "#" : ".",
        ).join(""),
    );
}

const at = (x: number, y: number) => ({ x: 1000 + x + 0.5, y: 1000 + y + 0.5 });

// The Olm with his two sides on the field's west and east, his claws either side
const olm = getEnemy("great_olm");
const TEST_OLM: EnemyDef = {
    ...olm,
    id: "test_olm",
    spawnAt: [at(5, 30)],
    boss: {
        ...olm.boss!,
        olm: {
            ...olm.boss!.olm!,
            sides: [
                { head: at(5, 30), left: at(5, 25), right: at(5, 35) },
                { head: at(54, 30), left: at(54, 35), right: at(54, 25) },
            ],
        },
    },
};
const tekton = getEnemy("tekton");
const TEST_TEKTON: EnemyDef = {
    ...tekton,
    id: "test_tekton",
    boss: { ...tekton.boss!, retreat: { ...tekton.boss!.retreat!, at: [at(30, 50)] } },
};
// Vasa with his crystals in the field's corners and his spots in from them
const vasa = getEnemy("vasa_nistirio");
const TEST_VASA: EnemyDef = {
    ...vasa,
    id: "test_vasa",
    boss: {
        ...vasa.boss!,
        retreat: {
            ...vasa.boss!.retreat!,
            at: [at(20, 40), at(40, 40), at(40, 20), at(20, 20)],
            summon: {
                ...vasa.boss!.retreat!.summon!,
                at: [at(10, 50), at(50, 50), at(50, 10), at(10, 10)],
            },
        },
    },
};
for (const def of [TEST_OLM, TEST_TEKTON, TEST_VASA]) {
    ENEMY_BY_ID.set(def.id, def);
}

function fightMap(boss: string): MapDef {
    const map: MapDef = {
        ...getMap("lumbridge"),
        id: "test_" + boss,
        waves: [],
        events: [{ at: 0, kind: "finalBoss", enemyId: boss, hp: 20000 }],
    };
    MAP_BY_ID.set(map.id, map);
    return map;
}
const OLM_MAP = fightMap(TEST_OLM.id);
const TEKTON_MAP = fightMap(TEST_TEKTON.id);
const VASA_MAP = fightMap(TEST_VASA.id);
const VESPULA_MAP = fightMap("abyssal_portal");
afterAll(() => {
    for (const id of [TEST_OLM.id, TEST_TEKTON.id, TEST_VASA.id]) {
        ENEMY_BY_ID.delete(id);
    }
    MAP_BY_ID.delete(OLM_MAP.id);
    MAP_BY_ID.delete(TEKTON_MAP.id);
    MAP_BY_ID.delete(VASA_MAP.id);
    MAP_BY_ID.delete(VESPULA_MAP.id);
});

function fight(map: MapDef, hard = false): Sim {
    const sim = new Sim({
        hard,
        grid: makeGrid(field(), 1000, 1000),
        mapId: map.id,
        characterId: "warrior",
        metaStats: emptyStats(),
        seed: 3,
        spawnX: 1030.5,
        spawnY: 1030.5,
    });
    sim.heroes[0].weapons = [];
    sim.player.invulnerable = 1e6;
    return sim;
}

function seconds(sim: Sim, count: number): void {
    for (let i = 0; i < count * TICKS_PER_SECOND && !sim.runOver; i++) {
        sim.player.invulnerable = 1e6;
        sim.step();
    }
}

function boss(sim: Sim, id: string) {
    return sim.enemies.find((e) => e.def.id === id && !e.dead)!;
}

// A killing blow held at a boss's first share, and then its phase (BossOrdealDef held): out of
// reach a moment later (the playtest: a quick kill skipped every phase)
function heldThenPhase(sim: Sim, enemy: ReturnType<typeof boss>, share: number): void {
    sim.damageEnemy(enemy, 1e9, 0, enemy.x, enemy.y);
    expect(enemy.dead).toBe(false);
    expect(enemy.hp).toBeCloseTo(enemy.maxHp * share, 0);
    seconds(sim, 0.3);
    expect(enemy.bossState!.ordeal).toBeDefined();
    expect(sim.damageEnemy(enemy, 1e9, 0, enemy.x, enemy.y)).toBe(0);
}

describe("the Great Olm", () => {
    it("can't be hurt while a claw stands, and rises on the other wall with a new power", () => {
        const sim = fight(OLM_MAP);
        seconds(sim, 1);
        const head = boss(sim, TEST_OLM.id);
        const state = sim.olm!;
        expect(state.hands.map((h) => h.def.id)).toEqual([
            "great_olm_left_claw",
            "great_olm_right_claw",
        ]);
        expect(sim.damageEnemy(head, 100, 0, head.x, head.y)).toBe(0);
        const first = state.powers;
        for (let phase = 0; phase < 3; phase++) {
            for (const hand of sim.olm!.hands) {
                hand.shieldEnd = 0;
                sim.damageEnemy(hand, 1e7, 0, hand.x, hand.y);
            }
            // He sinks, then rises on the other side
            seconds(sim, 1);
            expect(sim.olm!.sinkUntil).toBeDefined();
            seconds(sim, 8);
            expect(sim.olm!.side).toBe((phase + 1) % 2);
            expect(head.x).toBeCloseTo(phase % 2 === 0 ? 1054.5 : 1005.5);
        }
        // The second phase's power isn't the first's, the third has them all, and the head's alone
        expect(sim.olm!.powers).toEqual(["fire", "acid", "crystal", "head"]);
        expect(first).toHaveLength(1);
        expect(sim.olm!.hands).toEqual([]);
        expect(sim.damageEnemy(head, 100, 0, head.x, head.y)).toBeGreaterThan(0);
    });

    it("keeps his portal up till his bolt's landed, safe to stand in (playtest)", () => {
        const sim = fight(OLM_MAP);
        seconds(sim, 1);
        const head = boss(sim, TEST_OLM.id);
        const attack = head.def.boss!.attacks.find((a) => a.name === "Teleport portals")!;
        head.bossState!.windup = undefined;
        sim["startBossAttack"](head, attack);
        seconds(sim, 1);
        const portal = sim.hazards.find((h) => h.attack === attack)!;
        expect(portal).toBeDefined();
        sim.player.x = portal.x;
        sim.player.y = portal.y;
        expect(sim["inSafeMark"](attack)).toBe(true);
    });

    it("keeps what's already out as it sinks, rather than wiping it", () => {
        const sim = fight(OLM_MAP);
        const out = () => sim["hazards"].length + sim["emitters"].length;
        for (let i = 0; i < 60 && out() === 0; i++) {
            seconds(sim, 0.5);
        }
        expect(out()).toBeGreaterThan(0);
        for (const hand of sim.olm!.hands) {
            hand.shieldEnd = 0;
            sim.damageEnemy(hand, 1e7, 0, hand.x, hand.y);
        }
        const before = [...sim["hazards"], ...sim["emitters"]];
        sim.step();
        expect(sim.olm!.sinkUntil).toBeDefined();
        const after = new Set<unknown>([...sim["hazards"], ...sim["emitters"]]);
        expect(before.some((thing) => after.has(thing))).toBe(true);
    });

    it("has a fourth phase in Challenge Mode: a power each over three, then all of them", () => {
        const sim = fight(OLM_MAP, true);
        seconds(sim, 1);
        const powers: string[][] = [sim.olm!.powers];
        for (let phase = 0; phase < 4; phase++) {
            for (const hand of sim.olm!.hands) {
                hand.shieldEnd = 0;
                sim.damageEnemy(hand, 1e9, 0, hand.x, hand.y);
            }
            seconds(sim, 9);
            powers.push(sim.olm!.powers);
        }
        expect(new Set(powers.slice(0, 3).flat()).size).toBe(3);
        expect(powers[3]).toEqual(["fire", "acid", "crystal"]);
        expect(powers[4]).toEqual(["fire", "acid", "crystal", "head"]);
    });

    it("clenches its left claw when it's hit too hard too fast, and holds its specials", () => {
        const sim = fight(OLM_MAP);
        seconds(sim, 1);
        const [left] = sim.olm!.hands;
        sim.damageEnemy(left, left.maxHp * 0.1, 0, left.x, left.y);
        expect(left.shieldEnd).toBeGreaterThan(sim.tick);
        expect(sim.damageEnemy(left, 100, 0, left.x, left.y)).toBe(0);
        const special = sim.olm!.special;
        seconds(sim, 9);
        expect(sim.olm!.special).toBe(special);
    });

    it("never clenches its left claw once its right's down, with nothing else to hit", () => {
        const sim = fight(OLM_MAP);
        seconds(sim, 1);
        const [left, right] = sim.olm!.hands;
        sim.damageEnemy(right, right.maxHp * 2, 0, right.x, right.y);
        seconds(sim, 0.2);
        sim.damageEnemy(left, left.maxHp * 0.1, 0, left.x, left.y);
        expect(left.shieldEnd).toBeLessThanOrEqual(sim.tick);
    });
});

describe("Tekton", () => {
    it("keeps at least half of each hit through armour, as every raid boss here does", () => {
        const sim = fight(TEKTON_MAP);
        sim.player.maxHp = sim.player.hp = 1000;
        sim.stats.armor = 1000;
        sim.player.invulnerable = 0;
        expect(sim["damagePlayer"](10, "cox_skeletal_mystic", false)).toBe(5);
        for (const enemy of CHAMBERS_ENEMIES) {
            if (enemy.boss) {
                expect(enemy.boss.armorCap, enemy.id).toBe(0.5);
            }
        }
    });

    it("shrugs off magic on Challenge Mode only, as OSRS's Tekton does", () => {
        const hit = (hard: boolean, style: "magic" | "melee") => {
            const sim = fight(TEKTON_MAP, hard);
            seconds(sim, 1);
            const tek = boss(sim, TEST_TEKTON.id);

            Object.defineProperty(sim, "sourceStyle", { get: () => style, configurable: true });
            return sim.damageEnemy(tek, 100, 0, tek.x, tek.y);
        };
        expect(hit(true, "melee")).toBeGreaterThan(50);
        expect(hit(true, "magic")).toBeCloseTo(hit(true, "melee") * 0.3, 0);
        expect(hit(false, "magic")).toBeCloseTo(hit(false, "melee"), 0);
    });

    it("goes back to his anvil every so many attacks, heals there, and comes back enraged", () => {
        const sim = fight(TEKTON_MAP);
        seconds(sim, 1);
        const tek = boss(sim, TEST_TEKTON.id);
        tek.hp = tek.maxHp / 2;
        tek.bossState!.retreatAttacks = tek.def.boss!.retreat!.every;
        // Over to it, however far off he came in
        for (let i = 0; i < 20 && !sim.isRetreating(tek); i++) {
            seconds(sim, 1);
        }
        expect(sim.isRetreating(tek)).toBe(true);
        expect(Math.hypot(tek.x - 1030.5, tek.y - 1050.5)).toBeLessThan(1);
        seconds(sim, 2);
        expect(tek.hp).toBeGreaterThan(tek.maxHp / 2);
        seconds(sim, 8);
        expect(sim.isRetreating(tek)).toBe(false);
        expect(tek.bossState!.enraged).toBe(true);
    });

    it("is held at each share till he's been to his anvil, however hard he's hit (playtest)", () => {
        const sim = fight(TEKTON_MAP, true);
        seconds(sim, 1);
        const tek = boss(sim, TEST_TEKTON.id);
        const [first, second] = tek.def.boss!.retreat!.shares!;
        const smash = () => sim.damageEnemy(tek, 1e6, 0, tek.x, tek.y);
        smash();
        expect(tek.hp).toBeCloseTo(tek.maxHp * first, 0);
        // Over to his anvil, and set to work there
        for (
            let i = 0;
            i < 30 * TICKS_PER_SECOND && tek.bossState!.retreat?.until === undefined;
            i++
        ) {
            seconds(sim, 1 / TICKS_PER_SECOND);
        }
        expect(tek.bossState!.retreat?.until).toBeDefined();
        // A hit there that would have killed him breaks his repair off instead: he's back,
        // stunned, not enraged
        smash();
        expect(tek.hp).toBeCloseTo(tek.maxHp * first, 0);
        seconds(sim, 1 / TICKS_PER_SECOND);
        expect(tek.dead).toBe(false);
        expect(sim.isRetreating(tek)).toBe(false);
        expect(tek.bossState!.enraged).toBeFalsy();
        // Back from it: down to the next share, and no further
        smash();
        expect(tek.hp).toBeCloseTo(tek.maxHp * second, 0);
    });

    it("finishes his repair, healed and enraged, if he's not hit hard enough there", () => {
        const sim = fight(TEKTON_MAP);
        seconds(sim, 1);
        const tek = boss(sim, TEST_TEKTON.id);
        tek.hp = tek.maxHp * 0.9;
        tek.bossState!.retreatAttacks = tek.def.boss!.retreat!.every;
        for (
            let i = 0;
            i < 30 * TICKS_PER_SECOND && tek.bossState!.retreat?.until === undefined;
            i++
        ) {
            seconds(sim, 1 / TICKS_PER_SECOND);
        }
        // Under the share it takes to break it
        sim.damageEnemy(tek, tek.maxHp * 0.02, 0, tek.x, tek.y);
        seconds(sim, 10);
        expect(sim.isRetreating(tek)).toBe(false);
        expect(tek.bossState!.enraged).toBe(true);
    });

    it("heals all through his stay, his sparks' windups too (review)", () => {
        for (const hard of [false, true]) {
            const sim = fight(TEKTON_MAP, hard);
            seconds(sim, 1);
            const tek = boss(sim, TEST_TEKTON.id);
            tek.hp = tek.maxHp / 2;
            tek.bossState!.retreatAttacks = tek.def.boss!.retreat!.every;
            for (
                let i = 0;
                i < 30 * TICKS_PER_SECOND && tek.bossState!.retreat?.until === undefined;
                i++
            ) {
                seconds(sim, 1 / TICKS_PER_SECOND);
            }
            const before = tek.hp;
            let windups = 0;
            for (let i = 0; i < 20 * TICKS_PER_SECOND && sim.isRetreating(tek); i++) {
                seconds(sim, 1 / TICKS_PER_SECOND);
                windups += tek.bossState!.windup ? 1 : 0;
            }
            const { heal, seconds: stay } = tek.def.boss!.retreat!;
            expect(windups).toBeGreaterThan(0);
            expect(tek.hp - before).toBeGreaterThan(tek.maxHp * heal * stay * 0.95);
        }
    });

    it("has lava burst round his anvil between his sparks in Challenge Mode", () => {
        const names = (hard: boolean) => {
            const sim = fight(TEKTON_MAP, hard);
            seconds(sim, 1);
            const tek = boss(sim, TEST_TEKTON.id);
            tek.bossState!.retreatAttacks = tek.def.boss!.retreat!.every;
            const seen = new Set<string>();
            for (let i = 0; i < 30 * TICKS_PER_SECOND; i++) {
                sim.player.invulnerable = 1e6;
                sim.step();
                for (const hazard of sim.hazards) {
                    seen.add(hazard.attack.name);
                }
            }
            return seen;
        };
        expect(names(false)).not.toContain("Lava burst");
        const hard = names(true);
        expect(hard).toContain("Lava burst");
        expect(hard).toContain("Anvil sparks");
    });
});

describe("Vasa Nistirio", () => {
    function crystals(sim: Sim) {
        return sim.enemies.filter((e) => e.def.id === "vasa_crystal" && !e.dead);
    }

    // Until he's sat at a crystal, at most this long
    function toSiphon(sim: Sim, boss: ReturnType<typeof bossOf>) {
        for (let i = 0; i < 60 && boss.bossState!.retreat?.summons === undefined; i++) {
            seconds(sim, 0.5);
        }
        expect(boss.bossState!.retreat?.summons).toBeDefined();
    }
    const bossOf = (sim: Sim) => {
        seconds(sim, 0.1);
        return boss(sim, TEST_VASA.id);
    };

    it("is held at each share till he's been to a crystal (playtest)", () => {
        const sim = fight(VASA_MAP);
        const vasa = bossOf(sim);
        seconds(sim, 3);
        sim.damageEnemy(vasa, 1e9, 0, vasa.x, vasa.y);
        expect(vasa.dead).toBe(false);
        expect(vasa.hp).toBeCloseTo(vasa.maxHp * 0.66, 0);
        toSiphon(sim, vasa);
        expect(crystals(sim).length).toBeGreaterThan(0);
    });

    it("drags the player to him as he wakes, then rocks fall round him", () => {
        const sim = fight(VASA_MAP);
        const vasa = bossOf(sim);
        // Kept up rather than invulnerable: a reviving player isn't dragged
        for (let i = 0; i < 2 * TICKS_PER_SECOND; i++) {
            sim.player.invulnerable = 0;
            sim.player.hp = sim.player.maxHp;
            sim.step();
        }
        expect(Math.hypot(sim.player.x - vasa.x, sim.player.y - vasa.y)).toBeLessThan(
            vasa.radius + 1,
        );
        expect(vasa.bossState!.windup?.attack.name ?? vasa.bossState!.follow?.attack.name).toBe(
            "Falling rocks",
        );
    });

    it("can't be hurt while his crystal stands, and breaking it ends his siphon unhealed", () => {
        const sim = fight(VASA_MAP);
        const vasa = bossOf(sim);
        toSiphon(sim, vasa);
        seconds(sim, 1);
        expect(crystals(sim)).toHaveLength(1);
        expect(sim.damageEnemy(vasa, 100, 0, vasa.x, vasa.y)).toBe(0);
        // His beam runs to it
        expect(sim.tethers.some((t) => sim.tetherEnds(t)?.partner.def.id === "vasa_crystal")).toBe(
            true,
        );
        vasa.hp = vasa.maxHp / 2;
        const [crystal] = crystals(sim);
        sim.damageEnemy(crystal, 1e7, 0, crystal.x, crystal.y);
        seconds(sim, 1);
        expect(vasa.bossState!.retreat).toBeUndefined();
        expect(vasa.hp).toBe(vasa.maxHp / 2);
        expect(sim.damageEnemy(vasa, 100, 0, vasa.x, vasa.y)).toBeGreaterThan(0);
    });

    it("left to drain it, heals and teleports again", () => {
        const sim = fight(VASA_MAP);
        const vasa = bossOf(sim);
        toSiphon(sim, vasa);
        vasa.hp = vasa.maxHp / 2;
        const healed: string[] = [];
        for (let i = 0; i < 25 * TICKS_PER_SECOND && vasa.bossState!.retreat; i++) {
            sim.player.invulnerable = 1e6;
            sim.step();
            for (const event of sim.takeEvents()) {
                if (event.type === "enemyHealed") {
                    healed.push(event.enemyId);
                }
            }
        }
        expect(healed).toEqual([TEST_VASA.id]);
        expect(vasa.hp).toBeGreaterThan(vasa.maxHp * 0.6);
        expect(crystals(sim)).toHaveLength(0);
        expect(vasa.bossState!.windup?.attack.name).toBe("Teleport");
    });

    it("opens up the tick his last crystal breaks, mid-windup or not (review)", () => {
        const sim = fight(VASA_MAP);
        const vasa = bossOf(sim);
        toSiphon(sim, vasa);
        // Into one of his windups at the crystal
        for (let i = 0; i < 10 * TICKS_PER_SECOND && !vasa.bossState!.windup; i++) {
            seconds(sim, 1 / TICKS_PER_SECOND);
        }
        expect(vasa.bossState!.windup).toBeDefined();
        for (const crystal of crystals(sim)) {
            sim.damageEnemy(crystal, 1e7, 0, crystal.x, crystal.y);
        }
        seconds(sim, 1 / TICKS_PER_SECOND);
        expect(vasa.bossState!.retreat).toBeUndefined();
        expect(sim.damageEnemy(vasa, 100, 0, vasa.x, vasa.y)).toBeGreaterThan(0);
    });

    it("lights two crystals at once on his third siphon in Challenge Mode", () => {
        const sim = fight(VASA_MAP, true);
        const vasa = bossOf(sim);
        for (let siphon = 1; siphon <= 3; siphon++) {
            toSiphon(sim, vasa);
            seconds(sim, 0.5);
            expect(crystals(sim)).toHaveLength(siphon === 3 ? 2 : 1);
            for (const crystal of crystals(sim)) {
                sim.damageEnemy(crystal, 1e7, 0, crystal.x, crystal.y);
            }
            seconds(sim, 0.5);
        }
    });
});

describe("Vespula", () => {
    function portalOf(sim: Sim) {
        seconds(sim, 0.5);
        return boss(sim, "abyssal_portal");
    }
    function vespulaOf(sim: Sim) {
        return sim.enemies.find((e) => e.def.id.startsWith("vespula") && !e.dead)!;
    }
    // A hit from the warrior's own weapon: melee
    function meleeHit(sim: Sim, enemy: ReturnType<typeof boss>, damage: number): number {
        (sim as unknown as { damageSource: string }).damageSource =
            `weapon:${getCharacter("warrior").startingWeapon}`;
        return sim.damageEnemy(enemy, damage, 0, enemy.x, enemy.y);
    }

    it("holds her portal at each share, then surges it, soldiers pouring out (playtest)", () => {
        const sim = fight(VESPULA_MAP);
        const portal = portalOf(sim);
        const soldiers = () =>
            sim.enemies.filter((e) => e.def.id === "vespine_soldier" && !e.dead).length;
        const before = soldiers();
        heldThenPhase(sim, portal, 0.66);
        seconds(sim, 1.5);
        expect(soldiers()).toBeGreaterThan(before);
    });

    it("wakes with Vespula and her grubs; melee barely reaches her, and her portal's shielded", () => {
        const sim = fight(VESPULA_MAP);
        const portal = portalOf(sim);
        const vespula = vespulaOf(sim);
        expect(vespula.def.id).toBe("vespula");
        expect(sim.enemies.filter((e) => e.def.id === "lux_grub" && !e.dead)).toHaveLength(4);
        expect(meleeHit(sim, vespula, 100)).toBeLessThan(50);
        const shielded = sim.damageEnemy(portal, 1000, 0, portal.x, portal.y);
        expect(shielded).toBeLessThan(300);
    });

    it("lands below a fifth, opening her portal, then takes off with half back", () => {
        const sim = fight(VESPULA_MAP);
        const portal = portalOf(sim);
        const vespula = vespulaOf(sim);
        const landed: string[] = [];
        // She's never brought down by a hit
        sim.damageEnemy(vespula, 1e7, 0, vespula.x, vespula.y);
        expect(vespula.dead).toBe(false);
        expect(vespula.hp).toBe(1);
        for (let i = 0; i < 2 * TICKS_PER_SECOND; i++) {
            sim.step();
            for (const event of sim.takeEvents()) {
                if (event.type === "bossLanded") {
                    landed.push(event.enemyId);
                }
            }
        }
        expect(landed).toEqual(["vespula"]);
        expect(vespula.def.id).toBe("vespula_grounded");
        // Down, melee reaches her (with room under her hitpoints to show it)
        vespula.hp = 200;
        expect(meleeHit(sim, vespula, 100)).toBeGreaterThan(0);
        expect(sim.damageEnemy(portal, 1000, 0, portal.x, portal.y)).toBeGreaterThan(700);
        seconds(sim, 19);
        expect(vespula.def.id).toBe("vespula");
        expect(vespula.hp).toBeGreaterThan(vespula.maxHp * 0.45);
        expect(sim.damageEnemy(portal, 1000, 0, portal.x, portal.y)).toBeLessThan(300);
    });

    it("strafes across her portal's front when it's hit while she flies", () => {
        const sim = fight(VESPULA_MAP);
        const portal = portalOf(sim);
        const vespula = vespulaOf(sim);
        vespula.bossState!.windup = undefined;
        sim.damageEnemy(portal, 100, 0, portal.x, portal.y);
        sim.step();
        expect(vespula.bossState!.surge?.attack.name).toBe("Strafe");
        expect(vespula.bossState!.surge!.lane.toY).toBeLessThan(portal.y);
    });

    it("has her grubs hatch into soldiers that heal her, and burst back into grubs", () => {
        const sim = fight(VESPULA_MAP);
        const portal = portalOf(sim);
        const vespula = vespulaOf(sim);
        sim.damageEnemy(portal, 1e3, 0, portal.x, portal.y);
        vespula.hp = vespula.maxHp * 0.5;
        const healed = new Set<string>();
        for (let i = 0; i < 30 * TICKS_PER_SECOND; i++) {
            sim.player.invulnerable = 1e6;
            sim.step();
            for (const event of sim.takeEvents()) {
                if (event.type === "enemyHealed" && event.healerId === "vespine_soldier") {
                    healed.add(event.enemyId);
                }
            }
        }
        expect(sim.enemies.some((e) => e.def.id === "vespine_soldier" && !e.dead)).toBe(true);
        expect(healed.size).toBeGreaterThan(0);
        seconds(sim, 16);
        expect(sim.enemies.filter((e) => e.def.id === "lux_grub" && !e.dead)).toHaveLength(4);
    });
});

describe("the Vanguards", () => {
    // The three on the field, their spots moved onto it (under their own ids, which their
    // partners and burrows name), put back after
    const ids = ["vanguard_melee", "vanguard_ranged", "vanguard_magic"];
    const real = ids.map((id) => getEnemy(id));
    const spots = [at(30, 36), at(25, 44), at(35, 44)];
    const map: MapDef = {
        ...getMap("lumbridge"),
        id: "test_vanguards",
        waves: [],
        events: ids.map((enemyId, i) => ({
            at: 0,
            kind: i === 0 ? ("finalBoss" as const) : ("boss" as const),
            enemyId,
            hp: 6000,
        })),
    };
    real.forEach((def, i) => {
        ENEMY_BY_ID.set(def.id, {
            ...def,
            spawnAt: [spots[i]],
            boss: { ...def.boss!, burrows: { ...def.boss!.burrows!, at: spots } },
        });
    });
    MAP_BY_ID.set(map.id, map);
    afterAll(() => {
        for (const def of real) {
            ENEMY_BY_ID.set(def.id, def);
        }
        MAP_BY_ID.delete(map.id);
    });

    function vanguards(sim: Sim) {
        return ids.map((id) => boss(sim, id));
    }

    it("burrow together, out of reach as shells, and come up each on another spot", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        const three = vanguards(sim);
        const before = three.map((e) => e.bossState!.burrowSpot);
        expect(new Set(before).size).toBe(3);
        three[0].bossState!.nextBurrow = sim.tick;
        seconds(sim, 1.5);
        for (const e of three) {
            expect(e.def.id).toBe("vanguard_shell");
            expect(sim.damageEnemy(e, 100, 0, e.x, e.y)).toBe(0);
        }
        seconds(sim, 3.5);
        three.forEach((e, i) => {
            expect(e.def.id).toBe(ids[i]);
            expect(e.bossState!.burrowSpot).not.toBe(before[i]);
            const spot = spots[e.bossState!.burrowSpot!];
            expect(Math.hypot(e.x - spot.x, e.y - spot.y)).toBeLessThan(1.5);
        });
        expect(new Set(three.map((e) => e.bossState!.burrowSpot)).size).toBe(3);
    });

    it("protect in Challenge Mode from their spot's style, and that moves as they do (playtest)", () => {
        for (const hard of [false, true]) {
            const sim = fight(map, hard);
            seconds(sim, 0.5);
            const three = vanguards(sim);
            // The spots: south ranged, north-west melee, north-east magic, whoever's on them
            expect(three.map((e) => sim.protectsOf(e)?.styles)).toEqual(
                hard ? [["ranged"], ["melee"], ["magic"]] : [undefined, undefined, undefined],
            );
            if (hard) {
                // Its hits too: a ranged one on the south spot does a share of a magic one's
                const [first] = three;
                const hit = (style: string) => {
                    const weapon = WEAPONS.find((w) => getWeaponStyle(w) === style)!;
                    (sim as unknown as { damageSource: string }).damageSource =
                        `weapon:${weapon.id}`;
                    return sim.damageEnemy(first, 100, 0, first.x, first.y);
                };
                expect(hit("ranged")).toBeLessThan(hit("magic") * 0.5);
                first.x = spots[1].x;
                first.y = spots[1].y;
                expect(sim.protectsOf(first)?.styles).toEqual(["melee"]);
            }
        }
    });

    it("burrow twice as often in Challenge Mode", () => {
        const sim = fight(map, true);
        seconds(sim, 0.5);
        const lead = vanguards(sim)[0].bossState!;
        expect(lead.nextBurrow! - sim.tick).toBeLessThanOrEqual(18 * TICKS_PER_SECOND);
    });

    it("warn as their health drifts apart, and enrage past 40%, unhealed (playtest)", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        const [melee, ranged, magic] = vanguards(sim);
        sim.takeEvents();
        ranged.hp = ranged.maxHp * 0.65;
        sim.step();
        const warned = sim.takeEvents();
        expect(warned.some((e) => e.type === "notice" && e.message.includes("drifting"))).toBe(
            true,
        );
        expect(ranged.hp).toBeLessThan(ranged.maxHp);
        ranged.hp = ranged.maxHp * 0.55;
        melee.hp = melee.maxHp * 0.9;
        sim.step();
        const events = sim.takeEvents();
        expect(events.filter((e) => e.type === "enemyHealed")).toHaveLength(0);
        expect(events.filter((e) => e.type === "bossEnraged")).toHaveLength(3);
        // What Perfectly Balanced goes by, once
        expect(events.filter((e) => e.type === "bossesDrifted")).toHaveLength(1);
        for (const e of [melee, ranged, magic]) {
            expect(e.bossState!.enraged).toBe(true);
        }
        expect(ranged.hp).toBeCloseTo(ranged.maxHp * 0.55, 0);
        // Nothing left to warn of: no swirl, no hint, no second drift
        seconds(sim, 3);
        expect(sim.takeEvents().some((e) => e.type === "bossesDrifted")).toBe(false);
        expect(sim.bossHint?.kind).not.toBe("vanguards_level");
    });

    it("enrage only the last one standing", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        const [melee, ranged, magic] = vanguards(sim);
        // Level, so they don't heal back
        for (const e of [melee, magic]) {
            e.hp = e.maxHp * 0.1;
        }
        sim.damageEnemy(ranged, 1e9, 0, ranged.x, ranged.y);
        sim.step();
        expect(ranged.dead).toBe(true);
        expect(melee.bossState!.enraged).toBeFalsy();
        expect(magic.bossState!.enraged).toBeFalsy();
        sim.damageEnemy(magic, 1e9, 0, magic.x, magic.y);
        sim.step();
        expect(melee.bossState!.enraged).toBe(true);
    });
});

describe("the Ice demon's room", () => {
    // The room's puzzle moved onto the field: braziers round (42, 32), a sapling at (10, 30), the
    // icefiends out of (42, 44), and no crowd
    const puzzle = getMap("chambers_of_xeric").raid!.rooms.find(
        (r) => r.puzzle?.kind === "ice_demon",
    )!.puzzle as IceDemonPuzzleDef;
    const corner = (x: number, y: number) => ({ x: 1000 + x, y: 1000 + y });
    const TEST_PUZZLE: IceDemonPuzzleDef = {
        ...puzzle,
        cold: {
            ...puzzle.cold,
            braziers: {
                ...puzzle.cold.braziers,
                at: [corner(40, 30), corner(40, 34), corner(44, 30), corner(44, 34)],
            },
        },
        saplings: [at(10, 30)],
        icefiends: { ...puzzle.icefiends, at: at(42, 44), every: 1e4 },
        crowd: { ...puzzle.crowd, every: 1e4 },
    };
    const room = (boss: string, rest: Partial<RaidRoomDef>): RaidRoomDef => ({
        name: boss,
        par: 60,
        start: at(30, 30),
        arrive: at(30, 30),
        bossAt: at(42, 50),
        chamber: { minX: 1000, minY: 1000, maxX: 1060, maxY: 1060 },
        at: 0,
        waves: [],
        events: [],
        boss,
        bossHp: 100,
        ...rest,
    });
    const ICE_MAP: MapDef = {
        ...getMap("lumbridge"),
        id: "test_ice_demon",
        events: [],
        raid: {
            rooms: [room("ice_demon", { puzzle: TEST_PUZZLE }), room("giant_rat", {})],
            minWaveSeconds: 0,
        },
    };
    MAP_BY_ID.set(ICE_MAP.id, ICE_MAP);
    afterAll(() => {
        MAP_BY_ID.delete(ICE_MAP.id);
    });

    function standAt(sim: Sim, x: number, y: number, count: number): void {
        for (let i = 0; i < count * TICKS_PER_SECOND; i++) {
            sim.player.x = x;
            sim.player.y = y;
            sim.player.invulnerable = 1e6;
            sim.step();
        }
    }

    it("is cut and fed with kindling, and every brazier lit long enough melts the demon out", () => {
        const sim = fight(ICE_MAP);
        seconds(sim, 0.5);
        const cold = sim.cold!;
        expect(sim.raidPuzzle).toBeDefined();
        expect(cold.braziers.some((b) => cold.isLit(b, sim.tick))).toBe(false);
        // Cut a full load by the sapling, then feed it to the brazier nearest
        standAt(sim, 1011.5, 1030.5, 5);
        expect(sim.iceDemonInfo!.kindling).toBe(TEST_PUZZLE.kindling.carry);
        standAt(sim, 1039, 1029.5, 3);
        expect(sim.iceDemonInfo!.kindling).toBeLessThan(TEST_PUZZLE.kindling.carry);
        expect(cold.isLit(cold.braziers[0], sim.tick)).toBe(true);
        expect(sim.enemies.some((e) => e.def.id === "ice_demon")).toBe(false);
        // All four kept lit: out he comes, the storm gone
        const melt = (count: number) => {
            for (let i = 0; i < count * TICKS_PER_SECOND; i++) {
                for (const brazier of sim.cold?.braziers ?? []) {
                    brazier.litUntil = Math.max(brazier.litUntil, sim.tick + 10);
                }
                sim.player.invulnerable = 1e6;
                sim.step();
            }
        };
        melt(TEST_PUZZLE.melt + 2);
        expect(sim.cold).toBeUndefined();
        const demon = boss(sim, "ice_demon");
        expect(demon).toBeDefined();
        expect(sim.raidStage).toBe("boss");
        // At each share he freezes over, the storm back, till it's melted again (playtest: his
        // fight was over in moments)
        for (const share of TEST_PUZZLE.refreeze!.at) {
            sim.damageEnemy(demon, 1e9, 0, demon.x, demon.y);
            expect(demon.hp).toBeCloseTo(demon.maxHp * share, 0);
            seconds(sim, 0.1);
            expect(sim.cold).toBeDefined();
            expect(sim.damageEnemy(demon, 1e9, 0, demon.x, demon.y)).toBe(0);
            melt(TEST_PUZZLE.refreeze!.melt + 2);
            expect(sim.cold).toBeUndefined();
        }
        sim.damageEnemy(demon, 1e9, 0, demon.x, demon.y);
        seconds(sim, 1);
        expect(sim.raidStage).not.toBe("boss");
    });

    it("points to a sapling, then with kindling to the brazier out soonest (playtest)", () => {
        const sim = fight(ICE_MAP);
        seconds(sim, 0.5);
        expect(sim.puzzleHint).toEqual({ kind: "sapling", x: 1010.5, y: 1030.5 });
        const cold = sim.cold!;
        (sim.raidPuzzle as IceDemonRoom).kindling[0] = 2;
        cold.braziers.forEach((b, i) => (b.litUntil = i === 2 ? -1 : sim.tick + 100));
        expect(sim.puzzleHint).toEqual({
            kind: "brazier",
            x: cold.braziers[2].midX,
            y: cold.braziers[2].midY,
        });
    });

    it("has icefiends walk to a lit brazier and put it out", () => {
        const sim = fight(ICE_MAP);
        seconds(sim, 0.5);
        const cold = sim.cold!;
        const brazier = cold.braziers[3];
        brazier.litUntil = sim.tick + 60 * TICKS_PER_SECOND;
        (sim.raidPuzzle as IceDemonRoom).nextFiendTick = sim.tick;
        // Off by the saplings, out of its way
        standAt(sim, 1020.5, 1040.5, 1);
        const fiend = sim.enemies.find((e) => e.def.id === TEST_PUZZLE.icefiends.enemyId)!;
        expect(fiend).toBeDefined();
        standAt(sim, 1020.5, 1040.5, 15);
        expect(cold.isLit(brazier, sim.tick)).toBe(false);
        // With none lit, it comes for the party
        expect(fiend.goal).toBeUndefined();
    });

    it("sends icefiends two at a time in Challenge Mode", () => {
        for (const hard of [false, true]) {
            const sim = fight(ICE_MAP, hard);
            seconds(sim, 0.5);
            sim.cold!.braziers[0].litUntil = sim.tick + 60 * TICKS_PER_SECOND;
            (sim.raidPuzzle as IceDemonRoom).nextFiendTick = sim.tick;
            standAt(sim, 1020.5, 1040.5, 0.1);
            const fiends = sim.enemies.filter((e) => e.def.id === TEST_PUZZLE.icefiends.enemyId);
            expect(fiends).toHaveLength(hard ? 2 : 1);
        }
    });
});

describe("the Jewelled crabs' room", () => {
    // The room's puzzle moved onto the field: the orb out of (10, 30) heading east, and each
    // crystal's crab on its row, turning it south down to the crystal (at (19, 20), then (29, 24)
    // once the first's crab's gone). No crowd.
    const puzzle = getMap("chambers_of_xeric").raid!.rooms.find((r) => r.puzzle?.kind === "crabs")!
        .puzzle as CrabsPuzzleDef;
    const TEST_PUZZLE: CrabsPuzzleDef = {
        ...puzzle,
        orb: { ...puzzle.orb, at: at(10, 30) },
        crystals: [
            { ...at(19, 20), wants: "red", spots: [at(20, 30)] },
            { ...at(29, 24), wants: "white", spots: [at(30, 30)] },
        ],
        crowd: { ...puzzle.crowd, every: 1e4 },
    };
    const room = (rest: Partial<RaidRoomDef>): RaidRoomDef => ({
        name: "room",
        par: 60,
        start: at(30, 40),
        arrive: at(30, 40),
        bossAt: at(30, 50),
        chamber: { minX: 1000, minY: 1000, maxX: 1060, maxY: 1060 },
        at: 0,
        waves: [],
        events: [],
        ...rest,
    });
    const CRABS_MAP: MapDef = {
        ...getMap("lumbridge"),
        id: "test_crabs",
        events: [],
        raid: {
            rooms: [room({ puzzle: TEST_PUZZLE }), room({ boss: "giant_rat", bossHp: 100 })],
            minWaveSeconds: 0,
        },
    };
    MAP_BY_ID.set(CRABS_MAP.id, CRABS_MAP);
    afterAll(() => {
        MAP_BY_ID.delete(CRABS_MAP.id);
    });

    const crabsOf = (sim: Sim) => sim.raidPuzzle as CrabsRoom;
    // A crab kept this colour, as one held is
    function keep(sim: Sim, i: number, colour: CrabColour): void {
        const crab = crabsOf(sim).crabs[i];
        crab.colour = colour;
        crab.heldUntil = sim.tick + 1e6;
    }
    // Till the orb's done with, its mistakes
    function nextOrb(sim: Sim): string[] {
        const mistakes: string[] = [];
        let out = false;
        for (let i = 0; i < 30 * TICKS_PER_SECOND; i++) {
            sim.player.invulnerable = 1e6;
            sim.step();
            for (const e of sim.takeEvents()) {
                if (e.type === "raidPuzzleMistake") {
                    mistakes.push(e.puzzle);
                }
            }
            const orb = crabsOf(sim).orb;
            if (orb) {
                out = true;
            } else if (out) {
                break;
            }
        }
        return mistakes;
    }

    it("bounces the orb right off a crab, in its colour, into a crystal, and is done with all lit", () => {
        const sim = fight(CRABS_MAP);
        seconds(sim, 0.2);
        expect(sim.raidStage).toBe("boss");
        const crabs = crabsOf(sim);
        expect(sim.enemies.filter((e) => e.def.id.startsWith("jewelled_crab"))).toHaveLength(2);
        keep(sim, 0, "red");
        const path = sim.crabsPath!;
        expect(path.crab).toBe(0);
        expect(path.end).toBe("lit");
        expect(path.crystal).toBe(0);
        expect(path.tiles.at(-1)).toMatchObject({ x: 1019.5, y: 1021.5, colour: "red" });
        nextOrb(sim);
        expect(crabs.crabs[0].lit).toBe(true);
        // Its crab's gone, so the next goes on past to the other
        expect(sim.enemies.some((e) => e.uid === crabs.crabs[0].uid && !e.dead)).toBe(false);
        keep(sim, 1, "white");
        expect(sim.crabsPath).toMatchObject({ crab: 1, end: "lit", crystal: 1 });
        nextOrb(sim);
        expect(crabs.done).toBe(true);
        seconds(sim, 0.2);
        expect(sim.raidStage).not.toBe("boss");
    });

    it("says an orb runs out where it will, even on a crystal's tile (review)", () => {
        const life = TEST_PUZZLE.orb.life;
        try {
            for (let tiles = 1; tiles <= 24; tiles++) {
                TEST_PUZZLE.orb.life = tiles;
                const sim = fight(CRABS_MAP);
                seconds(sim, 0.2);
                keep(sim, 0, "red");
                const said = sim.crabsPath!.end;
                nextOrb(sim);
                expect(said === "lit", `${tiles} tiles`).toBe(crabsOf(sim).crabs[0].lit);
            }
        } finally {
            TEST_PUZZLE.orb.life = life;
        }
    });

    it("wastes an orb of the wrong colour, a mistake once a crystal's lit", () => {
        const sim = fight(CRABS_MAP);
        seconds(sim, 0.2);
        keep(sim, 0, "green");
        expect(sim.crabsPath).toMatchObject({ end: "fizzled", crystal: 0 });
        // The first's free
        expect(nextOrb(sim)).toEqual([]);
        expect(crabsOf(sim).crabs[0].lit).toBe(false);
        keep(sim, 0, "red");
        expect(nextOrb(sim)).toEqual([]);
        keep(sim, 1, "blue");
        expect(nextOrb(sim)).toEqual(["crabs"]);
        expect(crabsOf(sim).crabs[1].lit).toBe(false);
    });

    it("holds a crab's colour while it's stood by, and a while after (less in Challenge Mode)", () => {
        for (const hard of [false, true]) {
            const sim = fight(CRABS_MAP, hard);
            seconds(sim, 0.2);
            const crab = crabsOf(sim).crabs[0];
            const colour = crab.colour;
            for (let i = 0; i < 10 * TICKS_PER_SECOND; i++) {
                sim.player.x = crab.x;
                sim.player.y = crab.y + 1;
                sim.player.invulnerable = 1e6;
                sim.step();
            }
            expect(crab.colour).toBe(colour);
            // Off out of its reach: held a while longer, then on round its colours
            sim.player.x = crab.x;
            sim.player.y = crab.y + 6;
            const hold = hard ? TEST_PUZZLE.crabs.hardHold : TEST_PUZZLE.crabs.hold;
            seconds(sim, hold - 0.3);
            expect(crab.colour).toBe(colour);
            seconds(sim, 0.3 + TEST_PUZZLE.crabs.cycle + 0.1);
            expect(crab.colour).not.toBe(colour);
            const enemy = sim.enemies.find((e) => e.uid === crab.uid)!;
            expect(enemy.def.id).toBe(TEST_PUZZLE.crabs.ids[crab.colour]);
        }
    });

    it("points to the crab the next orb turns off, and the colour to hold it at (playtest)", () => {
        const sim = fight(CRABS_MAP);
        seconds(sim, 0.5);
        const path = sim.crabsNextPath!;
        const crab = crabsOf(sim).crabs[path.crab!];
        expect(sim.puzzleHint).toEqual({
            kind: "crab",
            x: crab.x,
            y: crab.y,
            colour: crabsOf(sim).def.crystals[path.crystal!].wants,
        });
    });

    it("is solved by the bot holding each crab in the colour its crystal wants", () => {
        const sim = fight(CRABS_MAP);
        sim.player.x = 1030.5;
        const mistakes: string[] = [];
        for (let i = 0; i < 120 * TICKS_PER_SECOND && !crabsOf(sim)?.done; i++) {
            sim.player.invulnerable = 1e6;
            const move = coxMove(sim) ?? { x: 0, y: 0 };
            sim.step(move.x, move.y);
            for (const e of sim.takeEvents()) {
                if (e.type === "raidPuzzleMistake") {
                    mistakes.push(e.puzzle);
                }
            }
        }
        expect(crabsOf(sim).done).toBe(true);
        expect(mistakes).toEqual([]);
    });
});

describe("the Tightrope", () => {
    // The room moved onto the field: the rope along row 30 from x 20 to 28, the guards a few tiles
    // off it either side, the keystone past its east end and the barrier past its west, where the
    // party comes in
    const puzzle = getMap("chambers_of_xeric").raid!.rooms.find(
        (r) => r.puzzle?.kind === "tightrope",
    )!.puzzle as TightropePuzzleDef;
    const TEST_PUZZLE: TightropePuzzleDef = {
        ...puzzle,
        rope: { y: 1030.5, x0: 1020, x1: 1029 },
        guards: puzzle.guards.map((guard, i) => ({
            ...guard,
            ...at([22, 24, 23, 25][i], i < 2 ? 33 : 27),
        })),
        keystone: { ...puzzle.keystone, ...at(31, 30) },
        barrier: { ...puzzle.barrier, ...at(14, 30) },
    };
    const TIGHTROPE_MAP: MapDef = {
        ...getMap("lumbridge"),
        id: "test_tightrope",
        events: [],
        raid: {
            rooms: [
                {
                    name: "room",
                    par: 60,
                    start: at(16, 30),
                    arrive: at(16, 30),
                    bossAt: at(30, 50),
                    chamber: { minX: 1000, minY: 1000, maxX: 1060, maxY: 1060 },
                    at: 0,
                    waves: [],
                    events: [],
                    puzzle: TEST_PUZZLE,
                },
                {
                    name: "next",
                    par: 60,
                    start: at(30, 40),
                    arrive: at(30, 40),
                    bossAt: at(30, 50),
                    chamber: { minX: 1000, minY: 1000, maxX: 1060, maxY: 1060 },
                    at: 0,
                    waves: [],
                    events: [],
                    boss: "giant_rat",
                    bossHp: 100,
                },
            ],
            minWaveSeconds: 0,
        },
    };
    MAP_BY_ID.set(TIGHTROPE_MAP.id, TIGHTROPE_MAP);
    afterAll(() => {
        MAP_BY_ID.delete(TIGHTROPE_MAP.id);
    });
    const roomOf = (sim: Sim) => sim.raidPuzzle as TightropeRoom;
    // Steps till the guards' next volley's out, with the hits it landed
    function untilVolley(sim: Sim, hold: () => void): string[] {
        const hits: string[] = [];
        const due = roomOf(sim).nextVolleyTick;
        while (sim.tick <= due) {
            hold();
            sim.step();
            for (const e of sim.takeEvents()) {
                if (e.type === "playerHit" && e.attack) {
                    hits.push(e.attack);
                }
                // A volley taken is the puzzle's mistake (No Time for Death)
                if (e.type === "raidPuzzleMistake") {
                    hits.push("mistake");
                }
            }
        }
        return hits;
    }

    it("fires down each guard's stretch of the rope, and its guards can't be hit", () => {
        const sim = fight(TIGHTROPE_MAP);
        seconds(sim, 0.2);
        const room = roomOf(sim);
        expect(sim.raidStage).toBe("boss");
        expect(room.guards.every((g) => g.uid !== -1)).toBe(true);
        const ranger = TEST_PUZZLE.guards[0];
        expect(sim.tightropeLane(ranger)).toEqual([1021, 1024]);
        // On its stretch, then off the rope beside it
        const stand = (x: number, y: number) => () => {
            sim.player.x = x;
            sim.player.y = y;
            sim.player.invulnerable = 0;
            sim.player.hp = sim.player.maxHp;
        };
        expect(untilVolley(sim, stand(1021.5, 1030.5))).toEqual([ranger.attack, "mistake"]);
        expect(untilVolley(sim, stand(1021.5, 1028.5))).toEqual([]);
        // A volley that does no harm is no mistake
        sim.devGod = true;
        expect(untilVolley(sim, stand(1021.5, 1030.5))).toEqual([]);
        sim.devGod = false;
        // Out of reach: killing all four from the platform made the rope a walk
        const enemy = sim.enemies.find((e) => e.uid === room.guards[0].uid)!;
        expect(sim.damageEnemy(enemy, 1e9, 0, enemy.x, enemy.y)).toBe(0);
        expect(enemy.dead).toBe(false);
        expect(untilVolley(sim, stand(1021.5, 1030.5))).toEqual([ranger.attack, "mistake"]);
    });

    it("is cleared with its keystones brought to the barrier one at a time, its guards gone unkilled", () => {
        const sim = fight(TIGHTROPE_MAP);
        seconds(sim, 0.2);
        const room = roomOf(sim);
        const events: string[] = [];
        for (let trip = 0; trip < TEST_PUZZLE.trips; trip++) {
            expect(room.done).toBe(false);
            sim.player.x = TEST_PUZZLE.keystone.x;
            sim.player.y = TEST_PUZZLE.keystone.y;
            seconds(sim, 0.2);
            expect(room.carrier).toBe(0);
            expect(sim.tightropeInfo).toMatchObject({ carrying: true, taken: true });
            sim.player.x = TEST_PUZZLE.barrier.x + 1;
            sim.player.y = TEST_PUZZLE.barrier.y;
            for (let i = 0; i < 6; i++) {
                sim.step();
                events.push(...sim.takeEvents().map((e) => e.type));
            }
            expect(room.brought).toBe(trip + 1);
        }
        expect(room.done).toBe(true);
        expect(events).not.toContain("raidPuzzleMistake");
        expect(room.guards.every((g) => !sim.enemies.some((e) => e.uid === g.uid && !e.dead))).toBe(
            true,
        );
        seconds(sim, 0.2);
        expect(sim.raidStage).not.toBe("boss");
    });

    it("points to the keystone, then with it in hand to the barrier (playtest)", () => {
        const sim = fight(TIGHTROPE_MAP);
        seconds(sim, 0.2);
        const { keystone, barrier } = TEST_PUZZLE;
        expect(sim.puzzleHint).toEqual({ kind: "keystone", x: keystone.x, y: keystone.y });
        roomOf(sim).carrier = 0;
        expect(sim.puzzleHint).toEqual({ kind: "barrier", x: barrier.x, y: barrier.y });
        expect(sim.tightropeInfo).toMatchObject({ brought: 0, trips: TEST_PUZZLE.trips });
    });

    it("is crossed and back by the bot between volleys, hit by none", () => {
        for (const hard of [false, true]) {
            const sim = fight(TIGHTROPE_MAP, hard);
            const hits: string[] = [];
            for (let i = 0; i < 60 * TICKS_PER_SECOND && !roomOf(sim)?.done; i++) {
                sim.player.invulnerable = 0;
                sim.player.hp = sim.player.maxHp;
                const move = coxMove(sim) ?? { x: 0, y: 0 };
                sim.step(move.x, move.y);
                for (const e of sim.takeEvents()) {
                    if (e.type === "playerHit" && e.attack) {
                        hits.push(e.attack);
                    }
                }
            }
            expect(roomOf(sim).done).toBe(true);
            expect(hits).toEqual([]);
        }
    });
});

describe("the Thieving room", () => {
    // The room moved onto the field: a row of chests along row 40, the trough at (20, 30) with the
    // scavenger north of it, and no crowd
    const puzzle = getMap("chambers_of_xeric").raid!.rooms.find(
        (r) => r.puzzle?.kind === "thieving",
    )!.puzzle as ThievingPuzzleDef;
    const TEST_PUZZLE: ThievingPuzzleDef = {
        ...puzzle,
        chests: Array.from({ length: 12 }, (_, i) => at(24 + i * 2, 40)),
        poison: { ...puzzle.poison, chests: 2 },
        scavenger: { ...puzzle.scavenger, at: { x: 1021, y: 1033 } },
        trough: { ...puzzle.trough, x: 1021, y: 1030.5 },
        goal: 8,
        crowd: { ...puzzle.crowd, every: 1e4 },
    };
    const THIEVING_MAP: MapDef = {
        ...getMap("lumbridge"),
        id: "test_thieving",
        events: [],
        raid: {
            rooms: [
                {
                    name: "room",
                    par: 60,
                    start: at(30, 30),
                    arrive: at(30, 30),
                    bossAt: at(30, 50),
                    chamber: { minX: 1000, minY: 1000, maxX: 1060, maxY: 1060 },
                    at: 0,
                    waves: [],
                    events: [],
                    puzzle: TEST_PUZZLE,
                },
                {
                    name: "next",
                    par: 60,
                    start: at(30, 40),
                    arrive: at(30, 40),
                    bossAt: at(30, 50),
                    chamber: { minX: 1000, minY: 1000, maxX: 1060, maxY: 1060 },
                    at: 0,
                    waves: [],
                    events: [],
                    boss: "giant_rat",
                    bossHp: 100,
                },
            ],
            minWaveSeconds: 0,
        },
    };
    MAP_BY_ID.set(THIEVING_MAP.id, THIEVING_MAP);
    afterAll(() => {
        MAP_BY_ID.delete(THIEVING_MAP.id);
    });
    const roomOf = (sim: Sim) => sim.raidPuzzle as ThievingRoom;
    const chestOf = (sim: Sim, holds: string) =>
        roomOf(sim).chests.findIndex((c) => c.holds === holds);
    function standOn(sim: Sim, x: number, y: number, count: number): void {
        for (let i = 0; i < count * TICKS_PER_SECOND; i++) {
            sim.player.x = x;
            sim.player.y = y;
            sim.player.invulnerable = 1e6;
            sim.step();
        }
    }

    it("points to a chest showing grubs, or with grubs to the trough (playtest)", () => {
        const sim = fight(THIEVING_MAP);
        seconds(sim, 0.2);
        expect(sim.puzzleHint).toEqual({ kind: "chests" });
        const room = roomOf(sim);
        const i = chestOf(sim, "grubs");
        Object.assign(room.chests[i], { open: true, grubs: 3 });
        expect(sim.puzzleHint).toMatchObject({ kind: "chest", ...TEST_PUZZLE.chests[i] });
        room.grubs[0] = 2;
        expect(sim.puzzleHint).toEqual({ kind: "trough", x: 1021, y: 1030.5 });
    });

    it("wants more grubs on Challenge Mode, from more poisoned chests", () => {
        const sim = fight(THIEVING_MAP, true);
        seconds(sim, 0.2);
        const room = roomOf(sim);
        expect(room.goal).toBe(TEST_PUZZLE.hard.goal);
        expect(room.chests.filter((c) => c.holds === "poison")).toHaveLength(
            TEST_PUZZLE.hard.poisonChests,
        );
    });

    it("has a chest stood on give its grubs, fed at the trough, and is done once full", () => {
        const sim = fight(THIEVING_MAP);
        seconds(sim, 0.2);
        const room = roomOf(sim);
        expect(sim.raidStage).toBe("boss");
        expect(room.chests.filter((c) => c.holds === "poison")).toHaveLength(2);
        expect(room.chests.filter((c) => c.holds === "bats")).toHaveLength(1);
        expect(sim.enemies.some((e) => e.def.id === TEST_PUZZLE.scavenger.enemyId)).toBe(true);
        const chest = TEST_PUZZLE.chests[chestOf(sim, "grubs")];
        standOn(sim, chest.x, chest.y, 0.1);
        const got = room.grubs[0];
        expect(got).toBeGreaterThanOrEqual(TEST_PUZZLE.grubs.min);
        expect(got).toBeLessThanOrEqual(TEST_PUZZLE.grubs.max);
        standOn(sim, 1022.5, 1030.5, got * TEST_PUZZLE.feed + 0.2);
        expect(room.grubs[0]).toBe(0);
        expect(room.fed).toBe(got);
        expect(sim.thievingInfo).toMatchObject({ fed: got, goal: TEST_PUZZLE.goal });
        // Fed the rest: full, asleep, and the room's done
        room.grubs[0] = TEST_PUZZLE.goal;
        for (let i = 0; i < TEST_PUZZLE.goal * TEST_PUZZLE.feed * TICKS_PER_SECOND + 9; i++) {
            if (!room.done) {
                standOn(sim, 1022.5, 1030.5, 1 / TICKS_PER_SECOND);
            }
        }
        expect(room.done).toBe(true);
        expect(sim.enemies.some((e) => e.def.id === TEST_PUZZLE.scavenger.asleepId)).toBe(true);
        seconds(sim, 0.2);
        expect(sim.raidStage).not.toBe("boss");
    });

    it("lets a poisoned chest's cloud out and a swarm of bats out of theirs", () => {
        const sim = fight(THIEVING_MAP);
        seconds(sim, 0.2);
        const poisoned = TEST_PUZZLE.chests[chestOf(sim, "poison")];
        const hp = sim.player.hp;
        for (let i = 0; i < 2 * TICKS_PER_SECOND; i++) {
            sim.player.x = poisoned.x;
            sim.player.y = poisoned.y;
            sim.player.invulnerable = 0;
            sim.step();
        }
        expect(sim.player.hp).toBeLessThan(hp);
        expect(roomOf(sim).grubs[0]).toBe(0);
        const bats = TEST_PUZZLE.chests[chestOf(sim, "bats")];
        standOn(sim, bats.x, bats.y, 0.1);
        expect(sim.enemies.filter((e) => e.def.id === TEST_PUZZLE.bats.enemyId)).toHaveLength(
            TEST_PUZZLE.bats.count,
        );
    });

    it("shuts an emptied chest again a while later, with more grubs in it", () => {
        const sim = fight(THIEVING_MAP);
        seconds(sim, 0.2);
        const room = roomOf(sim);
        const index = chestOf(sim, "grubs");
        const chest = TEST_PUZZLE.chests[index];
        standOn(sim, chest.x, chest.y, 0.1);
        expect(room.chests[index]).toMatchObject({ open: true, grubs: 0 });
        standOn(sim, 1040.5, 1030.5, TEST_PUZZLE.grubs.refill + 0.1);
        expect(room.chests[index].open).toBe(false);
        const had = room.grubs[0];
        standOn(sim, chest.x, chest.y, 0.1);
        expect(room.grubs[0]).toBeGreaterThan(had);
    });

    it("goes hungry left unfed a while", () => {
        const sim = fight(THIEVING_MAP);
        seconds(sim, 0.2);
        const room = roomOf(sim);
        room.fed = 5;
        room.fedTick = sim.tick;
        standOn(sim, 1040.5, 1030.5, TEST_PUZZLE.hungry.after - 0.5);
        expect(room.fed).toBe(5);
        standOn(sim, 1040.5, 1030.5, 0.5 + TEST_PUZZLE.hungry.every + 0.1);
        expect(room.fed).toBe(3);
    });

    it("is solved by the bot, never opening a poisoned chest", () => {
        const sim = fight(THIEVING_MAP);
        for (let i = 0; i < 120 * TICKS_PER_SECOND && !roomOf(sim)?.done; i++) {
            sim.player.invulnerable = 1e6;
            const move = coxMove(sim) ?? { x: 0, y: 0 };
            sim.step(move.x, move.y);
        }
        const room = roomOf(sim);
        expect(room.done).toBe(true);
        expect(room.chests.filter((c) => c.holds === "poison" && c.open)).toEqual([]);
    });
});

// A room of several on the field, as the raid brings them (each its own event here)
function severalMap(id: string, bosses: string[]): MapDef {
    const map: MapDef = {
        ...getMap("lumbridge"),
        id,
        waves: [],
        events: bosses.map((enemyId, i) => ({
            at: 0,
            kind: i === 0 ? ("finalBoss" as const) : ("boss" as const),
            enemyId,
            hp: 6000,
        })),
    };
    MAP_BY_ID.set(map.id, map);
    return map;
}

// Each boss's windups of this attack as they began, ticks: the player moved about every 3
// seconds, so a boss after them is kept at range
function windupsOf(sim: Sim, ids: string[], attack: string, count: number): number[] {
    const starts: number[] = [];
    const seen = new Set<object>();
    const spots = [at(24, 24), at(36, 24), at(36, 36), at(24, 36)];
    for (let i = 0; i < count * TICKS_PER_SECOND && !sim.runOver; i++) {
        if (i % (3 * TICKS_PER_SECOND) === 0) {
            const spot = spots[(i / (3 * TICKS_PER_SECOND)) % spots.length];
            sim.player.x = spot.x;
            sim.player.y = spot.y;
        }
        sim.player.invulnerable = 1e6;
        sim.step();
        for (const e of sim.enemies) {
            const windup = e.bossState?.windup;
            if (ids.includes(e.def.id) && windup?.attack.name === attack && !seen.has(windup)) {
                seen.add(windup);
                starts.push(windup.startTick);
            }
        }
    }
    return starts;
}

describe("the Lizardman shamans", () => {
    const ids = ["cox_lizardman_shaman", "cox_lizardman_shaman_2"];
    const map = severalMap("test_shamans", ids);
    afterAll(() => {
        MAP_BY_ID.delete(map.id);
    });

    it("hold each at half, then send it into a frenzy of leaps out of reach (playtest)", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        const shaman = boss(sim, ids[1]);
        heldThenPhase(sim, shaman, 0.5);
        const leaps = new Set<string>();
        for (let i = 0; i < 6 * TICKS_PER_SECOND && shaman.bossState!.ordeal; i++) {
            seconds(sim, 1 / TICKS_PER_SECOND);
            const name = shaman.bossState!.windup?.attack.name;
            if (name) {
                leaps.add(name);
            }
        }
        expect([...leaps]).toEqual(["Jump"]);
    });

    it("take turns to jump, a couple of seconds apart", () => {
        const sim = fight(map);
        const starts = windupsOf(sim, ids, "Jump", 60);
        expect(starts.length).toBeGreaterThan(4);
        for (let i = 1; i < starts.length; i++) {
            expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(
                Math.round(2.2 * TICKS_PER_SECOND),
            );
        }
    });

    it("call up spawn that burst by you, by name, unless shot down first", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        const spawn = getEnemy("cox_shaman_spawn");
        const near = sim.spawnEnemy(spawn, "normal", { x: sim.player.x + 1, y: sim.player.y })!;
        const shot = sim.spawnEnemy(spawn, "normal", { x: sim.player.x, y: sim.player.y + 1 })!;
        sim.damageEnemy(shot, 1e9, 0, shot.x, shot.y);
        sim.player.invulnerable = 0;
        sim.player.hp = sim.player.maxHp = 1e6;
        for (let i = 0; i < 7 * TICKS_PER_SECOND && !near.dead; i++) {
            sim.player.x = 1030.5;
            sim.player.y = 1030.5;
            sim.step();
        }
        expect(near.dead).toBe(true);
        expect(shot.dead).toBe(true);
        // The one shot down went without a blast: only the other's is counted
        const burst = spawn.bursts!;
        expect(sim.damageByAttack[burst.name!]).toBeGreaterThan(0);
        expect(sim.damageByAttack[burst.name!]).toBeLessThan(burst.damage * 20);
    });
});

describe("the Skeletal mystics", () => {
    const ids = ["cox_skeletal_mystic", "cox_skeletal_mystic_2", "cox_skeletal_mystic_3"];
    const map = severalMap("test_mystics", ids);
    afterAll(() => {
        MAP_BY_ID.delete(map.id);
    });

    it("fade out of reach one at a time, and come back somewhere else", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        let faded = 0;
        let moved = 0;
        for (let i = 0; i < 40 * TICKS_PER_SECOND; i++) {
            seconds(sim, 1 / TICKS_PER_SECOND);
            const out = sim.enemies.filter(
                (e) => ids.includes(e.def.id) && !e.dead && e.shieldEnd > sim.tick,
            );
            // Never all of them: one at a time
            expect(out.length).toBeLessThanOrEqual(1);
            for (const e of out) {
                faded++;
                expect(e.bossState!.windup?.attack.fades).toBe(true);
                expect(sim.damageEnemy(e, 100, 0, e.x, e.y)).toBe(0);
                const { x, y } = e;
                const land = e.bossState!.windup!.landTick;
                if (land === sim.tick + 1) {
                    sim.step();
                    if (Math.hypot(e.x - x, e.y - y) > 0.5) {
                        moved++;
                    }
                }
            }
        }
        expect(faded).toBeGreaterThan(0);
        expect(moved).toBeGreaterThan(0);
    });

    it("hold each at half, then fade it out to curse you before it can die (playtest)", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        const mystic = boss(sim, ids[1]);
        const smash = () => sim.damageEnemy(mystic, 1e9, 0, mystic.x, mystic.y);
        smash();
        expect(mystic.hp).toBeCloseTo(mystic.maxHp * 0.5, 0);
        seconds(sim, 0.2);
        expect(mystic.bossState!.ordeal).toBeDefined();
        expect(smash()).toBe(0);
        const curses = new Set<string>();
        for (let i = 0; i < 10 * TICKS_PER_SECOND && mystic.bossState!.ordeal; i++) {
            seconds(sim, 1 / TICKS_PER_SECOND);
            for (const p of sim.enemyProjectiles) {
                if (p.enemyUid === mystic.uid && p.attack) {
                    curses.add(p.attack.name);
                }
            }
        }
        expect([...curses]).toEqual(["Curse"]);
        expect(mystic.bossState!.ordeal).toBeUndefined();
        smash();
        expect(mystic.hp).toBeLessThanOrEqual(0);
    });
});

// A boss's attack started there and then, by name
function startAttack(sim: Sim, enemy: ReturnType<typeof boss>, name: string): void {
    const attack = enemy.def.boss!.attacks.find((a) => a.name === name)!;
    (
        sim as unknown as { startBossAttack(e: typeof enemy, a: typeof attack): void }
    ).startBossAttack(enemy, attack);
}

describe("the Guardians", () => {
    const ids = ["cox_guardian", "cox_guardian_2"];
    const map = severalMap("test_guardians", ids);
    afterAll(() => {
        MAP_BY_ID.delete(map.id);
    });

    it("hold each at half, then crumble it, its rubble rolling back to heal it (playtest)", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        const guardian = boss(sim, ids[1]);
        heldThenPhase(sim, guardian, 0.5);
        seconds(sim, 1.5);
        const rubble = sim.enemies.filter((e) => e.def.id === "cox_guardian_rubble" && !e.dead);
        expect(rubble.length).toBeGreaterThan(0);
        // Left alone, what gets back heals it
        const hp = guardian.hp;
        seconds(sim, 10);
        expect(guardian.hp).toBeGreaterThan(hp);
    });

    it("are only hurt up close: from further off a hit only chips them", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        const guardian = boss(sim, "cox_guardian");
        guardian.hp = guardian.maxHp;
        sim.player.x = guardian.x + guardian.radius + 1;
        sim.player.y = guardian.y;
        const near = sim.damageEnemy(guardian, 1000, 0, sim.player.x, sim.player.y);
        sim.player.x = guardian.x + guardian.radius + 8;
        const far = sim.damageEnemy(guardian, 1000, 0, guardian.x, guardian.y);
        expect(far).toBeLessThan(near * 0.45);
        expect(far).toBeGreaterThan(0);
    });

    it("are stunned charging into a fallen rock, which breaks, but not by one they start against", () => {
        for (const against of [false, true]) {
            const sim = fight(map);
            seconds(sim, 0.5);
            const guardian = boss(sim, "cox_guardian");
            for (const e of sim.enemies) {
                if (e !== guardian && !e.dead) {
                    e.x = 1010.5;
                    e.y = 1010.5;
                }
            }
            sim.player.x = guardian.x;
            sim.player.y = guardian.y + 7;
            const rockY = against ? guardian.y + guardian.radius + 0.5 : guardian.y + 4;
            const rock = {
                x: guardian.x,
                y: rockY,
                radius: 0.8,
                endTick: sim.tick + 20 * TICKS_PER_SECOND,
                look: "cox_guardian_boulder",
            };
            sim.tombsCover.push(rock);
            guardian.bossState!.windup = undefined;
            startAttack(sim, guardian, "Charge");
            let stunned = false;
            for (let i = 0; i < 3 * TICKS_PER_SECOND; i++) {
                sim.player.x = guardian.x;
                sim.player.invulnerable = 1e6;
                sim.step();
                stunned ||= sim.isStunned(guardian);
            }
            expect(stunned).toBe(!against);
            // The rock it ran into breaks (playtest: each stops one charge)
            expect(sim.tombsCover.includes(rock)).toBe(against);
        }
    });

    it("are stopped by the next rock in a charge begun against another, which stays (review)", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        const guardian = boss(sim, "cox_guardian");
        for (const e of sim.enemies) {
            if (e !== guardian && !e.dead) {
                e.x = 1010.5;
                e.y = 1010.5;
            }
        }
        sim.player.x = guardian.x;
        sim.player.y = guardian.y + 7;
        const rock = (y: number) => ({
            x: guardian.x,
            y,
            radius: 0.8,
            endTick: sim.tick + 20 * TICKS_PER_SECOND,
            look: "cox_guardian_boulder",
        });
        const against = rock(guardian.y + guardian.radius + 0.5);
        const ahead = rock(guardian.y + 5);
        sim.tombsCover.push(against, ahead);
        guardian.bossState!.windup = undefined;
        startAttack(sim, guardian, "Charge");
        let stunned = false;
        for (let i = 0; i < 3 * TICKS_PER_SECOND; i++) {
            sim.player.x = guardian.x;
            sim.player.invulnerable = 1e6;
            sim.step();
            stunned ||= sim.isStunned(guardian);
        }
        expect(stunned).toBe(true);
        expect(sim.tombsCover.includes(ahead)).toBe(false);
        expect(sim.tombsCover.includes(against)).toBe(true);
    });
});

describe("the Muttadiles", () => {
    // Her tree on the field, north-west of where she wakes
    const small = getEnemy("cox_muttadile");
    const treeAt = at(20, 40);
    const testSmall: EnemyDef = {
        ...small,
        boss: {
            ...small.boss!,
            summonsAt: [{ ...small.boss!.summonsAt![0], at: treeAt }],
        },
    };
    ENEMY_BY_ID.set(small.id, testSmall);
    const map = severalMap("test_muttadiles", ["cox_muttadile", "cox_muttadile_submerged"]);
    // The big one the run's last, so it goes on once the small one's dead
    const bigMap = severalMap("test_muttadiles_big", ["cox_muttadile_submerged", "cox_muttadile"]);
    afterAll(() => {
        ENEMY_BY_ID.set(small.id, small);
        MAP_BY_ID.delete(map.id);
        MAP_BY_ID.delete(bigMap.id);
    });

    function healsIn(sim: Sim, count: number): string[] {
        const heals: string[] = [];
        for (let i = 0; i < count * TICKS_PER_SECOND && !sim.runOver; i++) {
            sim.player.invulnerable = 1e6;
            sim.step();
            for (const e of sim.takeEvents()) {
                if (e.type === "enemyHealed") {
                    heals.push(e.enemyId);
                }
            }
        }
        return heals;
    }

    it("run to the meat tree below half to eat, three times at most, and not once it's down", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        const mutt = boss(sim, "cox_muttadile");
        const tree = boss(sim, "cox_meat_tree");
        expect(Math.hypot(tree.x - treeAt.x, tree.y - treeAt.y)).toBeLessThan(0.1);
        let eaten = 0;
        for (let round = 0; round < 5; round++) {
            mutt.hp = mutt.maxHp * 0.3;
            const heals = healsIn(sim, 10);
            eaten += heals.length;
            expect(heals.every((id) => id === "cox_muttadile")).toBe(true);
        }
        expect(eaten).toBe(3);

        const again = fight(map);
        seconds(again, 0.5);
        const hungry = boss(again, "cox_muttadile");
        again.damageEnemy(boss(again, "cox_meat_tree"), 1e9, 0, treeAt.x, treeAt.y);
        hungry.hp = hungry.maxHp * 0.3;
        expect(healsIn(again, 10)).toEqual([]);
        expect(hungry.hp).toBeLessThan(hungry.maxHp * 0.31);
    });

    it("has the big one out of reach in the pool till the small one's dead, then up", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        const big = boss(sim, "cox_muttadile_submerged");
        expect(sim.damageEnemy(big, 1000, 0, big.x, big.y)).toBe(0);
        const mutt = boss(sim, "cox_muttadile");
        // Her tree down first, or she's held at half till she's eaten
        sim.damageEnemy(boss(sim, "cox_meat_tree"), 1e9, 0, treeAt.x, treeAt.y);
        sim.damageEnemy(mutt, 1e9, 0, mutt.x, mutt.y);
        seconds(sim, 1);
        expect(big.def.id).toBe("cox_muttadile_big");
        expect(big.dead).toBe(false);
        expect(sim.damageEnemy(big, 1000, 0, big.x, big.y)).toBeGreaterThan(0);
    });

    it("holds the small one at half till she's eaten, while her tree stands (playtest)", () => {
        const sim = fight(map);
        seconds(sim, 0.5);
        const mutt = boss(sim, "cox_muttadile");
        sim.damageEnemy(mutt, 1e9, 0, mutt.x, mutt.y);
        expect(mutt.dead).toBe(false);
        expect(mutt.hp).toBeCloseTo(mutt.maxHp * 0.5, 0);
        expect(healsIn(sim, 15)).toContain("cox_muttadile");
        sim.damageEnemy(mutt, 1e9, 0, mutt.x, mutt.y);
        expect(mutt.hp).toBeLessThanOrEqual(0);
    });

    it("has the big one guard her clutch at each share, out of reach till it's crushed", () => {
        const sim = fight(bigMap);
        seconds(sim, 0.5);
        const big = boss(sim, "cox_muttadile_submerged");
        sim.damageEnemy(boss(sim, "cox_meat_tree"), 1e9, 0, treeAt.x, treeAt.y);
        const mutt = boss(sim, "cox_muttadile");
        sim.damageEnemy(mutt, 1e9, 0, mutt.x, mutt.y);
        seconds(sim, 3);
        expect(big.def.id).toBe("cox_muttadile_big");
        const [first, second] = big.def.boss!.exhumes!.at;
        const smash = () => sim.damageEnemy(big, 1e9, 0, big.x, big.y);
        smash();
        expect(big.hp).toBeCloseTo(big.maxHp * first, 0);
        seconds(sim, 0.2);
        expect(big.bossState!.ordeal).toBeDefined();
        expect(smash()).toBe(0);
        // Eggs on the shore, crushed one by one by standing on them
        let crushed = 0;
        for (let i = 0; i < 25 * TICKS_PER_SECOND && big.bossState!.ordeal; i++) {
            const egg = sim.hazards.find((h) => h.attack.name === "Clutch" && h.endTick !== -1);
            if (egg) {
                sim.player.x = egg.x;
                sim.player.y = egg.y;
            }
            sim.player.invulnerable = 1e6;
            sim.step();
            crushed = big.def.boss!.exhumes!.count - (big.bossState!.ordeal?.left ?? 0);
        }
        expect(crushed).toBeGreaterThan(0);
        expect(big.bossState!.ordeal).toBeUndefined();
        // Out again: down to the next share, and no further
        smash();
        expect(big.hp).toBeCloseTo(big.maxHp * second, 0);
    });

    it("has the tree grow back once on Challenge Mode", () => {
        const sim = fight(map, true);
        seconds(sim, 0.5);
        const standing = () =>
            sim.enemies.filter((e) => e.def.id === "cox_meat_tree" && !e.dead).length;
        for (const after of [1, 0]) {
            const tree = boss(sim, "cox_meat_tree");
            sim.damageEnemy(tree, 1e9, 0, tree.x, tree.y);
            expect(standing()).toBe(0);
            seconds(sim, 22);
            expect(standing()).toBe(after);
        }
    });
});

describe("the raid's modes", () => {
    it("makes Challenge Mode's bosses tougher than its crowds", () => {
        const map = { ...fightMap(TEST_TEKTON.id), id: "test_cm_crowd" };
        map.hard = { hp: 1.5, damage: 1.3, crowd: 1.15 };
        MAP_BY_ID.set(map.id, map);
        const spawn = (hard: boolean) => {
            const sim = fight(map, hard);
            const at = { x: sim.player.x + 3, y: sim.player.y };
            const crowd = sim.spawnEnemy(getEnemy("scavenger_beast"), "normal", at)!;
            const tek = sim.spawnEnemy(getEnemy("tekton"), "boss", at, 1000)!;
            return { hp: crowd.maxHp, hit: crowd.damage, boss: tek.maxHp };
        };
        const [normal, hard] = [spawn(false), spawn(true)];
        MAP_BY_ID.delete(map.id);
        expect(hard.hp / normal.hp).toBeCloseTo(1.15, 1);
        expect(hard.boss / normal.boss).toBeCloseTo(1.5, 1);
        expect(hard.hit).toBeLessThanOrEqual(Math.ceil(normal.hit * 1.15));
    });

    it("opens Challenge Mode once Normal's been beaten", () => {
        const save = createSave();
        expect(isHardUnlocked(save, "chambers_of_xeric")).toBe(false);
        save.mapVictories.chambers_of_xeric = 1;
        expect(isHardUnlocked(save, "chambers_of_xeric")).toBe(true);
    });
});

describe("the chest", () => {
    const cox = TROPHIES.filter(
        (t) => t.from.kind === "raid" && t.from.mapId === "chambers_of_xeric",
    );
    const normal = cox.filter((t) => t.from.kind === "raid" && !t.from.hard);
    const hard = cox.filter((t) => t.from.kind === "raid" && t.from.hard);

    // A raid sim with the Chambers' map put on it once it's made, as raid.test.ts does
    function chest(found: Iterable<string>, hardMode: boolean): Sim {
        const sim = fight(TEKTON_MAP);
        Object.assign(sim, { map: getMap("chambers_of_xeric"), hard: hardMode });
        sim.heroes[0].trophiesFound = new Set(found);
        sim.heroes[0].raidPointsEarned = 10000;
        return sim;
    }

    it("never gives a unique found already, and Challenge Mode's only on it", () => {
        // The Olmlet the rarest of Normal's; the dust, the kit and the enhanced relic CM's own
        const weight = (id: string) => {
            const from = cox.find((t) => t.id === id)!.from;
            return from.kind === "raid" ? from.weight : 0;
        };
        for (const t of normal.filter((t) => t.id !== "olmlet")) {
            expect(weight(t.id)).toBeGreaterThan(weight("olmlet"));
        }
        expect(hard.map((t) => t.id).sort()).toEqual(
            ["enhanced_dark_relic", "metamorphic_dust", "twisted_ancestral_colour_kit"].sort(),
        );
        // All but one of each found: that one's the only unique a chest ever gives
        const owned = [...normal.slice(1), ...hard.slice(1)].map((t) => t.id);
        expect(getTrophiesFoundForRuns(owned)).toEqual(owned);
        const sim = chest(owned, true);
        const given = new Set<string>();
        for (let i = 0; i < 300; i++) {
            sim.trophies.clear();
            sim["openRaidChest"]();
            for (const id of sim.trophies) {
                expect(owned).not.toContain(id);
                given.add(id);
            }
        }
        expect([...given].sort()).toEqual([normal[0].id, hard[0].id].sort());
        // Normal's chest never gives Challenge Mode's, even with nothing else left to give
        const plain = chest(
            normal.map((t) => t.id),
            false,
        );
        for (let i = 0; i < 100; i++) {
            plain.trophies.clear();
            plain["openRaidChest"]();
            expect(plain.heroes[0].raidChest!.found).toEqual([]);
        }
    });

    it("lists Challenge Mode's beside Normal's", () => {
        const listed = getRewards(createSave(), "chambers_of_xeric").map((entry) => entry.id);
        expect(listed).toEqual(expect.arrayContaining(cox.map((t) => t.id)));
    });

    it("goes by the raid's own points for a purple", () => {
        const sim = chest([], false);
        sim.heroes[0].raidPointsEarned = 2250;
        sim["openRaidChest"]();
        expect(sim.heroes[0].raidChest!.chance).toBeCloseTo(2250 / 4500);
    });
});

describe("the Dark relic", () => {
    function start(mapId: string, found: string[]): Sim {
        return new Sim({
            grid: makeGrid(field(), 1000, 1000),
            mapId,
            characterId: "warrior",
            metaStats: emptyStats(),
            trophiesFound: new Set(found),
            seed: 3,
            spawnX: 1030.5,
            spawnY: 1030.5,
        });
    }
    const bag = (sim: Sim) => sim.inventory.filter((slot) => slot).map((slot) => slot!.itemId);

    it("is in the bag in a raid, and only a raid, the run at level 1", () => {
        expect(bag(start("chambers_of_xeric", []))).toEqual([]);
        for (const mapId of ["chambers_of_xeric", "theatre_of_blood", "tombs_of_amascut"]) {
            const sim = start(mapId, ["dark_relic"]);
            expect(bag(sim)).toEqual(["dark_relic_item"]);
            expect(sim.xp).toBe(0);
        }
        expect(bag(start("lumbridge", ["dark_relic", "enhanced_dark_relic"]))).toEqual([]);
        expect(bag(start("beneath_cursed_sands", ["dark_relic"]))).toEqual([]);
    });

    it("is one for a party, the best any of them found, in its finder's bag", () => {
        const found = [[], ["dark_relic"], ["dark_relic", "enhanced_dark_relic"], ["dark_relic"]];
        const sim = new Sim({
            grid: makeGrid(field(), 1000, 1000),
            characterId: "",
            metaStats: emptyStats(),
            party: found.map((trophies, i) => ({
                name: `p${i}`,
                characterId: "warrior",
                metaStats: emptyStats(),
                trophiesFound: new Set(trophies),
            })),
            mapId: "chambers_of_xeric",
            seed: 3,
            spawnX: 1030.5,
            spawnY: 1030.5,
        });
        const bags = sim.heroes.map((hero) =>
            hero.inventory.filter((slot) => slot).map((slot) => slot!.itemId),
        );
        expect(bags).toEqual([[], [], ["enhanced_dark_relic_item"], []]);
    });

    it("is the enhanced one in place of it, not both", () => {
        expect(bag(start("chambers_of_xeric", ["dark_relic", "enhanced_dark_relic"]))).toEqual([
            "enhanced_dark_relic_item",
        ]);
    });

    it("goes up its levels when it's used, from level 1 or later, the progress kept", () => {
        const fresh = start("chambers_of_xeric", ["dark_relic"]);
        fresh.state = "playing";
        expect(fresh.useItem(0)).toBe(true);
        expect(fresh.xp).toBe(runXpForLevel(DARK_RELIC_LEVEL));
        expect(fresh.level).toBe(DARK_RELIC_LEVEL);
        expect(bag(fresh)).toEqual([]);

        const later = start("chambers_of_xeric", ["enhanced_dark_relic"]);
        later.state = "playing";
        const partway = 5;
        later.xp = runXpForLevel(20) + partway;
        later.step();
        const level = later.level;
        expect(level).toBe(20);
        // Past the level ups the step brought
        later.state = "playing";
        expect(later.useItem(0)).toBe(true);
        expect(later.xp).toBe(runXpForLevel(20 + ENHANCED_DARK_RELIC_LEVEL - 1) + partway);
        expect(later.level).toBe(20 + ENHANCED_DARK_RELIC_LEVEL - 1);
    });

    it("can't be used while a boss is up", () => {
        const sim = fight(TEKTON_MAP);
        seconds(sim, 1);
        sim.stash("dark_relic_item");
        const index = sim.inventory.findIndex((slot) => slot?.itemId === "dark_relic_item");
        const level = sim.level;
        expect(sim.useItem(index)).toBe(false);
        expect(sim.level).toBe(level);
        expect(sim.inventory[index]?.count).toBe(1);
        boss(sim, TEST_TEKTON.id).dead = true;
        expect(sim.useItem(index)).toBe(true);
        expect(sim.inventory[index]).toBeNull();
    });
});

describe("the Olmlet's forms", () => {
    it("are said in the Collection log with their own numbers", () => {
        for (const pet of PETS.filter((p) => p.raid)) {
            const how = TROPHIES.find((t) => t.id === (pet.look?.trophy ?? pet.id))!.how ?? "";
            expect(how).toContain(`${+(pet.raid!.amount * 100).toFixed(1)}%`);
            if (pet.raid!.every !== undefined) {
                expect(how).toContain(`every ${pet.raid!.every} s`);
            }
        }
    });

    // A sim with Tekton up, the hero with this pet's raid passive (Hero.raidPet), or none
    function withPet(pet: string | undefined): Sim {
        const sim = fight(TEKTON_MAP);
        sim.heroes[0].raidPet = pet === undefined ? undefined : PET_BY_ID.get(pet);
        seconds(sim, 1);
        sim.updateStats();
        return sim;
    }
    function hitTekton(sim: Sim, damage = 1000): number {
        const tekton = boss(sim, TEST_TEKTON.id);
        return sim.damageEnemy(tekton, damage, 0, tekton.x, tekton.y);
    }

    it("has a passive each in a raid, and none off one", () => {
        const start = (mapId: string, pet: string) =>
            new Sim({
                grid: makeGrid(field(), 1000, 1000),
                mapId,
                characterId: "warrior",
                metaStats: emptyStats(),
                pet,
                seed: 3,
                spawnX: 1030.5,
                spawnY: 1030.5,
            }).heroes[0].raidPet?.id;
        for (const pet of [
            "olmlet",
            "puppadile",
            "tektiny",
            "vanguard",
            "vasa_minirio",
            "vespina",
        ]) {
            expect(PET_BY_ID.get(pet)!.raid).toBeDefined();
            expect(start("chambers_of_xeric", pet)).toBe(pet);
            expect(start("tombs_of_amascut", pet)).toBe(pet);
            expect(start("lumbridge", pet)).toBeUndefined();
        }
        expect(start("theatre_of_blood", "butch")).toBeUndefined();
    });

    it("the Olmlet: bosses take more from his hero", () => {
        expect(hitTekton(withPet("olmlet")) / hitTekton(withPet(undefined))).toBeCloseTo(1.05, 2);
    });

    it("Tektiny: bosses' hits do less", () => {
        const hit = (sim: Sim) => {
            sim.player.invulnerable = 0;
            return sim["damagePlayer"](1000, TEST_TEKTON.id, false, undefined, true) as number;
        };
        expect(hit(withPet("tektiny")) / hit(withPet(undefined))).toBeCloseTo(0.92, 2);
    });

    it("Puppadile: hitpoints back every so often", () => {
        const healed = (pet: string | undefined) => {
            const sim = withPet(pet);
            sim.player.hp = 10;
            seconds(sim, 5);
            return sim.player.hp;
        };
        const sim = withPet(undefined);
        expect(healed("puppadile") - healed(undefined)).toBeCloseTo(sim.player.maxHp * 0.01, 5);
    });

    it("Vasa Minirio: a share of what the bosses take back", () => {
        const sim = withPet("vasa_minirio");
        sim.player.hp = 10;
        const took = hitTekton(sim, 100);
        expect(took).toBeGreaterThan(0);
        expect(sim.player.hp - 10).toBeCloseTo(took * 0.005, 5);
    });

    it("Vespina: faster", () => {
        expect(withPet("vespina").stats.moveSpeed - withPet(undefined).stats.moveSpeed).toBeCloseTo(
            0.08,
            5,
        );
    });

    it("Vanguard: more raid points", () => {
        const scored = (pet: string | undefined) => {
            const sim = new Sim({
                grid: makeGrid(field(), 1000, 1000),
                mapId: "chambers_of_xeric",
                characterId: "warrior",
                metaStats: emptyStats(),
                pet,
                seed: 3,
                spawnX: 1030.5,
                spawnY: 1030.5,
            });
            sim["scoreRaidRoom"]();
            return sim.heroes[0].raidPointsEarned;
        };
        const plain = scored(undefined);
        expect(plain).toBeGreaterThan(0);
        expect(scored("vanguard")).toBe(Math.round(plain * 1.15));
    });

    it("are five, all the Metamorphic dust's", () => {
        const looks = PETS.filter((pet) => pet.look);
        expect(looks.map((pet) => pet.id)).toEqual([
            "puppadile",
            "tektiny",
            "vanguard",
            "vasa_minirio",
            "vespina",
        ]);
        for (const pet of looks) {
            expect(pet.power).toBeUndefined();
            expect(isPetFound(["olmlet"], pet.id)).toBe(false);
            expect(isPetFound(["metamorphic_dust"], pet.id)).toBe(true);
            expect(getPetTrophy(pet).name).toBe(pet.look!.name);
        }
    });
});

describe("the boss bars of a raid room", () => {
    // A raid of one room of these bosses: the first at (30, 45), the rest along row 50
    function raidOf(id: string, bosses: string[]): MapDef {
        const map: MapDef = {
            ...getMap("lumbridge"),
            id,
            events: [],
            raid: {
                rooms: [
                    {
                        name: "The room",
                        par: 60,
                        start: at(30, 30),
                        arrive: at(30, 30),
                        bossAt: at(30, 45),
                        chamber: { minX: 1000, minY: 1000, maxX: 1060, maxY: 1060 },
                        at: 0,
                        waves: [],
                        events: [],
                        boss: bosses[0],
                        bossHp: 6000,
                        others: bosses
                            .slice(1)
                            .map((boss, i) => ({ boss, at: at(20 + i * 10, 50) })),
                    },
                ],
                minWaveSeconds: 0,
            },
        };
        MAP_BY_ID.set(map.id, map);
        return map;
    }
    const SHAMANS = raidOf("test_bars_shamans", ["cox_lizardman_shaman", "cox_lizardman_shaman_2"]);
    const MUTTADILES = raidOf("test_bars_muttadiles", ["cox_muttadile", "cox_muttadile_submerged"]);
    const OLM = raidOf("test_bars_olm", [TEST_OLM.id]);
    afterAll(() => {
        for (const map of [SHAMANS, MUTTADILES, OLM]) {
            MAP_BY_ID.delete(map.id);
        }
    });
    const bossUp = (sim: Sim) => {
        for (let i = 0; i < 10 * TICKS_PER_SECOND && !sim.shownBoss; i++) {
            seconds(sim, 1 / TICKS_PER_SECOND);
        }
        expect(sim.shownBoss).toBeDefined();
    };

    it("has a bar for each of the room's bosses, one that's down kept empty (playtest)", () => {
        const sim = fight(SHAMANS);
        bossUp(sim);
        const [first, second] = sim.enemies.filter((e) => e.boss && !e.dead);
        // Out of reach a moment (a faded mystic): not waiting on the others
        first.shieldEnd = sim.tick + 50;
        const seen: BossGroupSeen = { key: "", bars: [] };
        let group = getRaidBossGroup(sim, seen)!;
        expect(group.title).toBe("The room");
        expect(group.bars.map((bar) => [bar.shielded, bar.down])).toEqual([
            [true, false],
            [false, false],
        ]);
        expect(group.waiting).toBeUndefined();
        first.dead = true;
        expect(getRaidBossGroup(sim, seen)!.bars).toMatchObject([
            { fraction: 0, down: true },
            { down: false },
        ]);
        // Another room's boss: no bar
        first.dead = false;
        second.x = 900;
        expect(getRaidBossGroup(sim, { key: "", bars: [] })).toBeUndefined();
    });

    it("says the Muttadiles' phase and what they want: the small one, then her tree (playtest)", () => {
        const sim = fight(MUTTADILES);
        bossUp(sim);
        seconds(sim, 1);
        const seen: BossGroupSeen = { key: "", bars: [] };
        let group = getRaidBossGroup(sim, seen)!;
        expect(group.phase).toEqual({ phase: 1, phases: 2 });
        expect(group.waiting).toBe("Muttadile");
        const small = boss(sim, "cox_muttadile");
        expect(sim.bossHint).toEqual({ kind: "mutt_small", uids: [small.uid], spots: [] });
        const tree = boss(sim, "cox_meat_tree");
        small.bossState!.retreat = { nextAttack: 0, spot: 0, to: tree.uid };
        expect(sim.bossHint).toMatchObject({ kind: "mutt_tree", uids: [tree.uid] });
        // The small one down, the big one up out of the pool
        small.dead = true;
        boss(sim, "cox_muttadile_submerged").def = getEnemy("cox_muttadile_big");
        group = getRaidBossGroup(sim, seen)!;
        expect(group.phase).toEqual({ phase: 2, phases: 2 });
        expect(group.bars.map((bar) => bar.down)).toEqual([true, false]);
    });

    it("counts the Great Olm's phases, and says to hit his claws, the right while the left's clenched (playtest)", () => {
        const sim = fight(OLM);
        bossUp(sim);
        seconds(sim, 1);
        const seen: BossGroupSeen = { key: "", bars: [] };
        let group = getRaidBossGroup(sim, seen)!;
        expect(group.phase).toEqual({ phase: 1, phases: 4 });
        expect(group.waiting).toBe("Great Olm");
        const [left, right] = sim.olm!.hands;
        expect(sim.bossHint).toMatchObject({ kind: "olm_claws", uids: [left.uid, right.uid] });
        left.shieldEnd = sim.tick + 100;
        expect(sim.bossHint).toMatchObject({ kind: "olm_clench", uids: [right.uid] });
        for (let phase = 1; phase < 4; phase++) {
            for (const hand of sim.olm!.hands) {
                hand.shieldEnd = 0;
                sim.damageEnemy(hand, 1e7, 0, hand.x, hand.y);
            }
            seconds(sim, 1);
            expect(sim.bossHint?.kind).toBe("olm_sink");
            seconds(sim, 8);
            group = getRaidBossGroup(sim, seen)!;
            expect(group.phase).toEqual({ phase: phase + 1, phases: 4 });
        }
        // The head alone
        expect(group.bars).toMatchObject([{ name: "Great Olm", shielded: false }]);
    });
});

describe("the raid puzzles' hints (playtest)", () => {
    it("takes fire spells twice over on the Ice demon (playtest)", () => {
        const map: MapDef = { ...fightMap("ice_demon"), id: "test_ice_demon_fire" };
        MAP_BY_ID.delete("test_ice_demon");
        MAP_BY_ID.set(map.id, map);
        try {
            fireTwice(map);
        } finally {
            MAP_BY_ID.delete(map.id);
        }
    });

    function fireTwice(map: MapDef): void {
        const sim = fight(map);
        seconds(sim, 1);
        const demon = boss(sim, "ice_demon");
        const hit = (weapon: string) => {
            (sim as unknown as { damageSource: string }).damageSource = `weapon:${weapon}`;
            return sim.damageEnemy(demon, 100, 0, demon.x, demon.y);
        };
        const fire = hit("fire_spells");
        const weak = demon.def;
        demon.def = { ...weak, weakTo: undefined };
        // Armour takes its share off after, so a little under twice
        expect(fire).toBeGreaterThan(hit("fire_spells") * 1.6);
        demon.def = weak;
    }
});

describe("a raid room cleared", () => {
    // A rat's room, then a hall, then another: RaidDef.clearLevels on the rooms with a boss
    const room = (boss: string | undefined): RaidRoomDef => ({
        name: boss ?? "hall",
        par: 60,
        start: at(30, 30),
        arrive: at(30, 30),
        bossAt: at(30, 40),
        chamber: { minX: 1000, minY: 1000, maxX: 1060, maxY: 1060 },
        at: 0,
        waves: [],
        events: [],
        boss,
        bossHp: 10,
    });
    const MAP: MapDef = {
        ...getMap("lumbridge"),
        id: "test_clear_levels",
        events: [],
        raid: {
            rooms: [room("giant_rat"), room(undefined), room("giant_rat")],
            minWaveSeconds: 0,
            clearLevels: 3,
        },
    };
    MAP_BY_ID.set(MAP.id, MAP);
    afterAll(() => {
        MAP_BY_ID.delete(MAP.id);
    });

    it("runs Challenge Mode's later halls on a quicker clock, all their waves and events in", () => {
        const HALLS: MapDef = {
            ...MAP,
            id: "test_hard_halls",
            raid: {
                rooms: [
                    { ...room(undefined), at: 240 },
                    { ...room(undefined), at: 480 },
                ],
                minWaveSeconds: 0,
                hardWaves: 0.625,
            },
        };
        MAP_BY_ID.set(HALLS.id, HALLS);
        for (const hard of [false, true]) {
            const sim = fight(HALLS, hard);
            seconds(sim, 0.1);
            // The first hall as it is
            expect(sim.timeLeftForBoss).toBeCloseTo(240, 0);
            sim["beginRaidRoom"](1);
            expect(sim.timeLeftForBoss).toBeCloseTo(hard ? 150 : 240, 0);
            // Its clock at the hall's end, where its last event's due, either way
            seconds(sim, hard ? 149.9 : 239.9);
            expect(sim["directorSeconds"]).toBeCloseTo(240, 0);
        }
        MAP_BY_ID.delete(HALLS.id);
    });

    it("levels the party up, past its halls (playtest: too few levels by the seventh room)", () => {
        for (const party of [1, 2]) {
            levelsUp(party);
        }
    });

    // Three levels for the room's clear, once for the party, whose levels are shared (review: a
    // party of four went up twelve)
    function levelsUp(party: number): void {
        const sim =
            party === 1
                ? fight(MAP)
                : new Sim({
                      grid: makeGrid(field(), 1000, 1000),
                      mapId: MAP.id,
                      characterId: "",
                      metaStats: emptyStats(),
                      seed: 3,
                      spawnX: 1030.5,
                      spawnY: 1030.5,
                      party: Array.from({ length: party }, (_, i) => ({
                          name: `p${i}`,
                          characterId: "warrior",
                          metaStats: emptyStats(),
                      })),
                  });
        for (let i = 0; i < 10 * TICKS_PER_SECOND && !sim.shownBoss; i++) {
            seconds(sim, 1 / TICKS_PER_SECOND);
        }
        const before = sim.level;
        const rat = sim.shownBoss!;
        sim.damageEnemy(rat, 1e6, 0, rat.x, rat.y);
        const notices: string[] = [];
        for (let i = 0; i < 2 * TICKS_PER_SECOND && sim.raidRoom === 0; i++) {
            seconds(sim, 1 / TICKS_PER_SECOND);
            for (const e of sim.takeEvents()) {
                if (e.type === "notice") {
                    notices.push(e.message);
                }
            }
        }
        // The rat's own experience is a sliver of a level: three, not six
        const xpFor = (level: number) =>
            (sim as unknown as { xpForLevel(l: number): number }).xpForLevel(level);
        expect(sim.xp).toBeGreaterThanOrEqual(xpFor(before + 3));
        expect(sim.xp).toBeLessThan(xpFor(before + 4));
        expect(notices.some((n) => n.endsWith("+3 levels."))).toBe(true);
    }
});
