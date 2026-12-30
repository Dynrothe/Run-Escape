import { HOUSE_CELLS, HouseRoomDef, MAX_ROOM_PIECES, PlacedPiece } from "../content/house";
import { HOUSE_KINDS, getFurniture, getPieceKey } from "../content/houseFurniture";
import { HOUSE_ROOMS } from "../content/houseRooms";
import type { PlacedRoom } from "./house";
import { findPlacingProblem, fitPiece, getTurns, makePiece } from "./housePlacing";

// A house with every piece of furniture there is in it, for the tests, and for what has to have
// seen it all: the slim cache (scripts/cache/slim-house.ts) and the furniture's check
// (scripts/cache/check-house.ts).

// Where a room has the first free spot for a piece, or undefined
export function findSpot(
    room: HouseRoomDef,
    pieces: readonly PlacedPiece[],
    key: string,
    turns: readonly number[],
    size = 1,
): PlacedPiece | undefined {
    const tried = new Set<string>();
    for (const turn of turns) {
        for (let y = 0.5; y < 8; y++) {
            for (let x = 0.5; x < 8; x++) {
                const piece = fitPiece(key, x, y, turn, size, size);
                // What hangs goes to the same few spots
                if (tried.has(piece.join())) {
                    continue;
                }
                tried.add(piece.join());
                if (!findPlacingProblem(room, pieces, piece)) {
                    return piece;
                }
            }
        }
    }
    return undefined;
}

// What a piece is laid out as to have all its parts showing: a rug its middle, edges and corners, a
// fence and a hedge their ends, their middle and a corner. In the south-west of a room.
export function getSamplePieces(key: string): PlacedPiece[] {
    const { place } = getFurniture(key)!.kind;
    switch (place.on) {
        case "fence":
            return [makePiece(key, 0, 0, 0, 3), makePiece(key, 0, 2, 1, 3)];
        case "hedge":
            return [makePiece(key, 0, 1, 0, 2), makePiece(key, 1, 2, 1, 2)];
        case "rug":
            return [makePiece(key, 0, 0, 0, 3, 3)];
        case "wall":
            return [makePiece(key, 0, 1)];
        case "floor":
            // Against the north wall, for one that hangs
            return [place.mounted ? fitPiece(key, 1, 8) : makePiece(key, 0, 0)];
        default:
            return [makePiece(key, 0, 0)];
    }
}

// Every kind of room again and again until there's no furniture left to put in one
export function getSampleRooms(): PlacedRoom[] {
    const rooms: PlacedRoom[] = [];
    const add = (room: HouseRoomDef, pieces: PlacedPiece[]) => {
        const [x, y] = [rooms.length % HOUSE_CELLS, Math.floor(rooms.length / HOUSE_CELLS)];
        rooms.push({ room, x, y, turn: rooms.length & 3, pieces });
    };
    const keysOf = (is: (on: string) => boolean) =>
        HOUSE_KINDS.filter(({ place }) => is(place.on)).flatMap((kind) =>
            kind.pieces.map((piece) => getPieceKey(kind, piece)),
        );
    const garden = HOUSE_ROOMS.find(({ outdoors }) => outdoors)!;
    // Whatever stands on a garden's ground gives way to the rest
    keysOf((on) => on === "ground").forEach((key) => add(garden, [makePiece(key, 0, 0)]));
    // One in each corner of a garden. A floor's here so that no rug goes over it.
    const isLine = (on: string) => ["fence", "hedge", "tiles"].includes(on);
    const lines = keysOf(isLine);
    for (let i = 0; i < lines.length; i += 4) {
        const corners = lines.slice(i, i + 4).map((key, corner) =>
            getSamplePieces(key).map(([, x, y, turn, w]) => {
                return makePiece(key, x + (corner & 1) * 5, y + (corner >> 1) * 5, turn, w);
            }),
        );
        add(garden, corners.flat());
    }
    let left = keysOf((on) => on !== "ground" && !isLine(on));
    for (let i = 0; left.length > 0; i++) {
        const room = HOUSE_ROOMS[i % HOUSE_ROOMS.length];
        const pieces: PlacedPiece[] = [];
        const over: string[] = [];
        // With no room for one of a kind, there's none for the next
        const full = new Set<string>();
        for (const key of left) {
            const { id, place } = getFurniture(key)!.kind;
            // A rug's out of the way of another
            const size = place.on === "rug" ? 3 : 1;
            const turns = place.on === "rug" ? [0] : getTurns(place).slice(0, 4);
            const piece =
                pieces.length < MAX_ROOM_PIECES && !full.has(id)
                    ? findSpot(room, pieces, key, turns, size)
                    : undefined;
            if (piece) {
                pieces.push(piece);
            } else {
                full.add(id);
                over.push(key);
            }
        }
        if (over.length === left.length && i > HOUSE_ROOMS.length) {
            throw new Error(`Nowhere to put ${over.join(", ")}`);
        }
        left = over;
        if (pieces.length > 0) {
            add(room, pieces);
        }
    }
    return rooms;
}
