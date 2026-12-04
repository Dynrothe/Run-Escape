import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CHARACTERS } from "../content/characters";
import { MAP_BY_ID } from "../content/maps";
import { LOCKABLE_ITEM_BY_ID } from "../content/unlocks";
import { NewerSaveError, SAVE_VERSION, createSave, isMapUnlocked } from "../core/save";
import { forgetKeptSave, hasKeptSave, keepSave, keptSave, unlockEverything } from "./unlockAll";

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

describe("the save kept to put back", () => {
    beforeEach(() => {
        const stored = new Map<string, string>();
        vi.stubGlobal("localStorage", {
            getItem: (key: string) => stored.get(key) ?? null,
            setItem: (key: string, value: string) => void stored.set(key, value),
            removeItem: (key: string) => void stored.delete(key),
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("comes back as it was, and is gone once forgotten", () => {
        const save = createSave();
        save.coins = 123;
        expect(hasKeptSave()).toBe(false);
        keepSave(save, "1.0.0");
        expect(hasKeptSave()).toBe(true);
        expect(keptSave("1.0.0")).toMatchObject(save);
        forgetKeptSave();
        expect(hasKeptSave()).toBe(false);
        expect(keptSave("1.0.0")).toBeUndefined();
    });

    it("comes back in this game's format when an older one kept it (another branch's)", () => {
        keepSave({ ...createSave(), version: SAVE_VERSION - 1 }, "1.0.0");
        expect(keptSave("1.0.0")!.version).toBe(SAVE_VERSION);
    });

    it("is refused when a newer game kept it, and stays kept", () => {
        keepSave(createSave(), "99.0.0");
        expect(() => keptSave("1.0.0")).toThrow(NewerSaveError);
        expect(hasKeptSave()).toBe(true);
    });
});
