import { describe, expect, it } from "vitest";

import { ENEMY_BY_ID } from "../content/enemies";
import {
    HOUSE_BONUS_MAX,
    HOUSE_COMFORTS,
    HOUSE_DEED_COST,
    HOUSE_FEASTS,
    HOUSE_FEAST_RUNS,
    HOUSE_RANKS,
    HOUSE_REST_COST,
    HOUSE_REST_RUNS,
    HouseNeed,
} from "../content/house";
import { HOUSE_ROOMS, HOUSE_ROOM_BY_ID } from "../content/houseRooms";
import { MAP_BY_ID } from "../content/maps";
import { StatKey } from "../content/types";
import {
    SavedHouse,
    buyHouse,
    buyPiece,
    buyPlot,
    buyRoom,
    cleanHouse,
    findRoomIndex,
    getActiveComforts,
    getCutOffRooms,
    getFeastGrade,
    getHousePlan,
    getHouseStats,
    getHouseValue,
    getPlanComforts,
    getPlanValue,
    getRoomSide,
    layFeast,
    placeRoom,
    restAtHouse,
    roomAt,
    showPiece,
    storeRoom,
    toggleComfort,
    turnRoom,
    useStyle,
    useUpHouseRun,
} from "./house";
import { SaveData, createSave, migrateSave } from "./save";

function rich(coins = 100_000_000): SaveData & { house: SavedHouse } {
    const save = createSave();
    save.coins = coins;
    expect(buyHouse(save, [2, 3])).toBe(true);
    return save as SaveData & { house: SavedHouse };
}

describe("the house's content", () => {
    it("has ids and numbers of its own for every room, slot and piece", () => {
        const unique = (list: readonly unknown[]) => expect(new Set(list).size).toBe(list.length);
        unique(HOUSE_ROOMS.map((room) => room.id));
        unique(HOUSE_ROOMS.map((room) => room.wire));
        for (const room of HOUSE_ROOMS) {
            unique(room.slots.map((slot) => slot.id));
            // What a code has room for (houseCode.ts)
            expect(room.wire).toBeLessThan(64);
            expect(room.slots.length).toBeLessThan(16);
            for (const slot of room.slots) {
                unique(slot.pieces.map((piece) => piece.id));
                expect(slot.pieces.length).toBeLessThan(32);
                expect(slot.pieces.length).toBeGreaterThan(0);
            }
        }
    });

    it("only asks for what the game has", () => {
        const check = (need: HouseNeed | undefined) => {
            if (need?.kind === "kills") {
                expect(ENEMY_BY_ID.has(need.enemy), need.enemy).toBe(true);
            } else if (need?.kind === "map") {
                expect(MAP_BY_ID.has(need.map), need.map).toBe(true);
            }
        };
        for (const room of HOUSE_ROOMS) {
            check(room.needs);
            room.slots.forEach((slot) => slot.pieces.forEach((piece) => check(piece.needs)));
        }
    });

    it("gives every comfort at every grade, for more the better it is", () => {
        for (const { id } of HOUSE_COMFORTS) {
            const slots = HOUSE_ROOMS.flatMap((room) => room.slots).filter(
                (slot) => slot.comfort === id,
            );
            expect(slots, id).toHaveLength(1);
            const cheapest = [1, 2, 3].map((grade) =>
                Math.min(
                    ...slots[0].pieces
                        .filter((piece) => piece.grade === grade)
                        .map((piece) => piece.cost),
                ),
            );
            expect(cheapest.every(isFinite), id).toBe(true);
            expect(cheapest[0]).toBeLessThan(cheapest[1]);
            expect(cheapest[1]).toBeLessThan(cheapest[2]);
        }
    });

    it("never gives coins: it's somewhere to spend them", () => {
        for (const { grades } of HOUSE_COMFORTS) {
            grades.forEach((bonus) => expect(bonus.greed).toBeUndefined());
        }
        HOUSE_FEASTS.forEach((feast) => expect(feast.bonus.greed).toBeUndefined());
    });
});

describe("buying a house", () => {
    it("takes the deed's price, once", () => {
        const save = createSave();
        save.coins = HOUSE_DEED_COST - 1;
        expect(buyHouse(save, [0, 0])).toBe(false);
        expect(save.house).toBeUndefined();
        save.coins = HOUSE_DEED_COST + 5;
        expect(buyHouse(save, [0, 0])).toBe(true);
        expect(save.coins).toBe(5);
        expect(buyHouse(save, [0, 0])).toBe(false);
    });

    it("starts with a garden and a parlour that lead to each other", () => {
        const { house } = rich();
        const plan = getHousePlan(house);
        expect(plan.rooms.map(({ room }) => room.id)).toEqual(["garden", "parlour"]);
        expect(getRoomSide(plan, plan.rooms[0], "north")).toBe("door");
        expect(getRoomSide(plan, plan.rooms[0], "west")).toBe("open");
        expect(getRoomSide(plan, plan.rooms[1], "west")).toBe("wall");
        expect(getCutOffRooms(plan)).toEqual([]);
    });

    it("is worth what was paid for it", () => {
        const save = rich(20_000_000);
        const spent = () => 20_000_000 - save.coins;
        expect(getHouseValue(save.house)).toBe(spent());
        const kitchen = buyRoom(save, "kitchen", [2, 3]);
        expect(buyPiece(save, kitchen, "stove", "range")).toBe(true);
        expect(buyPiece(save, kitchen, "stove", "firepit")).toBe(true);
        useStyle(save, "fancy");
        useStyle(save, "wood");
        useStyle(save, "fancy");
        buyPlot(save);
        expect(getHouseValue(save.house)).toBe(spent());
        // What's on show leaves out the range, bought but put aside
        const shown = getPlanValue(getHousePlan(save.house));
        expect(shown).toBe(spent() - 25_000);
        storeRoom(save.house, kitchen);
        expect(getHouseValue(save.house)).toBe(spent());
    });

    it("keeps to the plot, the copies a room has and what a piece needs", () => {
        const save = rich();
        // Off a 3 by 3 plot, so it's put away
        const bed = buyRoom(save, "bedroom", [0, 0]);
        expect(save.house.rooms[bed].at).toBeUndefined();
        expect(placeRoom(save.house, bed, 1, 3)).toBe(false);
        buyPlot(save);
        expect(placeRoom(save.house, bed, 1, 3)).toBe(true);
        expect(buyRoom(save, "kitchen")).toBeGreaterThan(0);
        expect(buyRoom(save, "kitchen")).toBe(-1);

        const hall = buyRoom(save, "skill_hall");
        const coins = save.coins;
        expect(buyPiece(save, hall, "head", "vorkath")).toBe(false);
        expect(save.coins).toBe(coins);
        save.enemyKills.vorkath = 5;
        expect(buyPiece(save, hall, "head", "vorkath")).toBe(true);
        expect(buyPiece(save, hall, "head", "vorkath")).toBe(false);
        expect(buyPiece(save, hall, "head", "nothing")).toBe(false);
        expect(buyPiece(save, 99, "head", "vorkath")).toBe(false);
    });

    it("moves rooms about, and always keeps a way in", () => {
        const save = rich();
        const { house } = save;
        const kitchen = buyRoom(save, "kitchen", [2, 3]);
        // Two trade places
        expect(placeRoom(house, kitchen, 3, 3)).toBe(true);
        expect(findRoomIndex(house, 2, 3)).toBe(1);
        expect(findRoomIndex(house, 3, 3)).toBe(kitchen);
        // The only garden stays
        expect(storeRoom(house, 0)).toBe(false);
        storeRoom(house, kitchen);
        expect(placeRoom(house, kitchen, 3, 2)).toBe(false);
        const second = buyRoom(save, "garden", [2, 2]);
        expect(storeRoom(house, 0)).toBe(true);
        expect(storeRoom(house, second)).toBe(false);
    });

    it("finds the rooms no door leads to", () => {
        const save = rich();
        // The kitchen's doors are west and south
        const kitchen = buyRoom(save, "kitchen", [4, 3]);
        const plan = () => getHousePlan(save.house);
        expect(getRoomSide(plan(), roomAt(plan(), 3, 3)!, "east")).toBe("door");
        expect(getCutOffRooms(plan())).toEqual([]);
        turnRoom(save.house, kitchen);
        turnRoom(save.house, kitchen);
        expect(getRoomSide(plan(), roomAt(plan(), 3, 3)!, "east")).toBe("wall");
        expect(getCutOffRooms(plan()).map(({ room }) => room.id)).toEqual(["kitchen"]);
    });
});

describe("what a house does for a run", () => {
    // Every room there is, each comfort's best piece in it
    function furnished(): SaveData & { house: SavedHouse } {
        const save = rich();
        buyPlot(save);
        buyPlot(save);
        const cells = Array.from({ length: 49 }, (_, i) => [i % 7, Math.floor(i / 7)] as const);
        for (const room of HOUSE_ROOMS) {
            const at = cells.find(([x, y]) => findRoomIndex(save.house, x, y) === undefined);
            const index = buyRoom(save, room.id, at);
            for (const slot of room.slots) {
                const best = [...slot.pieces].reverse().find((piece) => !piece.needs);
                if (index >= 0 && best) {
                    expect(buyPiece(save, index, slot.id, best.id)).toBe(true);
                }
            }
        }
        return save;
    }

    it("gives nothing till a comfort's picked, and only what's on show", () => {
        const save = rich();
        const chapel = buyRoom(save, "chapel", [3, 4]);
        expect(toggleComfort(save.house, "altar")).toBe(false);
        buyPiece(save, chapel, "altar", "oak");
        expect(getHouseStats(save).regen).toBe(0);
        expect(toggleComfort(save.house, "altar")).toBe(true);
        expect(getHouseStats(save).regen).toBe(1);
        buyPiece(save, chapel, "altar", "marble");
        expect(getHouseStats(save).regen).toBe(3);
        showPiece(save.house, chapel, "altar", "oak");
        expect(getHouseStats(save).regen).toBe(1);
        // Put away, with its altar in it
        storeRoom(save.house, chapel);
        expect(getHouseStats(save).regen).toBe(0);
        placeRoom(save.house, chapel, 3, 4);
        toggleComfort(save.house, "altar");
        expect(getHouseStats(save).regen).toBe(0);
    });

    it("has room for as many comforts as its rank, the latest picked staying", () => {
        const save = furnished();
        const rank = HOUSE_RANKS[HOUSE_RANKS.length - 1];
        expect(getHouseValue(save.house)).toBeGreaterThan(rank.value);
        expect(getPlanComforts(getHousePlan(save.house))).toHaveLength(HOUSE_COMFORTS.length);
        for (const id of ["altar", "pool", "ring", "bed"] as const) {
            toggleComfort(save.house, id);
        }
        expect(getActiveComforts(save.house).map(({ id }) => id)).toEqual(["pool", "ring", "bed"]);
    });

    it("cooks a feast its stove can, for a few runs", () => {
        const save = rich();
        const kitchen = buyRoom(save, "kitchen", [2, 3]);
        buyPiece(save, kitchen, "stove", "small_oven");
        expect(getFeastGrade(getHousePlan(save.house))).toBe(0);
        expect(layFeast(save, "stew")).toBe(false);
        const dining = buyRoom(save, "dining", [4, 3]);
        buyPiece(save, dining, "table", "wooden");
        expect(layFeast(save, "banquet")).toBe(false);
        const before = save.coins;
        expect(layFeast(save, "roast")).toBe(true);
        expect(before - save.coins).toBe(1_200);
        for (let run = 0; run < HOUSE_FEAST_RUNS; run++) {
            expect(getHouseStats(save).might).toBeCloseTo(0.04);
            useUpHouseRun(save);
        }
        expect(getHouseStats(save).might).toBe(0);
        expect(save.house.feast).toBeUndefined();
    });

    it("lends a comfort to a guest, once a day and house or no house", () => {
        const plan = getHousePlan(furnished().house);
        const guest = createSave();
        expect(restAtHouse(guest, plan, "ring", "2026-12-24")).toBe(false);
        guest.coins = 1_000;
        expect(restAtHouse(guest, plan, "ring", "2026-12-24")).toBe(true);
        expect(guest.coins).toBe(1_000 - HOUSE_REST_COST);
        expect(getHouseStats(guest).might).toBeCloseTo(0.08);
        expect(restAtHouse(guest, plan, "bed", "2026-12-24")).toBe(false);
        for (let run = 0; run < HOUSE_REST_RUNS; run++) {
            useUpHouseRun(guest);
        }
        expect(getHouseStats(guest).might).toBe(0);
        expect(restAtHouse(guest, plan, "bed", "2026-12-25")).toBe(true);
    });

    it("stays within the most a house can give", () => {
        const save = furnished();
        for (const { id } of HOUSE_COMFORTS) {
            toggleComfort(save.house, id);
            layFeast(save, "banquet");
            save.houseRest = { comfort: id, grade: 3, runs: 1 };
            for (const [key, value] of Object.entries(getHouseStats(save))) {
                expect(value).toBeLessThanOrEqual(HOUSE_BONUS_MAX[key as StatKey] + 1e-9);
            }
        }
    });
});

describe("a house in a save", () => {
    it("comes back as it was", () => {
        const save = rich();
        const chapel = buyRoom(save, "chapel", [3, 4]);
        turnRoom(save.house, chapel);
        buyPiece(save, chapel, "altar", "gilded");
        toggleComfort(save.house, "altar");
        useStyle(save, "twisted");
        buyRoom(save, "study");
        save.houseRest = { comfort: "bed", grade: 2, runs: 2 };
        save.houseRested = "2026-12-24";
        save.house.listed = { key: "a".repeat(32), tips: 300 };
        const loaded = migrateSave(JSON.parse(JSON.stringify(save)));
        expect(loaded.house).toEqual(save.house);
        expect(loaded.houseRest).toEqual(save.houseRest);
        expect(loaded.houseRested).toBe(save.houseRested);
    });

    it("has none in a save without one", () => {
        expect(migrateSave({ version: 13, coins: 5 }).house).toBeUndefined();
        for (const junk of [null, 3, "house", [], {}, { rooms: 4 }]) {
            expect(cleanHouse(junk)).toBeUndefined();
        }
    });

    it("mends one that's been tampered with", () => {
        const house = cleanHouse({
            name: ["<b>", 2],
            style: "twisted",
            styles: ["nonsense", 4, "fancy", "fancy"],
            land: "prifddinas",
            plot: 40,
            rooms: [
                { id: "parlour", at: [3, 3] },
                { id: "garden", at: [9, 9] },
                { id: "kitchen", at: [3, 3], turn: 77, owned: { stove: ["range", "range", 3] } },
                { id: "kitchen", at: [2, 3] },
                { id: "vault" },
                null,
                { id: "study", at: [2, "3"], slots: { lectern: "marble" }, owned: [] },
            ],
            comforts: ["altar", "greed", "altar"],
            feast: { id: "banquet", runs: 900 },
            listed: { key: "short", tips: -4 },
        })!;
        expect(house.name).toEqual([0, 0]);
        expect(house.style).toBe("wood");
        expect(house.styles).toEqual(["fancy"]);
        expect(house.plot).toBe(3);
        expect(house.land).toBe("rimmington");
        expect(house.rooms.map((room) => room.id)).toEqual([
            "garden",
            "parlour",
            "kitchen",
            "study",
        ]);
        // Its cell was taken, and it only has what it owns on show
        expect(house.rooms[2]).toEqual({
            id: "kitchen",
            turn: 3,
            owned: { stove: ["range"] },
            slots: {},
        });
        expect(house.rooms[3]).toEqual({ id: "study" });
        expect(house.comforts).toEqual(["altar"]);
        expect(house.feast).toEqual({ id: "banquet", runs: HOUSE_FEAST_RUNS });
        expect(house.listed).toBeUndefined();
        expect(getCutOffRooms(getHousePlan(house))).toEqual([]);
        // Garden put back when a save has none down
        const locked = cleanHouse({ rooms: [{ id: "garden" }, { id: "parlour", at: [2, 2] }] })!;
        expect(locked.rooms[0].at).toBeDefined();
        expect(HOUSE_ROOM_BY_ID.get(locked.rooms[0].id)!.outdoors).toBe(true);
    });
});
