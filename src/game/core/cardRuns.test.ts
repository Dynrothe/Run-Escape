import { describe, expect, it } from "vitest";

import { ALL_CARDS, tierCardId, weaponTiers } from "../content/cards";
import { getCharacter } from "../content/characters";
import { getEvolutionsWith } from "../content/evolutions";
import { PET_BY_ID } from "../content/pets";
import { RARITY_ORDER, Rarity } from "../content/rarity";
import { emptyStats } from "../content/types";
import { getWeapon } from "../content/weapons";
import { Rng } from "./Rng";
import { HeroOptions, Sim } from "./Sim";
import {
    CardCaps,
    UpgradeChoice,
    canEvolve,
    cardLevelCap,
    getEvolutionHint,
    hiltChoices,
    rollChoices,
} from "./Upgrades";
import {
    CARD_RUN_PASSIVES,
    CARD_RUN_WEAPONS,
    decodeCardCaps,
    encodeCardCaps,
    getCardCaps,
    getCardLock,
    getCardRunShortfall,
    getRunPet,
    getStarterCards,
    hasPetCard,
    isCardLocked,
    isCardRunBlocked,
    playsCardsOnly,
} from "./cardRuns";
import { WeaponState } from "./entities";
import { createSave, exportSave, importSave, migrateSave } from "./save";
import { makeGrid } from "./world/testGrid";

const at = (rarity: Rarity) => RARITY_ORDER.indexOf(rarity);

// The id of a level up choice's weapon or passive, as its card's
function cardOf(choice: UpgradeChoice): string | undefined {
    if (choice.kind === "newWeapon" || choice.kind === "weaponLevel") {
        return `weapon:${choice.weaponId}`;
    }
    if (choice.kind === "newPassive" || choice.kind === "passiveLevel") {
        return `passive:${choice.passiveId}`;
    }
    return undefined;
}

function weapon(id: string, level = 1): WeaponState {
    return { def: getWeapon(id), level, cooldown: 0, bonus: 0, uses: 0 };
}

// Many level ups' offers, from one seed
function offers(cards: CardCaps | undefined, seed = 3, rolls = 300): UpgradeChoice[] {
    const rng = new Rng(seed);
    const all: UpgradeChoice[] = [];
    for (let i = 0; i < rolls; i++) {
        all.push(
            ...rollChoices(
                rng,
                [weapon("scimitar")],
                [],
                2,
                "melee",
                undefined,
                false,
                6,
                6,
                undefined,
                cards,
            ),
        );
    }
    return all;
}

const CAPS: CardCaps = new Map<string, Rarity>([
    ["weapon:scimitar", "uncommon"],
    ["weapon:two_handed_sword", "common"],
    ["weapon:throwing_knives", "rare"],
    ["passive:rapid_heal", "common"],
    ["passive:graceful", "veryRare"],
    ["passive:amulet_of_glory", "uncommon"],
]);

describe("Card collection only offers", () => {
    it("offers only what has a card", () => {
        const offered = offers(CAPS)
            .map(cardOf)
            .filter((id) => id !== undefined);
        expect(offered.length).toBeGreaterThan(0);
        expect(new Set(offered).size).toBeGreaterThan(2);
        for (const id of offered) {
            expect(CAPS.has(id!), id).toBe(true);
        }
        // Without cards, far more turns up
        const usual = new Set(offers(undefined).map(cardOf));
        expect(usual.size).toBeGreaterThan(new Set(offered).size);
    });

    it("offers nothing rarer than the rarest version owned", () => {
        const seen = new Set<Rarity>();
        for (const choice of offers(CAPS)) {
            const id = cardOf(choice);
            if (id && "quality" in choice && choice.quality) {
                expect(at(choice.quality), `${id} ${choice.quality}`).toBeLessThanOrEqual(
                    at(CAPS.get(id)!),
                );
                seen.add(choice.quality);
            }
        }
        // The Very rare Graceful card lets its offers roll up to Very rare
        expect(seen.has("veryRare")).toBe(true);
    });

    it("gives a player with only a card's Common version Common offers of it", () => {
        const commonOnly: CardCaps = new Map([...CAPS].map(([id]) => [id, "common" as Rarity]));
        for (const choice of offers(commonOnly)) {
            if ("quality" in choice && choice.quality && cardOf(choice)) {
                // A new weapon's at least its own rarity, which its commonest card is
                const floor =
                    choice.kind === "newWeapon" ? getWeapon(choice.weaponId).rarity : "common";
                expect(choice.quality).toBe(floor);
            }
        }
    });

    it("rolls the same offers from the same seed and cards", () => {
        expect(offers(CAPS, 9)).toEqual(offers(CAPS, 9));
    });

    it("evolves only with the weapon's cards (its top metal's too), the passive's and what it becomes", () => {
        // The throwing axes at their last level (dragon) with the Tome of fire: the Chain-hit axes
        const axes = getWeapon("throwing_axes");
        expect(axes.evolutions).toEqual([
            { into: "chain_hit_axes", requiresPassive: "tome_of_fire" },
        ]);
        const maxed = weapon("throwing_axes", axes.levels.length);
        const owned = new Set(["tome_of_fire"]);
        // (the top metal's card too: the last level, where it evolves, takes it)
        const all = new Map<string, Rarity>([
            ["weapon:throwing_axes", "common"],
            ["weapon:throwing_axes.7", "veryRare"],
            ["passive:tome_of_fire", "common"],
            ["weapon:chain_hit_axes", "veryRare"],
        ]);
        expect(canEvolve(maxed, owned, undefined, all)).toBe(true);
        for (const id of all.keys()) {
            const without = new Map(all);
            without.delete(id);
            expect(canEvolve(maxed, owned, undefined, without), id).toBe(false);
        }
    });

    it("lets a weapon climb its metals only as far as the rarest metal's card owned", () => {
        // The throwing axes' metals are cards of their own: Bronze is level 1, Iron 2, Steel 3...
        const axes = getWeapon("throwing_axes");
        const offeredLevels = (caps: CardCaps) => {
            const levels = new Set<number>();
            for (let level = 1; level < axes.levels.length; level++) {
                for (let seed = 1; seed < 6; seed++) {
                    for (const choice of rollChoices(
                        new Rng(seed * 100 + level),
                        [weapon("throwing_axes", level)],
                        [],
                        0,
                        "ranged",
                        undefined,
                        false,
                        1,
                        0,
                        undefined,
                        caps,
                    )) {
                        if (choice.kind === "weaponLevel") {
                            levels.add(choice.level);
                        }
                    }
                }
            }
            return [...levels].sort((a, b) => a - b);
        };
        // Bronze's card alone: never past Bronze (the bug: an Adamant thrownaxe offered)
        expect(offeredLevels(new Map([["weapon:throwing_axes", "common"]]))).toEqual([]);
        // Up to Steel (with Bronze and Iron, which come with it)
        const steel = new Map<string, Rarity>([
            ["weapon:throwing_axes", "common"],
            ["weapon:throwing_axes.2", "common"],
            ["weapon:throwing_axes.3", "uncommon"],
        ]);
        expect(cardLevelCap(steel, axes)).toBe(3);
        expect(offeredLevels(steel)).toEqual([2, 3]);
        // The top metal's: every level
        const all = new Map(
            weaponTiers(axes).map((_, i) => [tierCardId(axes.id, i), "veryRare" as Rarity]),
        );
        expect(cardLevelCap(all, axes)).toBe(Infinity);
        expect(offeredLevels(all)).toEqual(
            Array.from({ length: axes.levels.length - 1 }, (_, i) => i + 2),
        );
        // Outside a Card collection only run, and a weapon without metals: no cap
        expect(cardLevelCap(undefined, axes)).toBe(Infinity);
        expect(cardLevelCap(steel, getWeapon("dark_bow"))).toBe(Infinity);
    });

    it("hints, picks and evolves only into weapons with a card", () => {
        // With one hilt's card only, the usual picks: a blade can't be held without a hilt
        expect(
            hiltChoices(
                weapon("godsword", 2),
                undefined,
                new Map<string, Rarity>([["weapon:bandos_godsword", "rare"]]),
            ),
        ).toEqual(hiltChoices(weapon("godsword", 2)));
        const godsword = { ...weapon("godsword", 2) };
        const all = hiltChoices(godsword);
        expect(all.length).toBeGreaterThan(2);
        const withCards = hiltChoices(
            godsword,
            undefined,
            new Map<string, Rarity>([
                ["weapon:godsword", "rare"],
                ["weapon:bandos_godsword", "rare"],
                ["weapon:zamorak_godsword", "rare"],
            ]),
        );
        expect(withCards.map((c) => (c.kind === "hilt" ? c.into : ""))).toEqual([
            "bandos_godsword",
            "zamorak_godsword",
        ]);
        // A maxed weapon with its passive evolves only with its evolution's card
        const bow = weapon("twisted_bow", getWeapon("twisted_bow").levels.length);
        const owned = new Set([getWeapon("twisted_bow").evolutions![0].requiresPassive]);
        const into = `weapon:${getWeapon("twisted_bow").evolutions![0].into}`;
        expect(canEvolve(bow, owned)).toBe(true);
        expect(
            canEvolve(bow, owned, undefined, new Map([["weapon:twisted_bow", "veryRare"]])),
        ).toBe(false);
        expect(
            canEvolve(
                bow,
                owned,
                undefined,
                new Map<string, Rarity>([
                    ["weapon:twisted_bow", "veryRare"],
                    [`passive:${getWeapon("twisted_bow").evolutions![0].requiresPassive}`, "rare"],
                    [into, "veryRare"],
                ]),
            ),
        ).toBe(true);
        const choice: UpgradeChoice = {
            kind: "weaponLevel",
            weaponId: "twisted_bow",
            level: 2,
            quality: "common",
        };
        expect(getEvolutionHint(choice, [bow], [], "ranged")).toBeDefined();
        expect(
            getEvolutionHint(
                choice,
                [bow],
                [],
                "ranged",
                undefined,
                new Map([["weapon:twisted_bow", "veryRare"]]),
            ),
        ).toBeUndefined();
    });

    it("hints a passive's evolutions only from a weapon with its cards, its top metal's too", () => {
        // Piety evolves the scimitar into the Abyssal whip: without the scimitar's card it's never
        // offered, so Piety's card mustn't promise it
        const piety: UpgradeChoice = { kind: "newPassive", passiveId: "piety", quality: "common" };
        const caps = new Map<string, Rarity>([
            ["passive:piety", "common"],
            ["weapon:abyssal_whip", "veryRare"],
        ]);
        expect(getEvolutionHint(piety, [], [], "melee", undefined, caps)).toBeUndefined();
        // Nor with only its Bronze: its Dragon's card, which takes it to the last level, too
        caps.set("weapon:scimitar", "common");
        expect(getEvolutionHint(piety, [], [], "melee", undefined, caps)).toBeUndefined();
        caps.set("weapon:scimitar.8", "veryRare");
        expect(getEvolutionHint(piety, [], [], "melee", undefined, caps)?.text).toContain(
            getEvolutionsWith("piety").find((e) => e.into.id === "abyssal_whip")!.name,
        );
    });

    it("shares a family's offer chance only among its members with a card", () => {
        // The godswords share one weapon's chance: with only one's card, that one has all of it
        const godswords = [
            "armadyl_godsword",
            "bandos_godsword",
            "saradomin_godsword",
            "zamorak_godsword",
            "godsword",
        ];
        const offered = (ids: string[]) =>
            offers(
                new Map<string, Rarity>([
                    ...CAPS,
                    ...ids.map((id): [string, Rarity] => [`weapon:${id}`, "rare"]),
                ]),
                5,
                2000,
            ).filter((c) => c.kind === "newWeapon" && godswords.includes(c.weaponId)).length;
        const alone = offered(["armadyl_godsword"]);
        const family = offered(godswords);
        expect(family).toBeGreaterThan(100);
        expect(alone / family).toBeGreaterThan(0.75);
        expect(alone / family).toBeLessThan(1.25);
    });
});

describe("whether a collection can play one", () => {
    it("says how many more cards a level up needs", () => {
        expect(getCardRunShortfall(createSave(), "warrior")).toEqual({
            weapons: CARD_RUN_WEAPONS,
            passives: CARD_RUN_PASSIVES,
        });
    });

    it("locks an adventurer whose starter cards aren't owned, saying which", () => {
        const warrior = getCharacter("warrior");
        const start = `weapon:${warrior.startingWeapon}`;
        expect(getStarterCards("warrior").map((card) => card.id)).toEqual([start]);
        expect(getCardLock(createSave(), "warrior")?.map((card) => card.id)).toEqual([start]);
        // Any version will do
        const save = { ...createSave(), cards: { [`${start}@veryRare`]: 1 } };
        expect(getCardLock(save, "warrior")).toBeUndefined();
        // Another adventurer still needs theirs
        expect(getCardLock(save, "ranger")?.map((card) => card.id)).toEqual([
            `weapon:${getCharacter("ranger").startingWeapon}`,
        ]);
        // Locked only with the mode on and a collection that can fill a level up
        const full = {
            ...createSave(),
            cardsOnly: true,
            cards: {
                "weapon:two_handed_sword": 1,
                "weapon:throwing_knives": 1,
                "weapon:shortbow": 1,
                "weapon:dark_bow": 1,
                "passive:rapid_heal": 1,
                "passive:graceful": 1,
                "passive:amulet_of_glory": 1,
            },
        };
        expect(isCardLocked(full, "warrior")).toBe(true);
        // A run from the Cards only tab can't start without the starter card, or short of a level
        // up's cards, and the usual tab's never blocked
        expect(isCardRunBlocked(full, "warrior")).toBe(true);
        expect(isCardRunBlocked({ ...full, cards: { [start]: 1, ...full.cards } }, "warrior")).toBe(
            false,
        );
        expect(isCardRunBlocked({ ...full, cards: { [start]: 1 } }, "warrior")).toBe(true);
        expect(isCardRunBlocked({ ...full, cardsOnly: undefined, cards: {} }, "warrior")).toBe(
            false,
        );
        expect(isCardRunBlocked({ ...full, cards: {} }, "warrior", { blessings: {} })).toBe(false);
        expect(isCardLocked({ ...full, cardsOnly: undefined }, "warrior")).toBe(false);
        expect(isCardLocked({ ...full, cards: { [start]: 1, ...full.cards } }, "warrior")).toBe(
            false,
        );
        // An empty collection's locked too: it hasn't the starter card either
        expect(isCardLocked({ ...full, cards: {} }, "warrior")).toBe(true);
        // Not on a map whose level ups are blessings, which Cards only doesn't touch
        expect(isCardLocked(full, "warrior", { blessings: {} })).toBe(false);
        // Whether the run will be one: only with the starter card too, and not there
        expect(playsCardsOnly(full, "warrior")).toBe(false);
        const owned = { ...full, cards: { [start]: 1, ...full.cards } };
        expect(playsCardsOnly(owned, "warrior")).toBe(true);
        expect(playsCardsOnly(owned, "warrior", { blessings: {} })).toBe(false);
        expect(playsCardsOnly({ ...owned, cardsOnly: undefined }, "warrior")).toBe(false);
    });

    it("counts cards, not versions, and only what the adventurer could be offered", () => {
        const warrior = getCharacter("warrior");
        const save = {
            ...createSave(),
            cards: {
                [`weapon:${warrior.startingWeapon}`]: 1,
                "weapon:two_handed_sword": 1,
                "weapon:two_handed_sword@veryRare": 3,
                "weapon:throwing_knives": 1,
                // A ranger's bow: no use to a warrior
                "weapon:twisted_bow": 1,
                "passive:rapid_heal": 1,
                "passive:graceful": 1,
                "passive:graceful@rare": 1,
                "passive:amulet_of_glory": 1,
            },
        };
        expect(getCardRunShortfall(save, "warrior")).toBeUndefined();
        expect(getCardCaps(save).get("weapon:two_handed_sword")).toBe("veryRare");
        delete (save.cards as Record<string, number>)["passive:amulet_of_glory"];
        expect(getCardRunShortfall(save, "warrior")).toEqual({ weapons: 0, passives: 1 });
    });

    it("doesn't count the starting weapon's family, nor ask more of who can't be offered it", () => {
        const knight = getCharacter("godsword_knight");
        const godswords = {
            [`weapon:${knight.startingWeapon}`]: 1,
            "weapon:armadyl_godsword": 1,
            "weapon:bandos_godsword": 1,
            "passive:rapid_heal": 1,
            "passive:graceful": 1,
            "passive:amulet_of_glory": 1,
        };
        const save = { ...createSave(), cards: godswords, unlockedItems: ["godsword"] };
        expect(getCardRunShortfall(save, "godsword_knight")?.weapons).toBe(CARD_RUN_WEAPONS);
        // Nor does a family count more than once for anyone else: one godsword held, no other's
        // offered
        expect(getCardRunShortfall(save, "warrior")?.weapons).toBe(CARD_RUN_WEAPONS - 1);
        // The Avian Assaulter finds no items and carries one weapon: only his own card's needed,
        // which is his lock's
        const avian = getCharacter("avian_assaulter");
        expect(getCardRunShortfall(createSave(), "avian_assaulter")).toBeUndefined();
        expect(getCardLock(createSave(), "avian_assaulter")?.map((card) => card.id)).toEqual([
            `weapon:${avian.startingWeapon}`,
        ]);
    });

    it("sends a co-op player's caps small, and keeps them to cards and versions there are", () => {
        const caps = new Map<string, Rarity>([
            ["weapon:scimitar", getWeapon("scimitar").rarity],
            ["weapon:throwing_knives", "veryRare"],
            ["passive:graceful", "rare"],
            ["gear:rune_full_helm", "veryRare"],
        ]);
        const sent = encodeCardCaps(caps);
        expect(sent).toHaveLength(ALL_CARDS.length);
        expect(decodeCardCaps(JSON.parse(JSON.stringify(sent)))).toEqual(caps);
        // A version below a card's own, a trophy, junk and a short or long string
        const bow = ALL_CARDS.findIndex((c) => c.id === "weapon:twisted_bow");
        const jar = ALL_CARDS.findIndex((c) => c.id === "trophy:jar_of_dreams");
        const scimitar = ALL_CARDS.findIndex((c) => c.id === "weapon:scimitar");
        const crafted = ALL_CARDS.map((_, i) =>
            i === bow ? "0" : i === jar ? "3" : i === scimitar ? "2" : "x",
        ).join("");
        expect(decodeCardCaps(crafted + "3333")).toEqual(new Map([["weapon:scimitar", "rare"]]));
        expect(decodeCardCaps(crafted.slice(0, scimitar))).toEqual(new Map());
        expect(decodeCardCaps(["weapon:scimitar"])).toBeUndefined();
        expect(decodeCardCaps({ "weapon:scimitar": "rare" })).toBeUndefined();
        expect(decodeCardCaps("rare")).toEqual(new Map());
    });
});

describe("in co-op", () => {
    function party(caps: (CardCaps | undefined)[], seed = 4): Sim {
        const rows: string[] = [];
        for (let y = 0; y < 72; y++) {
            let row = "";
            for (let x = 0; x < 72; x++) {
                row += x === 0 || y === 0 || x === 71 || y === 71 ? "#" : ".";
            }
            rows.push(row);
        }
        const heroes: HeroOptions[] = caps.map((cardCaps, i) => ({
            name: `p${i}`,
            characterId: "warrior",
            metaStats: emptyStats(),
            ...(cardCaps && { cardCaps }),
        }));
        return new Sim({
            grid: makeGrid(rows, 1000, 1000),
            characterId: "",
            metaStats: emptyStats(),
            seed,
            spawnX: 1036.5,
            spawnY: 1036.5,
            party: heroes,
            focus: 0,
        });
    }

    // Each hero's offers over a few level ups, taking the first each time
    function levelUps(sim: Sim): UpgradeChoice[][] {
        const seen: UpgradeChoice[][] = sim.heroes.map(() => []);
        sim.xp = 1e5;
        for (let i = 0; i < 400 && sim.heroes.some((h) => h.pendingLevelUps > 0 || i === 0); i++) {
            sim.step();
            for (const hero of sim.heroes) {
                if (hero.pendingLevelUps > 0) {
                    seen[hero.index].push(...hero.choices);
                    sim.as(hero.index, () => sim.choose(0));
                }
            }
        }
        return seen;
    }

    it("keeps each player to their own cards and versions, the same on every copy", () => {
        const warrior = getCharacter("warrior");
        const a: CardCaps = new Map<string, Rarity>([
            [`weapon:${warrior.startingWeapon}`, "veryRare"],
            ["passive:rapid_heal", "veryRare"],
            ["passive:graceful", "veryRare"],
        ]);
        const b: CardCaps = new Map<string, Rarity>([
            [`weapon:${warrior.startingWeapon}`, "common"],
            ["passive:amulet_of_glory", "common"],
            ["passive:tome_of_fire", "common"],
        ]);
        const [aOffers, bOffers] = levelUps(party([a, b]));
        expect(aOffers.length).toBeGreaterThan(0);
        expect(bOffers.length).toBeGreaterThan(0);
        for (const [offers, caps] of [
            [aOffers, a],
            [bOffers, b],
        ] as const) {
            for (const choice of offers) {
                const id = cardOf(choice);
                if (id) {
                    expect(caps.has(id), id).toBe(true);
                    if ("quality" in choice && choice.quality) {
                        expect(at(choice.quality)).toBeLessThanOrEqual(at(caps.get(id)!));
                    }
                }
            }
        }
        // Player B's are all Common: their only versions
        expect(
            bOffers.every((c) => !("quality" in c) || !c.quality || c.quality === "common"),
        ).toBe(true);
        // The same run again offers the same
        expect(levelUps(party([a, b]))).toEqual([aOffers, bOffers]);
    });
});

describe("pets in Card collection only runs", () => {
    const butch = "butch";

    it("take the pet picked for them only with its card, and never another", () => {
        const found = { ...createSave(), trophies: [butch], pet: butch };
        // Found but no card: none in a Cards only run, the found one in any other
        expect(getRunPet({ ...found, cardsOnlyPet: butch }, true)).toBeUndefined();
        expect(getRunPet(found, false)).toBe(butch);
        // A card but not found: in a Cards only run, never in any other
        const carded = { ...createSave(), cards: { [`trophy:${butch}`]: 1 }, cardsOnlyPet: butch };
        expect(hasPetCard(carded, butch)).toBe(true);
        expect(getRunPet(carded, true)).toBe(butch);
        expect(getRunPet(carded, false)).toBeUndefined();
        // Nothing picked for Cards only: no pet, not the other runs' one
        expect(getRunPet({ ...found, cards: carded.cards }, true)).toBeUndefined();
    });

    it("takes the Olmlet's forms along with the Metamorphic dust's card (review)", () => {
        const carded = {
            ...createSave(),
            cards: { "trophy:metamorphic_dust": 1 },
            cardsOnlyPet: "tektiny",
        };
        expect(hasPetCard(carded, "tektiny")).toBe(true);
        expect(getRunPet(carded, true)).toBe("tektiny");
        expect(getCardCaps(carded).has("trophy:metamorphic_dust")).toBe(true);
        // Not the Olmlet himself, whose card is his own
        expect(hasPetCard(carded, "olmlet")).toBe(false);
    });

    it("lets a card pet follow and fight as the real one does", () => {
        expect(PET_BY_ID.get(butch)!.power).toBeDefined();
        const rows = Array.from({ length: 72 }, (_, y) =>
            Array.from({ length: 72 }, (_, x) =>
                x === 0 || y === 0 || x === 71 || y === 71 ? "#" : ".",
            ).join(""),
        );
        const sim = new Sim({
            grid: makeGrid(rows, 1000, 1000),
            characterId: "warrior",
            metaStats: emptyStats(),
            seed: 1,
            spawnX: 1036.5,
            spawnY: 1036.5,
            cardCaps: new Map<string, Rarity>([[`trophy:${butch}`, "veryRare"]]),
            pet: butch,
        });
        expect(sim.heroes[0].pet?.id).toBe(butch);
    });

    it("keeps the Cards only pet through an export and an import", () => {
        const save = { ...createSave(), cardsOnlyPet: butch };
        expect(importSave(exportSave(save, "1.0.0"), "1.0.0").cardsOnlyPet).toBe(butch);
        expect(
            migrateSave({ version: 11, cardsOnlyPet: "not_a_pet" }).cardsOnlyPet,
        ).toBeUndefined();
    });
});
