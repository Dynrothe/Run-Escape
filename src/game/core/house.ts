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
    HOUSE_SECOND_NAMES,
    HOUSE_STYLES,
    HOUSE_STYLE_BY_ID,
    HouseComfortId,
    HouseFeastDef,
    HouseGrade,
    HouseName,
    HouseNeed,
    HousePieceDef,
    HousePlotDef,
    HouseRoomDef,
    HouseSide,
    HouseSlotDef,
    MAX_HOUSE_ROOMS,
    addHouseBonus,
    getHouseRank,
} from "../content/house";
import { HOUSE_ROOM_BY_ID } from "../content/houseRooms";
import { CAMPAIGN_MAPS } from "../content/maps";
import { Stats, emptyStats } from "../content/types";
import type { SaveData } from "./save";

// The player-owned house as a save keeps it, and everything that's done to it: buying, moving,
// furnishing, its comforts and feasts, and resting at someone else's. What there is to buy is in
// content/house.ts and houseRooms.ts. Nothing here draws or runs a run; the sim only gets the
// stats getHouseStats adds up.

// A room owned. Its place in SavedHouse.rooms is what it's known by.
export type SavedRoom = {
    // HouseRoomDef.id
    id: string;
    // Its cell on the plan, HOUSE_CELLS a side from the south-west. None is one put away.
    at?: [x: number, y: number];
    // Quarter turns clockwise
    turn?: number;
    // What's on show, slot id -> piece id
    slots?: Record<string, string>;
    // Every piece bought for it, slot id -> piece ids
    owned?: Record<string, string[]>;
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
    // Slot id -> piece id
    slots: Readonly<Record<string, string>>;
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

// Clockwise from the west, as a loc's rotation goes
const SIDES: readonly HouseSide[] = ["west", "north", "east", "south"];
export const SIDE_STEPS: Readonly<Record<HouseSide, readonly [dx: number, dy: number]>> = {
    west: [-1, 0],
    north: [0, 1],
    east: [1, 0],
    south: [0, -1],
};

export function oppositeSide(side: HouseSide): HouseSide {
    return SIDES[(SIDES.indexOf(side) + 2) & 3];
}

export function turnSide(side: HouseSide, turn: number): HouseSide {
    return SIDES[(SIDES.indexOf(side) + turn) & 3];
}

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
    for (const { id, at, turn, slots } of house.rooms) {
        const room = HOUSE_ROOM_BY_ID.get(id);
        if (room && at) {
            rooms.push({ room, x: at[0], y: at[1], turn: turn ?? 0, slots: slots ?? {} });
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
    const [dx, dy] = SIDE_STEPS[side];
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

// The rooms there's no way to on foot: from outside, through a garden, and on by the doors
export function getCutOffRooms(plan: HousePlan): PlacedRoom[] {
    const reached = new Set<PlacedRoom>();
    const queue: PlacedRoom[] = [];
    const reach = (placed: PlacedRoom | undefined) => {
        if (placed && !reached.has(placed)) {
            reached.add(placed);
            queue.push(placed);
        }
    };
    for (const placed of plan.rooms) {
        const onto = SIDES.some((side) => {
            const [dx, dy] = SIDE_STEPS[side];
            return !roomAt(plan, placed.x + dx, placed.y + dy);
        });
        if (placed.room.outdoors && onto) {
            reach(placed);
        }
    }
    for (let placed = queue.pop(); placed; placed = queue.pop()) {
        for (const side of SIDES) {
            if (getRoomSide(plan, placed, side) !== "wall") {
                const [dx, dy] = SIDE_STEPS[side];
                reach(roomAt(plan, placed.x + dx, placed.y + dy));
            }
        }
    }
    return plan.rooms.filter((placed) => !reached.has(placed));
}

// ---- What a house has ----

export function getPiece(slot: HouseSlotDef, id: string | undefined): HousePieceDef | undefined {
    return id === undefined ? undefined : slot.pieces.find((piece) => piece.id === id);
}

// Calls back with every piece on show
export function forEachPiece(
    plan: HousePlan,
    onPiece: (piece: HousePieceDef, slot: HouseSlotDef, placed: PlacedRoom) => void,
): void {
    for (const placed of plan.rooms) {
        for (const slot of placed.room.slots) {
            const piece = getPiece(slot, placed.slots[slot.id]);
            if (piece) {
                onPiece(piece, slot, placed);
            }
        }
    }
}

// The comforts its furniture gives, each at the best grade of it on show
export function getPlanComforts(plan: HousePlan): HouseComfort[] {
    const grades = new Map<HouseComfortId, HouseGrade>();
    forEachPiece(plan, ({ grade }, { comfort }) => {
        if (comfort && grade && grade > (grades.get(comfort) ?? 0)) {
            grades.set(comfort, grade);
        }
    });
    return [...grades].map(([id, grade]) => ({ id, grade }));
}

// How good a feast its kitchen can cook, with a table to lay it on: 0 for none
export function getFeastGrade(plan: HousePlan): number {
    let stove = 0;
    let table = false;
    forEachPiece(plan, ({ grade }, { use }) => {
        if (use === "cook") {
            stove = Math.max(stove, grade ?? 0);
        } else if (use === "feast") {
            table = true;
        }
    });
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
    house.rooms.forEach(({ id, owned }, index) => {
        const room = HOUSE_ROOM_BY_ID.get(id);
        if (!room) {
            return;
        }
        // The first two came with the deed
        value += index < DEED_ROOMS.length ? 0 : room.cost;
        for (const slot of room.slots) {
            for (const pieceId of owned?.[slot.id] ?? []) {
                value += getPiece(slot, pieceId)?.cost ?? 0;
            }
        }
    });
    return value;
}

// The same for a plan, of what's on show in it: what a stranger's house is worth at least
export function getPlanValue(plan: HousePlan): number {
    let value = HOUSE_DEED_COST;
    value += HOUSE_STYLE_BY_ID.get(plan.style)?.cost ?? 0;
    value += HOUSE_LAND_BY_ID.get(plan.land)?.cost ?? 0;
    for (const { size, cost } of HOUSE_PLOTS) {
        value += size <= plan.plot ? cost : 0;
    }
    for (const { room } of plan.rooms) {
        value += room.cost;
    }
    // The deed's own two
    for (const { id } of DEED_ROOMS) {
        value -= plan.rooms.some(({ room }) => room.id === id) ? HOUSE_ROOM_BY_ID.get(id)!.cost : 0;
    }
    forEachPiece(plan, ({ cost }) => {
        value += cost;
    });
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

// Buys a room, onto a cell if one's given and it's free, or else put away. Its place in the
// house's rooms, or -1 if it can't be.
export function buyRoom(save: SaveData, id: string, at?: readonly [number, number]): number {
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
    house.rooms.push(free ? { id, at: [at[0], at[1]] } : { id });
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

export function ownsPiece(room: SavedRoom, slotId: string, pieceId: string): boolean {
    return room.owned?.[slotId]?.includes(pieceId) ?? false;
}

// Buys a piece for a room's slot, and puts it on show there
export function buyPiece(save: SaveData, index: number, slotId: string, pieceId: string): boolean {
    const room = save.house?.rooms[index];
    const slot = getSlot(room, slotId);
    const piece = slot && getPiece(slot, pieceId);
    if (
        !room ||
        !piece ||
        ownsPiece(room, slotId, pieceId) ||
        !meetsHouseNeed(save, piece.needs) ||
        !pay(save, piece.cost)
    ) {
        return false;
    }
    room.owned = {
        ...room.owned,
        [slotId]: [...(room.owned?.[slotId] ?? []), pieceId],
    };
    room.slots = { ...room.slots, [slotId]: pieceId };
    return true;
}

// Puts a piece that's owned on show, or clears the slot
export function showPiece(house: SavedHouse, index: number, slotId: string, pieceId?: string) {
    const room = house.rooms[index];
    if (!room || !getSlot(room, slotId)) {
        return false;
    }
    if (pieceId === undefined) {
        const { [slotId]: _, ...rest } = room.slots ?? {};
        room.slots = rest;
        return true;
    }
    if (!ownsPiece(room, slotId, pieceId)) {
        return false;
    }
    room.slots = { ...room.slots, [slotId]: pieceId };
    return true;
}

function getSlot(room: SavedRoom | undefined, slotId: string): HouseSlotDef | undefined {
    return room && HOUSE_ROOM_BY_ID.get(room.id)?.slots.find((slot) => slot.id === slotId);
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

function cleanRoom(raw: unknown): SavedRoom | undefined {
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
    const owned: Record<string, string[]> = {};
    const slots: Record<string, string> = {};
    for (const slot of def.slots) {
        const pieces = known(isRecord(raw.owned) ? raw.owned[slot.id] : undefined, (id) =>
            Boolean(getPiece(slot, id)),
        );
        if (pieces.length > 0) {
            owned[slot.id] = pieces;
            const shown = isRecord(raw.slots) ? raw.slots[slot.id] : undefined;
            if (typeof shown === "string" && pieces.includes(shown)) {
                slots[slot.id] = shown;
            }
        }
    }
    if (Object.keys(owned).length > 0) {
        room.owned = owned;
        room.slots = slots;
    }
    return room;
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
    house.rooms.forEach((deed, i) => {
        add(saved[i]?.id === deed.id ? saved[i]! : { ...deed });
    });
    for (const room of saved.slice(house.rooms.length)) {
        const def = room && HOUSE_ROOM_BY_ID.get(room.id)!;
        const holds =
            def &&
            rooms.length < MAX_HOUSE_ROOMS &&
            rooms.filter(({ id }) => id === def.id).length < (def.max ?? 1);
        if (holds) {
            add(room);
        }
    }
    house.rooms = rooms;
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
