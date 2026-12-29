import { describe, expect, it } from "vitest";

import { getLocBase } from "../../rs/config/loctype/LocOverrides";
import { HouseRoomDef, MAX_ROOM_PIECES, PlacedPiece } from "../content/house";
import { HOUSE_KINDS, getFurniture, getPieceKey } from "../content/houseFurniture";
import { HOUSE_ROOMS, HOUSE_ROOM_BY_ID } from "../content/houseRooms";
import {
    HouseLoc,
    countUnits,
    findPlacingProblem,
    fitPiece,
    getPieceBox,
    getRoomLocs,
    getTurns,
    getWayTiles,
    makePiece,
    turnPiece,
} from "./housePlacing";

const parlour = HOUSE_ROOM_BY_ID.get("parlour")!; // doors west, east and south
const garden = HOUSE_ROOM_BY_ID.get("garden")!; // all four

// What's wrong with each of a list, put in one after another
function fill(room: HouseRoomDef, list: PlacedPiece[]) {
    const pieces: PlacedPiece[] = [];
    return list.map((piece) => {
        const problem = findPlacingProblem(room, pieces, piece);
        if (!problem) {
            pieces.push(piece);
        }
        return problem;
    });
}

const brief = (locs: HouseLoc[]) =>
    locs.map(({ id, type, rotation, x, y }) => `${id} ${type} ${rotation} ${x},${y}`).sort();

describe("where furniture can go", () => {
    it("takes every room's own furniture, with nothing to win or unlock for it", () => {
        for (const room of HOUSE_ROOMS) {
            expect(fill(room, [...room.furnished]).filter(Boolean), room.id).toEqual([]);
            for (const [key] of room.furnished) {
                const { kind, piece } = getFurniture(key)!;
                expect(kind.rooms, `${room.id} ${key}`).toContain(room.id);
                expect(piece.needs, key).toBeUndefined();
            }
        }
    });

    it("lets any kind that stands on a floor in any room", () => {
        for (const kind of HOUSE_KINDS) {
            const { on } = kind.place;
            if (on === "wall" || on === "ground" || "mounted" in kind.place) {
                continue;
            }
            const size = on === "rug" ? 2 : 1;
            const piece = makePiece(getPieceKey(kind, kind.pieces[0]), 1, 1, 0, size, size);
            for (const room of HOUSE_ROOMS) {
                expect(
                    findPlacingProblem(room, [], piece),
                    `${kind.id} ${room.id}`,
                ).toBeUndefined();
            }
        }
    });

    it("keeps things in the room, one to a tile", () => {
        expect(
            fill(parlour, [
                ["dining_table.oak", 4, 1],
                ["dining_table.oak", 5, 4], // over the east wall
                ["chair.oak", 5, 2], // on the table
                ["chair.oak", 5, 3, 6],
                ["dining_table.oak", 1, 3, 1], // turned: two across, four up
                ["chair.oak", 2, 6],
                ["chair.oak", 3, 6],
                ["chair.nothing", 0, 0],
                ["chair.oak", 0, 0, 8],
                ["chair.oak", 0, 0, 0, 2],
                ["chair.oak", 0.5, 0],
            ]),
        ).toEqual([
            undefined,
            "outside",
            "taken",
            undefined,
            undefined,
            "taken",
            undefined,
            "outside",
            "outside",
            "outside",
            "outside",
        ]);
    });

    it("lays a rug over a floor, and a mat over a rug, but not two of one", () => {
        const pieces: PlacedPiece[] = [
            ["floor.marble", 0, 0, 0, 8, 8],
            ["rug.red", 2, 2, 0, 3, 3],
            ["cat_basket.basket", 3, 3],
        ];
        expect(fill(parlour, pieces)).toEqual([undefined, undefined, undefined]);
        expect(findPlacingProblem(parlour, pieces, ["rug.red", 4, 4, 0, 2, 2])).toBe("taken");
        expect(findPlacingProblem(parlour, pieces, ["rug.red", 5, 5, 0, 1, 2])).toBe("outside");
        // One tile's floor shows once
        const locs = getRoomLocs(pieces);
        expect(locs).toHaveLength(64);
        expect(new Set(locs.map(({ x, y }) => `${x},${y}`)).size).toBe(64);
        expect(locs.filter(({ piece }) => piece === 1)).toHaveLength(8);
    });

    it("hangs what hangs on a wall, off the doorways", () => {
        expect(
            fill(parlour, [
                ["portrait.arthur", 0, 2, 0],
                ["portrait.arthur", 0, 3, 0], // the west door
                ["portrait.arthur", 3, 7, 1], // no door to the north
                ["portrait.arthur", 3, 6, 1], // a tile off the wall
                ["portrait.arthur", 2, 7, 0],
                ["head.cockatrice", 5, 7, 0],
                ["head.cockatrice", 5, 5, 0],
                ["display.coins", 6, 5, 1],
                ["display.coins", 6, 3, 1], // by the east door
            ]),
        ).toEqual([
            undefined,
            "doorway",
            undefined,
            "wall",
            "wall",
            undefined,
            "wall",
            undefined,
            "doorway",
        ]);
        expect(findPlacingProblem(garden, [], ["portrait.arthur", 0, 2, 0])).toBe("wall");
    });

    it("never shuts a doorway off", () => {
        const wall = (x: number, from: number, to: number): PlacedPiece => [
            "hedge.nice",
            x,
            from,
            0,
            to - from + 1,
        ];
        expect(findPlacingProblem(parlour, [], wall(2, 0, 7))).toBe("way");
        expect(findPlacingProblem(parlour, [], wall(2, 0, 6))).toBeUndefined();
        // Round the north end of one and the south end of the next
        expect(findPlacingProblem(parlour, [wall(2, 0, 6)], wall(5, 1, 7))).toBeUndefined();
        expect(findPlacingProblem(parlour, [wall(2, 0, 6)], ["chair.oak", 2, 7])).toBe("way");
        // One tile of a doorway will do, not none
        expect(
            fill(parlour, [
                ["chair.oak", 0, 3],
                ["chair.oak", 0, 4],
            ]),
        ).toEqual([undefined, "way"]);
        // A rug's no bother
        expect(findPlacingProblem(parlour, [], ["rug.red", 0, 0, 0, 8, 8])).toBeUndefined();
        // Nor a fence with a gap in it
        // A garden can be fenced however you like, with a tile left open to go in by
        const round: PlacedPiece[] = [
            ["fence.picket", 0, 0, 0, 8],
            ["fence.picket", 0, 7, 1, 8],
            ["fence.picket", 7, 0, 2, 8],
            ["fence.picket", 0, 0, 3, 7],
        ];
        expect(fill(garden, round)).toEqual(round.map(() => undefined));
        expect(findPlacingProblem(garden, round, ["fence.picket", 7, 0, 3])).toBe("way");
        // Two halves, each open to the outside, and a pen with no way in
        const split: PlacedPiece[] = [["fence.picket", 1, 0, 0, 8]];
        expect(fill(garden, split)).toEqual([undefined]);
        const canWalk = getWayTiles(garden.doors, split, true);
        expect([canWalk(0, 3), canWalk(5, 3)]).toEqual([true, true]);
        const pen: PlacedPiece[] = [
            ["fence.picket", 2, 2, 0, 3],
            ["fence.picket", 2, 4, 1, 3],
            ["fence.picket", 4, 2, 2, 3],
            ["fence.picket", 2, 2, 3, 3],
        ];
        expect(fill(garden, pen)).toEqual(pen.map(() => undefined));
        const outside = getWayTiles(garden.doors, pen, true);
        expect([outside(3, 3), outside(5, 3)]).toEqual([false, true]);
        expect(findPlacingProblem(garden, [], ["fence.picket", 0, 0, 0, 4])).toBeUndefined();
    });

    it("puts one fence along a side, joined at the corners", () => {
        const fences: PlacedPiece[] = [
            ["fence.picket", 0, 0, 0, 3],
            ["fence.picket", 0, 0, 3, 3],
        ];
        expect(fill(garden, fences)).toEqual([undefined, undefined]);
        expect(brief(getRoomLocs(fences))).toEqual(
            ["5631 2 3 0,0", "5631 0 0 0,1", "5631 0 0 0,2", "5631 0 3 1,0", "5631 0 3 2,0"].sort(),
        );
        // Another kind can't share a corner, nor the far side of a tile
        expect(findPlacingProblem(garden, fences, ["fence.wall", 0, 2, 1, 1])).toBe("taken");
        expect(findPlacingProblem(garden, fences, ["fence.picket", 0, 1, 2, 1])).toBe("taken");
        // The same line from its other side, and through the middle of something
        const line: PlacedPiece[] = [["fence.picket", 2, 5, 0, 2]];
        expect(findPlacingProblem(garden, line, ["fence.picket", 1, 6, 2, 1])).toBe("taken");
        expect(findPlacingProblem(garden, line, ["tree.oak", 1, 5])).toBe("taken");
        expect(findPlacingProblem(garden, line, ["tree.oak", 2, 5])).toBeUndefined();
        // Indoors, off the room's own walls
        expect(findPlacingProblem(parlour, [], ["fence.picket", 0, 2, 0, 2])).toBe("taken");
        expect(findPlacingProblem(parlour, [], ["fence.picket", 1, 1, 0, 2])).toBeUndefined();
        expect(findPlacingProblem(parlour, [], ["ring.boxing", 0, 1])).toBe("taken");
        expect(findPlacingProblem(parlour, [], ["ring.boxing", 1, 1])).toBeUndefined();
    });

    it("ends a fence with its posts, and turns a hedge at its corners", () => {
        const fence: PlacedPiece[] = [["fence.redwood", 0, 0, 0, 3]];
        expect(brief(getRoomLocs(fence))).toEqual([
            "29262 0 0 0,1",
            "29263 0 0 0,0",
            "29264 0 0 0,2",
        ]);
        const hedges: PlacedPiece[] = [
            ["hedge.nice", 0, 0, 0, 3],
            ["hedge.nice", 1, 0, 1, 2],
        ];
        // As OSRS has it in the south-west of its own formal garden
        expect(brief(getRoomLocs(hedges))).toEqual(
            [
                "6731 10 3 0,0",
                "6732 10 3 0,1",
                "6730 10 3 0,2",
                "6732 10 2 1,0",
                "6730 10 0 2,0",
            ].sort(),
        );
    });

    it("lays a garden's ground under everything, and only there", () => {
        const habitat: PlacedPiece = ["habitat.forest", 0, 0];
        expect(findPlacingProblem(parlour, [], habitat)).toBe("garden");
        expect(fill(garden, [habitat, ["theme.zen", 0, 0]])).toEqual([undefined, "taken"]);
        const all = getRoomLocs([habitat]);
        const pond = all.find(({ type }) => type === 10)!;
        expect(pond).toMatchObject({ x: 4, y: 1, w: 2, h: 2 });
        // A tree in the pond's place takes it, and a rug the ground's
        const planted = getRoomLocs([habitat, ["tree.oak", 5, 1]]);
        expect(planted).toHaveLength(all.length);
        expect(planted.filter(({ type }) => type === 10)).toHaveLength(1);
        // Grass on every tile of it but the pond's, whatever's on it
        const ground = new Set(all.map(({ x, y }) => `${x},${y}`));
        for (let x = 0; x < 8; x++) {
            for (let y = 0; y < 7; y++) {
                expect(ground.has(`${x},${y}`), `${x},${y}`).toBe(true);
            }
        }
        const covered = getRoomLocs([habitat, ["rug.red", 0, 0, 0, 8, 8]]);
        expect(covered.filter(({ piece }) => piece === 0)).toEqual([]);
        expect(covered).toHaveLength(64);
    });

    // The cache lists a set's parts in an order of its own, and a wrong one shows only on screen
    it("lays a ring's and a garden's parts where OSRS has them", () => {
        const at = (piece: PlacedPiece, x: number, y: number) =>
            getRoomLocs([piece])
                .filter((loc) => loc.type === 22 && loc.x === x && loc.y === y)
                .map(({ id }) => getLocBase(id));
        const ring: PlacedPiece = ["ring.fencing", 1, 1];
        const [corner, edge, inside] = [at(ring, 2, 2), at(ring, 3, 2), at(ring, 3, 3)];
        expect([corner, edge, inside]).toEqual([[13135], [13134], [13136]]);
        const zen: PlacedPiece = ["theme.zen", 0, 0];
        // Outer corner and edge, then the path's corner and the path, then round the middle
        expect([at(zen, 0, 0), at(zen, 1, 0)]).toEqual([[29246], [29244]]);
        expect([at(zen, 1, 1), at(zen, 3, 1)]).toEqual([[29243], [29242]]);
        expect(at(zen, 2, 2)).toEqual([29245]);
        expect(at(zen, 3, 3)).toEqual([]);
    });

    it("has room for so many", () => {
        const pieces = Array.from(
            { length: MAX_ROOM_PIECES },
            (_, i): PlacedPiece => ["flowers.roses", i % 8, Math.floor(i / 8)],
        );
        expect(findPlacingProblem(garden, pieces, ["flowers.roses", 7, 7])).toBe("full");
        // Moving one of them isn't another
        expect(findPlacingProblem(garden, pieces, ["flowers.roses", 7, 7], 0)).toBeUndefined();
    });
});

describe("a piece in hand", () => {
    it("goes where it's pointed, or as near as it fits", () => {
        expect(fitPiece("chair.oak", 2.2, 3.9, 5)).toEqual(["chair.oak", 2, 3, 5]);
        expect(fitPiece("dining_table.oak", 3, 3)).toEqual(["dining_table.oak", 1, 2]);
        expect(fitPiece("dining_table.oak", 7.9, 0.1, 1)).toEqual(["dining_table.oak", 6, 0, 1]);
        expect(fitPiece("rug.red", 0, 8, 0, 4, 3)).toEqual(["rug.red", 0, 5, 0, 4, 3]);
        expect(fitPiece("theme.zen", 5, 5, 2)).toEqual(["theme.zen", 0, 0, 2]);
    });

    it("hangs on the wall it's nearest", () => {
        expect(fitPiece("portrait.arthur", 1.5, 5.5)).toEqual(["portrait.arthur", 0, 5]);
        expect(fitPiece("portrait.arthur", 5.5, 7)).toEqual(["portrait.arthur", 5, 7, 1]);
        for (const at of [
            [0.5, 1.5],
            [1.5, 7.5],
            [7.5, 1.5],
            [1.5, 0.5],
        ]) {
            const piece = fitPiece("head.cockatrice", at[0], at[1]);
            expect(findPlacingProblem(HOUSE_ROOM_BY_ID.get("kitchen")!, [], piece)).not.toBe(
                "wall",
            );
            // Halfway to another it stays where it is
            expect(fitPiece("head.cockatrice", 4, 4, piece[3])[3]).toBe(piece[3]);
        }
    });
});

describe("turning furniture", () => {
    it("comes round again in four, on tiles of its own the whole way", () => {
        for (const kind of HOUSE_KINDS) {
            const [w, h] =
                kind.place.on === "rug" ? [2, 3] : kind.place.on === "tiles" ? [3, 1] : [1, 1];
            const long = kind.place.on === "fence" || kind.place.on === "hedge" ? 3 : w;
            for (const turn of getTurns(kind.place)) {
                const [x, y] = kind.place.on === "ground" ? [0, 0] : [1, 2];
                const key = getPieceKey(kind, kind.pieces[0]);
                const piece = makePiece(key, x, y, turn, long, h);
                let turned = piece;
                for (let i = 0; i < 4; i++) {
                    turned = turnPiece(turned, 1);
                    const box = getPieceBox(turned);
                    expect(
                        box.x >= 0 && box.y >= 0 && box.x + box.w <= 8 && box.y + box.h <= 8,
                    ).toBe(true);
                    expect(countUnits(turned)).toBe(countUnits(piece));
                }
                expect(turned, `${kind.id} ${turn}`).toEqual(piece);
                expect(turnPiece(turnPiece(piece, 1), 3)).toEqual(piece);
            }
        }
    });

    it("goes with the room, clockwise", () => {
        // A table along the south wall, its room turned a quarter: along the west one
        expect(getPieceBox(turnPiece(["dining_table.oak", 2, 0], 1))).toEqual({
            x: 0,
            y: 2,
            w: 2,
            h: 4,
        });
        expect(turnPiece(["portrait.arthur", 2, 0, 3], 1)).toEqual(["portrait.arthur", 0, 5]);
        expect(turnPiece(["chair.oak", 0, 0, 5], 2)).toEqual(["chair.oak", 7, 7, 7]);
        expect(turnPiece(["rug.red", 0, 0, 0, 4, 2], 1)).toEqual(["rug.red", 0, 4, 0, 2, 4]);
    });
});
