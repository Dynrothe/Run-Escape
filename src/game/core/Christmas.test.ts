import { getEnemy } from "../content/enemies";
import { getMap } from "../content/maps";
import { PET_BY_ID } from "../content/pets";
import { POWER_UPS, getPowerUp } from "../content/powerups";
import { PRESENT_ID, PRESENT_OUTCOMES } from "../content/presents";
import { QUESTS } from "../content/quests";
import { TROPHIES, getTrophiesFoundForRuns } from "../content/trophies";
import { emptyStats } from "../content/types";
import { COSMETIC_BY_ID, getPieceTrophy } from "../content/wardrobe";
import { CHRISTMAS_EVENTS } from "../content/waves";
import { Sim, TICKS_PER_SECOND } from "./Sim";
import { Enemy } from "./entities";
import { buyCosmetic, canWearCosmetic, createSave, migrateSave, recordRun } from "./save";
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

function createSim(mapId = "christmas", seed = 1): Sim {
    return new Sim({
        grid: makeGrid(openField(), 1000, 1000),
        mapId,
        characterId: "warrior",
        metaStats: emptyStats(),
        seed,
        spawnX: 1036.5,
        spawnY: 1036.5,
    });
}

// Private methods, as the map's clock would call them
type Hooks = {
    openPresent(): string;
    rollPresent(x: number, y: number): void;
    killEnemy(enemy: Enemy): void;
};
const hooks = (sim: Sim) => sim as unknown as Hooks;

describe("Christmas Eve's days", () => {
    test("each comes on its minute with its line of the carol, the last the final boss", () => {
        const days = CHRISTMAS_EVENTS.filter((event) => event.message);
        expect(days.map((event) => event.at)).toEqual(
            Array.from({ length: 12 }, (_, i) => (i + 1) * 60),
        );
        expect(days.every((event) => event.message!.startsWith("On the "))).toBe(true);
        expect(days[days.length - 1].kind).toBe("finalBoss");
        expect(getMap("christmas").events).toBe(CHRISTMAS_EVENTS);
    });

    test("a day's line is on screen as it comes, for longer than a notice", () => {
        const sim = createSim();
        sim.takeEvents();
        for (let i = 0; i < 61 * TICKS_PER_SECOND; i++) {
            sim.player.hp = sim.player.maxHp;
            sim.enemies = [];
            sim.step(0, 0);
        }
        const notice = sim
            .takeEvents()
            .find((e) => e.type === "notice" && e.message.includes("first day of Christmas"));
        expect(notice).toMatchObject({ type: "notice", seconds: expect.any(Number) });
    });
});

describe("presents", () => {
    test("presents only drop on their map, and never with the other power-ups", () => {
        expect(getPowerUp(PRESENT_ID).weight).toBe(0);
        expect(POWER_UPS.some((p) => p.id === PRESENT_ID)).toBe(true);
        const dropped = (mapId: string) => {
            const sim = createSim(mapId);
            for (let i = 0; i < 3000; i++) {
                sim.tick += TICKS_PER_SECOND * 30;
                hooks(sim).rollPresent(1040, 1040);
            }
            return sim.pickups.filter((p) => p.powerUp === PRESENT_ID).length;
        };
        expect(dropped("christmas")).toBeGreaterThan(0);
        expect(dropped("lumbridge")).toBe(0);
        expect(dropped("halloween")).toBe(0);
    });

    test("there's a gap between presents", () => {
        const sim = createSim();
        for (let i = 0; i < 5000; i++) {
            hooks(sim).rollPresent(1040, 1040);
        }
        expect(sim.pickups.filter((p) => p.powerUp === PRESENT_ID)).toHaveLength(1);
    });

    test("every outcome does what it says", () => {
        for (const outcome of PRESENT_OUTCOMES) {
            const sim = createSim();
            // No trophy in the way
            for (const trophy of TROPHIES.filter((t) => t.from.kind === "present")) {
                sim.trophies.add(trophy.id);
            }
            sim.player.hp = 5;
            // Only this outcome can come up
            const weights = PRESENT_OUTCOMES.map((o) => o.weight);
            PRESENT_OUTCOMES.forEach((o) => (o.weight = o === outcome ? 1 : 0));
            const coins = sim.coins;
            const speed = sim.stats.moveSpeed;
            const message = hooks(sim).openPresent();
            PRESENT_OUTCOMES.forEach((o, i) => (o.weight = weights[i]));

            expect(message.startsWith(outcome.naughty ? "Naughty!" : "Nice!")).toBe(true);
            switch (outcome.does.kind) {
                case "heal":
                    expect(sim.player.hp).toBeGreaterThan(5);
                    break;
                case "coins":
                    expect(sim.coins).toBeGreaterThan(coins);
                    break;
                case "buff":
                    expect(sim.stats.moveSpeed).toBeGreaterThan(speed);
                    expect(sim.buffs[0].look?.objId).toBe(outcome.does.look?.objId);
                    break;
                case "powerUp": {
                    const id = outcome.does.powerUpId;
                    expect(sim.powerUps.some((p) => p.id === id)).toBe(true);
                    break;
                }
                case "enemies": {
                    const id = outcome.does.enemyId;
                    expect(sim.enemies.filter((e) => e.def.id === id).length).toBeGreaterThan(0);
                    expect(sim.enemies.every((e) => e.bonesOnly)).toBe(true);
                    break;
                }
                case "effect":
                    expect(sim.stats.moveSpeed).toBeLessThan(speed);
                    break;
            }
        }
    });

    test("a present can hold a trophy, one not found this run", () => {
        const sim = createSim();
        sim.rng.chance = () => true;
        const present = TROPHIES.filter((t) => t.from.kind === "present");
        for (const trophy of present) {
            expect(hooks(sim).openPresent()).toContain(trophy.name);
        }
        expect([...sim.trophies].sort()).toEqual(present.map((t) => t.id).sort());
        expect(hooks(sim).openPresent()).toMatch(/^(Nice|Naughty)! /);
    });

    test("walking over one opens it and it's gone", () => {
        const sim = createSim();
        sim.dropPickup("powerUp", sim.player.x, sim.player.y, 1, { powerUp: PRESENT_ID });
        sim.takeEvents();
        for (let i = 0; i < TICKS_PER_SECOND; i++) {
            sim.step(0, 0);
        }
        expect(sim.pickups.some((p) => p.powerUp === PRESENT_ID)).toBe(false);
        expect(sim.takeEvents().some((e) => e.type === "powerUp")).toBe(true);
    });
});

describe("Christmas Eve's rewards", () => {
    test("killing Anti-Santa finishes his quest", () => {
        const sim = createSim();
        const boss = sim.spawnEnemy(getEnemy("anti_santa"), "finalBoss", { x: 1040, y: 1040 })!;
        hooks(sim).killEnemy(boss);
        const quests = recordRun(createSave(), sim.getResult());
        expect(quests.map((q) => q.id)).toContain("saving_christmas");
    });

    test("the map's quests are all on it", () => {
        const ids = QUESTS.filter((q) => q.mapId === "christmas").map((q) => q.id);
        expect(ids).toEqual([
            "cold_war",
            "christmas_jack_frost",
            "christmas_toy_soldiers",
            "saving_christmas",
        ]);
    });

    test("its trophies are all from the map, and only the Nutcracker's outfit is worn", () => {
        const christmas = TROPHIES.filter(
            (t) => t.from.kind === "present" || ("mapId" in t.from && t.from.mapId === "christmas"),
        );
        expect(christmas.map((t) => t.id).sort()).toEqual(
            [
                "antisantas_coal_box",
                "candy_cane",
                "christmas_cracker",
                "christmas_dinner",
                "giant_present",
                "gingerbread_shield",
                "golden_snowball",
                "snow_globe",
                ...NUTCRACKER_OUTFIT,
                "pet_penguin",
            ].sort(),
        );
        const worn = christmas.filter((t) => COSMETIC_BY_ID.has(t.objId));
        expect(worn.map((t) => t.id)).toEqual(NUTCRACKER_OUTFIT);
        // Found, never bought
        for (const trophy of worn) {
            expect(getPieceTrophy(trophy.objId)).toBe(trophy);
        }
    });

    test("Cold War brings the penguin pet", () => {
        expect(PET_BY_ID.get("pet_penguin")?.npcId).toBe(830);
        const save = createSave();
        const quest = QUESTS.find((q) => q.id === "cold_war")!;
        save.questsDone = [quest.id];
        const loaded = migrateSave(save);
        expect(loaded.trophies).toContain("pet_penguin");
    });
});

const NUTCRACKER_OUTFIT = [
    "festive_nutcracker_hat",
    "festive_nutcracker_top",
    "festive_nutcracker_trousers",
    "festive_nutcracker_boots",
];

describe("the Nutcracker's outfit", () => {
    // A win having beaten the Nutcracker, for a player or a party, each having found what's
    // in found (by player)
    function win(found: string[][]): Sim {
        const sim = new Sim({
            grid: makeGrid(openField(), 1000, 1000),
            mapId: "christmas",
            characterId: "warrior",
            metaStats: emptyStats(),
            seed: 1,
            spawnX: 1036.5,
            spawnY: 1036.5,
            trophiesFound: new Set(found[0]),
            ...(found.length > 1 && {
                party: found.map((owned, i) => ({
                    name: `Player ${i + 1}`,
                    characterId: "warrior",
                    metaStats: emptyStats(),
                    trophiesFound: new Set(owned),
                })),
            }),
        });
        const boss = sim.spawnEnemy(getEnemy("the_nutcracker"), "boss", { x: 1040, y: 1040 })!;
        hooks(sim).killEnemy(boss);
        const santa = sim.spawnEnemy(getEnemy("anti_santa"), "finalBoss", { x: 1040, y: 1040 })!;
        hooks(sim).killEnemy(santa);
        return sim;
    }
    const pieces = (sim: Sim, hero = 0) =>
        [...sim.heroes[hero].trophies].filter((id) => NUTCRACKER_OUTFIT.includes(id));

    test("a win gives the first piece missing, one at a time, till it's whole", () => {
        expect(pieces(win([[]]))).toEqual(["festive_nutcracker_hat"]);
        expect(pieces(win([["festive_nutcracker_hat", "festive_nutcracker_trousers"]]))).toEqual([
            "festive_nutcracker_top",
        ]);
        expect(pieces(win([NUTCRACKER_OUTFIT]))).toEqual([]);
    });

    test("each player gets the piece they're missing", () => {
        const sim = win([[], ["festive_nutcracker_hat"]]);
        expect(pieces(sim, 0)).toEqual(["festive_nutcracker_hat"]);
        expect(pieces(sim, 1)).toEqual(["festive_nutcracker_top"]);
    });

    test("a run is told of the pieces a save has", () => {
        expect(getTrophiesFoundForRuns(["festive_nutcracker_top", "snow_globe"])).toEqual([
            "festive_nutcracker_top",
        ]);
    });

    test("isn't sold, and a piece bought while it was is found as the save loads", () => {
        const save = createSave();
        save.coins = 1_000_000;
        expect(buyCosmetic(save, 27576)).toBe(false);
        const loaded = migrateSave({ ...createSave(), cosmetics: [27576, 27578, 1050] });
        expect(loaded.trophies).toEqual(
            expect.arrayContaining(["festive_nutcracker_hat", "festive_nutcracker_boots"]),
        );
        expect(loaded.cosmetics).toEqual([1050]);
        expect(canWearCosmetic(loaded, 27576)).toBe(true);
        expect(canWearCosmetic(loaded, 27572)).toBe(false);
    });
});
