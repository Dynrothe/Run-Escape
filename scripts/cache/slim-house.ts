// The houses the slim cache is made to hold (slim-load.ts): between them they have everything a
// player-owned house can be built of, each piece of furniture and empty spot in one building style,
// and every land at every size of plot.
import {
    HOUSE_CELLS,
    HOUSE_LANDS,
    HOUSE_PLOTS,
    HOUSE_STYLES,
    HouseName,
} from "../../src/game/content/house";
import { HOUSE_MAP_X, HOUSE_MAP_Y, HOUSE_SQUARES } from "../../src/game/content/houseMap";
import { HOUSE_ROOMS } from "../../src/game/content/houseRooms";
import { SavedRoom, getHousePlan } from "../../src/game/core/house";
import type { TileGrid } from "../../src/game/scaperune/format";
import { buildHouse } from "../../src/game/scaperune/house";
import type { BuildContext } from "../../src/game/scaperune/recipe";
import { createBuildContext, writeSquares } from "../../src/game/scaperune/squares";
import { addCustomMapSquares } from "../../src/rs/map/CustomMapFileLoader";
import type { SceneBuilder } from "../../src/rs/scene/SceneBuilder";

const NAME: HouseName = [0, 0];
const MOST_PIECES = Math.max(
    ...HOUSE_ROOMS.flatMap((room) => room.slots.map((slot) => slot.pieces.length)),
);

// Every kind of room, side by side from the south, with the nth piece in each slot, or none
function getRooms(piece: number | undefined): SavedRoom[] {
    return HOUSE_ROOMS.map((room, i) => ({
        id: room.id,
        at: [i % HOUSE_CELLS, Math.floor(i / HOUSE_CELLS)],
        slots:
            piece === undefined
                ? {}
                : Object.fromEntries(
                      room.slots.map(({ id, pieces }) => [id, pieces[piece % pieces.length].id]),
                  ),
    }));
}

export function* getHouseSamples(style: string, context: BuildContext): Generator<TileGrid> {
    const number = HOUSE_STYLES.findIndex(({ id }) => id === style);
    const plot = HOUSE_PLOTS[HOUSE_PLOTS.length - 1].size;
    for (let i = 0; i <= MOST_PIECES; i++) {
        const land = HOUSE_LANDS[(number + i) % HOUSE_LANDS.length].id;
        const rooms = getRooms(i === MOST_PIECES ? undefined : i);
        const plan = getHousePlan({ name: NAME, style, land, plot, rooms });
        yield buildHouse(plan, context, { markers: true }).grid;
    }
    // The land round it, over the plots that leave more of it
    const land = HOUSE_LANDS[number % HOUSE_LANDS.length].id;
    for (const { size } of HOUSE_PLOTS) {
        const at: [number, number] = [HOUSE_CELLS >> 1, HOUSE_CELLS >> 1];
        const rooms = [{ id: "garden", at }];
        yield buildHouse(getHousePlan({ name: NAME, style, land, plot: size, rooms }), context)
            .grid;
    }
}

// Puts each house of a style in the world and has the squares of it loaded that have something new
// in them
export async function loadHouses(
    sceneBuilder: SceneBuilder,
    style: string,
    loadSquare: (mapX: number, mapY: number) => Promise<void>,
): Promise<void> {
    const { mapFileLoader, locTypeLoader } = sceneBuilder;
    const context = createBuildContext(mapFileLoader, locTypeLoader);
    const at = { mapX: HOUSE_MAP_X, mapY: HOUSE_MAP_Y };
    const seen = new Set<string>();
    for (const grid of getHouseSamples(style, context)) {
        const fresh = new Map<string, [number, number]>();
        for (const { id, type, x, y } of grid.locs) {
            const key = `${id}:${type}`;
            if (!seen.has(key)) {
                seen.add(key);
                const square: [number, number] = [at.mapX + (x >> 6), at.mapY + (y >> 6)];
                fresh.set(square.join(), square);
            }
        }
        const size = { squaresX: HOUSE_SQUARES, squaresY: HOUSE_SQUARES };
        addCustomMapSquares(mapFileLoader, writeSquares(grid, { ...at, ...size }));
        for (const [mapX, mapY] of fresh.values()) {
            await loadSquare(mapX, mapY);
        }
    }
}
