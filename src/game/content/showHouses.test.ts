import { describe, expect, it } from "vitest";

import { getCutOffRooms, getPiece, getPlanComforts, isOnPlot } from "../core/house";
import { decodeHouse, encodeHouse } from "../core/houseCode";
import { CHARACTER_BY_ID } from "./characters";
import { HOUSE_LAND_BY_ID, HOUSE_STYLE_BY_ID } from "./house";
import { SHOW_HOUSES } from "./showHouses";

describe("the show houses", () => {
    it.each(SHOW_HOUSES.map(({ id, shared }) => [id, shared] as const))(
        "%s is a house that can be built and walked round",
        (_, shared) => {
            const { plan, character } = shared;
            expect(HOUSE_STYLE_BY_ID.has(plan.style)).toBe(true);
            expect(HOUSE_LAND_BY_ID.has(plan.land)).toBe(true);
            expect(CHARACTER_BY_ID.has(character)).toBe(true);
            const cells = new Set<string>();
            for (const { room, x, y, slots } of plan.rooms) {
                expect(room).toBeDefined();
                expect(isOnPlot(plan.plot, x, y)).toBe(true);
                cells.add(`${x},${y}`);
                for (const [slotId, pieceId] of Object.entries(slots)) {
                    const slot = room.slots.find(({ id }) => id === slotId);
                    expect(slot, `${room.id} ${slotId}`).toBeDefined();
                    expect(getPiece(slot!, pieceId), `${slotId} ${pieceId}`).toBeDefined();
                }
            }
            expect(cells.size).toBe(plan.rooms.length);
            expect(getCutOffRooms(plan).map(({ room }) => room.id)).toEqual([]);
        },
    );

    it("have comforts to rest at, and none of the better ones", () => {
        const comforts = SHOW_HOUSES.map(({ shared }) => getPlanComforts(shared.plan));
        expect(comforts.every((given) => given.length > 0)).toBe(true);
        expect(comforts.flat().every(({ grade }) => grade === 1)).toBe(true);
    });

    it("go through a code as they are", () => {
        for (const { shared } of SHOW_HOUSES) {
            expect(decodeHouse(encodeHouse(shared))?.plan).toEqual(shared.plan);
        }
    });
});
