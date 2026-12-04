import { describe, expect, it } from "vitest";

import { CHARACTERS } from "../content/characters";
import { MAP_BY_ID } from "../content/maps";
import { LOCKABLE_ITEM_BY_ID } from "../content/unlocks";
import { createSave, isMapUnlocked } from "../core/save";
import { unlockEverything } from "./unlockAll";

describe("unlockEverything", () => {
    it("opens every map, adventurer and item, and leaves the save it was given as it was", () => {
        const save = createSave();
        const before = structuredClone(save);
        const unlocked = unlockEverything(save);
        expect(save).toEqual(before);
        for (const id of MAP_BY_ID.keys()) {
            expect([id, isMapUnlocked(unlocked, id)]).toEqual([id, true]);
        }
        for (const character of CHARACTERS) {
            // One played on one map alone is never unlocked
            expect([character.id, unlocked.unlockedCharacters.includes(character.id)]).toEqual([
                character.id,
                !character.only,
            ]);
        }
        expect(new Set(unlocked.unlockedItems)).toEqual(new Set(LOCKABLE_ITEM_BY_ID.keys()));
    });

    it("keeps what was already there: a map won more than once stays so", () => {
        const save = createSave();
        save.mapVictories.lumbridge = 7;
        expect(unlockEverything(save).mapVictories.lumbridge).toBe(7);
    });
});
