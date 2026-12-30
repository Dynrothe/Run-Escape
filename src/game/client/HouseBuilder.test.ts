import { describe, expect, it } from "vitest";

import { SavedHouse, buyHouse, buyPlot, buyRoom, countStored } from "../core/house";
import { SaveData, createSave } from "../core/save";
import { getCellCorner } from "../scaperune/house";
import { HouseBuilder } from "./HouseBuilder";

// A garden, and the parlour north of it with nothing in it
function start(coins = 1_000_000) {
    const save = createSave() as SaveData & { house: SavedHouse };
    save.coins = 100_000_000;
    buyHouse(save, [2, 3]);
    save.coins = coins;
    delete save.house.rooms[1].pieces;
    const builder: HouseBuilder = new HouseBuilder(
        () => save,
        (change) => {
            const changed = change(save);
            builder.onBuilt();
            return changed;
        },
        () => {},
    );
    const [x, y] = save.house.rooms[1].at!;
    const corner = getCellCorner(x, y);
    const at = (tileX: number, tileY: number) =>
        [corner.x + tileX + 0.5, corner.y + tileY + 0.5] as const;
    const pieces = () => save.house.rooms[1].pieces ?? [];
    return { save, builder, cell: [x, y] as const, at, pieces };
}

describe("furnishing a house", () => {
    it("puts new furniture down where it's held, for its price, and holds another", () => {
        const { save, builder, cell, at, pieces } = start();
        expect(builder.take("chair.oak", ...cell)).toBe(true);
        const { cost } = builder.getHandView()!;
        expect(cost).toBeGreaterThan(0);
        builder.pointAt(...at(2, 5));
        builder.turn();
        expect(builder.place()).toBe(true);
        expect(pieces()).toEqual([["chair.oak", 2, 5, 4]]);
        expect(save.coins).toBe(1_000_000 - cost);
        // Not a second in the same place
        expect(builder.getHandView()).toMatchObject({ resting: true });
        expect(builder.place()).toBe(false);
        builder.pointAt(...at(3, 5));
        expect(builder.getHandView()).toMatchObject({ resting: false });
        expect(builder.place()).toBe(true);
        expect(pieces()).toHaveLength(2);
        expect(save.coins).toBe(1_000_000 - cost * 2);
    });

    it("says why it can't go somewhere, and keeps hold of it", () => {
        const { save, builder, cell, at, pieces } = start();
        builder.take("chair.oak", ...cell);
        builder.pointAt(...at(2, 5));
        builder.place();
        builder.pointAt(...at(3, 5));
        builder.pointAt(...at(2, 5));
        expect(builder.getHandView()!.problem).toBe("taken");
        expect(builder.place()).toBe(false);
        expect(builder.hand).toBeDefined();
        builder.drop();
        save.coins = 0;
        builder.take("chair.oak", ...cell);
        expect(builder.getHandView()!.problem).toBe("coins");
        expect(builder.place()).toBe(false);
        expect(pieces()).toHaveLength(1);
    });

    it("moves a piece for nothing, puts it back if it's let go of, and undoes it all", () => {
        const { save, builder, cell, at, pieces } = start();
        builder.take("chair.oak", ...cell);
        builder.pointAt(...at(2, 5));
        builder.place();
        builder.drop();
        const { coins } = save;
        const press = (x: number, y: number) =>
            builder.pickAt(() => ({ x: at(x, y)[0], y: at(x, y)[1] }));
        // Once to pick it, again to take it up
        expect(press(2, 5)).toBe(true);
        expect(builder.hand).toBeUndefined();
        expect(builder.picked).toEqual({ room: 1, piece: 0 });
        press(2, 5);
        expect(builder.getHandView()).toMatchObject({ moving: true, cost: 0 });
        builder.pointAt(...at(6, 1));
        builder.drop();
        expect(pieces()).toEqual([["chair.oak", 2, 5]]);
        press(2, 5);
        press(2, 5);
        builder.pointAt(...at(6, 1));
        expect(builder.place()).toBe(true);
        expect(pieces()).toEqual([["chair.oak", 6, 1]]);
        expect(save.coins).toBe(coins);
        expect(press(4, 4)).toBe(false);

        expect(builder.undo()).toBe(true);
        expect(pieces()).toEqual([["chair.oak", 2, 5]]);
        expect(builder.undo()).toBe(true);
        expect(pieces()).toEqual([]);
        expect(save.coins).toBe(1_000_000);
        expect(countStored(save.house, "chair.oak")).toBe(0);
        expect(builder.canUndo).toBe(false);
    });

    it("takes hold of what's pointed at, and has nothing to undo if it goes back there", () => {
        const { builder, cell, at, pieces } = start();
        builder.take("chair.oak", ...cell);
        builder.pointAt(...at(2, 5));
        builder.place();
        builder.drop();
        builder.undo();
        expect(builder.canUndo).toBe(false);
        builder.take("chair.oak", ...cell);
        builder.pointAt(...at(2, 5));
        builder.place();
        builder.drop();
        expect(builder.grab(builder.findPiece(() => ({ x: at(2, 5)[0], y: at(2, 5)[1] }))!)).toBe(
            true,
        );
        expect(builder.getHandView()).toMatchObject({ moving: true });
        builder.pointAt(...at(4, 4));
        builder.pointAt(...at(2, 5));
        builder.place();
        expect(builder.hand).toBeUndefined();
        expect(pieces()).toEqual([["chair.oak", 2, 5]]);
        // Only the chair itself is left to undo
        builder.undo();
        expect(pieces()).toEqual([]);
        expect(builder.canUndo).toBe(false);
    });

    it("carries a piece into the next room, in that room's own turn", () => {
        const { save, builder, cell, at } = start();
        buyPlot(save);
        const study = buyRoom(save, "study", [cell[0] + 1, cell[1]]);
        save.house.rooms[study].turn = 1;
        builder.take("chair.oak", ...cell);
        builder.pointAt(...at(1, 1));
        builder.place();
        builder.drop();
        builder.pick({ room: 1, piece: 0 });
        builder.takePicked();
        // Eight tiles on is the study's
        builder.pointAt(...at(9, 2));
        expect(builder.place()).toBe(true);
        expect(save.house.rooms[1].pieces ?? []).toEqual([]);
        expect(save.house.rooms[study].pieces).toHaveLength(1);
        const [locs] = builder.getGhosts().map((ghost) => ghost.locs);
        expect([locs[0].x + 0.5, locs[0].y + 0.5]).toEqual([...at(9, 2)]);
    });

    it("stretches a rug from corner to corner, and no further than the room", () => {
        const { builder, cell, at, pieces } = start();
        builder.take("rug.brown", ...cell);
        builder.stretch(...at(6, 2), ...at(2, 4));
        builder.place();
        builder.drop();
        expect(pieces()).toEqual([["rug.brown", 2, 2, 0, 5, 3]]);
        builder.undo();
        builder.take("rug.brown", ...cell);
        builder.stretch(...at(5, 5), ...at(12, 12));
        expect(builder.place()).toBe(true);
        expect(pieces()).toEqual([["rug.brown", 5, 5, 0, 3, 3]]);
    });

    it("steps by the tile with the keys, and round the walls for what hangs", () => {
        const { builder, cell } = start();
        builder.take("chair.oak", ...cell);
        const before = builder.getHandSpot()!;
        builder.steer(0, 1, 0);
        expect(builder.getHandSpot()!.x).toBe(before.x + 1);
        // Held, it waits before the next
        builder.steer(50, 1, 0);
        expect(builder.getHandSpot()!.x).toBe(before.x + 1);
        builder.steer(1_000, 1, 0);
        expect(builder.getHandSpot()!.x).toBe(before.x + 2);

        expect(builder.take("curtains.plain", ...cell)).toBe(true);
        const turns = Array.from({ length: 4 }, () => {
            const [{ locs }] = builder.getGhosts();
            builder.turn();
            return locs[0].rotation;
        });
        expect(new Set(turns).size).toBe(4);
    });
});
