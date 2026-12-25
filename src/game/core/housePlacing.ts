import {
    HOUSE_ROOM_TILES,
    HousePart,
    HousePlace,
    HouseRoomDef,
    HouseSide,
    MAX_ROOM_PIECES,
    PlacedPiece,
} from "../content/house";
import { HOUSE_DETAIL } from "../content/houseDetail";
import { HouseFurniture, getFurniture } from "../content/houseFurniture";

// Where furniture can stand in a room of the player-owned house, and the scenery it's built of.
// Both the house as it's built (scaperune/house.ts) and the piece in the builder's hand
// (client/HouseBuilder.ts) are drawn from getRoomLocs, so what's shown is what's got.
//
// A room is 8 tiles a side from its south-west corner. Everything here is in the one frame,
// whichever it is: a save keeps a room's furniture unturned, and turnPiece turns it with its room.

const SIZE = HOUSE_ROOM_TILES;

// The loc types furniture is placed as
const WALL = 0;
const WALL_CORNER = 2;
const WALL_DECORATION = 5;
const OBJECT = 10;
const OBJECT_ASKEW = 11;
const FLOOR_DECORATION = 22;

// A side by its number, which is a wall's rotation: clockwise from the west
export const HOUSE_SIDES: readonly HouseSide[] = ["west", "north", "east", "south"];
export const HOUSE_SIDE_STEPS: readonly (readonly [dx: number, dy: number])[] = [
    [-1, 0],
    [0, 1],
    [1, 0],
    [0, -1],
];

// The two tiles of a side a doorway's on
const DOOR_TILES = [3, 4];

export type Box = { x: number; y: number; w: number; h: number };

// ---- A piece ----

export function makePiece(key: string, x: number, y: number, turn = 0, w = 1, h = 1): PlacedPiece {
    // As short as it goes, for the save
    return h !== 1
        ? [key, x, y, turn, w, h]
        : w !== 1
          ? [key, x, y, turn, w]
          : turn !== 0
            ? [key, x, y, turn]
            : [key, x, y];
}

// What a kind takes a tile at a time, and is paid for by
export function isLaidByTile({ on }: HousePlace): boolean {
    return on === "rug" || on === "tiles" || on === "fence" || on === "hedge";
}

// The fewest and most tiles it can be laid over, along it and (for what covers ground) across
export function getLaidSize({ on }: HousePlace): { least: number; most: number; across: boolean } {
    const area = on === "rug" || on === "tiles";
    return { least: on === "rug" ? 2 : 1, most: SIZE, across: area };
}

// How many of it there are to pay for
export function countUnits([key, , , , w = 1, h = 1]: PlacedPiece): number {
    const place = getFurniture(key)?.kind.place;
    return place && isLaidByTile(place) ? w * h : 1;
}

// How much there is to draw of them, in hundreds of triangles
export function getDetail(pieces: readonly PlacedPiece[]): number {
    return pieces.reduce((sum, piece) => {
        const { kind, piece: def } = getFurniture(piece[0])!;
        return sum + (HOUSE_DETAIL[kind.id]?.[kind.pieces.indexOf(def)] ?? 0) * countUnits(piece);
    }, 0);
}

// The ways it can be turned: quarters, and between them for what's square and stands free
export function getTurns(place: HousePlace): readonly number[] {
    switch (place.on) {
        case "floor":
            return place.w === place.h && !place.mounted ? [0, 4, 1, 5, 2, 6, 3, 7] : [0, 1, 2, 3];
        case "rug":
        case "tiles":
            return [0];
        case "hedge":
            return [0, 1];
        default:
            return [0, 1, 2, 3];
    }
}

// The tiles it takes, as it's turned
export function getPieceBox([key, x, y, turn = 0, w = 1, h = 1]: PlacedPiece): Box {
    const place = getFurniture(key)?.kind.place;
    switch (place?.on) {
        case "floor":
        case "set":
            return turn & 1 ? { x, y, w: place.h, h: place.w } : { x, y, w: place.w, h: place.h };
        case "rug":
        case "tiles":
            return { x, y, w, h };
        case "fence":
        case "hedge":
            // On a west or an east side it runs north
            return turn & 1 ? { x, y, w, h: 1 } : { x, y, w: 1, h: w };
        case "ground":
            return { x: 0, y: 0, w: SIZE, h: SIZE };
        default:
            return { x, y, w: 1, h: 1 };
    }
}

// A box turned clockwise with the square it's in
function turnBox({ x, y, w, h }: Box, turns: number, sizeX: number, sizeY: number): Box {
    switch (turns & 3) {
        case 1:
            return { x: y, y: sizeX - x - w, w: h, h: w };
        case 2:
            return { x: sizeX - x - w, y: sizeY - y - h, w, h };
        case 3:
            return { x: sizeY - y - h, y: x, w: h, h: w };
        default:
            return { x, y, w, h };
    }
}

// A piece where it is once its room's turned, so many quarters clockwise
export function turnPiece(piece: PlacedPiece, turns: number): PlacedPiece {
    const [key, , , turn = 0, w = 1, h = 1] = piece;
    const place = getFurniture(key)?.kind.place;
    if ((turns & 3) === 0 || !place) {
        return piece;
    }
    const box = turnBox(getPieceBox(piece), turns, SIZE, SIZE);
    switch (place.on) {
        case "rug":
        case "tiles":
            return makePiece(key, box.x, box.y, 0, box.w, box.h);
        case "hedge":
            return makePiece(key, box.x, box.y, (turn + turns) & 1, w);
        default:
            return makePiece(key, box.x, box.y, ((turn + turns) & 3) | (turn & 4), w, h);
    }
}

// The side of the room a piece hangs on, for one that needs a wall
export function getWallSide(place: HousePlace, turn: number): number | undefined {
    if (place.on === "wall") {
        return turn & 3;
    }
    return place.on === "floor" && place.mounted ? (turn + 1) & 3 : undefined;
}

// How one that needs a wall is turned to hang on a side
export function getWallTurn(place: HousePlace, side: number): number {
    return place.on === "wall" ? side : (side + 3) & 3;
}

// A piece where it goes for a point of a room's floor, in tiles from its south-west corner: its
// middle there, or as near as it fits, and against the nearest wall if it hangs on one. w and h are
// what it's laid over.
export function fitPiece(key: string, x: number, y: number, turn = 0, w = 1, h = 1): PlacedPiece {
    const place = getFurniture(key)?.kind.place;
    if (!place || place.on === "ground") {
        return makePiece(key, 0, 0, turn);
    }
    const own = getWallSide(place, turn);
    const gaps = [x, SIZE - y, SIZE - x, y];
    const nearest = Math.min(...gaps);
    // Between two walls it stays on the one it's on
    const side = own === undefined || gaps[own] <= nearest ? own : gaps.indexOf(nearest);
    const way = side === undefined ? turn : getWallTurn(place, side);
    const box = getPieceBox(makePiece(key, 0, 0, way, w, h));
    const fit = (at: number, size: number) =>
        Math.min(Math.max(Math.round(at - size / 2), 0), SIZE - size);
    return makePiece(
        key,
        side === 0 ? 0 : side === 2 ? SIZE - box.w : fit(x, box.w),
        side === 3 ? 0 : side === 1 ? SIZE - box.h : fit(y, box.h),
        way,
        w,
        h,
    );
}

// ---- What takes what ----

// What's laid on a tile's floor shows over what's under it: one floor decoration to a tile
const GROUND_RANK = 0;
const TILES_RANK = 1;
const RUG_RANK = 2;
const MAT_RANK = 3;

type Claim = { x: number; y: number } & (
    | { on: "object"; solid: boolean }
    | { on: "floor"; rank: number; solid: boolean }
    | { on: "wall" }
    // The tile's one wall, which can have two sides that meet. No side is a post at its corner.
    | { on: "fence"; side?: number; solid: boolean }
);

const isInside = (x: number, y: number) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;
const tileAt = (x: number, y: number) => x + y * SIZE;

function* tilesOf({ x, y, w, h }: Box): Generator<[number, number]> {
    for (let ty = y; ty < y + h; ty++) {
        for (let tx = x; tx < x + w; tx++) {
            yield [tx, ty];
        }
    }
}

type TurnedPart = HousePart & Box;

// A set's parts, or a garden's ground, where the piece has them
function getParts([, x, y, turn = 0]: PlacedPiece, place: HousePlace): TurnedPart[] {
    if (place.on !== "set" && place.on !== "ground") {
        return [];
    }
    const [sizeX, sizeY] = place.on === "set" ? [place.w, place.h] : [SIZE, SIZE];
    const [atX, atY] = place.on === "set" ? [x, y] : [0, 0];
    return place.parts.map((part) => {
        const own = { x: part.x, y: part.y, w: part.size, h: part.size };
        const box = turnBox(own, turn, sizeX, sizeY);
        return {
            ...part,
            ...box,
            x: atX + box.x,
            y: atY + box.y,
            rotation: (part.rotation + turn) & 3,
        };
    });
}

function* getClaims(piece: PlacedPiece, { place }: HouseFurniture["kind"]): Generator<Claim> {
    const [, , , turn = 0] = piece;
    const box = getPieceBox(piece);
    switch (place.on) {
        case "floor":
            for (const [x, y] of tilesOf(box)) {
                yield { on: "object", x, y, solid: !place.soft };
            }
            return;
        case "wall":
            yield { on: "wall", x: box.x, y: box.y };
            return;
        case "rug":
        case "tiles":
        case "mat": {
            const rank =
                place.on === "rug" ? RUG_RANK : place.on === "tiles" ? TILES_RANK : MAT_RANK;
            const solid = place.on === "mat" && place.solid === true;
            for (const [x, y] of tilesOf(box)) {
                yield { on: "floor", x, y, rank, solid };
            }
            return;
        }
        case "fence":
            for (const [x, y] of tilesOf(box)) {
                yield { on: "fence", x, y, side: turn & 3, solid: true };
            }
            return;
        case "hedge":
            for (const [x, y] of tilesOf(box)) {
                yield { on: "object", x, y, solid: true };
            }
            return;
        case "set":
            for (const part of getParts(piece, place)) {
                const { x, y } = part;
                const solid = place.solid?.includes(part.part) ?? false;
                if (part.type === OBJECT) {
                    yield { on: "object", x, y, solid };
                } else if (part.type === FLOOR_DECORATION) {
                    yield { on: "floor", x, y, rank: MAT_RANK, solid };
                } else {
                    const side = part.type === WALL ? part.rotation : undefined;
                    yield { on: "fence", x, y, side, solid };
                }
            }
            return;
        case "ground":
            // What stands on it (a habitat's pond) gives way to anything else there, so it claims
            // nothing
            for (const [x, y] of tilesOf(box)) {
                yield { on: "floor", x, y, rank: GROUND_RANK, solid: false };
            }
    }
}

type Fence = { key: string; piece: number; sides: number[]; solid: boolean };

// What's on each tile of a room, by the piece's place in its list
class Layout {
    readonly objects = new Int16Array(SIZE * SIZE).fill(-1);
    readonly walls = new Int16Array(SIZE * SIZE).fill(-1);
    // By rank, over each other
    readonly floors = Array.from({ length: MAT_RANK + 1 }, () =>
        new Int16Array(SIZE * SIZE).fill(-1),
    );
    readonly fences = new Map<number, Fence>();
    readonly solid = new Uint8Array(SIZE * SIZE);
    // What stands on a garden's ground, where nothing's been put
    readonly standing: { part: TurnedPart; piece: number }[] = [];
    // Whether everything had a place of its own
    clear = true;

    constructor(readonly pieces: readonly PlacedPiece[]) {
        pieces.forEach((piece, index) => {
            const furniture = getFurniture(piece[0]);
            if (furniture) {
                for (const claim of getClaims(piece, furniture.kind)) {
                    this.take(claim, index);
                }
            }
        });
        this.clear &&= !this.isFenceInTheWay();
        this.fillGrounds();
    }

    private take(claim: Claim, index: number): void {
        const { x, y } = claim;
        if (!isInside(x, y)) {
            this.clear = false;
            return;
        }
        const tile = tileAt(x, y);
        if (claim.on === "fence") {
            this.takeFence(tile, claim, index);
            return;
        }
        const layer =
            claim.on === "object"
                ? this.objects
                : claim.on === "wall"
                  ? this.walls
                  : this.floors[claim.rank];
        if (layer[tile] >= 0) {
            this.clear = false;
            return;
        }
        layer[tile] = index;
        if (claim.on !== "wall" && claim.solid) {
            this.solid[tile] = 1;
        }
    }

    // A tile has one wall, or two that meet at its corner if they're the same
    private takeFence(tile: number, claim: Claim & { on: "fence" }, index: number): void {
        const { side, solid } = claim;
        const [key] = this.pieces[index];
        const fence = this.fences.get(tile);
        if (!fence) {
            this.fences.set(tile, {
                key,
                piece: index,
                sides: side === undefined ? [] : [side],
                solid,
            });
            return;
        }
        const meets =
            solid &&
            fence.solid &&
            fence.key === key &&
            fence.sides.length === 1 &&
            side !== undefined &&
            ((fence.sides[0] - side) & 1) === 1;
        if (meets) {
            fence.sides.push(side);
        } else {
            this.clear = false;
        }
    }

    // Through the middle of something, or on the one line from both sides of it
    private isFenceInTheWay(): boolean {
        for (const [tile, { sides }] of this.fences) {
            for (const side of sides) {
                const next = this.stepFrom(tile, side);
                if (next === undefined) {
                    continue;
                }
                const through =
                    this.objects[tile] >= 0 && this.objects[tile] === this.objects[next];
                if (through || this.fences.get(next)?.sides.includes((side + 2) & 3)) {
                    return true;
                }
            }
        }
        return false;
    }

    private fillGrounds(): void {
        this.pieces.forEach((piece, index) => {
            const place = getFurniture(piece[0])?.kind.place;
            if (place?.on !== "ground") {
                return;
            }
            for (const part of getParts(piece, place)) {
                const tiles = [...tilesOf(part)].map(([x, y]) => tileAt(x, y));
                const free = tiles.every(
                    (tile) => this.objects[tile] < 0 && this.topFloor(tile) === index,
                );
                if (part.type === OBJECT && free) {
                    this.standing.push({ part, piece: index });
                    if (place.solid?.includes(part.part)) {
                        tiles.forEach((tile) => (this.solid[tile] = 1));
                    }
                }
            }
        });
    }

    // The piece whose floor shows on a tile, -1 for none
    topFloor(tile: number): number {
        for (let rank = MAT_RANK; rank >= 0; rank--) {
            if (this.floors[rank][tile] >= 0) {
                return this.floors[rank][tile];
            }
        }
        return -1;
    }

    // The tile over a side, or undefined off the room
    stepFrom(tile: number, side: number): number | undefined {
        const [dx, dy] = HOUSE_SIDE_STEPS[side & 3];
        const x = (tile % SIZE) + dx;
        const y = Math.floor(tile / SIZE) + dy;
        return isInside(x, y) ? tileAt(x, y) : undefined;
    }

    private isFenced(tile: number, side: number): boolean {
        const fence = this.fences.get(tile);
        return fence !== undefined && fence.solid && fence.sides.includes(side & 3);
    }

    canStep(tile: number, side: number): number | undefined {
        const next = this.stepFrom(tile, side);
        return next === undefined ||
            this.solid[next] ||
            this.isFenced(tile, side) ||
            this.isFenced(next, side + 2)
            ? undefined
            : next;
    }

    private reachFrom(start: number): Set<number> {
        const reached = new Set([start]);
        for (const tile of reached) {
            for (let side = 0; side < 4; side++) {
                const next = this.canStep(tile, side);
                if (next !== undefined) {
                    reached.add(next);
                }
            }
        }
        return reached;
    }

    // Which part of a garden each tile's in, of those its fences and the like split it into. -1 for
    // one that can't be stood on.
    findParts(): Int8Array {
        const parts = new Int8Array(SIZE * SIZE).fill(-1);
        let count = 0;
        for (let tile = 0; tile < parts.length; tile++) {
            if (parts[tile] < 0 && !this.solid[tile]) {
                this.reachFrom(tile).forEach((reached) => (parts[reached] = count));
                count++;
            }
        }
        return parts;
    }

    // The part that's left over each tile of each side, or -1 where something's in the way
    getExits(parts = this.findParts()): number[][] {
        return HOUSE_SIDES.map((_, side) =>
            getSideTiles(side).map((tile) => (this.isFenced(tile, side) ? -1 : parts[tile])),
        );
    }

    // The tiles that can be walked to from every doorway, or undefined if one of them's shut off
    // from another, or from the room. A way's a tile wide at least.
    findWay(doors: readonly HouseSide[]): ReadonlySet<number> | undefined {
        const ways = doors.map((door) => {
            const side = HOUSE_SIDES.indexOf(door);
            return getSideTiles(side)
                .filter((_, i) => DOOR_TILES.includes(i))
                .filter((tile) => !this.solid[tile] && !this.isFenced(tile, side));
        });
        // One of a doorway's two tiles can be shut off from the other, so either's a start
        for (const start of ways[0] ?? []) {
            const reached = this.reachFrom(start);
            if (ways.every((way) => way.some((tile) => reached.has(tile)))) {
                return reached;
            }
        }
        return undefined;
    }
}

// A side's tiles, from the south or the west
function getSideTiles(side: number): number[] {
    return Array.from({ length: SIZE }, (_, i) =>
        side === 0
            ? tileAt(0, i)
            : side === 1
              ? tileAt(i, SIZE - 1)
              : side === 2
                ? tileAt(SIZE - 1, i)
                : tileAt(i, 0),
    );
}

// ---- Whether it can go there ----

// Why a piece can't go somewhere: off the room, only for a garden, with no wall to hang on, on a
// doorway, where something else is, in everybody's way, or one too many for the room
export type PlacingProblem = "outside" | "garden" | "wall" | "doorway" | "taken" | "way" | "full";

// What's wrong with putting a piece in a room, or undefined if it can go there. All of it unturned,
// as a save has it. ignore: the place in the list of one that's being moved.
export function findPlacingProblem(
    room: HouseRoomDef,
    pieces: readonly PlacedPiece[],
    piece: PlacedPiece,
    ignore = -1,
): PlacingProblem | undefined {
    const [key, x, y, turn = 0, w = 1, h = 1] = piece;
    const place = getFurniture(key)?.kind.place;
    const box = getPieceBox(piece);
    if (
        !place ||
        (place.on === "ground" && (x !== 0 || y !== 0)) ||
        !piece.slice(1).every(Number.isInteger) ||
        !getTurns(place).includes(turn) ||
        !isLaidOut(place, w, h) ||
        !isInside(box.x, box.y) ||
        !isInside(box.x + box.w - 1, box.y + box.h - 1)
    ) {
        return "outside";
    }
    if (place.on === "ground" && !room.outdoors) {
        return "garden";
    }
    const side = getWallSide(place, turn);
    if (side !== undefined) {
        const tiles = getSideTiles(side);
        const along = tiles.flatMap((tile, i) => {
            const [tx, ty] = [tile % SIZE, Math.floor(tile / SIZE)];
            const by = tx >= box.x && tx < box.x + box.w && ty >= box.y && ty < box.y + box.h;
            return by ? [i] : [];
        });
        if (room.outdoors || along.length === 0) {
            return "wall";
        }
        if (room.doors.includes(HOUSE_SIDES[side]) && along.some((i) => DOOR_TILES.includes(i))) {
            return "doorway";
        }
    }
    const others = pieces.filter((_, i) => i !== ignore);
    const layout = new Layout([...others, piece]);
    if (!layout.clear || (!room.outdoors && isFenceOnWall(piece, place))) {
        return "taken";
    }
    // A garden can be fenced on any side, as long as there's some way out of it. Whether that shuts
    // off another room is the house's business (getCutOffRooms).
    const hasWay = room.outdoors
        ? layout.getExits().some((side) => side.some((part) => part >= 0))
        : layout.findWay(room.doors) !== undefined;
    if (!hasWay) {
        return "way";
    }
    return others.length >= MAX_ROOM_PIECES ? "full" : undefined;
}

function isLaidOut(place: HousePlace, w: number, h: number): boolean {
    if (!isLaidByTile(place)) {
        return w === 1 && h === 1;
    }
    const { least, most, across } = getLaidSize(place);
    return w >= least && w <= most && (across ? h >= least && h <= most : h === 1);
}

// The room's own walls are on its outer tiles, and a tile has one wall
function isFenceOnWall(piece: PlacedPiece, place: HousePlace): boolean {
    const isOuter = ({ x, y }: { x: number; y: number }) =>
        x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1;
    return place.on === "fence"
        ? [...tilesOf(getPieceBox(piece))].some(([x, y]) => isOuter({ x, y }))
        : getParts(piece, place).some((part) => part.type < OBJECT && isOuter(part));
}

// ---- What it's built of ----

// Scenery, on its south-west tile
export type HouseLoc = Box & {
    id: number;
    type: number;
    rotation: number;
    // The piece it's part of, by its place in the list
    piece: number;
};

// A rug's edges by what's beyond them: its west side's, and so on round
const RUG_EDGES = [3, 0, 1, 2];
const RUG_MIDDLE = 2;
// And its corners, from the south-west one round
const RUG_CORNERS = [3, 0, 1, 2];
// A tiled floor's four, by whether the tile's odd across and up
const TILE_TURNS = [
    [1, 2],
    [0, 3],
];

// Everything a room's furniture is, for the scene. What's covered by something else is left out.
export function getRoomLocs(pieces: readonly PlacedPiece[]): HouseLoc[] {
    const layout = new Layout(pieces);
    const locs: HouseLoc[] = [];
    pieces.forEach((piece, index) => {
        const furniture = getFurniture(piece[0]);
        if (!furniture) {
            return;
        }
        const { place } = furniture.kind;
        const { locs: own } = furniture.piece;
        const locOf = (part: number) => (typeof own === "number" ? own : (own[part] ?? own[0]));
        const [, , , turn = 0] = piece;
        const box = getPieceBox(piece);
        const add = (id: number, type: number, rotation: number, at: Box) => {
            locs.push({ id, type, rotation, piece: index, x: at.x, y: at.y, w: at.w, h: at.h });
        };
        const shows = (x: number, y: number) =>
            isInside(x, y) && layout.topFloor(tileAt(x, y)) === index;
        switch (place.on) {
            case "floor":
                add(locOf(0), turn & 4 ? OBJECT_ASKEW : OBJECT, turn & 3, box);
                break;
            case "wall":
                add(locOf(0), WALL_DECORATION, turn, box);
                break;
            case "mat":
                add(locOf(0), FLOOR_DECORATION, turn, box);
                break;
            case "tiles":
                for (const [x, y] of tilesOf(box)) {
                    if (shows(x, y)) {
                        const rotation = TILE_TURNS[x & 1][y & 1];
                        add(locOf(0), FLOOR_DECORATION, rotation, { x, y, w: 1, h: 1 });
                    }
                }
                break;
            case "rug":
                for (const [x, y] of tilesOf(box)) {
                    if (shows(x, y)) {
                        const [part, rotation] = getRugPart(box, x, y);
                        add(locOf(part), FLOOR_DECORATION, rotation, { x, y, w: 1, h: 1 });
                    }
                }
                break;
            case "hedge":
                for (const [x, y] of tilesOf(box)) {
                    const [part, rotation] = getHedgePart(layout, piece[0], x, y);
                    add(locOf(part), OBJECT, rotation, { x, y, w: 1, h: 1 });
                }
                break;
            case "set":
                for (const part of getParts(piece, place)) {
                    if (part.type !== FLOOR_DECORATION || shows(part.x, part.y)) {
                        add(locOf(part.part), part.type, part.rotation, part);
                    }
                }
                break;
            case "ground":
                for (const part of getParts(piece, place)) {
                    if (part.type === FLOOR_DECORATION && shows(part.x, part.y)) {
                        add(locOf(part.part), part.type, part.rotation, part);
                    }
                }
                for (const { part, piece: of } of layout.standing) {
                    if (of === index) {
                        add(locOf(part.part), part.type, part.rotation, part);
                    }
                }
                break;
            // A fence is by the tile, as two of them can meet on one
            case "fence":
                break;
        }
    });
    for (const [tile, fence] of layout.fences) {
        const furniture = getFurniture(fence.key);
        if (furniture?.kind.place.on === "fence") {
            const { locs: own } = furniture.piece;
            const [part, type, rotation] = getFencePart(layout, tile, fence);
            locs.push({
                id: typeof own === "number" ? own : own[part],
                type,
                rotation,
                piece: fence.piece,
                x: tile % SIZE,
                y: Math.floor(tile / SIZE),
                w: 1,
                h: 1,
            });
        }
    }
    return locs;
}

// Its middle, an edge or a corner: 0, 1 and 2 of a rug's locs
function getRugPart({ x, y, w, h }: Box, tx: number, ty: number): [part: number, turn: number] {
    const west = tx === x;
    const east = tx === x + w - 1;
    const south = ty === y;
    const north = ty === y + h - 1;
    if ((west || east) && (south || north)) {
        return [2, RUG_CORNERS[west ? (south ? 0 : 1) : north ? 2 : 3]];
    }
    if (west || east) {
        return [1, RUG_EDGES[west ? 0 : 2]];
    }
    return south || north ? [1, RUG_EDGES[south ? 3 : 1]] : [0, RUG_MIDDLE];
}

// An end, a middle or a corner, by the same hedge beside it: 0, 1 and 2 of a hedge's locs
function getHedgePart(
    layout: Layout,
    key: string,
    x: number,
    y: number,
): [part: number, rotation: number] {
    const tile = tileAt(x, y);
    const joined = [0, 1, 2, 3].filter((side) => {
        const next = layout.stepFrom(tile, side);
        const other = next === undefined ? -1 : layout.objects[next];
        return other >= 0 && layout.pieces[other][0] === key;
    });
    if (joined.length === 1) {
        // Its open end looks away from the one it joins
        return [0, joined[0]];
    }
    if (joined.length === 2 && (joined[1] - joined[0]) % 2 === 1) {
        // By the first of its two sides, going round
        const first = joined[0] === 0 && joined[1] === 3 ? 3 : joined[0];
        return [2, HEDGE_CORNERS[first]];
    }
    // Along a side of the room, it looks out of it
    const [, , , turn = 0] = layout.pieces[layout.objects[tile]];
    const runsNorth = joined.length > 0 ? joined[0] % 2 === 1 : turn === 0;
    const middle = SIZE / 2;
    return [1, runsNorth ? (x < middle ? 3 : 1) : y < middle ? 2 : 0];
}

// By the side it joins first, the next one round being the other
const HEDGE_CORNERS = [2, 3, 0, 1];

// One side of a tile or the corner of two, with a post of its own at each end of a run if it has
// them: 0, 1 and 2 of a fence's locs
function getFencePart(
    layout: Layout,
    tile: number,
    { key, sides }: Fence,
): [part: number, type: number, rotation: number] {
    if (sides.length === 2) {
        const [a, b] = sides;
        return [0, WALL_CORNER, ((a + 1) & 3) === b ? a : b];
    }
    const [side] = sides;
    const goesOn = (towards: number) => {
        const next = layout.stepFrom(tile, towards);
        const fence = next === undefined ? undefined : layout.fences.get(next);
        return fence?.key === key && fence.sides.includes(side);
    };
    const before = goesOn(side + 3);
    const after = goesOn(side + 1);
    return [before === after ? 0 : before ? 2 : 1, WALL, side];
}

// Whether each of a room's tiles can be walked to from its doorways, west to east from the south, or
// from any side of a garden. Doors and pieces are both unturned, or both as the room stands.
export function getWayTiles(
    doors: readonly HouseSide[],
    pieces: readonly PlacedPiece[],
    outdoors = false,
): (x: number, y: number) => boolean {
    const layout = new Layout(pieces);
    if (outdoors) {
        const parts = layout.findParts();
        const exits = new Set(layout.getExits(parts).flat());
        return (x, y) => parts[tileAt(x, y)] >= 0 && exits.has(parts[tileAt(x, y)]);
    }
    const way = layout.findWay(doors);
    return (x, y) => way?.has(tileAt(x, y)) ?? false;
}

// Where there's a way over each side of a room, a tile at a time from the south or the west: the
// part of the room that's left there, or -1. Only a garden can be in parts. As it stands, turned.
export function getRoomExits(
    { doors, outdoors }: HouseRoomDef,
    turn: number,
    pieces: readonly PlacedPiece[],
): number[][] {
    if (outdoors) {
        return new Layout(pieces.map((piece) => turnPiece(piece, turn))).getExits();
    }
    return HOUSE_SIDES.map((_, side) => {
        const isDoor = doors.includes(HOUSE_SIDES[(side - turn) & 3]);
        return Array.from({ length: SIZE }, (_, i) => (isDoor && DOOR_TILES.includes(i) ? 0 : -1));
    });
}

// The part of a garden a tile's in, as getRoomExits has them
export function getGardenPart(pieces: readonly PlacedPiece[], x: number, y: number): number {
    return new Layout(pieces).findParts()[tileAt(x, y)];
}
