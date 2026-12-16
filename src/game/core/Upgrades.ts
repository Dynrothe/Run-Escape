import { getBlessing } from "../content/blessings";
import { tierCardId, weaponTiers } from "../content/cards";
import { OVERLEVEL_DAMAGE, upgradedName } from "../content/endless";
import { EvolutionDef, getEvolutionsOf, getEvolutionsWith } from "../content/evolutions";
import {
    DIVINE_RUNE_POUCH,
    PASSIVES,
    canLevelPassive,
    formatPassiveNumber,
    getPassive,
    getPassiveGain,
    passiveDescription,
    passiveEffect,
    passiveName,
} from "../content/passives";
import { RARITIES, RARITY_ORDER, Rarity, atLeast, rollRarity } from "../content/rarity";
import {
    BlessingsDef,
    CombatStyle,
    PassiveDef,
    WeaponDef,
    WeaponEvolution,
} from "../content/types";
import { isAvailable } from "../content/unlocks";
import {
    WeaponStatLine,
    formatWeaponBonus,
    weaponStatChanges,
    weaponStats,
} from "../content/weaponStats";
import {
    WEAPONS,
    getWeapon,
    getWeaponStyle,
    weaponDescription,
    weaponLevelDescription,
    weaponLevelName,
    weaponName,
} from "../content/weapons";
import { list, orList, t, tr } from "../i18n";
import { Rng } from "./Rng";
import { PassiveState, WeaponState } from "./entities";

// Slots for a run's build, before the shop's. Kept small so a run is about
// what you choose, not collecting everything.
export const MAX_WEAPONS = 4;
export const MAX_PASSIVES = 4;

// Every weapon and passive offer carries its own rolled rarity ("quality"),
// which sets how big it is.
export type UpgradeChoice =
    | { kind: "newWeapon"; weaponId: string; quality: Rarity }
    | {
          kind: "weaponLevel";
          weaponId: string;
          level: number;
          quality: Rarity;
          // Past the last level: the weapon's damage bonus before this pick,
          // for the card's before and after
          bonus?: number;
      }
    | { kind: "evolve"; weaponId: string; into: string }
    // The godsword's blade becomes the weapon of the hilt picked (see
    // WeaponDef.hilts), at the same level
    | { kind: "hilt"; weaponId: string; into: string; hiltObjId: number }
    | { kind: "newPassive"; passiveId: string; quality: Rarity }
    | {
          kind: "passiveLevel";
          passiveId: string;
          level: number;
          quality: Rarity;
          // What the passive adds up to before this pick
          currentValue: number;
      }
    | { kind: "coins"; amount: number }
    | { kind: "food"; amount: number }
    // One of the map's blessings (MapDef.blessings), had count times once it's taken
    | { kind: "blessing"; blessingId: string; count: number };

export type ChoiceDescription = {
    title: string;
    text: string;
    iconObjId: number;
    // Shown instead of iconObjId's item when set (PassiveDef.iconSpriteId)
    iconSpriteId?: number;
    // undefined for evolutions and fallbacks
    quality?: Rarity;
    // Weapons: what this level changes, or a new weapon's stats
    stats?: WeaponStatLine[];
};

// A Card collection only run's cards (core/cardRuns.ts): "weapon:<id>" or "passive:<id>" -> the
// rarest version of its card the hero owns. A weapon or passive without one is never offered, and
// what is offered is no rarer than that version. Undefined in any other run: everything as usual.
// Something the hero holds without a card levels as usual, and never evolves: a hilt picked while
// fewer than two picks have cards (hiltChoices), or one from a crafted co-op loadout.
export type CardCaps = ReadonlyMap<string, Rarity>;

// Whether a run's cards allow a weapon or passive (always, outside a Card collection only run)
function hasCard(cards: CardCaps | undefined, kind: "weapon" | "passive", id: string): boolean {
    return !cards || cards.has(`${kind}:${id}`);
}

// The level a run's cards let a weapon reach: in a Card collection only run, for a weapon whose
// levels are items of their own (weaponTiers), the last level of the highest tier with its card
// (a Steel scimitar's card, up to Steel); any other, as far as it goes
export function cardLevelCap(cards: CardCaps | undefined, weapon: WeaponDef): number {
    const tiers = weaponTiers(weapon);
    if (!cards || tiers.length === 0) {
        return Infinity;
    }
    let cap = 0;
    tiers.forEach((tier, i) => {
        if (cards.has(tierCardId(weapon.id, i))) {
            cap = tier.toLevel;
        }
    });
    // The top tier's: as far as it goes, endless levels too
    return cap >= weapon.levels.length ? Infinity : cap;
}

// Whether a run's cards allow an evolution: three cards, the weapon's, its passive's and what it
// evolves into, and for a weapon whose levels are metals its top metal's (an evolution comes at
// the last level, which only that card reaches, cardLevelCap) (always, outside a Card collection
// only run). canEvolve, the level up's hints and the HUD all go by this, so they agree.
export function cardsAllowEvolution(
    cards: CardCaps | undefined,
    weaponId: string,
    passiveId: string,
    intoId: string,
): boolean {
    return (
        hasCard(cards, "weapon", weaponId) &&
        cardLevelCap(cards, getWeapon(weaponId)) === Infinity &&
        hasCard(cards, "passive", passiveId) &&
        hasCard(cards, "weapon", intoId)
    );
}

// A rolled quality, no rarer than the hero's rarest version of the card (as rolled, outside a
// Card collection only run)
export function capQuality(
    quality: Rarity,
    cards: CardCaps | undefined,
    kind: "weapon" | "passive",
    id: string,
): Rarity {
    const cap = cards?.get(`${kind}:${id}`);
    return cap && RARITY_ORDER.indexOf(quality) > RARITY_ORDER.indexOf(cap) ? cap : quality;
}

// A weapon's evolutions that are ready: at its last level, with the evolution's passive, and
// what it evolves into not locked behind a map task (nor, in a Card collection only run, without
// its card). A weapon with two (the Shortbow) can have both ready.
export function readyEvolutions(
    weapon: WeaponState,
    ownedPassives: ReadonlySet<string>,
    unlocked?: ReadonlySet<string>,
    cards?: CardCaps,
): WeaponEvolution[] {
    if (weapon.level < weapon.def.levels.length) {
        return [];
    }
    return (weapon.def.evolutions ?? []).filter(
        (evolution) =>
            ownedPassives.has(evolution.requiresPassive) &&
            isAvailable(getWeapon(evolution.into), unlocked) &&
            cardsAllowEvolution(cards, weapon.def.id, evolution.requiresPassive, evolution.into),
    );
}

// Whether a weapon is ready to evolve into anything (readyEvolutions)
export function canEvolve(
    weapon: WeaponState,
    ownedPassives: ReadonlySet<string>,
    unlocked?: ReadonlySet<string>,
    cards?: CardCaps,
): boolean {
    return readyEvolutions(weapon, ownedPassives, unlocked, cards).length > 0;
}

// What a level up card says about evolutions: the passive a weapon needs, or
// what a passive evolves. Results stay hidden, for the Collection log. held:
// the player already has the other half.
export function getEvolutionHint(
    choice: UpgradeChoice,
    weapons: readonly WeaponState[],
    passives: readonly PassiveState[],
    style: CombatStyle,
    unlocked?: ReadonlySet<string>,
    // A Card collection only run's: an evolution without its card never comes, so isn't hinted
    cards?: CardCaps,
): { text: string; held: boolean } | undefined {
    if (choice.kind === "newWeapon" || choice.kind === "weaponLevel") {
        // Each evolution the player could know of (a Shortbow's two): "Evolves with Rigour or
        // Dizana's quiver"
        const evolutions = getEvolutionsOf(choice.weaponId).filter(
            (e) =>
                isAvailable(e.into, unlocked) &&
                cardsAllowEvolution(cards, choice.weaponId, e.passive.id, e.into.id),
        );
        if (evolutions.length === 0) {
            return undefined;
        }
        return {
            text: t("ui.levelup.evolves_with", {
                name: orList(evolutions.map((e) => passiveName(e.passive))),
            }),
            held: evolutions.some((e) => passives.some((p) => p.id === e.passive.id)),
        };
    }
    if (choice.kind === "newPassive" || choice.kind === "passiveLevel") {
        // In a Card collection only run, only from a weapon whose evolution its cards allow (a
        // weapon without its card is never offered, and never evolves)
        const allowed = (e: EvolutionDef, weaponId: string) =>
            cardsAllowEvolution(cards, weaponId, e.passive.id, e.into.id);
        const usable = getEvolutionsWith(choice.passiveId).filter(
            (e) =>
                isAvailable(e.into, unlocked) &&
                e.weapons.some((w) => (!w.style || w.style === style) && allowed(e, w.id)),
        );
        const held = usable.filter((e) =>
            weapons.some((w) => e.weapons.includes(w.def) && allowed(e, w.def.id)),
        );
        const shown = held.length > 0 ? held : usable;
        if (shown.length === 0) {
            return undefined;
        }
        const names = shown.map((e) =>
            e.weapons.length > 1
                ? e.name.toLowerCase()
                : t("ui.levelup.evolves_one", { name: e.name }),
        );
        return { text: t("ui.levelup.evolves", { names: list(names) }), held: held.length > 0 };
    }
    return undefined;
}

// The extra damage text for a weapon pick of this quality, if any
function weaponBonusText(quality: Rarity): string {
    const bonus = RARITIES[quality].weaponBonus;
    return bonus > 0
        ? " " + t("ui.levelup.weapon_bonus", { percent: Math.round(bonus * 100) })
        : "";
}

// How much more damage a weapon level past the last brings, by quality
// (endless runs; it multiplies what the weapon had)
export function getOverlevelDamage(quality: Rarity): number {
    return OVERLEVEL_DAMAGE * RARITIES[quality].power;
}

// A weapon's bonus after a level past the last, of this quality: it
// multiplies everything the weapon had, so a 15% pick takes +477% to +564%,
// not +492%
export function overlevelBonus(bonus: number, quality: Rarity): number {
    return (1 + bonus) * (1 + getOverlevelDamage(quality)) - 1;
}

// A weapon's damage bonus on a card for a level past the last, as the HUD's
// tooltip shows it: "Damage bonus +477% → +564%"
function bonusStat(value: number, before: number): WeaponStatLine {
    return {
        label: t("ui.levelup.damage_bonus"),
        english: "Damage bonus",
        value: formatWeaponBonus(value),
        from: formatWeaponBonus(before),
        better: value >= before,
    };
}

// A passive's stat on a level up card, like a weapon's: "Damage +5%", or
// with what it was before, "Damage +25% → +30%"
function passiveStat(passive: PassiveDef, value: number, before?: number): WeaponStatLine {
    return {
        label: passiveEffect(passive)[0].toUpperCase() + passiveEffect(passive).slice(1),
        english: passive.effect,
        value: formatPassiveNumber(passive, value),
        ...(before !== undefined && {
            from: formatPassiveNumber(passive, before),
            better: value >= before,
        }),
    };
}

// A description without the first sentence it shares with another, in whatever language
// they're shown in: a hilted godsword's, without the sweep it shares with the blade
function withoutSharedOpening(text: string, other: string): string {
    const end = text.indexOf(". ");
    return end > 0 && other.startsWith(text.slice(0, end + 2)) ? text.slice(end + 2) : text;
}

// blessings: the map's (MapDef.blessings), for a blessing's card
export function describeChoice(choice: UpgradeChoice, blessings?: BlessingsDef): ChoiceDescription {
    switch (choice.kind) {
        case "newWeapon": {
            const weapon = getWeapon(choice.weaponId);
            return {
                title: weaponLevelName(weapon, 0) ?? weaponName(weapon),
                text: weaponDescription(weapon) + weaponBonusText(choice.quality),
                iconObjId: weapon.iconObjId,
                quality: choice.quality,
                stats: weaponStats(weapon, weapon.levels[0]),
            };
        }
        case "weaponLevel": {
            const weapon = getWeapon(choice.weaponId);
            const last = weapon.levels.length;
            if (choice.level > last) {
                // Past its last level: Dragon scimitar +3
                const top = weapon.levels[last - 1];
                const damage = Math.round(getOverlevelDamage(choice.quality) * 100);
                return {
                    title: upgradedName(
                        weaponLevelName(weapon, last - 1) ?? weaponName(weapon),
                        choice.level - last,
                    ),
                    text: t("ui.levelup.overlevel", { percent: damage }),
                    iconObjId: top.objId ?? weapon.iconObjId,
                    quality: choice.quality,
                    // What it adds up to once taken, since "15% more" at
                    // +477% reads like +492% but multiplies to +564%
                    ...(choice.bonus !== undefined && {
                        stats: [
                            bonusStat(overlevelBonus(choice.bonus, choice.quality), choice.bonus),
                        ],
                    }),
                };
            }
            const level = weapon.levels[choice.level - 1];
            return {
                title: t("ui.levelup.level", {
                    name: weaponLevelName(weapon, choice.level - 1) ?? weaponName(weapon),
                    n: choice.level,
                }),
                text:
                    weaponLevelDescription(weapon, choice.level - 1) +
                    weaponBonusText(choice.quality),
                iconObjId: level.objId ?? weapon.iconObjId,
                quality: choice.quality,
                stats:
                    choice.level > 1
                        ? weaponStatChanges(weapon, weapon.levels[choice.level - 2], level)
                        : undefined,
            };
        }
        case "evolve": {
            const into = getWeapon(choice.into);
            return {
                title: weaponName(into),
                text: weaponDescription(into),
                iconObjId: into.iconObjId,
                stats: weaponStats(into, into.levels[0]),
            };
        }
        case "hilt": {
            // The hilted weapon's description, without the sweep it shares
            // with the blade: "Every third swing is The Judgement..."
            // (no stats: the hilts all share the blade's). Keeping what it is (the plain keris)
            // shows the whole of it.
            const into = getWeapon(choice.into);
            return {
                title: weaponName(into),
                text:
                    choice.into === choice.weaponId
                        ? weaponDescription(into)
                        : withoutSharedOpening(
                              weaponDescription(into),
                              weaponDescription(getWeapon(choice.weaponId)),
                          ),
                iconObjId: choice.hiltObjId,
            };
        }
        case "newPassive": {
            const passive = getPassive(choice.passiveId);
            const gain = getPassiveGain(passive, choice.quality);
            return {
                title: passiveName(passive),
                text: passiveDescription(passive),
                iconObjId: passive.iconObjId,
                iconSpriteId: passive.iconSpriteId,
                quality: choice.quality,
                stats: [passiveStat(passive, gain)],
            };
        }
        case "passiveLevel": {
            const passive = getPassive(choice.passiveId);
            const gain = getPassiveGain(passive, choice.quality);
            const past = choice.level - passive.maxLevel;
            return {
                title:
                    past > 0
                        ? upgradedName(passiveName(passive), past)
                        : t("ui.levelup.level", { name: passiveName(passive), n: choice.level }),
                text: passiveDescription(passive),
                iconObjId: passive.iconObjId,
                iconSpriteId: passive.iconSpriteId,
                quality: choice.quality,
                // What it adds up to once taken: "Damage +25% → +30%"
                stats: [passiveStat(passive, choice.currentValue + gain, choice.currentValue)],
            };
        }
        case "coins":
            return {
                title: t("ui.levelup.coins", { n: choice.amount }),
                text: t("ui.levelup.coins_text"),
                iconObjId: 995,
            };
        case "food":
            return {
                title: tr("util.shark.name", "Shark"),
                text: t("ui.levelup.heals", { n: choice.amount }),
                iconObjId: 385,
            };
        case "blessing": {
            if (!blessings) {
                throw new Error("A blessing on a map without them: " + choice.blessingId);
            }
            const blessing = getBlessing(blessings, choice.blessingId);
            return {
                title: blessing.name,
                text: blessing.description,
                iconObjId: blessing.iconObjId,
            };
        }
    }
}

// Relative chances of each kind of offer. Owned things that can still level
// are likelier than new ones; new things are weighted by their rarity.
const WEAPON_LEVEL_WEIGHT = 9;
const PASSIVE_LEVEL_WEIGHT = 6;
const NEW_WEAPON_WEIGHT = 1;
const NEW_PASSIVE_WEIGHT = 0.5;

// Whether a weapon can be offered new: unlocked, or one whose pick keeps it as one of its
// choices (Ice Burst, the plain keris) with any of the picks unlocked. A jewel found before the
// Kalphite Queen's kill still comes as the plain keris that takes it.
export function isOfferable(weapon: WeaponDef, unlocked: ReadonlySet<string> | undefined): boolean {
    if (isAvailable(weapon, unlocked)) {
        return true;
    }
    const into = weapon.hilts?.into ?? [];
    return (
        into.some(({ weaponId }) => weaponId === weapon.id) &&
        into.some(({ weaponId }) => isAvailable(getWeapon(weaponId), unlocked))
    );
}

// The hilts to pick from when a weapon has just reached its hilt level (the
// godsword's blade), none otherwise
export function hiltChoices(
    weapon: WeaponState,
    unlocked?: ReadonlySet<string>,
    // A Card collection only run's: a pick into another weapon needs its card
    cards?: CardCaps,
): UpgradeChoice[] {
    const hilts = weapon.def.hilts;
    if (!hilts || weapon.level !== hilts.level) {
        return [];
    }
    // Keeping what it is stays a pick even while it's locked, for a weapon level ups offer (see
    // isOfferable): the plain keris, taking a jewel found before the Queen's kill. Not for a burst
    // an adventurer starts with: the Menaphite's Smoke Burst has no pick till the Desert's beaten.
    const usual = hilts.into.filter(
        ({ weaponId }) =>
            (weaponId === weapon.def.id && !weapon.def.pickOnly) ||
            isAvailable(getWeapon(weaponId), unlocked),
    );
    // A Card collection only run keeps to the picks with a card, as long as that leaves a pick:
    // a godsword's blade can't be held without a hilt, so with fewer the usual picks stay
    const carded = usual.filter(
        ({ weaponId }) => weaponId === weapon.def.id || hasCard(cards, "weapon", weaponId),
    );
    const into = carded.length >= 2 ? carded : usual;
    // Nothing else to pick from yet (Ice Burst before the Desert's beaten)
    if (into.length < 2) {
        return [];
    }
    return into.map(({ weaponId, hiltObjId }) => ({
        kind: "hilt",
        weaponId: weapon.def.id,
        into: weaponId,
        hiltObjId,
    }));
}

// With the Divine rune pouch (maxWeapons counting its slot), whether a new weapon fits: the
// pouch's slot holds a magic weapon only, so the rest stay one fewer, and one magic weapon of
// another class can be taken, for that slot. Magic is what its hits count as (getWeaponStyle, so
// the fire spells too); another class is its class (WeaponDef.style). Only the level up keeps to
// this: a weapon added some other way (the dev console) isn't checked.
export function fitsWithPouch(
    weapon: WeaponDef,
    weapons: readonly WeaponState[],
    style: CombatStyle,
    maxWeapons: number,
): boolean {
    const isMagic = (def: WeaponDef) => getWeaponStyle(def) === "magic";
    const offStyle = (def: WeaponDef) => !!def.style && def.style !== style;
    if (weapons.length >= maxWeapons) {
        return false;
    }
    if (isMagic(weapon)) {
        return !offStyle(weapon) || !weapons.some((w) => offStyle(w.def));
    }
    if (offStyle(weapon)) {
        return false;
    }
    // Something not magic: the slots but the pouch's, and the pouch's too once a magic weapon's
    // in one of them
    const magic = weapons.some((w) => isMagic(w.def));
    return weapons.length + 1 <= maxWeapons - 1 + (magic ? 1 : 0);
}

// Rolls the options offered on a level up: VS rules, roughly. An evolution is
// always offered when it's ready, and luck can add a fourth option and makes
// rarer rolls likelier. Class weapons are only offered to their own style.
// Weapons, passives and evolutions still locked behind a map task are left
// out; with no unlocked set everything is in. In endless runs weapons and
// most passives level on past their last level, so there's always something.
export function rollChoices(
    rng: Rng,
    weapons: readonly WeaponState[],
    passives: readonly PassiveState[],
    luck: number,
    style: CombatStyle,
    unlocked?: ReadonlySet<string>,
    endless = false,
    maxWeapons = MAX_WEAPONS,
    maxPassives = MAX_PASSIVES,
    // Weapons and passives banished this run: never offered new
    banished?: ReadonlySet<string>,
    // A Card collection only run's cards (CardCaps): only what has a card, no rarer than it
    cards?: CardCaps,
): UpgradeChoice[] {
    const random = () => rng.next();
    const pool: { choice: () => UpgradeChoice; weight: number }[] = [];
    const evolutions: UpgradeChoice[] = [];

    // A family shares one weapon's offer chance among the members that are in
    // (evolutions are never offered, so they don't count; nor, in a Card collection only run, do
    // members without a card)
    const familySizes = new Map<string, number>();
    for (const weapon of WEAPONS) {
        if (
            weapon.family &&
            !weapon.evolved &&
            !weapon.pickOnly &&
            isOfferable(weapon, unlocked) &&
            hasCard(cards, "weapon", weapon.id)
        ) {
            familySizes.set(weapon.family, (familySizes.get(weapon.family) ?? 0) + 1);
        }
    }

    const ownedWeapons = new Set(weapons.map((w) => w.def.id));
    const ownedFamilies = new Set(weapons.flatMap((w) => w.def.family ?? []));
    const ownedPassives = new Set(passives.map((p) => p.id));

    for (const weapon of weapons) {
        if (
            (weapon.level < weapon.def.levels.length || endless) &&
            // A metal past the rarest one with its card never comes (cardLevelCap)
            weapon.level < cardLevelCap(cards, weapon.def)
        ) {
            pool.push({
                choice: () => ({
                    kind: "weaponLevel",
                    weaponId: weapon.def.id,
                    level: weapon.level + 1,
                    quality: capQuality(rollRarity(random, luck), cards, "weapon", weapon.def.id),
                    ...(weapon.level >= weapon.def.levels.length && { bonus: weapon.bonus }),
                }),
                weight: WEAPON_LEVEL_WEIGHT,
            });
        }
        // Every one that's ready: with both a Shortbow's passives, both its evolutions
        for (const evolution of readyEvolutions(weapon, ownedPassives, unlocked, cards)) {
            evolutions.push({ kind: "evolve", weaponId: weapon.def.id, into: evolution.into });
        }
    }
    if (weapons.length < maxWeapons) {
        const pouch = ownedPassives.has(DIVINE_RUNE_POUCH);
        for (const weapon of WEAPONS) {
            if (
                weapon.evolved ||
                weapon.pickOnly ||
                ownedWeapons.has(weapon.id) ||
                banished?.has(weapon.id) ||
                !isOfferable(weapon, unlocked) ||
                !hasCard(cards, "weapon", weapon.id)
            ) {
                continue;
            }
            // A second of a family (one godsword is enough), or one that doesn't fit: another
            // class's weapon, or (with the pouch) a weapon that isn't magic in its magic slot
            if (
                (weapon.family && ownedFamilies.has(weapon.family)) ||
                !(pouch
                    ? fitsWithPouch(weapon, weapons, style, maxWeapons)
                    : !weapon.style || weapon.style === style)
            ) {
                continue;
            }
            // Evolutions replace their base weapon, so don't offer the base again
            const evolvedOwned = (weapon.evolutions ?? []).some((e) => ownedWeapons.has(e.into));
            if (!evolvedOwned) {
                const familySize = weapon.family ? familySizes.get(weapon.family)! : 1;
                pool.push({
                    // A new weapon is offered at its own rarity or better (its card's commonest
                    // version is that rarity, so the cap never takes it lower)
                    choice: () => ({
                        kind: "newWeapon",
                        weaponId: weapon.id,
                        quality: capQuality(
                            atLeast(rollRarity(random, luck), weapon.rarity),
                            cards,
                            "weapon",
                            weapon.id,
                        ),
                    }),
                    weight: (RARITIES[weapon.rarity].weight * NEW_WEAPON_WEIGHT) / familySize,
                });
            }
        }
    }
    for (const passive of passives) {
        const def = getPassive(passive.id);
        if (canLevelPassive(def, passive.level, endless)) {
            pool.push({
                choice: () => ({
                    kind: "passiveLevel",
                    passiveId: passive.id,
                    level: passive.level + 1,
                    quality: capQuality(rollRarity(random, luck), cards, "passive", passive.id),
                    currentValue: passive.value,
                }),
                weight: PASSIVE_LEVEL_WEIGHT,
            });
        }
    }
    if (passives.length < maxPassives) {
        for (const passive of PASSIVES) {
            if (
                !ownedPassives.has(passive.id) &&
                !banished?.has(passive.id) &&
                isAvailable(passive, unlocked) &&
                hasCard(cards, "passive", passive.id)
            ) {
                pool.push({
                    choice: () => ({
                        kind: "newPassive",
                        passiveId: passive.id,
                        quality: capQuality(rollRarity(random, luck), cards, "passive", passive.id),
                    }),
                    weight: RARITIES[passive.rarity].weight * NEW_PASSIVE_WEIGHT,
                });
            }
        }
    }

    const count = rng.chance(Math.min(luck * 0.3, 0.6)) ? 4 : 3;
    const choices: UpgradeChoice[] = evolutions.slice(0, count);
    while (choices.length < count && pool.length > 0) {
        const index = rng.weightedIndex(pool.map((p) => p.weight));
        choices.push(pool[index].choice());
        pool.splice(index, 1);
    }
    if (choices.length === 0) {
        choices.push({ kind: "coins", amount: 25 }, { kind: "food", amount: 10 });
    }
    return choices;
}
