import { HOUSE_CELLS, HOUSE_ROOM_TILES, HouseUse, PlacedPiece } from "../content/house";
import { getFurniture } from "../content/houseFurniture";
import {
    FurnishProblem,
    FurnitureMark,
    HousePlan,
    PiecePlace,
    PlacedRoom,
    findRoomIndex,
    getHousePlan,
    markFurniture,
    movePiece,
    putPiece,
    roomAt,
    storePiece,
    tryPiece,
    undoFurniture,
} from "../core/house";
import {
    HouseLoc,
    fitPiece,
    getLaidSize,
    getPieceBox,
    getRoomLocs,
    getTurns,
    getWallSide,
    isLaidByTile,
    turnPiece,
} from "../core/housePlacing";
import type { SaveData } from "../core/save";
import { getCellAt, getCellCorner } from "../scaperune/house";

// Furnishing a house: the piece in hand, which follows the mouse or a finger or goes a tile at a
// time by the keys, the one that's picked, and what can be taken back. The rules for where things go
// are core/housePlacing.ts's, and what they cost core/house.ts's; the piece is drawn from
// getRoomLocs, as the house is.

// Everything here is in world tiles, turned as the house stands. A save has a room's furniture
// unturned, so what goes in and out of one is turned (turnPiece).

export type HouseHand = {
    key: string;
    turn: number;
    // What it's laid over, for what's laid by the tile
    w: number;
    h: number;
    // What it's held over. It goes as near there as it fits.
    x: number;
    y: number;
    // The one it's instead of, which is out of the house meanwhile
    from?: PiecePlace;
    // Another of one just put down, still over it: not shown till it's somewhere else
    resting?: boolean;
    // Shown where another is, to go there instead: the mouse doesn't take it off till it's pressed
    pinned?: boolean;
};

// Where the piece in hand would go
type Fit = {
    // The room's place in the house's, if there's one there
    room?: number;
    // In its room as it's turned, and as a save has it
    piece: PlacedPiece;
    saved: PlacedPiece;
    corner: { x: number; y: number };
    cost: number;
    problem?: FurnishProblem;
};

// What the UI has of it
export type HouseHandView = {
    key: string;
    moving: boolean;
    swapping: boolean;
    cost: number;
    problem?: FurnishProblem;
    // Another of the one just put down, until it's moved off it
    resting: boolean;
    canTurn: boolean;
    // What it's laid over, and whether it's both ways
    laid?: { w: number; h: number; across: boolean };
};

// Furniture for the game to draw over the house, in world tiles
export type HouseGhost = {
    locs: readonly HouseLoc[];
    look: "good" | "bad" | "placed" | "picked";
};

// How a builder changes the house: heard, kept and built again (GameClient.changeHouse). False if it
// can't be.
export type ChangeHouse = (change: (save: SaveData) => boolean) => boolean;

// The size of what's laid by the tile as it's picked up
const LAID_SIZE = 3;
// Furniture that can be gone back on
const MAX_MARKS = 40;
// A key held: a step at once, then after REPEAT_DELAY_MS, every REPEAT_MS
const REPEAT_DELAY_MS = 260;
const REPEAT_MS = 90;
// Heights a press is looked for at, in tiles: on the floor first, then up what stands on it
const PICK_HEIGHTS = [0, 0.7, 1.4];

const PLAN_TILES = HOUSE_ROOM_TILES * HOUSE_CELLS;

export class HouseBuilder {
    hand?: HouseHand;
    picked?: PiecePlace;
    // The view follows the hand, unless it's the mouse's: that goes where it likes on screen
    byPointer = false;
    private fit?: Fit;
    private marks: { mark: FurnitureMark; spent: number; save: SaveData }[] = [];
    // Put down, or back, and not in the house as it's drawn yet
    private placed: HouseLoc[] = [];
    // The way a key's held, and when it next steps
    private held?: { x: number; y: number; next: number };
    // Stretched out with the mouse, so the next is as it was to begin with
    private stretched = false;

    constructor(
        private readonly getSave: () => SaveData,
        private readonly changeHouse: ChangeHouse,
        // The house as it's drawn is another: a piece is out of it, or back
        private readonly redraw: () => void,
    ) {}

    // ---- What there is to see ----

    // The house without the piece that's being moved
    getPlan(plan: HousePlan): HousePlan {
        const { house } = this.getSave();
        const from = this.hand?.from;
        const at = from && house?.rooms[from.room]?.at;
        if (!at) {
            return plan;
        }
        return {
            ...plan,
            rooms: plan.rooms.map((placed) =>
                placed.x === at[0] && placed.y === at[1]
                    ? { ...placed, pieces: placed.pieces.filter((_, i) => i !== from.piece) }
                    : placed,
            ),
        };
    }

    getHandView(): HouseHandView | undefined {
        const { hand, fit } = this;
        const furniture = hand && getFurniture(hand.key);
        if (!hand || !fit || !furniture) {
            return undefined;
        }
        const { place } = furniture.kind;
        return {
            key: hand.key,
            moving: hand.from !== undefined,
            swapping: this.getHeldPiece()?.[0] !== hand.key && hand.from !== undefined,
            cost: fit.cost,
            problem: hand.resting ? undefined : fit.problem,
            resting: hand.resting === true,
            canTurn: getTurns(place).length > 1,
            laid: isLaidByTile(place)
                ? { w: hand.w, h: hand.h, across: getLaidSize(place).across }
                : undefined,
        };
    }

    get canUndo(): boolean {
        const last = this.marks.at(-1);
        return last !== undefined && last.save === this.getSave();
    }

    getGhosts(): HouseGhost[] {
        const ghosts: HouseGhost[] = [];
        if (this.placed.length > 0) {
            ghosts.push({ locs: this.placed, look: "placed" });
        }
        const { hand, fit, picked } = this;
        if (hand && fit && !hand.resting) {
            const locs = toWorld(getRoomLocs([fit.piece]), fit.corner);
            ghosts.push({ locs, look: fit.problem ? "bad" : "good" });
        } else if (picked && !hand) {
            ghosts.push({ locs: this.getLocsOf(picked), look: "picked" });
        }
        return ghosts;
    }

    // The middle of the piece in hand
    getHandSpot(): { x: number; y: number } | undefined {
        const { fit } = this;
        if (!this.hand || !fit) {
            return undefined;
        }
        const { x, y, w, h } = getPieceBox(fit.piece);
        return { x: fit.corner.x + x + w / 2, y: fit.corner.y + y + h / 2 };
    }

    // Furniture's drawn that the house is still to be built with
    get awaitsBuilding(): boolean {
        return this.placed.length > 0;
    }

    onBuilt(): void {
        this.placed = [];
    }

    // ---- Picking up ----

    // Takes a new piece in hand, over a room (its cell of the plan): its middle, or as near there as
    // there's space for it
    take(key: string, cellX: number, cellY: number): boolean {
        const furniture = getFurniture(key);
        if (!furniture || !this.getSave().house) {
            return false;
        }
        const { place } = furniture.kind;
        const { least, across } = getLaidSize(place);
        const long = isLaidByTile(place) ? Math.max(LAID_SIZE, least) : 1;
        this.picked = undefined;
        const corner = getCellCorner(cellX, cellY);
        const x = corner.x + HOUSE_ROOM_TILES / 2;
        // What hangs starts on the north wall, the one that's seen from the front
        const hangs = getWallSide(place, 0) !== undefined;
        const y = corner.y + (hangs ? HOUSE_ROOM_TILES - 0.5 : HOUSE_ROOM_TILES / 2);
        // Another that was being moved goes back first
        this.drop();
        this.picked = undefined;
        this.hold({ key, turn: getTurns(place)[0], w: long, h: across ? long : 1, x, y });
        this.settleIn(x, y);
        return true;
    }

    private settleIn(x: number, y: number): void {
        const { fit } = this;
        if (!fit?.problem || fit.problem === "coins" || fit.room === undefined) {
            return;
        }
        const { corner } = fit;
        const spots = Array.from({ length: HOUSE_ROOM_TILES ** 2 }, (_, i) => ({
            x: corner.x + (i % HOUSE_ROOM_TILES) + 0.5,
            y: corner.y + Math.floor(i / HOUSE_ROOM_TILES) + 0.5,
        }));
        const away = (at: { x: number; y: number }) => Math.hypot(at.x - x, at.y - y);
        for (const spot of spots.sort((a, b) => away(a) - away(b))) {
            this.pointAt(spot.x, spot.y);
            const { problem } = this.fit!;
            if (!problem || problem === "coins") {
                return;
            }
        }
        this.pointAt(x, y);
    }

    // Takes the piece that's picked in hand, or another of its kind to go there instead
    takePicked(key?: string): boolean {
        const { picked } = this;
        const placed = picked && this.getRoom(picked.room);
        const saved = picked && placed?.pieces[picked.piece];
        if (!picked || !placed || !saved) {
            return false;
        }
        const piece = turnPiece(saved, placed.turn);
        const { x, y, w, h } = getPieceBox(piece);
        const corner = getCellCorner(placed.x, placed.y);
        this.picked = undefined;
        this.hold({
            key: key ?? piece[0],
            turn: piece[3] ?? 0,
            w: piece[4] ?? 1,
            h: piece[5] ?? 1,
            x: corner.x + x + w / 2,
            y: corner.y + y + h / 2,
            from: picked,
            pinned: key !== undefined,
        });
        this.redraw();
        return true;
    }

    // Takes a piece straight from where it stands, for the mouse to drag
    grab(at: PiecePlace): boolean {
        this.picked = at;
        if (!this.takePicked()) {
            return false;
        }
        this.byPointer = true;
        return true;
    }

    private hold(hand: HouseHand): void {
        this.hand = hand;
        this.byPointer = false;
        this.held = undefined;
        this.stretched = false;
        this.refit();
    }

    // Lets go of it. One that was being moved goes back.
    drop(): boolean {
        const { hand } = this;
        if (!hand) {
            return false;
        }
        this.hand = undefined;
        this.fit = undefined;
        if (hand.from) {
            this.picked = hand.from;
            this.placed.push(...this.getLocsOf(hand.from));
            this.redraw();
        }
        return true;
    }

    // Turns the piece that's picked where it stands, or takes it in hand if there's no room to
    turnPicked(): boolean {
        if (!this.takePicked()) {
            return false;
        }
        if (!this.turn()) {
            this.drop();
            return false;
        }
        if (!this.fit?.problem) {
            this.place();
        }
        return true;
    }

    // Nothing in hand or picked: the building's done
    close(): void {
        this.drop();
        this.picked = undefined;
    }

    // The house has been changed some other way, so there's no going back past that
    forget(): void {
        this.hand = undefined;
        this.fit = undefined;
        this.picked = undefined;
        this.marks = [];
    }

    // Puts the one in hand away, or the one that's picked
    putAway(): boolean {
        const at = this.hand?.from ?? this.picked;
        if (!at || !this.change((save) => storePiece(save.house!, at.room, at.piece))) {
            return false;
        }
        this.hand = undefined;
        this.fit = undefined;
        this.picked = undefined;
        return true;
    }

    // ---- Moving it ----

    pointAt(x: number, y: number): void {
        const { hand } = this;
        if (hand) {
            hand.x = clampTile(x, getCellCorner(0, 0).x);
            hand.y = clampTile(y, getCellCorner(0, 0).y);
            this.refit();
        }
    }

    // By as much as a finger's gone
    drag(dx: number, dy: number): void {
        const { hand } = this;
        if (hand) {
            this.pointAt(hand.x + dx, hand.y + dy);
        }
    }

    // On by a tile, or as many as it takes for it to go anywhere in a room: over a wall into the
    // next, or to another wall for what hangs on one
    step(dx: number, dy: number): boolean {
        const { hand } = this;
        const spot = this.getHandSpot();
        if (!hand || !spot) {
            return false;
        }
        const { x, y } = hand;
        const before = this.describeFit();
        for (let i = 1; i <= PLAN_TILES; i++) {
            this.pointAt(spot.x + dx * i, spot.y + dy * i);
            if (this.describeFit() !== before && this.fit?.room !== undefined) {
                return true;
            }
        }
        this.pointAt(x, y);
        return false;
    }

    // The keys, a controller or a stick held one way. Whether it moved.
    steer(now: number, x: number, y: number): boolean {
        const dx = Math.round(x);
        const dy = Math.round(y);
        if (!this.hand || (dx === 0 && dy === 0)) {
            this.held = undefined;
            return false;
        }
        const { held } = this;
        const again = held?.x === dx && held.y === dy;
        if (again && now < held.next) {
            return false;
        }
        this.held = { x: dx, y: dy, next: now + (again ? REPEAT_MS : REPEAT_DELAY_MS) };
        this.byPointer = false;
        return this.step(dx, dy);
    }

    // Round by one. What hangs on a wall goes to the next.
    turn(): boolean {
        const { hand, fit } = this;
        const place = hand && getFurniture(hand.key)?.kind.place;
        if (!hand || !fit || !place) {
            return false;
        }
        const turns = getTurns(place);
        if (turns.length < 2) {
            return false;
        }
        if (getWallSide(place, hand.turn) !== undefined) {
            const spot = this.getHandSpot()!;
            const x = spot.x - fit.corner.x;
            const y = spot.y - fit.corner.y;
            this.pointAt(fit.corner.x + y, fit.corner.y + HOUSE_ROOM_TILES - x);
            return true;
        }
        hand.turn = turns[(turns.indexOf(hand.turn) + 1) % turns.length];
        this.refit();
        return true;
    }

    // Longer or shorter, and wider or narrower for what covers ground
    resize(dw: number, dh: number): boolean {
        const { hand } = this;
        const place = hand && getFurniture(hand.key)?.kind.place;
        if (!hand || !place || !isLaidByTile(place)) {
            return false;
        }
        const { least, most, across } = getLaidSize(place);
        const size = (n: number) => Math.min(Math.max(n, least), most);
        const w = size(hand.w + (across ? dw : dw || dh));
        const h = across ? size(hand.h + dh) : 1;
        if (w === hand.w && h === hand.h) {
            return false;
        }
        hand.w = w;
        hand.h = h;
        this.refit();
        return true;
    }

    // Stretched over the tiles from one spot to another, for what's laid by the tile
    stretch(fromX: number, fromY: number, toX: number, toY: number): boolean {
        const { hand } = this;
        const place = hand && getFurniture(hand.key)?.kind.place;
        const cell = getCellAt(fromX, fromY);
        if (!hand || !place || !isLaidByTile(place) || !cell) {
            return false;
        }
        const corner = getCellCorner(cell[0], cell[1]);
        const { least, across } = getLaidSize(place);
        // Kept to the room it's begun in
        const span = (from: number, to: number, start: number) => {
            const end = HOUSE_ROOM_TILES - 1;
            const a = Math.min(Math.max(Math.floor(from) - start, 0), end);
            const b = Math.min(Math.max(Math.floor(to) - start, 0), end);
            const size = Math.max(Math.abs(b - a) + 1, least);
            const low = Math.min(b < a ? a - size + 1 : a, end + 1 - size);
            return { low: start + Math.max(low, 0), size };
        };
        const x = span(fromX, toX, corner.x);
        const y = span(fromY, toY, corner.y);
        if (across) {
            hand.w = x.size;
            hand.h = y.size;
            hand.x = x.low + x.size / 2;
            hand.y = y.low + y.size / 2;
            // Along one row of tiles, it's the next one either side that's laid too
            this.refit();
            const isThin = Math.floor(fromY) === Math.floor(toY);
            const isNarrow = Math.floor(fromX) === Math.floor(toX);
            if (this.fit?.problem && (isThin || isNarrow)) {
                hand.x -= isNarrow ? 1 : 0;
                hand.y -= isThin ? 1 : 0;
                this.refit();
                if (this.fit?.problem) {
                    hand.x += isNarrow ? 1 : 0;
                    hand.y += isThin ? 1 : 0;
                }
            }
        } else {
            const isWide = x.size > y.size;
            if ((x.size > 1 || y.size > 1) && isWide !== ((hand.turn & 1) === 1)) {
                hand.turn = hand.turn & 1 ? hand.turn - 1 : hand.turn + 1;
            }
            const runsWide = (hand.turn & 1) === 1;
            hand.w = runsWide ? x.size : y.size;
            hand.x = runsWide ? x.low + x.size / 2 : Math.floor(fromX) + 0.5;
            hand.y = runsWide ? Math.floor(fromY) + 0.5 : y.low + y.size / 2;
        }
        this.stretched = true;
        this.refit();
        return true;
    }

    // ---- Putting it down ----

    // Puts it down where it's shown, paying for it if it's new. Another is taken in hand after a
    // new one, where there's any use for two and the coins for it.
    place(): boolean {
        const { hand, fit } = this;
        if (!hand || !fit || fit.room === undefined || fit.problem || hand.resting) {
            return false;
        }
        const { from } = hand;
        const { room, saved } = fit;
        if (from?.room === room && String(this.getHeldPiece()) === String(saved)) {
            // Back where it was, which is nothing to undo
            return this.drop();
        }
        const put = (save: SaveData) =>
            from ? movePiece(save, from, room, saved) : putPiece(save, room, saved);
        this.placed.push(...toWorld(getRoomLocs([fit.piece]), fit.corner));
        // Down before it's built, so that it's drawn with everything in it
        this.hand = undefined;
        if (!this.change(put)) {
            this.placed = [];
            this.hand = hand;
            return false;
        }
        if (from) {
            const pieces = this.getSave().house!.rooms[room].pieces!;
            const at = from.room === room ? from.piece : pieces.length - 1;
            this.picked = { room, piece: at };
            this.fit = undefined;
            return true;
        }
        const { kind } = getFurniture(hand.key)!;
        const next: HouseHand = { ...hand, resting: true };
        if (this.stretched) {
            const { least, across } = getLaidSize(kind.place);
            next.w = Math.max(LAID_SIZE, least);
            next.h = across ? next.w : 1;
            this.stretched = false;
        }
        const { cost } = tryPiece(this.getSave(), room, saved);
        if (hasUse(kind) || this.getSave().coins < cost) {
            this.fit = undefined;
            return true;
        }
        this.hand = next;
        this.refit();
        next.resting = true;
        return true;
    }

    // Any other change to the furniture, which can be taken back too
    change(change: (save: SaveData) => boolean): boolean {
        const save = this.getSave();
        if (!save.house) {
            return this.changeHouse(change);
        }
        const mark = markFurniture(save);
        const { coins } = save;
        if (!this.changeHouse(change)) {
            return false;
        }
        this.marks = [...this.marks, { mark, spent: coins - save.coins, save }].slice(-MAX_MARKS);
        this.picked = undefined;
        return true;
    }

    undo(): boolean {
        const last = this.marks.at(-1);
        if (!last || last.save !== this.getSave()) {
            return false;
        }
        this.drop();
        this.marks.pop();
        this.picked = undefined;
        return this.changeHouse((save) => undoFurniture(save, last.mark, last.spent));
    }

    // ---- Picking one that's there ----

    pick(at: PiecePlace | undefined): boolean {
        this.picked = at;
        return true;
    }

    // Picks what's at a spot on screen, cast onto the ground and onto what's over it. What's picked
    // already is taken in hand.
    pickAt(cast: (height: number) => { x: number; y: number } | undefined): boolean {
        const found = this.findPiece(cast);
        const { picked } = this;
        if (found && found.room === picked?.room && found.piece === picked.piece) {
            return this.takePicked();
        }
        this.picked = found;
        return found !== undefined;
    }

    findPiece(
        cast: (height: number) => { x: number; y: number } | undefined,
    ): PiecePlace | undefined {
        for (const standing of [true, false]) {
            for (const height of standing ? PICK_HEIGHTS : PICK_HEIGHTS.slice(0, 1)) {
                const spot = cast(height);
                const cell = spot && getCellAt(spot.x, spot.y);
                const { house } = this.getSave();
                const index = cell && house && findRoomIndex(house, cell[0], cell[1]);
                const placed = index === undefined ? undefined : this.getRoom(index);
                if (!spot || index === undefined || !placed) {
                    continue;
                }
                const corner = getCellCorner(placed.x, placed.y);
                const x = Math.floor(spot.x - corner.x);
                const y = Math.floor(spot.y - corner.y);
                // The last laid is on top
                for (let i = placed.pieces.length - 1; i >= 0; i--) {
                    const piece = turnPiece(placed.pieces[i], placed.turn);
                    const box = getPieceBox(piece);
                    const { on } = getFurniture(piece[0])!.kind.place;
                    const lies = on === "rug" || on === "tiles" || on === "ground" || on === "mat";
                    if (
                        lies !== standing &&
                        x >= box.x &&
                        x < box.x + box.w &&
                        y >= box.y &&
                        y < box.y + box.h
                    ) {
                        return { room: index, piece: i };
                    }
                }
            }
        }
        return undefined;
    }

    // ---- Its place in the house ----

    private getRoom(index: number): PlacedRoom | undefined {
        const { house } = this.getSave();
        const at = house?.rooms[index]?.at;
        return house && at && roomAt(getHousePlan(house), at[0], at[1]);
    }

    private getHeldPiece(): PlacedPiece | undefined {
        const from = this.hand?.from;
        return from && this.getSave().house?.rooms[from.room]?.pieces?.[from.piece];
    }

    private getLocsOf({ room, piece }: PiecePlace): HouseLoc[] {
        const placed = this.getRoom(room);
        if (!placed) {
            return [];
        }
        const locs = getRoomLocs(placed.pieces.map((it) => turnPiece(it, placed.turn)));
        return toWorld(
            locs.filter((loc) => loc.piece === piece),
            getCellCorner(placed.x, placed.y),
        );
    }

    // Where the piece in hand goes now
    refit(): void {
        const { hand } = this;
        const save = this.getSave();
        if (!hand || !save.house) {
            this.hand = undefined;
            this.fit = undefined;
            return;
        }
        const cell = getCellAt(hand.x, hand.y) ?? [0, 0];
        const corner = getCellCorner(cell[0], cell[1]);
        const { key, turn, w, h } = hand;
        const piece = fitPiece(key, hand.x - corner.x, hand.y - corner.y, turn, w, h);
        const index = findRoomIndex(save.house, cell[0], cell[1]);
        const before = this.describeFit();
        const placed = index === undefined ? undefined : this.getRoom(index);
        hand.turn = piece[3] ?? 0;
        if (index === undefined || !placed) {
            this.fit = { piece, saved: piece, corner, cost: 0, problem: "outside" };
        } else {
            const saved = turnPiece(piece, 4 - placed.turn);
            this.fit = {
                room: index,
                piece,
                saved,
                corner,
                ...tryPiece(save, index, saved, hand.from),
            };
        }
        if (this.describeFit() !== before) {
            hand.resting = false;
        }
    }

    private describeFit(): string | undefined {
        const { fit } = this;
        return fit && `${fit.corner.x},${fit.corner.y},${fit.piece.join()}`;
    }
}

const hasUse = ({ comfort, use }: { comfort?: unknown; use?: HouseUse }) =>
    comfort !== undefined || use !== undefined;

// Kept to the plan's cells
const clampTile = (at: number, start: number) =>
    Math.min(Math.max(at, start + 0.01), start + PLAN_TILES - 0.01);

const toWorld = (locs: readonly HouseLoc[], corner: { x: number; y: number }): HouseLoc[] =>
    locs.map((loc) => ({ ...loc, x: loc.x + corner.x, y: loc.y + corner.y }));
