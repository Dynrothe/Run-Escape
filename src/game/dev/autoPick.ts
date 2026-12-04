// How the balance bots pick, and the dev menu's auto picker with them (DevMode.autoPick): level
// ups by kind and rarity, caskets' items kept or alched, a random event's offer. Shared so a run
// played with the auto picker on picks as scripts/game/simulate-run.ts and simulate-tombs.ts do.
// Only the dev server loads it in the game (behind import.meta.env.DEV, as the rest of dev/).
import { getItem } from "../content/items";
import { RARITY_ORDER } from "../content/rarity";
import { getWeapon } from "../content/weapons";
import { ChestAction, shouldWear } from "../core/Loot";
import type { Sim } from "../core/Sim";
import type { UpgradeChoice } from "../core/Upgrades";

// Like a person might: take evolutions, fill the weapon slots, then upgrade;
// between two of the same kind, the rarer roll
const CHOICE_PRIORITY: Record<UpgradeChoice["kind"], number> = {
    evolve: 0,
    // Only ever offered on their own
    hilt: 0,
    newWeapon: 1,
    weaponLevel: 2,
    newPassive: 3,
    passiveLevel: 4,
    food: 5,
    coins: 6,
    // Only ever offered on their own, ranked by BLESSING_RANK
    blessing: 0,
};

// Blessings (MapDef.blessings), as a player might take them: the ranged weapon first (most of the
// damage against a general alone), hitpoints and armour beside damage (with those last, the bot
// lost to Xarth at 12 minutes), then the sword and the buttons
const BLESSING_RANK = [
    "crossbow",
    "brew",
    "strength",
    "ward",
    "light",
    "blade",
    "bracers",
    "staff",
    "will",
    "elixir",
    "platebody",
    "zeal",
    "halo",
    "mjolnir",
    "holy_water",
    "crozier",
    "sandals",
    "wisdom",
];

export function choiceScore(choice: UpgradeChoice): number {
    if (choice.kind === "blessing") {
        const rank = BLESSING_RANK.indexOf(choice.blessingId);
        // The fallback, and one the list hasn't got, last
        return rank < 0 ? BLESSING_RANK.length : rank;
    }
    const quality = "quality" in choice ? RARITY_ORDER.indexOf(choice.quality) : 0;
    // A Rare or better roll beats a Common pick of a better kind
    // A keris pick: the best jewel found (kerisPickRank stays under one kind's step)
    return CHOICE_PRIORITY[choice.kind] * 10 - quality * 15 - kerisPickRank(choice);
}

// For the bots' and the auto picker's level ups: a keris pick's place in its list (the plain one 0, Amascut's last), so
// the bot sets the best jewel it has, as a player would. 0 for anything else, so the Ancient spell
// and hilt picks go as they always have.
export function kerisPickRank(choice: UpgradeChoice): number {
    if (choice.kind !== "hilt" || getWeapon(choice.into).family !== "keris") {
        return 0;
    }
    return getWeapon(choice.weaponId).hilts?.into.findIndex((i) => i.weaponId === choice.into) ?? 0;
}

// Wears gear unless what's worn is better (counting sets, like the casket's
// advice), keeps utility items when they fit
export function chestAction(sim: Sim): ChestAction {
    const chest = sim.chest!;
    const item = getItem(chest.itemId);
    if (item.kind === "utility") {
        return sim.canStash(item.id) ? "take" : "use";
    }
    return shouldWear(sim.gear, sim.gearUpgrades, item, chest.upgrades) ? "take" : "alch";
}

// A random event's offer: the right answer, or the dearest thing that can be paid for, never a
// teleport or a bundle. -1 for nothing (leave).
export function eventChoice(sim: Sim): number {
    const options = sim.offer?.options ?? [];
    let best = -1;
    let bestPrice = -1;
    options.forEach((option, index) => {
        if (option.kind === "teleport" || option.kind === "bundle") {
            return;
        }
        if (option.kind === "answer") {
            if (option.correct) {
                best = index;
            }
        } else if (
            !option.sold &&
            option.price <= (option.kind === "supply" ? sim.raidPoints : sim.coins) &&
            option.price > bestPrice
        ) {
            best = index;
            bestPrice = option.price;
        }
    });
    return best;
}

// The level up choice the bots take: the best by choiceScore that isn't banished. -1 with none.
export function pickChoice(sim: Sim): number {
    const ranked = sim.choices
        .map((choice, index) => ({ choice, index }))
        .filter(({ index }) => !sim.isBanishedChoice(index))
        .sort((a, b) => choiceScore(a.choice) - choiceScore(b.choice));
    return ranked[0]?.index ?? -1;
}
