import {
    HOUSE_CELLS,
    HOUSE_COMFORT_BY_ID,
    HOUSE_DEED_COST,
    HOUSE_FEAST_BY_ID,
    HOUSE_FEAST_RUNS,
    HOUSE_FIRST_NAMES,
    HOUSE_LANDS,
    HOUSE_LAND_BY_ID,
    HOUSE_PLOTS,
    HOUSE_REST_COST,
    HOUSE_REST_RUNS,
    HOUSE_ROOM_TILES,
    HOUSE_SECOND_NAMES,
    HOUSE_STYLES,
    HOUSE_STYLE_BY_ID,
    HouseComfortId,
    HouseFeastDef,
    HouseGrade,
    HouseName,
    HouseNeed,
    HousePlotDef,
    HouseRoomDef,
    HouseSide,
    MAX_HOUSE_DETAIL,
    MAX_HOUSE_PIECES,
    MAX_HOUSE_ROOMS,
    PlacedPiece,
    addHouseBonus,
    getHouseRank,
} from "../content/house";
import { HouseFurniture, getFurniture } from "../content/houseFurniture";
import { HOUSE_ROOM_BY_ID } from "../content/houseRooms";
import { CAMPAIGN_MAPS } from "../content/maps";
import { Stats, emptyStats } from "../content/types";
import {
    HOUSE_SIDES,
    HOUSE_SIDE_STEPS,
    PlacingProblem,
    countUnits,
    findPlacingProblem,
    getDetail,
    getGardenPart,
    getRoomExits,
    getWayTiles,
    makePiece,
    turnPiece,
} from "./housePlacing";
import type { SaveData } from "./save";

// The player-owned house as a save keeps it, and everything that's done to it: buying, moving,
// furnishing, its comforts and feasts, and resting at someone else's. What there is to buy is in
// content/house.ts, houseRooms.ts and houseFurniture.ts, and where furniture can stand in
// housePlacing.ts. Nothing here draws or runs a run; the sim only gets the
// stats getHouseStats adds up.

// A room owned. Its place in SavedHouse.rooms is what it's known by.
export type SavedRoom = {
    // HouseRoomDef.id
    id: string;
    // Its cell on the plan, HOUSE_CELLS a side from the south-west. None is one put away.
    at?: [x: number, y: number];
    // Quarter turns clockwise
    turn?: number;
    // What's in it
    pieces?: PlacedPiece[];
};

export type SavedHouse = {
    name: HouseName;
    // In use, and bought besides (the free ones aren't listed)
    style: string;
    styles?: string[];
    land: string;
    lands?: string[];
    plot: HousePlotDef["size"];
    rooms: SavedRoom[];
    // Furniture that's owned and in no room, "kind.piece" -> how many, or how many tiles of it
    stored?: Record<string, number>;
    // The comforts picked, in the order they were: the first few that the rank has room for work
    comforts?: HouseComfortId[];
    // The last feast laid, and the runs it has left
    feast?: { id: string; runs: number };
    // It's in the directory: the key only its owner has, and the tips from it already banked
    listed?: { key: string; tips: number; closing?: true };
};

// A comfort borrowed by resting at someone's house, for so many more runs
export type HouseRest = { comfort: HouseComfortId; grade: HouseGrade; runs: number };

// A room as it stands on the plan, which is all a visitor sees of it
export type PlacedRoom = {
    room: HouseRoomDef;
    x: number;
    y: number;
    turn: number;
    // Unturned, as the save has them
    pieces: readonly PlacedPiece[];
};

// A house as it's built: your own, or one from a code (houseCode.ts)
export type HousePlan = {
    name: HouseName;
    style: string;
    land: string;
    plot: HousePlotDef["size"];
    rooms: readonly PlacedRoom[];
};

export type HouseComfort = { id: HouseComfortId; grade: HouseGrade };

// ---- The plan ----

export const stepOver = (side: HouseSide): readonly [dx: number, dy: number] =>
    HOUSE_SIDE_STEPS[HOUSE_SIDES.indexOf(side)];

export function turnSide(side: HouseSide, turn: number): HouseSide {
    return HOUSE_SIDES[(HOUSE_SIDES.indexOf(side) + turn) & 3];
}

const oppositeSide = (side: HouseSide): HouseSide => turnSide(side, 2);

export function getRoomDoors(room: HouseRoomDef, turn: number): HouseSide[] {
    return room.doors.map((side) => turnSide(side, turn));
}

// Whether a cell's on a plot of this size: the plot's the middle of the plan
export function isOnPlot(plot: number, x: number, y: number): boolean {
    const first = (HOUSE_CELLS - plot) / 2;
    return x >= first && y >= first && x < first + plot && y < first + plot;
}

export function getHousePlan(house: SavedHouse): HousePlan {
    const rooms: PlacedRoom[] = [];
    for (const { id, at, turn, pieces } of house.rooms) {
        const room = HOUSE_ROOM_BY_ID.get(id);
        if (room && at) {
            rooms.push({ room, x: at[0], y: at[1], turn: turn ?? 0, pieces: pieces ?? [] });
        }
    }
    return { name: house.name, style: house.style, land: house.land, plot: house.plot, rooms };
}

export function roomAt(plan: HousePlan, x: number, y: number): PlacedRoom | undefined {
    return plan.rooms.find((room) => room.x === x && room.y === y);
}

// How a side of a room stands: open country beyond a garden, a doorway through to the next room,
// or a wall (where there's a door with nothing to lead to, it's walled up)
export type RoomSide = "open" | "door" | "wall";

export function getRoomSide(plan: HousePlan, placed: PlacedRoom, side: HouseSide): RoomSide {
    const [dx, dy] = stepOver(side);
    const next = roomAt(plan, placed.x + dx, placed.y + dy);
    if (!next) {
        return placed.room.outdoors ? "open" : "wall";
    }
    const leads = getRoomDoors(placed.room, placed.turn).includes(side);
    const meets = getRoomDoors(next.room, next.turn).includes(oppositeSide(side));
    if (!leads || !meets) {
        return "wall";
    }
    return placed.room.outdoors && next.room.outdoors ? "open" : "door";
}

// Where everyone who comes to the house arrives: in its first garden, by the south side, or as near
// there as there's an open tile with a way on from it. As it stands, in tiles of the room.
export function getArrival(plan: HousePlan): { placed: PlacedRoom; x: number; y: number } {
    const placed = plan.rooms.find(({ room }) => room.id === "garden") ?? plan.rooms[0];
    const pieces = placed.pieces.map((piece) => turnPiece(piece, placed.turn));
    const { room, turn } = placed;
    const isOnWay = getWayTiles(getRoomDoors(room, turn), pieces, room.outdoors);
    const middle = (HOUSE_ROOM_TILES - 1) / 2;
    let best = { placed, x: 4, y: 1 };
    let bestDistance = Infinity;
    for (let y = 0; y < HOUSE_ROOM_TILES; y++) {
        for (let x = 0; x < HOUSE_ROOM_TILES; x++) {
            const distance = Math.abs(x - middle) + Math.abs(y - 1) * 1.5;
            if (isOnWay(x, y) && distance < bestDistance) {
                best = { placed, x, y };
                bestDistance = distance;
            }
        }
    }
    return best;
}

// The rooms there's no way to on foot from there: by the doors, over what isn't fenced of a
// garden's sides, and round the outside of the house
export function getCutOffRooms(plan: HousePlan): PlacedRoom[] {
    const exits = new Map(
        plan.rooms.map((placed) => [placed, getRoomExits(placed.room, placed.turn, placed.pieces)]),
    );
    const parts = new Map(plan.rooms.map((placed) => [placed, new Set<number>()]));
    const queue: [placed: PlacedRoom, part: number][] = [];
    const reach = (placed: PlacedRoom, part: number) => {
        const reached = parts.get(placed)!;
        if (part >= 0 && !reached.has(part)) {
            reached.add(part);
            queue.push([placed, part]);
        }
    };
    const { placed: first, x, y } = getArrival(plan);
    const turned = first.pieces.map((piece) => turnPiece(piece, first.turn));
    reach(first, first.room.outdoors ? getGardenPart(turned, x, y) : 0);
    // Over the sides with open country past them
    const outer = plan.rooms.flatMap((placed) =>
        placed.room.outdoors
            ? HOUSE_SIDES.flatMap((side, i) => {
                  const [dx, dy] = stepOver(side);
                  return roomAt(plan, placed.x + dx, placed.y + dy)
                      ? []
                      : exits.get(placed)![i].map((part) => ({ placed, part }));
              })
            : [],
    );
    let isOutside = false;
    for (let at = queue.pop(); at; at = queue.pop()) {
        const [placed, part] = at;
        if (!isOutside && outer.some((way) => way.placed === placed && way.part === part)) {
            isOutside = true;
            outer.forEach((way) => reach(way.placed, way.part));
        }
        HOUSE_SIDES.forEach((side, i) => {
            const [dx, dy] = stepOver(side);
            const next = roomAt(plan, placed.x + dx, placed.y + dy);
            const facing = next && exits.get(next)![(i + 2) & 3];
            exits.get(placed)![i].forEach((from, tile) => {
                if (next && facing && from === part) {
                    reach(next, facing[tile]);
                }
            });
        });
    }
    return plan.rooms.filter((placed) => parts.get(placed)!.size === 0);
}

// ---- What a house has ----

// Every piece of furniture on the plan, one after another
export function* getPlanFurniture(plan: HousePlan): Generator<HouseFurniture> {
    for (const { pieces } of plan.rooms) {
        for (const [key] of pieces) {
            const furniture = getFurniture(key);
            if (furniture) {
                yield furniture;
            }
        }
    }
}

// The comforts its furniture gives, each at the best grade of it there is
export function getPlanComforts(plan: HousePlan): HouseComfort[] {
    const grades = new Map<HouseComfortId, HouseGrade>();
    for (const {
        kind: { comfort },
        piece: { grade },
    } of getPlanFurniture(plan)) {
        if (comfort && grade && grade > (grades.get(comfort) ?? 0)) {
            grades.set(comfort, grade);
        }
    }
    return [...grades].map(([id, grade]) => ({ id, grade }));
}

// How good a feast its kitchen can cook, with a table to lay it on: 0 for none
export function getFeastGrade(plan: HousePlan): number {
    let stove = 0;
    let table = false;
    for (const {
        kind: { use },
        piece: { grade },
    } of getPlanFurniture(plan)) {
        if (use === "cook") {
            stove = Math.max(stove, grade ?? 0);
        } else if (use === "feast") {
            table = true;
        }
    }
    return table ? stove : 0;
}

// Its worth: what everything owned costs, stored or not. Feasts and rests aren't part of it.
export function getHouseValue(house: SavedHouse): number {
    let value = HOUSE_DEED_COST;
    for (const id of house.styles ?? []) {
        value += HOUSE_STYLE_BY_ID.get(id)?.cost ?? 0;
    }
    for (const id of house.lands ?? []) {
        value += HOUSE_LAND_BY_ID.get(id)?.cost ?? 0;
    }
    for (const plot of HOUSE_PLOTS) {
        value += plot.size <= house.plot ? plot.cost : 0;
    }
    house.rooms.forEach(({ id, pieces }, index) => {
        // The first two came with the deed
        value += index < DEED_ROOMS.length ? 0 : (HOUSE_ROOM_BY_ID.get(id)?.cost ?? 0);
        value += getPiecesValue(pieces ?? []);
    });
    for (const [key, units] of Object.entries(house.stored ?? {})) {
        value += getUnitCost(key) * units;
    }
    return value;
}

const getUnitCost = (key: string): number => getFurniture(key)?.piece.cost ?? 0;

export function getPiecesValue(pieces: readonly PlacedPiece[]): number {
    return pieces.reduce((sum, piece) => sum + getUnitCost(piece[0]) * countUnits(piece), 0);
}

// The same for a plan, of what's in it: what a stranger's house is worth at least
export function getPlanValue(plan: HousePlan): number {
    let value = HOUSE_DEED_COST;
    value += HOUSE_STYLE_BY_ID.get(plan.style)?.cost ?? 0;
    value += HOUSE_LAND_BY_ID.get(plan.land)?.cost ?? 0;
    for (const { size, cost } of HOUSE_PLOTS) {
        value += size <= plan.plot ? cost : 0;
    }
    for (const { room, pieces } of plan.rooms) {
        value += room.cost + getPiecesValue(pieces);
    }
    // The deed's own two
    for (const { id } of DEED_ROOMS) {
        value -= plan.rooms.some(({ room }) => room.id === id) ? HOUSE_ROOM_BY_ID.get(id)!.cost : 0;
    }
    return value;
}

// ---- Buying ----

// What comes with the deed, the parlour behind the garden
const DEED_ROOMS: readonly SavedRoom[] = [
    { id: "garden", at: [3, 2] },
    { id: "parlour", at: [3, 3] },
];

export function createHouse(name: HouseName): SavedHouse {
    return {
        name,
        style: HOUSE_STYLES[0].id,
        land: HOUSE_LANDS[0].id,
        plot: HOUSE_PLOTS[0].size,
        rooms: DEED_ROOMS.map((room) => ({ ...room, at: [...room.at!] })),
    };
}

export function buyHouse(save: SaveData, name: HouseName): boolean {
    if (save.house || !pay(save, HOUSE_DEED_COST)) {
        return false;
    }
    save.house = createHouse(name);
    return true;
}

function pay(save: SaveData, cost: number): boolean {
    if (save.coins < cost) {
        return false;
    }
    save.coins -= cost;
    return true;
}

export function meetsHouseNeed(save: SaveData, need: HouseNeed | undefined): boolean {
    switch (need?.kind) {
        case undefined:
            return true;
        case "kills":
            return (save.enemyKills[need.enemy] ?? 0) >= need.count;
        case "map":
            return (save.mapVictories[need.map] ?? 0) > 0;
        case "maps":
            return countMapsBeaten(save) >= need.count;
    }
}

// How far one's got: [so far, of], for the shop's line on it
export function getHouseNeedProgress(save: SaveData, need: HouseNeed): [number, number] {
    switch (need.kind) {
        case "kills":
            return [Math.min(save.enemyKills[need.enemy] ?? 0, need.count), need.count];
        case "map":
            return [meetsHouseNeed(save, need) ? 1 : 0, 1];
        case "maps":
            return [Math.min(countMapsBeaten(save), need.count), need.count];
    }
}

function countMapsBeaten(save: SaveData): number {
    return CAMPAIGN_MAPS.filter((map) => (save.mapVictories[map.id] ?? 0) > 0).length;
}

export function countRooms(house: SavedHouse, id: string): number {
    return house.rooms.filter((room) => room.id === id).length;
}

// Whether the house has room for another of a room
export function canHoldRoom(house: SavedHouse, room: HouseRoomDef): boolean {
    return house.rooms.length < MAX_HOUSE_ROOMS && countRooms(house, room.id) < (room.max ?? 1);
}

// Whether a doorway of a room beside it leads onto a cell, or a garden does
export const hasDoorwayTo = (plan: HousePlan, x: number, y: number): boolean =>
    HOUSE_SIDES.some((side) => {
        const [dx, dy] = stepOver(side);
        const beside = roomAt(plan, x + dx, y + dy);
        return (
            beside !== undefined &&
            getRoomDoors(beside.room, beside.turn).includes(oppositeSide(side))
        );
    });

// How to turn a room for there to be a way into it: as it is if there's one already, or else the
// first quarter turn on that has one and cuts the fewest others off. As it is if none has.
export function findFacing(plan: HousePlan, placed: PlacedRoom): number {
    const isHere = ({ x, y }: PlacedRoom) => x === placed.x && y === placed.y;
    let best = placed.turn;
    let fewest = Infinity;
    for (let i = 0; i < 4; i++) {
        const turned = { ...placed, turn: (placed.turn + i) & 3 };
        const rooms = plan.rooms.some(isHere)
            ? plan.rooms.map((room) => (isHere(room) ? turned : room))
            : [...plan.rooms, turned];
        const cutOff = getCutOffRooms({ ...plan, rooms });
        if (cutOff.includes(turned)) {
            continue;
        }
        if (i === 0) {
            return turned.turn;
        }
        if (cutOff.length < fewest) {
            best = turned.turn;
            fewest = cutOff.length;
        }
    }
    return best;
}

// Turns a room there's no way into so that there is one, where that can be done
export function faceRoom(house: SavedHouse, index: number): void {
    const at = house.rooms[index]?.at;
    const plan = getHousePlan(house);
    const placed = at && roomAt(plan, at[0], at[1]);
    if (placed) {
        turnRoom(house, index, findFacing(plan, placed) - placed.turn);
    }
}

// The empty cell for another room: the nearest to the plot's middle that there'd be a way into it
// on, or the nearest there is. Undefined with every cell built on.
export function findFreeCell(
    plan: HousePlan,
    room: HouseRoomDef,
): readonly [x: number, y: number] | undefined {
    const middle = (HOUSE_CELLS - 1) / 2;
    const away = ([x, y]: readonly [number, number]) => (x - middle) ** 2 + (y - middle) ** 2;
    const free = Array.from(
        { length: HOUSE_CELLS ** 2 },
        (_, i) => [i % HOUSE_CELLS, Math.floor(i / HOUSE_CELLS)] as const,
    )
        .filter(([x, y]) => isOnPlot(plan.plot, x, y) && !roomAt(plan, x, y))
        .sort((a, b) => away(a) - away(b));
    const leadsIn = ([x, y]: readonly [number, number]) => {
        const placed: PlacedRoom = { room, x, y, turn: 0, pieces: [] };
        const turned = { ...placed, turn: findFacing(plan, placed) };
        return !getCutOffRooms({ ...plan, rooms: [...plan.rooms, turned] }).includes(turned);
    };
    return free.find(leadsIn) ?? free[0];
}

// Buys a room, onto a cell if one's given and it's free, or else put away. Its place in the
// house's rooms, or -1 if it can't be.
export function buyRoom(
    save: SaveData,
    id: string,
    at?: readonly [number, number],
    turn = 0,
): number {
    const house = save.house;
    const room = HOUSE_ROOM_BY_ID.get(id);
    if (
        !house ||
        !room ||
        !canHoldRoom(house, room) ||
        !meetsHouseNeed(save, room.needs) ||
        !pay(save, room.cost)
    ) {
        return -1;
    }
    const free = at && isOnPlot(house.plot, at[0], at[1]) && !getRoomIndexAt(house, at[0], at[1]);
    house.rooms.push(free ? { id, at: [at[0], at[1]], ...(turn && { turn }) } : { id });
    return house.rooms.length - 1;
}

// The place in house.rooms of the room on a cell, or undefined. 0 is a room: compare to undefined.
export function findRoomIndex(house: SavedHouse, x: number, y: number): number | undefined {
    const index = house.rooms.findIndex((room) => room.at?.[0] === x && room.at[1] === y);
    return index < 0 ? undefined : index;
}

function getRoomIndexAt(house: SavedHouse, x: number, y: number): boolean {
    return findRoomIndex(house, x, y) !== undefined;
}

// Puts a room on a cell. One that's there already changes places with it, or is put away if this
// one was.
export function placeRoom(house: SavedHouse, index: number, x: number, y: number): boolean {
    const room = house.rooms[index];
    if (!room || !isOnPlot(house.plot, x, y)) {
        return false;
    }
    const other = findRoomIndex(house, x, y);
    if (other === index) {
        return true;
    }
    const from = room.at;
    if (!from && !hasRoomForPieces(house, index, other)) {
        return false;
    }
    if (other !== undefined) {
        if (!from && isLastGarden(house, other) && room.id !== "garden") {
            return false;
        }
        if (from) {
            house.rooms[other].at = from;
        } else {
            delete house.rooms[other].at;
        }
    }
    room.at = [x, y];
    return true;
}

// Puts a room on a cell as placeRoom does, and turns it, and the one it changes places with, if
// there'd be no way in as they were
export function moveRoom(house: SavedHouse, index: number, x: number, y: number): boolean {
    const from = house.rooms[index]?.at;
    if (!placeRoom(house, index, x, y)) {
        return false;
    }
    faceRoom(house, index);
    const other = from && findRoomIndex(house, from[0], from[1]);
    if (other !== undefined) {
        faceRoom(house, other);
    }
    return true;
}

// Whether a room that's put away can come back with its furniture, in place of another or not
export function hasRoomForPieces(house: SavedHouse, index: number, other?: number): boolean {
    const pieces = house.rooms[index].pieces ?? [];
    const old = other === undefined ? [] : (house.rooms[other].pieces ?? []);
    return canHoldPieces(house, pieces, old);
}

// Puts a room away, furniture and all, for nothing. Not the last garden: it's the way in.
export function storeRoom(house: SavedHouse, index: number): boolean {
    const room = house.rooms[index];
    if (!room?.at || isLastGarden(house, index)) {
        return false;
    }
    delete room.at;
    return true;
}

export function isLastGarden(house: SavedHouse, index: number): boolean {
    return (
        house.rooms[index]?.id === "garden" &&
        !house.rooms.some((room, i) => i !== index && room.id === "garden" && room.at)
    );
}

export function turnRoom(house: SavedHouse, index: number, turns = 1): boolean {
    const room = house.rooms[index];
    if (!room) {
        return false;
    }
    const turn = ((room.turn ?? 0) + turns) & 3;
    if (turn === 0) {
        delete room.turn;
    } else {
        room.turn = turn;
    }
    return true;
}

// ---- Furnishing ----

export function countStored(house: SavedHouse, key: string): number {
    return house.stored?.[key] ?? 0;
}

// How many pieces there are in the rooms on the plan
export function countPieces(house: SavedHouse): number {
    return house.rooms.reduce((sum, { at, pieces }) => sum + (at ? (pieces?.length ?? 0) : 0), 0);
}

// How much of what it can hold a house has, 0 to 1: so many pieces, or so much to draw
export function getHouseFill(house: SavedHouse): number {
    const detail = house.rooms.reduce(
        (sum, { at, pieces }) => sum + (at && pieces ? getDetail(pieces) : 0),
        0,
    );
    return Math.max(countPieces(house) / MAX_HOUSE_PIECES, detail / MAX_HOUSE_DETAIL);
}

// Whether there's room for more, in place of some that's there. What takes up no more than that
// always fits, or a house that's over (what a piece counts as can change) couldn't be put right.
export function canHoldPieces(
    house: SavedHouse,
    more: readonly PlacedPiece[],
    old: readonly PlacedPiece[] = [],
): boolean {
    const count = more.length - old.length;
    const detail = getDetail(more) - getDetail(old);
    const used = house.rooms.reduce(
        (sum, { at, pieces }) => sum + (at && pieces ? getDetail(pieces) : 0),
        0,
    );
    return (
        (count <= 0 || countPieces(house) + count <= MAX_HOUSE_PIECES) &&
        (detail <= 0 || used + detail <= MAX_HOUSE_DETAIL)
    );
}

// Why a piece can't be put somewhere: where it is (housePlacing.ts), or what it takes to have it
export type FurnishProblem = PlacingProblem | "house" | "need" | "coins";

// A room's furniture with a piece put in, or moved: at is the one it's instead of
function withPiece(room: SavedRoom, piece: PlacedPiece, at?: number): PlacedPiece[] {
    const pieces = [...(room.pieces ?? [])];
    if (at === undefined) {
        pieces.push(piece);
    } else {
        pieces[at] = piece;
    }
    return pieces;
}

// Whether a garden with these pieces in it leaves a room with no way to it that had one
function cutsOff(house: SavedHouse, index: number, pieces: PlacedPiece[]): boolean {
    const rooms = house.rooms.map((room, i) => (i === index ? { ...room, pieces } : room));
    const count = (of: SavedHouse) => getCutOffRooms(getHousePlan(of)).length;
    return count({ ...house, rooms }) > count(house);
}

// What's left to pay for so much of a piece, once what's stored of it is used
export function getPieceCost(house: SavedHouse, key: string, units: number): number {
    return getUnitCost(key) * Math.max(units - countStored(house, key), 0);
}

// What's wrong with putting a piece in a room, in place of the one at `at` if that's given
export function findFurnishProblem(
    save: SaveData,
    index: number,
    piece: PlacedPiece,
    at?: number,
): FurnishProblem | undefined {
    const house = save.house;
    const saved = house?.rooms[index];
    const room = saved && HOUSE_ROOM_BY_ID.get(saved.id);
    const furniture = getFurniture(piece[0]);
    if (!house || !room || !furniture) {
        return "outside";
    }
    const old = at === undefined ? undefined : saved.pieces?.[at];
    const isOwned = old?.[0] === piece[0] || countStored(house, piece[0]) > 0;
    if (!isOwned && !meetsHouseNeed(save, furniture.piece.needs)) {
        return "need";
    }
    const problem = findPlacingProblem(room, saved.pieces ?? [], piece, at);
    if (problem) {
        return problem;
    }
    if (room.outdoors && saved.at && cutsOff(house, index, withPiece(saved, piece, at))) {
        return "way";
    }
    if (!canHoldPieces(house, [piece], old && [old])) {
        return "house";
    }
    const had = old?.[0] === piece[0] ? countUnits(old) : 0;
    return save.coins < getPieceCost(house, piece[0], countUnits(piece) - had)
        ? "coins"
        : undefined;
}

// Puts so much of a piece in storage, or takes it out, down to none
function store(house: SavedHouse, key: string, units: number): void {
    const { [key]: had = 0, ...rest } = house.stored ?? {};
    const left = Math.max(had + units, 0);
    house.stored = left > 0 ? { ...rest, [key]: left } : rest;
    if (Object.keys(house.stored).length === 0) {
        delete house.stored;
    }
}

// Puts a piece in a room, from storage or bought, in place of the one at `at` if that's given:
// moved, turned, made bigger or smaller, or another of its kind. What's over goes into storage.
export function putPiece(save: SaveData, index: number, piece: PlacedPiece, at?: number): boolean {
    if (findFurnishProblem(save, index, piece, at)) {
        return false;
    }
    const house = save.house!;
    const room = house.rooms[index];
    const old = at === undefined ? undefined : room.pieces![at];
    if (old) {
        store(house, old[0], countUnits(old));
    }
    const units = countUnits(piece);
    save.coins -= getPieceCost(house, piece[0], units);
    store(house, piece[0], -units);
    room.pieces = withPiece(room, piece, at);
    return true;
}

// Puts a piece away
export function storePiece(house: SavedHouse, index: number, at: number): boolean {
    const room = house.rooms[index];
    const piece = room?.pieces?.[at];
    if (!piece) {
        return false;
    }
    store(house, piece[0], countUnits(piece));
    setPieces(
        room,
        room.pieces!.filter((_, i) => i !== at),
    );
    return true;
}

function setPieces(room: SavedRoom, pieces: PlacedPiece[]): void {
    if (pieces.length > 0) {
        room.pieces = pieces;
    } else {
        delete room.pieces;
    }
}

// A piece of the house: its room's place in the house's, and its own in the room's
export type PiecePlace = { room: number; piece: number };

// What putting a piece in a room comes to, and what's wrong with it if it can't go there. from: the
// one it's instead of, in that room or another.
export function tryPiece(
    save: SaveData,
    index: number,
    piece: PlacedPiece,
    from?: PiecePlace,
): { cost: number; problem?: FurnishProblem } {
    if (!save.house) {
        return { cost: 0, problem: "outside" };
    }
    // As it'd be with the old one away, on a copy
    const house = { ...save.house, rooms: save.house.rooms.map((room) => ({ ...room })) };
    if (from) {
        storePiece(house, from.room, from.piece);
    }
    return {
        cost: getPieceCost(house, piece[0], countUnits(piece)),
        problem: findFurnishProblem({ ...save, house }, index, piece),
    };
}

// Puts a piece in a room in place of one from that room or another: moved there, or swapped for it
export function movePiece(
    save: SaveData,
    from: PiecePlace,
    index: number,
    piece: PlacedPiece,
): boolean {
    const house = save.house;
    if (
        !house?.rooms[from.room]?.pieces?.[from.piece] ||
        tryPiece(save, index, piece, from).problem
    ) {
        return false;
    }
    if (from.room === index) {
        return putPiece(save, index, piece, from.piece);
    }
    storePiece(house, from.room, from.piece);
    return putPiece(save, index, piece);
}

export function emptyRoom(house: SavedHouse, index: number): boolean {
    const room = house.rooms[index];
    if (!room?.pieces) {
        return false;
    }
    for (const piece of room.pieces) {
        store(house, piece[0], countUnits(piece));
    }
    delete room.pieces;
    return true;
}

// What it costs to have a room furnished as it comes, with what's stored used first
export function getFurnishCost(house: SavedHouse, room: HouseRoomDef): number {
    const units = new Map<string, number>();
    for (const piece of room.furnished) {
        units.set(piece[0], (units.get(piece[0]) ?? 0) + countUnits(piece));
    }
    return [...units].reduce((sum, [key, count]) => sum + getPieceCost(house, key, count), 0);
}

// Furnishes an empty room as it comes
export function furnishRoom(save: SaveData, index: number): boolean {
    const house = save.house;
    const saved = house?.rooms[index];
    const room = saved && HOUSE_ROOM_BY_ID.get(saved.id);
    if (
        !house ||
        !room ||
        saved.pieces ||
        !canHoldPieces(house, room.furnished) ||
        !pay(save, getFurnishCost(house, room))
    ) {
        return false;
    }
    for (const piece of room.furnished) {
        store(house, piece[0], -countUnits(piece));
    }
    saved.pieces = [...room.furnished];
    return true;
}

// The furniture as it is, to go back to
export type FurnitureMark = {
    rooms: { id: string; pieces?: readonly PlacedPiece[] }[];
    stored?: Record<string, number>;
    coins: number;
};

export function markFurniture({ house, coins }: SaveData): FurnitureMark {
    return {
        rooms: house!.rooms.map(({ id, pieces }) => ({ id, pieces })),
        stored: house!.stored,
        coins,
    };
}

// Puts the furniture back as it was, for what it's cost since. spent: that, for coins that have
// changed for other reasons as well.
export function undoFurniture(
    save: SaveData,
    { rooms, stored, coins }: FurnitureMark,
    spent = coins - save.coins,
): boolean {
    const house = save.house;
    // Nothing else may have changed: a room's known by its place
    if (!house || rooms.some(({ id }, i) => house.rooms[i]?.id !== id)) {
        return false;
    }
    rooms.forEach(({ pieces }, i) => setPieces(house.rooms[i], [...(pieces ?? [])]));
    if (stored) {
        house.stored = stored;
    } else {
        delete house.stored;
    }
    save.coins += spent;
    return true;
}

export function ownsStyle(house: SavedHouse, id: string): boolean {
    return id === HOUSE_STYLES[0].id || (house.styles?.includes(id) ?? false);
}

export function ownsLand(house: SavedHouse, id: string): boolean {
    return id === HOUSE_LANDS[0].id || (house.lands?.includes(id) ?? false);
}

// Builds the house in a style, buying it first if it isn't owned
export function useStyle(save: SaveData, id: string): boolean {
    const house = save.house;
    const style = HOUSE_STYLE_BY_ID.get(id);
    if (!house || !style) {
        return false;
    }
    if (!ownsStyle(house, id)) {
        if (!pay(save, style.cost)) {
            return false;
        }
        house.styles = [...(house.styles ?? []), id];
    }
    house.style = id;
    return true;
}

export function useLand(save: SaveData, id: string): boolean {
    const house = save.house;
    const land = HOUSE_LAND_BY_ID.get(id);
    if (!house || !land) {
        return false;
    }
    if (!ownsLand(house, id)) {
        if (!pay(save, land.cost)) {
            return false;
        }
        house.lands = [...(house.lands ?? []), id];
    }
    house.land = id;
    return true;
}

export function getNextPlot(house: SavedHouse): HousePlotDef | undefined {
    return HOUSE_PLOTS.find((plot) => plot.size > house.plot);
}

export function buyPlot(save: SaveData): boolean {
    const next = save.house && getNextPlot(save.house);
    if (!next || !pay(save, next.cost)) {
        return false;
    }
    save.house!.plot = next.size;
    return true;
}

export function nameHouse(house: SavedHouse, name: HouseName): boolean {
    if (!isHouseName(name)) {
        return false;
    }
    house.name = [name[0], name[1]];
    return true;
}

// ---- Comforts, feasts and rests ----

// The comforts working: those picked that the furniture still gives, as many as the rank has
// room for
export function getActiveComforts(house: SavedHouse): HouseComfort[] {
    const plan = getHousePlan(house);
    const given = new Map(getPlanComforts(plan).map((comfort) => [comfort.id, comfort]));
    const room = getHouseRank(getHouseValue(house)).comforts;
    return (house.comforts ?? []).flatMap((id) => given.get(id) ?? []).slice(0, room);
}

// Picks a comfort, or drops one that's picked. With no room for another the oldest goes.
export function toggleComfort(house: SavedHouse, id: HouseComfortId): boolean {
    const active = getActiveComforts(house).map((comfort) => comfort.id);
    if (active.includes(id)) {
        house.comforts = active.filter((other) => other !== id);
        return true;
    }
    if (!getPlanComforts(getHousePlan(house)).some((comfort) => comfort.id === id)) {
        return false;
    }
    const room = getHouseRank(getHouseValue(house)).comforts;
    house.comforts = [...active.slice(Math.max(0, active.length - room + 1)), id];
    return true;
}

export function canLayFeast(save: SaveData, feast: HouseFeastDef): boolean {
    return (
        save.house !== undefined &&
        save.coins >= feast.cost &&
        getFeastGrade(getHousePlan(save.house)) >= feast.grade
    );
}

// Lays a feast, in place of any there still is
export function layFeast(save: SaveData, id: string): boolean {
    const feast = HOUSE_FEAST_BY_ID.get(id);
    if (!feast || !canLayFeast(save, feast) || !pay(save, feast.cost)) {
        return false;
    }
    save.house!.feast = { id, runs: HOUSE_FEAST_RUNS };
    return true;
}

// Rests at someone's house, once a day, for one of its comforts. day: today's key, UTC (dayKey in
// content/periodicQuests.ts).
export function canRest(save: SaveData, day: string): boolean {
    return save.houseRested !== day && save.coins >= HOUSE_REST_COST;
}

export function restAtHouse(
    save: SaveData,
    plan: HousePlan,
    comfort: HouseComfortId,
    day: string,
): boolean {
    const given = getPlanComforts(plan).find(({ id }) => id === comfort);
    if (!given || !canRest(save, day) || !pay(save, HOUSE_REST_COST)) {
        return false;
    }
    save.houseRested = day;
    save.houseRest = { comfort, grade: given.grade, runs: HOUSE_REST_RUNS };
    return true;
}

// What the house does for a run: its comforts, the feast and a rest at someone else's
export function getHouseStats(save: SaveData): Stats {
    const stats = emptyStats();
    if (save.house) {
        for (const { id, grade } of getActiveComforts(save.house)) {
            addHouseBonus(stats, HOUSE_COMFORT_BY_ID.get(id)!.grades[grade - 1]);
        }
        const feast = save.house.feast && HOUSE_FEAST_BY_ID.get(save.house.feast.id);
        if (feast && save.house.feast!.runs > 0) {
            addHouseBonus(stats, feast.bonus);
        }
    }
    const rest = save.houseRest;
    if (rest && rest.runs > 0) {
        addHouseBonus(stats, HOUSE_COMFORT_BY_ID.get(rest.comfort)!.grades[rest.grade - 1]);
    }
    return stats;
}

// A run they were on is over: a feast and a rest have one less in them
export function useUpHouseRun(save: SaveData): void {
    const house = save.house;
    if (house?.feast) {
        house.feast.runs--;
        if (house.feast.runs <= 0) {
            delete house.feast;
        }
    }
    if (save.houseRest) {
        save.houseRest.runs--;
        if (save.houseRest.runs <= 0) {
            delete save.houseRest;
        }
    }
}

// ---- From a save ----

// As much of a piece as there's any use for
const MAX_STORED = 9_999;

// A listing's key, which the owner's game makes (client/HouseDirectory.ts)
export const HOUSE_KEY = /^[A-Za-z0-9_-]{32}$/;

export function isHouseName(value: unknown): value is HouseName {
    return (
        Array.isArray(value) &&
        value.length === 2 &&
        [HOUSE_FIRST_NAMES, HOUSE_SECOND_NAMES].every(
            (names, i) => Number.isInteger(value[i]) && value[i] >= 0 && value[i] < names.length,
        )
    );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);

const count = (value: unknown, max: number): number =>
    typeof value === "number" && isFinite(value)
        ? Math.min(Math.max(Math.floor(value), 0), max)
        : 0;

// The list's ids that are known, each once
function known<T extends string>(raw: unknown, isKnown: (id: string) => boolean): T[] {
    return Array.isArray(raw)
        ? [...new Set(raw)].filter((id): id is T => typeof id === "string" && isKnown(id))
        : [];
}

function cleanRoom(raw: unknown): { room: SavedRoom; loose: PlacedPiece[] } | undefined {
    if (!isRecord(raw) || typeof raw.id !== "string") {
        return undefined;
    }
    const def = HOUSE_ROOM_BY_ID.get(raw.id);
    if (!def) {
        return undefined;
    }
    const room: SavedRoom = { id: def.id };
    if (Array.isArray(raw.at) && raw.at.length === 2 && raw.at.every(Number.isInteger)) {
        room.at = [raw.at[0], raw.at[1]];
    }
    const turn = count(raw.turn, 3);
    if (turn > 0) {
        room.turn = turn;
    }
    const { pieces, loose } = cleanPieces(def, raw.pieces);
    setPieces(room, pieces);
    return { room, loose };
}

// The pieces of a room that can stand where they are, and those that can't: a newer game's rules
// can be other than this one's, and what's been paid for goes into storage rather than nowhere
export function cleanPieces(
    room: HouseRoomDef,
    raw: unknown,
): { pieces: PlacedPiece[]; loose: PlacedPiece[] } {
    const pieces: PlacedPiece[] = [];
    const loose: PlacedPiece[] = [];
    for (const one of Array.isArray(raw) ? raw : []) {
        if (!Array.isArray(one) || typeof one[0] !== "string" || !getFurniture(one[0])) {
            continue;
        }
        const [x = 0, y = 0, turn = 0, w = 1, h = 1] = one
            .slice(1)
            .map((n) => count(n, HOUSE_ROOM_TILES));
        const piece = makePiece(one[0], x, y, turn, w, h);
        (findPlacingProblem(room, pieces, piece) ? loose : pieces).push(piece);
    }
    return { pieces, loose };
}

// A house as a save has it, with what this game doesn't know left out. Undefined for none, or for
// what isn't one.
export function cleanHouse(raw: unknown): SavedHouse | undefined {
    if (!isRecord(raw) || !Array.isArray(raw.rooms)) {
        return undefined;
    }
    const house = createHouse(isHouseName(raw.name) ? raw.name : [0, 0]);
    const styles = known(raw.styles, (id) => HOUSE_STYLE_BY_ID.has(id) && id !== house.style);
    if (styles.length > 0) {
        house.styles = styles;
    }
    if (typeof raw.style === "string" && ownsStyle(house, raw.style)) {
        house.style = raw.style;
    }
    const lands = known(raw.lands, (id) => HOUSE_LAND_BY_ID.has(id) && id !== house.land);
    if (lands.length > 0) {
        house.lands = lands;
    }
    if (typeof raw.land === "string" && ownsLand(house, raw.land)) {
        house.land = raw.land;
    }
    house.plot = HOUSE_PLOTS.find((plot) => plot.size === raw.plot)?.size ?? house.plot;

    // The first two are the deed's, whatever else is wrong with them
    const rooms: SavedRoom[] = [];
    const taken = new Set<string>();
    const add = (room: SavedRoom) => {
        const key = String(room.at);
        if (room.at && (!isOnPlot(house.plot, room.at[0], room.at[1]) || taken.has(key))) {
            delete room.at;
        }
        if (room.at) {
            taken.add(key);
        }
        rooms.push(room);
    };
    const saved = raw.rooms.map(cleanRoom);
    const loose = saved.flatMap((it) => it?.loose ?? []);
    house.rooms.forEach((deed, i) => {
        const room = saved[i]?.room;
        add(room?.id === deed.id ? room : { ...deed });
    });
    for (const { room } of saved.slice(house.rooms.length).flatMap((it) => it ?? [])) {
        const def = HOUSE_ROOM_BY_ID.get(room.id)!;
        const holds =
            rooms.length < MAX_HOUSE_ROOMS &&
            rooms.filter(({ id }) => id === def.id).length < (def.max ?? 1);
        if (holds) {
            add(room);
        }
    }
    house.rooms = rooms;
    for (const [key, units] of Object.entries(isRecord(raw.stored) ? raw.stored : {})) {
        if (getFurniture(key)) {
            store(house, key, count(units, MAX_STORED));
        }
    }
    loose.forEach((piece) => store(house, piece[0], countUnits(piece)));
    if (!rooms.some((room) => room.id === "garden" && room.at)) {
        putGardenDown(house);
    }

    const comforts = known<HouseComfortId>(raw.comforts, (id) => HOUSE_COMFORT_BY_ID.has(id));
    if (comforts.length > 0) {
        house.comforts = comforts;
    }
    if (isRecord(raw.feast) && HOUSE_FEAST_BY_ID.has(raw.feast.id as string)) {
        const runs = count(raw.feast.runs, HOUSE_FEAST_RUNS);
        if (runs > 0) {
            house.feast = { id: raw.feast.id as string, runs };
        }
    }
    const key = isRecord(raw.listed) ? raw.listed.key : undefined;
    if (isRecord(raw.listed) && typeof key === "string" && HOUSE_KEY.test(key)) {
        house.listed = {
            key,
            tips: count(raw.listed.tips, Number.MAX_SAFE_INTEGER),
            ...(raw.listed.closing === true && { closing: true }),
        };
    }
    return house;
}

// There's always a way in: the first garden, on the first free cell of the plot (or in the way of
// whatever's in the first, if it's full)
function putGardenDown(house: SavedHouse): void {
    const first = (HOUSE_CELLS - house.plot) / 2;
    const garden = house.rooms.findIndex((room) => room.id === "garden");
    for (let i = 0; i < house.plot * house.plot; i++) {
        const x = first + (i % house.plot);
        const y = first + Math.floor(i / house.plot);
        if (findRoomIndex(house, x, y) === undefined) {
            house.rooms[garden].at = [x, y];
            return;
        }
    }
    placeRoom(house, garden, first, first);
}

export function cleanHouseRest(raw: unknown): HouseRest | undefined {
    if (!isRecord(raw) || !HOUSE_COMFORT_BY_ID.has(raw.comfort as HouseComfortId)) {
        return undefined;
    }
    const grade = count(raw.grade, 3);
    const runs = count(raw.runs, HOUSE_REST_RUNS);
    return grade > 0 && runs > 0
        ? { comfort: raw.comfort as HouseComfortId, grade: grade as HouseGrade, runs }
        : undefined;
}
