import { getCollisionFlags } from "../../scaperune/collision";
import { MAP_SQUARE_SIZE, createTileGrid, writeLocs, writeTerrain } from "../../scaperune/format";
import {
    ARCHIVE_HEART,
    ARCHIVE_HEART_RECIPE,
    SOLID_LOCS,
    WALK_THROUGH,
    buildArchiveHeart,
} from "../../scaperune/maps/archiveHeart";
import { BuildContext } from "../../scaperune/recipe";
import { SOLID_FLAGS } from "./ArenaGrid";
import { makeGrid } from "./testGrid";

// Ocellus's map (the Archive's Heart) for tests, built without the cache as its own test does:
// the whole of it inside its margin (the Vault's square, the Rift's two and the Archive's), as rows
// for makeGrid, from its origin

const sizes = new Map(SOLID_LOCS.map(([id, sizeX, sizeY]) => [id, { sizeX, sizeY }]));
const walkThrough = new Set(WALK_THROUGH);
const emptySquare = (() => {
    const grid = createTileGrid(64, 64);
    return { terrain: writeTerrain(grid, 0, 0), locs: writeLocs(grid, 0, 0) };
})();

export const ARCHIVE_HEART_TEST_CONTEXT: BuildContext = {
    maps: { getTerrainData: () => emptySquare.terrain, getLocData: () => emptySquare.locs },
    locs: (id) => ({
        name: String(id),
        ...(sizes.get(id) ?? { sizeX: 1, sizeY: 1 }),
        clipType: walkThrough.has(id) ? 0 : 2,
        blocksProjectile: !walkThrough.has(id),
        drawn: true,
    }),
};

export const ARCHIVE_HEART_ROWS = (() => {
    const context = ARCHIVE_HEART_TEST_CONTEXT;
    const { grid } = buildArchiveHeart(context);
    const flags = getCollisionFlags(grid, context.locs);
    const size = ARCHIVE_HEART_RECIPE.squaresX * MAP_SQUARE_SIZE;
    const base = ARCHIVE_HEART_RECIPE.margin * MAP_SQUARE_SIZE;
    const tall =
        (ARCHIVE_HEART_RECIPE.squaresY - 2 * ARCHIVE_HEART_RECIPE.margin) * MAP_SQUARE_SIZE;
    const rows: string[] = [];
    for (let row = 0; row < tall; row++) {
        const y = tall - 1 - row;
        let line = "";
        for (let x = 0; x < MAP_SQUARE_SIZE; x++) {
            line += flags[base + x + (base + y) * size] & SOLID_FLAGS ? "#" : ".";
        }
        rows.push(line);
    }
    return rows;
})();

export function archiveHeartGrid() {
    return makeGrid(ARCHIVE_HEART_ROWS, ARCHIVE_HEART.origin.x, ARCHIVE_HEART.origin.y);
}
