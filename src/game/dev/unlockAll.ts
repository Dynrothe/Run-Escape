// Dev only: the dev menu's Unlock everything. Every map beaten once (so it's open, with its endless
// and hard mode), every adventurer and every item a task brings in. The save as it was is kept
// first, in localStorage under BACKUP_KEY, and put back when it's turned off, so trying things on
// the dev server doesn't lose a save's progress. It goes through GameClient's own save path
// (DevHost.setSave), as every change to the save has to.
import { CHARACTERS } from "../content/characters";
import { MAP_BY_ID } from "../content/maps";
import { LOCKABLE_ITEM_BY_ID } from "../content/unlocks";
import type { SaveData } from "../core/save";

// Not a rune-survivors-* key: the game's own keys are for saves, and this is the dev server's
export const BACKUP_KEY = "run-escape-dev-unlock-backup";

export function unlockEverything(save: SaveData): SaveData {
    const unlocked = structuredClone(save);
    for (const id of MAP_BY_ID.keys()) {
        unlocked.mapVictories[id] = Math.max(unlocked.mapVictories[id] ?? 0, 1);
    }
    for (const character of CHARACTERS) {
        // Not one played on one map alone, which is never unlocked
        if (!character.only && !unlocked.unlockedCharacters.includes(character.id)) {
            unlocked.unlockedCharacters.push(character.id);
        }
    }
    for (const id of LOCKABLE_ITEM_BY_ID.keys()) {
        if (!unlocked.unlockedItems.includes(id)) {
            unlocked.unlockedItems.push(id);
        }
    }
    return unlocked;
}

// The save kept before unlocking, or undefined when Unlock everything is off
export function keptSave(): SaveData | undefined {
    const text = localStorage.getItem(BACKUP_KEY);
    return text ? (JSON.parse(text) as SaveData) : undefined;
}

export function keepSave(save: SaveData): void {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(save));
}

export function forgetKeptSave(): void {
    localStorage.removeItem(BACKUP_KEY);
}
