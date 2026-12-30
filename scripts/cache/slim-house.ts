// The houses the slim cache is made to hold (slim-load.ts): between them they have everything a
// player-owned house can be built of, every piece of furniture and every room in each building
// style, and every land at every size of plot.
import {
    HOUSE_CELLS,
    HOUSE_LANDS,
    HOUSE_PLOTS,
    HOUSE_STYLES,
    HouseName,
} from "../../src/game/content/house";
import { HOUSE_MAP_X, HOUSE_MAP_Y, HOUSE_SQUARES } from "../../src/game/content/houseMap";
import { HOUSE_ROOMS } from "../../src/game/content/houseRooms";
import type { HousePlan } from "../../src/game/core/house";
import { getSampleRooms } from "../../src/game/core/houseSamples";
import type { TileGrid } from "../../src/game/scaperune/format";
import { buildHouse } from "../../src/game/scaperune/house";
import type { BuildContext } from "../../src/game/scaperune/recipe";
import { createBuildContext, writeSquares } from "../../src/game/scaperune/squares";
import { addCustomMapSquares } from "../../src/rs/map/CustomMapFileLoader";
import type { SceneBuilder } from "../../src/rs/scene/SceneBuilder";

const NAME: HouseName = [0, 0];

export function* getHouseSamples(style: string, context: BuildContext): Generator<TileGrid> {
    const number = HOUSE_STYLES.findIndex(({ id }) => id === style);
    const landAt = (i: number) => HOUSE_LANDS[(number + i) % HOUSE_LANDS.length].id;
    const plot = HOUSE_PLOTS[HOUSE_PLOTS.length - 1].size;
    const build = (plan: Omit<HousePlan, "name" | "style">) =>
        buildHouse({ name: NAME, style, ...plan }, context).grid;
    yield build({ land: landAt(0), plot, rooms: getSampleRooms() });
    // Each kind of room as it's bought, side by side from the south
    const rooms = HOUSE_ROOMS.map((room, i) => ({
        room,
        x: i % HOUSE_CELLS,
        y: Math.floor(i / HOUSE_CELLS),
        turn: 0,
        pieces: [],
    }));
    yield build({ land: landAt(1), plot, rooms });
    // The land round it, over the plots that leave more of it
    const garden = HOUSE_ROOMS.find(({ id }) => id === "garden")!;
    const middle = HOUSE_CELLS >> 1;
    for (const { size } of HOUSE_PLOTS) {
        const rooms = [{ room: garden, x: middle, y: middle, turn: 0, pieces: [] }];
        yield build({ land: landAt(0), plot: size, rooms });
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
