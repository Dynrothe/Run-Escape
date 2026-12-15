import { PlayerEffectDef, Stats } from "./types";

// Christmas Eve's presents: on these maps enemies now and then drop one, which is walked over like
// a power-up and turns out nice or naughty, as a pumpkin's a treat or a trick (trickOrTreat.ts).
export const PRESENT_MAPS: readonly string[] = ["christmas"];
export const PRESENT_ID = "present";
// A kill's chance of dropping one (luck makes it likelier)
export const PRESENT_CHANCE = 0.014;
// Seconds after one drops before another can
export const PRESENT_MIN_GAP = 22;

export type PresentOutcome = {
    // Shown as it opens, starting with Nice! or Naughty!
    message: string;
    weight: number;
    naughty: boolean;
    does: // Heals this fraction of the player's hitpoints
        | { kind: "heal"; fraction: number }
        // Coins, before greed
        | { kind: "coins"; coins: number }
        // A boost for a while, shown like a potion's with this item's icon, or look's when it's
        // something no potion is (the Eggnog)
        | {
              kind: "buff";
              itemId: string;
              stats: Partial<Stats>;
              seconds: number;
              look?: { name: string; objId: number };
          }
        // A power-up, used there and then as if it was picked up (a sled under the paper)
        | { kind: "powerUp"; powerUpId: string }
        // Enemies around the player, which drop nothing but their bones
        | { kind: "enemies"; enemyId: string; count: number }
        // What a boss's attack can do to the player
        | { kind: "effect"; effect: PlayerEffectDef };
};

export const PRESENT_OUTCOMES: PresentOutcome[] = [
    {
        message: "Nice! A Christmas dinner heals you.",
        weight: 3,
        naughty: false,
        does: { kind: "heal", fraction: 0.35 },
    },
    {
        message: "Nice! The present's full of coins.",
        weight: 3,
        naughty: false,
        does: { kind: "coins", coins: 80 },
    },
    {
        message: "Nice! A mug of eggnog: faster and stronger for 20 seconds.",
        weight: 2,
        naughty: false,
        does: {
            kind: "buff",
            itemId: "eggnog",
            stats: { might: 0.2, moveSpeed: 0.15 },
            seconds: 20,
            look: { name: "Eggnog", objId: 27563 },
        },
    },
    {
        message: "Nice! A sled! Hold on tight.",
        weight: 1,
        naughty: false,
        does: { kind: "powerUp", powerUpId: "sled" },
    },
    {
        message: "Naughty! Snow imps burst out of the box!",
        weight: 3,
        naughty: true,
        does: { kind: "enemies", enemyId: "snow_imp", count: 5 },
    },
    {
        message: "Naughty! A lump of coal: weighed down for 6 seconds.",
        weight: 2,
        naughty: true,
        does: {
            kind: "effect",
            effect: {
                kind: "debuff",
                id: "coal",
                name: "Coal: on the naughty list",
                // Antisanta's coal box
                iconObjId: 12897,
                stats: { moveSpeed: -0.3 },
                seconds: 6,
            },
        },
    },
];
