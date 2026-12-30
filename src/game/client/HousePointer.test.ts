// @vitest-environment jsdom
import { SavedHouse, buyHouse, putPiece } from "../core/house";
import { SaveData, createSave } from "../core/save";
import { getCellCorner } from "../scaperune/house";
import { HouseBuilder } from "./HouseBuilder";
import { HousePointer } from "./HousePointer";

// A parlour with a chair in it, under a canvas where a tile is TILE pixels
const TILE = 20;

function start() {
    const save = createSave() as SaveData & { house: SavedHouse };
    save.coins = 1_000_000;
    buyHouse(save, [0, 0]);
    delete save.house.rooms[1].pieces;
    putPiece(save, 1, ["chair.oak", 2, 5]);
    const builder: HouseBuilder = new HouseBuilder(
        () => save,
        (change) => change(save),
        () => {},
    );
    const canvas = document.createElement("canvas");
    const place = vi.fn(() => void builder.place());
    const pointer = new HousePointer(canvas, builder, {
        cast: (x, y) => ({ x: x / TILE, y: y / TILE }),
        place,
        drop: () => void builder.drop(),
        changed: () => {},
    });
    const [cellX, cellY] = save.house.rooms[1].at!;
    const corner = getCellCorner(cellX, cellY);
    const send = (type: string, x: number, y: number, pointerType = "mouse") =>
        canvas.dispatchEvent(
            Object.assign(
                new MouseEvent(type, {
                    clientX: (corner.x + x + 0.5) * TILE,
                    clientY: (corner.y + y + 0.5) * TILE,
                }),
                { pointerId: 1, pointerType },
            ),
        );
    const pieces = () => save.house.rooms[1].pieces ?? [];
    return { save, builder, canvas, pointer, place, send, pieces };
}

describe("the mouse on a house's furniture", () => {
    it("drags a piece straight to where it's to go, and says it can", () => {
        const { builder, canvas, send, pieces } = start();
        send("pointermove", 4, 4);
        expect(canvas.style.cursor).toBe("");
        send("pointermove", 2, 5);
        expect(canvas.style.cursor).toBe("grab");
        send("pointerdown", 2, 5);
        send("pointermove", 4, 4);
        expect(canvas.style.cursor).toBe("grabbing");
        expect(builder.getHandView()).toMatchObject({ moving: true });
        send("pointermove", 6, 3);
        send("pointerup", 6, 3);
        expect(pieces()).toEqual([["chair.oak", 6, 3]]);
        expect(builder.hand).toBeUndefined();
        expect(builder.picked).toEqual({ room: 1, piece: 0 });
        builder.undo();
        expect(pieces()).toEqual([["chair.oak", 2, 5]]);
    });

    it("leaves nothing to undo for one that's put back where it was", () => {
        const { builder, send, pieces } = start();
        send("pointerdown", 2, 5);
        send("pointermove", 6, 3);
        send("pointermove", 2, 5);
        send("pointerup", 2, 5);
        expect(pieces()).toEqual([["chair.oak", 2, 5]]);
        expect(builder.hand).toBeUndefined();
        expect(builder.canUndo).toBe(false);
    });

    it("keeps hold of one that can't go where it's let go of", () => {
        const { save, builder, send, pieces } = start();
        putPiece(save, 1, ["chair.oak", 6, 3]);
        send("pointerdown", 2, 5);
        send("pointermove", 6, 3);
        send("pointerup", 6, 3);
        expect(builder.getHandView()).toMatchObject({ moving: true, problem: "taken" });
        // With the button up it follows the mouse, and a click puts it down
        send("pointermove", 1, 1);
        send("pointerdown", 1, 1);
        send("pointerup", 1, 1);
        expect(pieces()[0]).toEqual(["chair.oak", 1, 1]);
    });

    it("picks a piece with a click, and drags nothing with a finger", () => {
        const { builder, canvas, pointer, send, pieces } = start();
        send("pointerdown", 2, 5);
        send("pointerup", 2, 5);
        expect(builder.hand).toBeUndefined();
        expect(builder.picked).toEqual({ room: 1, piece: 0 });
        send("pointerdown", 2, 5, "touch");
        send("pointermove", 6, 3, "touch");
        send("pointerup", 6, 3, "touch");
        expect(pieces()).toEqual([["chair.oak", 2, 5]]);
        send("pointermove", 2, 5);
        pointer.dispose();
        expect(canvas.style.cursor).toBe("");
    });
});
