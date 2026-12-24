import { describe, expect, it } from "vitest";

import { CHARACTERS } from "../content/characters";
import { HOUSE_LANDS, HOUSE_STYLES } from "../content/house";
import { HOUSE_ROOMS } from "../content/houseRooms";
import { PETS } from "../content/pets";
import { createRng } from "../scaperune/noise";
import { HousePlan, createHouse, getHousePlan } from "./house";
import {
    MAX_HOUSE_CODE,
    MAX_HOUSE_PETS,
    SharedHouse,
    decodeHouse,
    encodeHouse,
    findHouseCode,
    getSharedHouse,
    hashId,
} from "./houseCode";
import { createSave } from "./save";

// Every room there's space for, with a random piece in each slot
function fullHouse(seed: number): SharedHouse {
    const roll = createRng(seed);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(roll() * list.length)];
    const rooms = HOUSE_ROOMS.flatMap((room) => Array(room.max ?? 1).fill(room))
        .slice(0, 49)
        .map((room, i) => ({
            room,
            x: i % 7,
            y: Math.floor(i / 7),
            turn: Math.floor(roll() * 4),
            slots: Object.fromEntries(
                (room as (typeof HOUSE_ROOMS)[number]).slots.map((slot) => [
                    slot.id,
                    pick(slot.pieces).id,
                ]),
            ),
        }));
    const plan: HousePlan = {
        name: [5, 9],
        style: pick(HOUSE_STYLES).id,
        land: pick(HOUSE_LANDS).id,
        plot: 7,
        rooms,
    };
    return {
        plan,
        value: 40_000_000,
        character: pick(CHARACTERS).id,
        look: {
            body: { bodyType: 0, kits: [0, 10, 18, 26, 33, 36, 42], colors: [1, 2, 3, 0, 1] },
            outfit: { 0: -1 },
        },
        pets: PETS.slice(0, MAX_HOUSE_PETS).map((pet) => pet.id),
    };
}

describe("house codes", () => {
    it("come back as the house they were made of", () => {
        for (let seed = 1; seed <= 5; seed++) {
            const house = fullHouse(seed);
            const code = encodeHouse(house);
            expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
            expect(code.length).toBeLessThan(MAX_HOUSE_CODE);
            const back = decodeHouse(code)!;
            expect(back.plan).toEqual(house.plan);
            expect(back.value).toBe(house.value);
            expect(back.character).toBe(house.character);
            expect(back.pets).toEqual(house.pets);
            expect(back.look?.outfit).toEqual(house.look?.outfit);
        }
    });

    it("carry a new house in a line", () => {
        const save = createSave();
        const house = createHouse([1, 2]);
        const code = encodeHouse(getSharedHouse(save, house, "warrior"));
        expect(code.length).toBeLessThan(60);
        expect(decodeHouse(code)!.plan).toEqual(getHousePlan(house));
    });

    it("say nothing for what isn't one", () => {
        const code = encodeHouse(fullHouse(1));
        expect(decodeHouse("")).toBeUndefined();
        expect(decodeHouse("hello there")).toBeUndefined();
        expect(decodeHouse(code.slice(0, -4))).toBeUndefined();
        expect(decodeHouse(`${code}AAAA`)).toBeUndefined();
        expect(decodeHouse(`B${code.slice(1)}`)).toBeUndefined();
        expect(decodeHouse("A".repeat(MAX_HOUSE_CODE + 1))).toBeUndefined();
    });

    it("never throw or let a bad house by, whatever's in them", () => {
        const roll = createRng(7);
        const code = encodeHouse(fullHouse(2));
        const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        // With the check made to fit, as someone forging one would
        const check = (body: string) => {
            for (const high of letters) {
                for (const low of letters) {
                    const house = decodeHouse(body + high + low);
                    if (house) {
                        return house;
                    }
                }
            }
            return undefined;
        };
        let read = 0;
        for (let i = 0; i < 12; i++) {
            const at = 1 + Math.floor(roll() * (code.length - 3));
            const letter = letters[Math.floor(roll() * 64)];
            const house = check(code.slice(0, at) + letter + code.slice(at + 1, -2));
            if (house) {
                read++;
                const cells = house.plan.rooms.map(({ x, y }) => `${x},${y}`);
                expect(new Set(cells).size).toBe(cells.length);
                expect(house.plan.rooms.some(({ room }) => room.id === "garden")).toBe(true);
                for (const { room, slots } of house.plan.rooms) {
                    for (const [slotId, pieceId] of Object.entries(slots)) {
                        const slot = room.slots.find(({ id }) => id === slotId)!;
                        expect(slot.pieces.some(({ id }) => id === pieceId)).toBe(true);
                    }
                }
            }
        }
        expect(read).toBeGreaterThan(0);
    }, 30_000);

    it("tell every adventurer and pet apart", () => {
        for (const list of [CHARACTERS, PETS]) {
            expect(new Set(list.map(({ id }) => hashId(id))).size).toBe(list.length);
        }
    });

    it("are found in a link, or on their own", () => {
        expect(findHouseCode("https://example.com/?house=Ab-c_9&x=1")).toBe("Ab-c_9");
        expect(findHouseCode("  Ab-c\n_9 ")).toBe("Ab-c_9");
        expect(findHouseCode("<script>")).toBeUndefined();
    });

    // A code goes by places in these lists, so they only ever grow at the end. If this fails
    // because something was added, add it here too; if it was moved or taken out, put it back.
    it("keep to the lists the codes out there were made with", () => {
        expect(HOUSE_STYLES.map(({ id }) => id).join(" ")).toBe(
            "wood stone whitewashed fremennik tropical fancy cabin hosidius deathly twisted " +
                "civitas auburnvale",
        );
        expect(HOUSE_LANDS.map(({ id }) => id).join(" ")).toBe(
            "rimmington pollnivneach trollweiss brimhaven auburnvale prifddinas",
        );
        const lists = HOUSE_ROOMS.map(
            (room) =>
                `${room.wire} ${room.id}: ` +
                room.slots
                    .map((slot) => `${slot.id}(${slot.pieces.map(({ id }) => id).join(" ")})`)
                    .join(" "),
        );
        expect(lists).toMatchSnapshot();
    });
});
