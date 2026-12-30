import { describe, expect, it } from "vitest";

import { HOUSE_CODE } from "../../../server/cloud-saves/schema.mjs";
import { CHARACTERS } from "../content/characters";
import {
    HOUSE_LANDS,
    HOUSE_STYLES,
    HouseKindDef,
    MAX_HOUSE_PIECES,
    MAX_ROOM_PIECES,
    PlacedPiece,
} from "../content/house";
import { HOUSE_KINDS } from "../content/houseFurniture";
import { HOUSE_ROOMS } from "../content/houseRooms";
import { PETS } from "../content/pets";
import { createRng } from "../scaperune/noise";
import { HousePlan, cleanPieces, createHouse, getHousePlan } from "./house";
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
import { getSampleRooms } from "./houseSamples";
import { createSave } from "./save";

const sampleRooms = getSampleRooms()
    .filter(({ room }, i, all) => {
        const before = all.slice(0, i).filter((other) => other.room === room).length;
        return before < (room.max ?? 1);
    })
    .map(({ pieces, ...rest }) => ({
        ...rest,
        // As a code has them: by what they are
        pieces: [...pieces].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)),
    }));

// A house with furniture of every kind, its rooms turned as it falls
function fullHouse(seed: number): SharedHouse {
    const roll = createRng(seed);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(roll() * list.length)];
    const rooms = sampleRooms.map((room) => ({ ...room, turn: Math.floor(roll() * 4) }));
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

    // The most a house can have, and no two of a room's the same: longer than any real one
    it("are never too long to share", () => {
        const { plan, ...rest } = fullHouse(3);
        const rooms = plan.rooms.slice(0, Math.floor(MAX_HOUSE_PIECES / MAX_ROOM_PIECES));
        const keys = HOUSE_KINDS.flatMap((kind) => kind.pieces.map(({ id }) => `${kind.id}.${id}`));
        const full = rooms.map((room, i) => ({
            ...room,
            pieces: Array.from(
                { length: MAX_ROOM_PIECES },
                (_, j) => [keys[(i * MAX_ROOM_PIECES + j) % keys.length], 0, 0] as const,
            ),
        }));
        const empty = plan.rooms.slice(rooms.length).map((room) => ({ ...room, pieces: [] }));
        const code = encodeHouse({ ...rest, plan: { ...plan, rooms: [...full, ...empty] } });
        expect(code.length).toBeLessThan(MAX_HOUSE_CODE - 200);
        expect(HOUSE_CODE.test(code)).toBe(true);
        expect(HOUSE_CODE.test("A".repeat(MAX_HOUSE_CODE))).toBe(true);
    });

    // A stranger's code can say anything
    it("have no more furniture than a house can", () => {
        const { plan, ...rest } = fullHouse(3);
        const [{ room }] = plan.rooms;
        const pieces = Array.from({ length: 64 }, (_, i) => {
            return ["chair.crude", i % 8, Math.floor(i / 8)] as const;
        });
        const rooms = plan.rooms.map((placed) => ({ ...placed, room, pieces }));
        // More gardens than there can be is no house at all
        expect(decodeHouse(encodeHouse({ ...rest, plan: { ...plan, rooms } }))).toBeUndefined();
        const stuffed = plan.rooms.map((placed) => ({ ...placed, pieces }));
        const code = encodeHouse({ ...rest, plan: { ...plan, rooms: stuffed } });
        const back = decodeHouse(code)?.plan.rooms.flatMap((placed) => placed.pieces) ?? [];
        expect(back.length).toBeLessThanOrEqual(MAX_HOUSE_PIECES);
    });

    it("leave out furniture from a newer game, and keep the rest", () => {
        const { plan, ...rest } = fullHouse(1);
        const kinds = HOUSE_KINDS as HouseKindDef[];
        const newest = kinds[kinds.length - 1];
        const pieces: PlacedPiece[] = [
            [`${newest.id}.${newest.pieces[0].id}`, 1, 1],
            ["chair.crude", 5, 5],
            ["chair.crude", 6, 5],
        ];
        const rooms = plan.rooms.map((placed) => ({ ...placed, pieces }));
        const code = encodeHouse({ ...rest, plan: { ...plan, rooms } });
        kinds.pop();
        try {
            const back = decodeHouse(code)!.plan.rooms;
            expect(back.map(({ room }) => room.id)).toEqual(rooms.map(({ room }) => room.id));
            back.forEach((placed) => expect(placed.pieces).toEqual(pieces.slice(1)));
        } finally {
            kinds.push(newest);
        }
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
                for (const { room, pieces } of house.plan.rooms) {
                    expect(cleanPieces(room, pieces).loose).toEqual([]);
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
        expect(HOUSE_ROOMS.map(({ wire, id }) => `${wire} ${id}`)).toMatchSnapshot("rooms");
        const kinds = HOUSE_KINDS.map(
            ({ id, pieces }, i) => `${i} ${id}: ${pieces.map((piece) => piece.id).join(" ")}`,
        );
        expect(kinds).toMatchSnapshot("furniture");
    });
});
