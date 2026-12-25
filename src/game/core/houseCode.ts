import { CHARACTERS } from "../content/characters";
import {
    HOUSE_CELLS,
    HOUSE_FIRST_NAMES,
    HOUSE_LANDS,
    HOUSE_PLOTS,
    HOUSE_SECOND_NAMES,
    HOUSE_STYLES,
    MAX_HOUSE_DETAIL,
    MAX_HOUSE_PIECES,
    PlacedPiece,
} from "../content/house";
import { HOUSE_KINDS, getFurniture } from "../content/houseFurniture";
import { HOUSE_ROOM_BY_WIRE } from "../content/houseRooms";
import { CAPE_PARTS } from "../content/maxCape";
import { PETS, isPetFound } from "../content/pets";
import { BODY_COLOURS, BODY_PARTS, WardrobeLook, cleanLook } from "../content/wardrobe";
import {
    HousePlan,
    PlacedRoom,
    SavedHouse,
    cleanPieces,
    getHousePlan,
    getHouseValue,
    getPlanValue,
    isOnPlot,
} from "./house";
import { getDetail, isLaidByTile, makePiece } from "./housePlacing";
import type { SaveData } from "./save";

// A house as a short code, to send to someone or put in the directory: everything a visitor sees of
// it, and nothing else of the save. Bits, in base64url. A code comes from a stranger, so reading
// one trusts nothing: what isn't a house comes out undefined, and everything's looked up in this
// game's own lists. There's no text in it.
//
// What a newer game has that this one doesn't is left out of a house rather than spoiling it, so
// new rooms, pieces, styles and the rest need no new version: only a change to the layout does.

const VERSION = 1;

// How many of its pets a house shows, of those found
export const MAX_HOUSE_PETS = 6;

// Most houses' codes are a few hundred letters. This is what one takes with all the furniture a
// house can have, no two pieces of it the same. The directory's Worker has the same limit
// (HOUSE_CODE in server/cloud-saves/schema.mjs).
export const MAX_HOUSE_CODE = 3_200;

// Its value goes in thousands
const VALUE_UNIT = 1_000;
const VALUE_BITS = 16;

// Everyone seen in a visit: the owner, by the adventurer they play and their Wardrobe look
export type SharedHouse = {
    plan: HousePlan;
    value: number;
    // CharacterDef.id
    character: string;
    look?: WardrobeLook;
    // PetDef.id
    pets: string[];
};

export function getSharedHouse(save: SaveData, house: SavedHouse, character: string): SharedHouse {
    const found = PETS.filter((pet) => isPetFound(save.trophies, pet.id)).map((pet) => pet.id);
    // The one that's along on runs first
    const pets = [...new Set([...(save.pet ? [save.pet] : []), ...found])];
    return {
        plan: getHousePlan(house),
        value: getHouseValue(house),
        character,
        look: save.look,
        pets: pets.slice(0, MAX_HOUSE_PETS),
    };
}

// ---- Bits ----

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

class BitWriter {
    private readonly bits: number[] = [];

    write(value: number, size: number): void {
        for (let i = size - 1; i >= 0; i--) {
            this.bits.push((value >> i) & 1);
        }
    }

    // As letters of 6 bits, with a check on the end
    finish(): string {
        while (this.bits.length % 6 !== 0) {
            this.bits.push(0);
        }
        const letters: number[] = [];
        for (let i = 0; i < this.bits.length; i += 6) {
            letters.push(this.bits.slice(i, i + 6).reduce((n, bit) => n * 2 + bit, 0));
        }
        const check = checksum(letters);
        letters.push(check >> 6, check & 63);
        return letters.map((letter) => LETTERS[letter]).join("");
    }
}

// Reads past the end as zeros, and says so
class BitReader {
    private at = 0;
    short = false;

    constructor(private readonly letters: readonly number[]) {}

    read(size: number): number {
        let value = 0;
        for (let i = 0; i < size; i++, this.at++) {
            const letter = this.letters[Math.floor(this.at / 6)];
            if (letter === undefined) {
                this.short = true;
            }
            value = value * 2 + (((letter ?? 0) >> (5 - (this.at % 6))) & 1);
        }
        return value;
    }
}

// 12 bits over the letters, so that a code cut short or mistyped is told apart from a house
function checksum(letters: readonly number[]): number {
    let hash = 0x811c9dc5;
    for (const letter of letters) {
        hash = Math.imul(hash ^ letter, 0x01000193);
    }
    return ((hash >>> 12) ^ hash) & 0xfff;
}

// An adventurer or a pet goes by a hash of its id, so that neither's list has to keep its order.
// houseCode.test.ts checks that no two are the same.
export function hashId(id: string): number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < id.length; i++) {
        hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
    }
    return ((hash >>> 16) ^ hash) & 0xffff;
}

const ID_BITS = 16;

function findById<T extends { id: string }>(list: readonly T[], hash: number): T | undefined {
    return list.find(({ id }) => hashId(id) === hash);
}

// ---- The look ----

const KIT_BITS = 12;
const COLOUR_BITS = 6;
const SLOT_BITS = 4;
const OBJ_BITS = 16;
// Nothing worn over the body there. No item has it for an id.
const NOTHING_WORN = 0xffff;

function writeLook(bits: BitWriter, look: WardrobeLook | undefined): void {
    bits.write(look?.body ? 1 : 0, 1);
    if (look?.body) {
        const { body } = look;
        bits.write(body.bodyType, 1);
        BODY_PARTS.forEach((_, i) => bits.write(body.kits[i], KIT_BITS));
        BODY_COLOURS.forEach((_, i) => bits.write(body.colors[i], COLOUR_BITS));
    }
    const worn = Object.entries(look?.outfit ?? {}).flatMap(([slot, objId]) =>
        objId === undefined ? [] : [[Number(slot), objId] as const],
    );
    bits.write(worn.length, SLOT_BITS);
    for (const [slot, objId] of worn) {
        bits.write(slot, SLOT_BITS);
        bits.write(objId < 0 ? NOTHING_WORN : objId, OBJ_BITS);
    }
    bits.write(look?.capeColours ? 1 : 0, 1);
    CAPE_PARTS.forEach((_, i) => {
        if (look?.capeColours) {
            bits.write(look.capeColours[i], OBJ_BITS);
        }
    });
}

function readLook(bits: BitReader): WardrobeLook | undefined {
    const look: WardrobeLook = {};
    if (bits.read(1)) {
        look.body = {
            bodyType: bits.read(1) as 0 | 1,
            kits: BODY_PARTS.map(() => bits.read(KIT_BITS)),
            colors: BODY_COLOURS.map(() => bits.read(COLOUR_BITS)),
        };
    }
    const worn = bits.read(SLOT_BITS);
    const outfit: Record<number, number> = {};
    for (let i = 0; i < worn; i++) {
        const slot = bits.read(SLOT_BITS);
        const objId = bits.read(OBJ_BITS);
        outfit[slot] = objId === NOTHING_WORN ? -1 : objId;
    }
    look.outfit = outfit;
    if (bits.read(1)) {
        look.capeColours = CAPE_PARTS.map(() => bits.read(OBJ_BITS));
    }
    // Only what the Wardrobe has, as from any other player
    return cleanLook(look);
}

// ---- The house ----

const NAME_BITS = 8;
const LIST_BITS = 6;
const CELL_BITS = 6;
const ROOM_BITS = 6;
const PET_BITS = 3;
// A room's furniture goes by what it is: each kind's piece once, then where each of them is
const GROUPS_BITS = 6;
const KIND_BITS = 8;
const PIECE_BITS = 5;
const COUNT_BITS = 6;
const TILE_BITS = 3;
const TURN_BITS = 3;

export function encodeHouse({ plan, value, character, look, pets }: SharedHouse): string {
    const bits = new BitWriter();
    bits.write(VERSION, 4);
    bits.write(plan.name[0], NAME_BITS);
    bits.write(plan.name[1], NAME_BITS);
    bits.write(placeOf(HOUSE_STYLES, plan.style), LIST_BITS);
    bits.write(placeOf(HOUSE_LANDS, plan.land), LIST_BITS);
    bits.write(
        HOUSE_PLOTS.findIndex((plot) => plot.size === plan.plot),
        2,
    );
    bits.write(Math.min(Math.floor(value / VALUE_UNIT), 2 ** VALUE_BITS - 1), VALUE_BITS);
    bits.write(hashId(character), ID_BITS);
    writeLook(bits, look);
    bits.write(Math.min(pets.length, MAX_HOUSE_PETS), PET_BITS);
    for (const pet of pets.slice(0, MAX_HOUSE_PETS)) {
        bits.write(hashId(pet), ID_BITS);
    }
    bits.write(plan.rooms.length, ROOM_BITS);
    for (const { room, x, y, turn, pieces } of plan.rooms) {
        bits.write(room.wire, ROOM_BITS);
        bits.write(x + y * HOUSE_CELLS, CELL_BITS);
        bits.write(turn, 2);
        writePieces(bits, pieces);
    }
    return bits.finish();
}

function writePieces(bits: BitWriter, pieces: readonly PlacedPiece[]): void {
    const groups = new Map<string, PlacedPiece[]>();
    for (const piece of pieces) {
        groups.set(piece[0], [...(groups.get(piece[0]) ?? []), piece]);
    }
    bits.write(groups.size, GROUPS_BITS);
    for (const [key, group] of groups) {
        const { kind, piece } = getFurniture(key)!;
        const laid = isLaidByTile(kind.place);
        bits.write(HOUSE_KINDS.indexOf(kind), KIND_BITS);
        bits.write(kind.pieces.indexOf(piece), PIECE_BITS);
        bits.write(group.length - 1, COUNT_BITS);
        // Said here, so that a game without this kind can still read past it
        bits.write(laid ? 1 : 0, 1);
        for (const [, x, y, turn = 0, w = 1, h = 1] of group) {
            bits.write(x, TILE_BITS);
            bits.write(y, TILE_BITS);
            bits.write(turn, TURN_BITS);
            if (laid) {
                bits.write(w - 1, TILE_BITS);
                bits.write(h - 1, TILE_BITS);
            }
        }
    }
}

function readPieces(bits: BitReader): PlacedPiece[] {
    const pieces: PlacedPiece[] = [];
    for (let groups = bits.read(GROUPS_BITS); groups > 0; groups--) {
        const kind = HOUSE_KINDS[bits.read(KIND_BITS)];
        // Read whether there's such a kind or not (kind?.pieces[bits.read()] wouldn't)
        const place = bits.read(PIECE_BITS);
        const piece = kind?.pieces[place];
        const count = bits.read(COUNT_BITS) + 1;
        const laid = bits.read(1) === 1;
        for (let i = 0; i < count; i++) {
            const x = bits.read(TILE_BITS);
            const y = bits.read(TILE_BITS);
            const turn = bits.read(TURN_BITS);
            const w = laid ? bits.read(TILE_BITS) + 1 : 1;
            const h = laid ? bits.read(TILE_BITS) + 1 : 1;
            // A newer game's is left out
            if (piece) {
                pieces.push(makePiece(`${kind.id}.${piece.id}`, x, y, turn, w, h));
            }
        }
    }
    return pieces;
}

function placeOf(list: readonly { id: string }[], id: string): number {
    return Math.max(
        list.findIndex((entry) => entry.id === id),
        0,
    );
}

// The house a code is of, or undefined if it's none
export function decodeHouse(code: string): SharedHouse | undefined {
    if (code.length < 8 || code.length > MAX_HOUSE_CODE) {
        return undefined;
    }
    const letters = [...code].map((letter) => LETTERS.indexOf(letter));
    if (letters.includes(-1)) {
        return undefined;
    }
    const [high, low] = letters.splice(-2);
    if (high * 64 + low !== checksum(letters)) {
        return undefined;
    }
    const bits = new BitReader(letters);
    if (bits.read(4) !== VERSION) {
        return undefined;
    }
    const first = bits.read(NAME_BITS);
    const second = bits.read(NAME_BITS);
    const style = HOUSE_STYLES[bits.read(LIST_BITS)] ?? HOUSE_STYLES[0];
    const land = HOUSE_LANDS[bits.read(LIST_BITS)] ?? HOUSE_LANDS[0];
    const plot = HOUSE_PLOTS[bits.read(2)];
    const value = bits.read(VALUE_BITS) * VALUE_UNIT;
    const character = findById(CHARACTERS, bits.read(ID_BITS)) ?? CHARACTERS[0];
    const look = readLook(bits);
    const pets: string[] = [];
    for (let i = bits.read(PET_BITS); i > 0; i--) {
        const pet = findById(PETS, bits.read(ID_BITS));
        if (pet && !pets.includes(pet.id) && pets.length < MAX_HOUSE_PETS) {
            pets.push(pet.id);
        }
    }
    if (!plot || bits.short) {
        return undefined;
    }

    const rooms: PlacedRoom[] = [];
    const taken = new Set<number>();
    let left = MAX_HOUSE_PIECES;
    let detail = MAX_HOUSE_DETAIL;
    for (let i = bits.read(ROOM_BITS); i > 0; i--) {
        const room = HOUSE_ROOM_BY_WIRE.get(bits.read(ROOM_BITS));
        const cell = bits.read(CELL_BITS);
        const turn = bits.read(2);
        const furniture = readPieces(bits);
        const x = cell % HOUSE_CELLS;
        const y = Math.floor(cell / HOUSE_CELLS);
        if (!isOnPlot(plot.size, x, y) || taken.has(cell)) {
            return undefined;
        }
        taken.add(cell);
        if (!room) {
            // A newer game's
            continue;
        }
        if (rooms.filter((other) => other.room === room).length >= (room.max ?? 1)) {
            return undefined;
        }
        // Only what could be put there, as in a save
        const pieces = cleanPieces(room, furniture.slice(0, left)).pieces.filter((piece) => {
            detail -= getDetail([piece]);
            return detail >= 0;
        });
        left -= pieces.length;
        rooms.push({ room, x, y, turn, pieces });
    }
    // No garden, no way in
    if (bits.short || !rooms.some(({ room }) => room.id === "garden")) {
        return undefined;
    }
    const plan: HousePlan = {
        name: [
            HOUSE_FIRST_NAMES[first] === undefined ? 0 : first,
            HOUSE_SECOND_NAMES[second] === undefined ? 0 : second,
        ],
        style: style.id,
        land: land.id,
        plot: plot.size,
        rooms,
    };
    return {
        plan,
        // Its owner can have more put away than it shows, but never less
        value: Math.max(value, getPlanValue(plan)),
        character: character.id,
        look,
        pets,
    };
}

// What someone pasted, down to the code in it: a link has it after house=
export function findHouseCode(text: string): string | undefined {
    const link = /[?&#]house=([A-Za-z0-9_-]+)/.exec(text);
    const code = link ? link[1] : text.replace(/\s+/g, "");
    return /^[A-Za-z0-9_-]+$/.test(code) && code.length <= MAX_HOUSE_CODE ? code : undefined;
}
