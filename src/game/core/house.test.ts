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
    MAX_HOUSE_PIECES,
    PlacedPiece,
} from "../content/house";
import { HOUSE_KINDS, getPieceKey } from "../content/houseFurniture";
import { HOUSE_ROOMS, HOUSE_ROOM_BY_ID } from "../content/houseRooms";
import { MAP_BY_ID } from "../content/maps";
import { StatKey } from "../content/types";
import {
    SavedHouse,
    buyHouse,
    buyPlot,
    buyRoom,
    cleanHouse,
    countPieces,
    countStored,
    emptyRoom,
    faceRoom,
    findFacing,
    findFreeCell,
    findFurnishProblem,
    findRoomIndex,
    furnishRoom,
    getActiveComforts,
    getCutOffRooms,
    getFeastGrade,
    getFurnishCost,
    getHouseFill,
    getHousePlan,
    getHouseStats,
    getHouseValue,
    getPlanComforts,
    getPlanValue,
    getRoomSide,
    hasDoorwayTo,
    layFeast,
    markFurniture,
    movePiece,
    moveRoom,
    placeRoom,
    putPiece,
    restAtHouse,
    roomAt,
    storePiece,
    storeRoom,
    toggleComfort,
    tryPiece,
    turnRoom,
    undoFurniture,
    useStyle,
    useUpHouseRun,
} from "./house";
import { findSpot } from "./houseSamples";
import { SaveData, createSave, migrateSave } from "./save";

function rich(coins = 100_000_000): SaveData & { house: SavedHouse } {
    const save = createSave();
    save.coins = coins;
    expect(buyHouse(save, [2, 3])).toBe(true);
    return save as SaveData & { house: SavedHouse };
}

describe("the house's content", () => {
    it("has ids and numbers of its own for every room, kind and piece", () => {
        const unique = (list: readonly unknown[]) => expect(new Set(list).size).toBe(list.length);
        unique(HOUSE_ROOMS.map((room) => room.id));
        unique(HOUSE_ROOMS.map((room) => room.wire));
        unique(HOUSE_KINDS.map((kind) => kind.id));
        // What a code has room for (houseCode.ts)
        HOUSE_ROOMS.forEach((room) => expect(room.wire).toBeLessThan(64));
        expect(HOUSE_KINDS.length).toBeLessThan(256);
        for (const { pieces, rooms, id } of HOUSE_KINDS) {
            unique(pieces.map((piece) => piece.id));
            expect(pieces.length).toBeLessThan(32);
            expect(pieces.length).toBeGreaterThan(0);
            expect(rooms.length, id).toBeGreaterThan(0);
            rooms.forEach((room) => expect(HOUSE_ROOM_BY_ID.has(room), id).toBe(true));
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
        HOUSE_ROOMS.forEach((room) => check(room.needs));
        HOUSE_KINDS.forEach((kind) => kind.pieces.forEach((piece) => check(piece.needs)));
    });

    it("gives every comfort at every grade, for more the better it is", () => {
        for (const { id } of HOUSE_COMFORTS) {
            const kinds = HOUSE_KINDS.filter(({ comfort }) => comfort === id);
            expect(kinds, id).toHaveLength(1);
            const cheapest = [1, 2, 3].map((grade) =>
                Math.min(
                    ...kinds[0].pieces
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
        expect(putPiece(save, kitchen, ["stove.range", 0, 0])).toBe(true);
        expect(putPiece(save, kitchen, ["rug.red", 3, 3, 0, 3, 2])).toBe(true);
        useStyle(save, "fancy");
        useStyle(save, "wood");
        useStyle(save, "fancy");
        buyPlot(save);
        expect(getHouseValue(save.house)).toBe(spent());
        expect(getPlanValue(getHousePlan(save.house))).toBe(spent());
        // What's in a room leaves out the range once it's put away
        storePiece(save.house, kitchen, 0);
        expect(getHouseValue(save.house)).toBe(spent());
        expect(getPlanValue(getHousePlan(save.house))).toBe(spent() - 25_000);
        storeRoom(save.house, kitchen);
        expect(getHouseValue(save.house)).toBe(spent());
    });

    it("keeps to the plot and the copies a room has", () => {
        const save = rich();
        // Off a 3 by 3 plot, so it's put away
        const bed = buyRoom(save, "bedroom", [0, 0]);
        expect(save.house.rooms[bed].at).toBeUndefined();
        expect(placeRoom(save.house, bed, 1, 3)).toBe(false);
        buyPlot(save);
        expect(placeRoom(save.house, bed, 1, 3)).toBe(true);
        expect(buyRoom(save, "kitchen")).toBeGreaterThan(0);
        expect(buyRoom(save, "kitchen")).toBe(-1);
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

    it("turns a room to a doorway, and leaves one that has a way in as it is", () => {
        const save = rich();
        const plan = () => getHousePlan(save.house);
        const room = HOUSE_ROOM_BY_ID.get("kitchen")!;
        const on = (x: number, y: number, turn: number) => ({ room, x, y, turn, pieces: [] });
        // The parlour's doorways are west, south and east
        expect(hasDoorwayTo(plan(), 4, 3)).toBe(true);
        expect(hasDoorwayTo(plan(), 3, 4)).toBe(false);
        expect(findFacing(plan(), on(4, 3, 0))).toBe(0);
        const turned = findFacing(plan(), on(4, 3, 2));
        expect(turned).not.toBe(2);
        const kitchen = buyRoom(save, "kitchen", [4, 3], turned);
        expect(save.house.rooms[kitchen].turn ?? 0).toBe(turned);
        expect(getCutOffRooms(plan())).toEqual([]);
        // With no doorway to turn to it stays as it was asked for
        expect(findFacing(plan(), on(3, 4, 2))).toBe(2);
        // One that's facing the wrong way already
        while (getCutOffRooms(plan()).length === 0) {
            turnRoom(save.house, kitchen);
        }
        faceRoom(save.house, kitchen);
        expect(getCutOffRooms(plan())).toEqual([]);
    });

    it("moves a room and turns both that changed places to a doorway", () => {
        const save = rich();
        const kitchen = buyRoom(save, "kitchen", [4, 3]);
        const bedroom = buyRoom(save, "bedroom", [2, 3]);
        faceRoom(save.house, bedroom);
        expect(moveRoom(save.house, kitchen, 2, 3)).toBe(true);
        expect(save.house.rooms[bedroom].at).toEqual([4, 3]);
        expect(getCutOffRooms(getHousePlan(save.house))).toEqual([]);
        expect(moveRoom(save.house, kitchen, 0, 0)).toBe(false);
    });

    it("finds an empty square a doorway leads to, while there's one", () => {
        const save = rich();
        const plan = () => getHousePlan(save.house);
        const room = HOUSE_ROOM_BY_ID.get("bedroom")!;
        const cell = findFreeCell(plan(), room)!;
        expect(hasDoorwayTo(plan(), ...cell)).toBe(true);
        expect(roomAt(plan(), ...cell)).toBeUndefined();
        // Gardens on every square that's left
        for (let i = 0; i < 7; i++) {
            const next = findFreeCell(plan(), room);
            expect(next).toBeDefined();
            save.house.rooms.push({ id: "garden", at: [...next!] });
        }
        expect(findFreeCell(plan(), room)).toBeUndefined();
    });
});

describe("furnishing", () => {
    it("fences a garden in on every side but one that a room's only way in is over", () => {
        const save = rich();
        // It comes with the fences
        buyRoom(save, "formal_garden");
        // The deed's: a garden, with the parlour north of it
        expect(putPiece(save, 0, ["fence.picket", 0, 7, 1, 8])).toBe(false);
        expect(tryPiece(save, 0, ["fence.picket", 0, 7, 1, 8]).problem).toBe("way");
        expect(putPiece(save, 0, ["fence.picket", 0, 0, 0, 8])).toBe(true);
        expect(putPiece(save, 0, ["fence.picket", 0, 0, 3, 8])).toBe(true);
        expect(putPiece(save, 0, ["fence.picket", 7, 0, 2, 8])).toBe(true);
        const plan = () => getHousePlan(save.house);
        expect(getCutOffRooms(plan())).toEqual([]);
        // Turned, its open side's to the east, and there's no way to the parlour
        turnRoom(save.house, 0);
        expect(getCutOffRooms(plan()).map(({ room }) => room.id)).toEqual(["parlour"]);
        turnRoom(save.house, 0, 3);
        // One that's shut off from there but open to the country has a way round to it, unless
        // the first is fenced in
        const save2 = rich();
        buyRoom(save2, "garden", [2, 2]);
        expect(getCutOffRooms(getHousePlan(save2.house))).toEqual([]);
        buyRoom(save, "garden", [2, 2]);
        expect(getCutOffRooms(plan()).map(({ room }) => room.id)).toEqual(["garden"]);
    });

    it("sells every kind whatever rooms there are, for any of them, and each one by itself", () => {
        const save = rich();
        // Nothing's out of reach of a new house but what has to be won first
        for (const kind of HOUSE_KINDS) {
            for (const piece of kind.pieces.filter(({ needs }) => !needs)) {
                const problem = findFurnishProblem(save, 1, [getPieceKey(kind, piece), 0, 0]);
                expect(["need", "coins"], getPieceKey(kind, piece)).not.toContain(problem);
            }
        }
        const throne: PlacedPiece = ["throne.oak", 3, 6, 2];
        const hall = buyRoom(save, "throne");
        const before = save.coins;
        expect(putPiece(save, 1, throne)).toBe(true);
        expect(putPiece(save, 1, ["throne.oak", 4, 6, 2])).toBe(true);
        expect(before - save.coins).toBe(20_000);
        expect(putPiece(save, hall, ["chair.oak", 0, 0])).toBe(true);
        expect(putPiece(save, 1, ["throne.oak", 4, 6, 2])).toBe(false);
        expect(putPiece(save, 99, ["throne.oak", 0, 0])).toBe(false);
    });

    it("asks for what a trophy's won with, and for the coins", () => {
        const save = rich(200_000);
        const hall = buyRoom(save, "skill_hall");
        const head: PlacedPiece = ["head.vorkath", 6, 7];
        expect(findFurnishProblem(save, hall, head)).toBe("need");
        save.enemyKills.vorkath = 5;
        expect(findFurnishProblem(save, hall, head)).toBeUndefined();
        save.coins = 10;
        expect(findFurnishProblem(save, hall, head)).toBe("coins");
        expect(putPiece(save, hall, head)).toBe(false);
        expect(save.coins).toBe(10);
    });

    it("moves, turns and swaps what's there for only what's more, and stores the rest", () => {
        const save = rich();
        putPiece(save, 1, ["rug.red", 2, 2, 0, 3, 3]);
        const before = save.coins;
        const paid = () => before - save.coins;
        expect(putPiece(save, 1, ["rug.red", 0, 0, 0, 3, 3], 0)).toBe(true);
        expect(paid()).toBe(0);
        expect(putPiece(save, 1, ["rug.red", 0, 0, 0, 4, 3], 0)).toBe(true);
        expect(paid()).toBe(3 * 75);
        expect(putPiece(save, 1, ["rug.red", 0, 0, 0, 2, 2], 0)).toBe(true);
        expect(countStored(save.house, "rug.red")).toBe(8);
        // Out of storage before it's bought
        expect(putPiece(save, 1, ["rug.red", 4, 4, 0, 3, 3])).toBe(true);
        expect(paid()).toBe(4 * 75);
        expect(save.house.stored).toBeUndefined();
        expect(putPiece(save, 1, ["rug.brown", 4, 4, 0, 3, 3], 1)).toBe(true);
        expect(paid()).toBe(4 * 75 + 90);
        expect(save.house.stored).toEqual({ "rug.red": 9 });
        expect(save.house.rooms[1].pieces).toEqual([
            ["rug.red", 0, 0, 0, 2, 2],
            ["rug.brown", 4, 4, 0, 3, 3],
        ]);
    });

    it("moves a piece from room to room, and leaves it be where it won't go", () => {
        const save = rich();
        putPiece(save, 1, ["chair.oak", 2, 2]);
        putPiece(save, 1, ["chair.oak", 3, 2]);
        const before = save.coins;
        const first = { room: 1, piece: 0 };
        expect(movePiece(save, first, 0, ["chair.oak", 9, 2])).toBe(false);
        expect(save.house.rooms[1].pieces).toEqual([
            ["chair.oak", 2, 2],
            ["chair.oak", 3, 2],
        ]);
        expect(movePiece(save, { room: 1, piece: 7 }, 0, ["chair.oak", 1, 2])).toBe(false);
        // It's paid for, however little there is to spend
        save.coins = 0;
        expect(tryPiece(save, 0, ["chair.oak", 1, 2, 5], first)).toEqual({ cost: 0 });
        expect(movePiece(save, first, 0, ["chair.oak", 1, 2, 5])).toBe(true);
        expect(movePiece(save, first, 1, ["chair.oak", 4, 4])).toBe(true);
        expect(save.house.rooms[0].pieces).toEqual([["chair.oak", 1, 2, 5]]);
        expect(save.house.rooms[1].pieces).toEqual([["chair.oak", 4, 4]]);
        expect(save.house.stored).toBeUndefined();
        expect(save.coins).toBe(0);
        // Swapped for another on the way, which is bought, and the old one's kept
        const armchair: PlacedPiece = ["chair.teak_armchair", 5, 5];
        const { cost, problem } = tryPiece(save, 1, armchair, { room: 0, piece: 0 });
        expect(problem).toBe("coins");
        save.coins = before;
        expect(movePiece(save, { room: 0, piece: 0 }, 1, armchair)).toBe(true);
        expect(save.coins).toBe(before - cost);
        expect(save.house.stored).toEqual({ "chair.oak": 1 });
    });

    it("furnishes an empty room as it comes, with what's stored first", () => {
        const save = rich();
        const before = getHouseValue(save.house);
        const parlour = HOUSE_ROOM_BY_ID.get("parlour")!;
        const cost = getFurnishCost(save.house, parlour);
        const coins = save.coins;
        expect(furnishRoom(save, 1)).toBe(true);
        expect(coins - save.coins).toBe(cost);
        expect(getHouseValue(save.house)).toBe(before + cost);
        expect(furnishRoom(save, 1)).toBe(false);
        expect(emptyRoom(save.house, 1)).toBe(true);
        expect(getHouseValue(save.house)).toBe(before + cost);
        expect(getFurnishCost(save.house, parlour)).toBe(0);
        expect(furnishRoom(save, 1)).toBe(true);
        expect(coins - save.coins).toBe(cost);
        expect(save.house.stored).toBeUndefined();
    });

    it("goes back to how it was, coins and all", () => {
        const save = rich();
        putPiece(save, 1, ["chair.oak", 2, 2]);
        const was = JSON.stringify(save);
        const mark = markFurniture(save);
        putPiece(save, 1, ["chair.teak_armchair", 2, 2], 0);
        putPiece(save, 0, ["tree.oak", 0, 0]);
        storePiece(save.house, 0, 0);
        expect(undoFurniture(save, mark)).toBe(true);
        expect(JSON.stringify(save)).toBe(was);
        // Not over a change to the rooms
        const later = markFurniture(save);
        save.house.rooms.reverse();
        expect(undoFurniture(save, later)).toBe(false);
    });

    it("has room for so many pieces in all, counting the rooms on the plan", () => {
        const save = rich();
        buyPlot(save);
        buyPlot(save);
        const row = (index: number, count: number) => {
            save.house.rooms[index].pieces = Array.from({ length: count }, (_, i) => [
                "flowers.roses",
                i % 8,
                Math.floor(i / 8),
            ]);
        };
        row(0, MAX_HOUSE_PIECES - 1);
        const study = buyRoom(save, "study", [0, 0]);
        expect(putPiece(save, study, ["chair.oak", 0, 0])).toBe(true);
        expect(findFurnishProblem(save, 1, ["chair.oak", 0, 0])).toBe("house");
        // Turned where it is, it's no more
        expect(putPiece(save, study, ["chair.oak", 0, 0, 2], 0)).toBe(true);
        storeRoom(save.house, study);
        expect(countPieces(save.house)).toBe(MAX_HOUSE_PIECES - 1);
        expect(putPiece(save, 1, ["chair.oak", 0, 0])).toBe(true);
        expect(placeRoom(save.house, study, 0, 0)).toBe(false);
        storePiece(save.house, 1, 0);
        expect(placeRoom(save.house, study, 0, 0)).toBe(true);
    });
});

describe("how much there is to draw of a house", () => {
    const fit = (id: string, key: string, most: number) => {
        const room = HOUSE_ROOM_BY_ID.get(id)!;
        const pieces: PlacedPiece[] = [];
        for (let i = 0; i < most; i++) {
            const piece = findSpot(room, pieces, key, [0, 1, 2, 3]);
            if (!piece) {
                break;
            }
            pieces.push(piece);
        }
        return pieces;
    };

    it("leaves room for every room as it comes, twice over", () => {
        const save = rich();
        const house = {
            ...save.house,
            rooms: HOUSE_ROOMS.map(({ id, furnished }, i): SavedHouse["rooms"][number] => ({
                id,
                at: [i % 7, Math.floor(i / 7)],
                pieces: [...furnished],
            })),
        };
        expect(getHouseFill(house)).toBeLessThan(0.5);
    });

    it("stops at what a phone can draw, and lets what's there be moved", () => {
        const save = rich();
        const rings = fit("parlour", "ring.combat", 4);
        expect(rings.length).toBeGreaterThan(0);
        save.house.rooms[1].pieces = rings;
        expect(findFurnishProblem(save, 0, ["chair.oak", 0, 0])).toBeUndefined();
        for (let i = 0; getHouseFill(save.house) < 1; i++) {
            save.house.rooms.push({ id: "study", at: [i, 6], pieces: rings });
        }
        expect(countPieces(save.house)).toBeLessThan(MAX_HOUSE_PIECES / 4);
        expect(findFurnishProblem(save, 0, ["chair.oak", 0, 0])).toBe("house");
        const [key, x, y] = rings[0];
        expect(findFurnishProblem(save, 1, [key, x, y, 2], 0)).toBeUndefined();
        // Nor does furnishing it as it comes
        expect(furnishRoom(save, buyRoom(save, "gallery"))).toBe(false);
    });
});

describe("what a house does for a run", () => {
    // Every room there is, and every comfort's best piece, wherever there's room for it
    function furnished(): SaveData & { house: SavedHouse } {
        const save = rich();
        buyPlot(save);
        buyPlot(save);
        const cells = Array.from({ length: 49 }, (_, i) => [i % 7, Math.floor(i / 7)] as const);
        for (const room of HOUSE_ROOMS) {
            const at = cells.find(([x, y]) => findRoomIndex(save.house, x, y) === undefined);
            buyRoom(save, room.id, at);
        }
        const kinds = HOUSE_KINDS.filter(({ comfort, use }) => comfort || use);
        kinds.forEach((kind, i) => {
            const best = [...kind.pieces].reverse().find((piece) => !piece.needs)!;
            const room = save.house.rooms.length - 1 - i;
            // Clear of the walls, or on one with no door in it
            const at = kind.place.on === "wall" ? [1, 7, 1] : [1, 1];
            const piece = [getPieceKey(kind, best), ...at] as unknown as PlacedPiece;
            expect(putPiece(save, room, piece), `${kind.id} ${room}`).toBe(true);
        });
        return save;
    }

    it("gives nothing till a comfort's picked, and only what's in a room", () => {
        const save = rich();
        const chapel = buyRoom(save, "chapel", [3, 4]);
        expect(toggleComfort(save.house, "altar")).toBe(false);
        putPiece(save, chapel, ["altar.oak", 3, 5]);
        expect(getHouseStats(save).regen).toBe(0);
        expect(toggleComfort(save.house, "altar")).toBe(true);
        expect(getHouseStats(save).regen).toBe(1);
        // The best there is counts, in whichever room, and once
        putPiece(save, 1, ["altar.marble", 3, 5]);
        putPiece(save, 1, ["altar.marble", 3, 3]);
        expect(getHouseStats(save).regen).toBe(3);
        emptyRoom(save.house, 1);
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
        putPiece(save, kitchen, ["stove.small_oven", 0, 0]);
        expect(getFeastGrade(getHousePlan(save.house))).toBe(0);
        expect(layFeast(save, "stew")).toBe(false);
        const dining = buyRoom(save, "dining", [4, 3]);
        putPiece(save, dining, ["dining_table.wooden", 2, 3]);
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
        putPiece(save, chapel, ["altar.gilded", 3, 5]);
        putPiece(save, chapel, ["rug.red", 2, 0, 0, 4, 4]);
        putPiece(save, 1, ["chair.oak", 1, 1, 5]);
        putPiece(save, 1, ["chair.oak", 2, 1]);
        storePiece(save.house, 1, 1);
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
                {
                    id: "kitchen",
                    at: [3, 3],
                    turn: 77,
                    pieces: [
                        ["stove.range", 0, 0, 0, "x"],
                        ["stove.range", 0, 1],
                        ["sink.gold", 90, -4, 2.5],
                        ["stove.nuclear", 4, 4],
                        ["rug.red", 2, 2, 0, 2, 2, "more"],
                        "stove.range",
                        [],
                    ],
                },
                { id: "kitchen", at: [2, 3] },
                { id: "vault" },
                null,
                { id: "study", at: [2, "3"], pieces: { lectern: "marble" } },
            ],
            stored: { "chair.oak": 2.7, "chair.fine": 3, "bench.oak": -1, "rug.red": "many" },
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
        // Its cell was taken, and what can't stand where it says goes into storage
        expect(house.rooms[2]).toEqual({
            id: "kitchen",
            turn: 3,
            pieces: [
                ["stove.range", 0, 1],
                ["rug.red", 2, 2, 0, 2, 2],
            ],
        });
        expect(house.stored).toEqual({ "chair.oak": 2, "stove.range": 1, "sink.gold": 1 });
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
