// Checks the player-owned house's data (src/game/content/house.ts, houseRooms.ts) against the cache:
//   bun run tsx scripts/cache/check-house.ts
// Every slot's spots are in its room's template, in every building style, and every piece is
// scenery that fits the spots it goes in. And on each land, a room put up changes nothing past its
// own walls. Prints what's wrong, and what the whole house costs.
import {
    HOUSE_COMFORTS,
    HOUSE_LANDS,
    HOUSE_PLOTS,
    HOUSE_STYLES,
} from "../../src/game/content/house";
import { HOUSE_ROOMS } from "../../src/game/content/houseRooms";
import { SavedHouse, createHouse, getHousePlan } from "../../src/game/core/house";
import { TileGrid, createTileGrid, readLocs, readTerrain } from "../../src/game/scaperune/format";
import { PLAN_X, PLAN_Y, ROOM_TILES, buildHouse } from "../../src/game/scaperune/house";
import { createBuildContext } from "../../src/game/scaperune/squares";
import { CacheSystem } from "../../src/rs/cache/CacheSystem";
import { getCacheLoaderFactory } from "../../src/rs/cache/loader/CacheLoaderFactory";
import { getLocBase } from "../../src/rs/config/loctype/LocOverrides";
import { loadGameCache } from "./scene-util";

const cache = loadGameCache();
const factory = getCacheLoaderFactory(cache.info, CacheSystem.fromFiles(cache.type, cache.files));
const mapFiles = factory.getMapFileLoader();
const locTypes = factory.getLocTypeLoader();

const squares = new Map<string, TileGrid>();
function getSquare(mapX: number, mapY: number): TileGrid {
    const key = `${mapX},${mapY}`;
    let grid = squares.get(key);
    if (!grid) {
        grid = createTileGrid(64, 64);
        readTerrain(mapFiles.getTerrainData(mapX, mapY)!, mapX, mapY, grid, 0, 0);
        readLocs(mapFiles.getLocData(mapX, mapY, cache.xteas)!, grid, 0, 0);
        squares.set(key, grid);
    }
    return grid;
}

const problems: string[] = [];
const counts = new Map<string, number>();
let furniture = 0;
let pieces = 0;
let roomsCost = 0;
for (const room of HOUSE_ROOMS) {
    const [mapY, cx, cy] = room.chunk;
    roomsCost += room.cost;
    for (const style of HOUSE_STYLES) {
        const locs = getSquare(style.mapX, mapY).locs.filter(
            (loc) => loc.level === style.level && loc.x >> 3 === cx && loc.y >> 3 === cy,
        );
        for (const slot of room.slots) {
            const spotLocs = new Map<number, { type: number; size: string }>();
            // A marker can differ with the style (the throne room's floor), as long as there's one
            const count = locs.filter((loc) => slot.spots.includes(loc.id)).length;
            const key = `${room.id}.${slot.id}`;
            if (count === 0 || count !== (counts.get(key) ?? count)) {
                problems.push(`${style.id} ${key}: ${count} spots, not ${counts.get(key)}`);
            }
            counts.set(key, counts.get(key) ?? count);
            for (const spot of slot.spots) {
                const placed = locs.filter((loc) => loc.id === spot);
                if (placed.length === 0) {
                    continue;
                }
                const type = locTypes.load(spot);
                spotLocs.set(spot, {
                    type: placed[0].type,
                    size: `${type.sizeX}x${type.sizeY}`,
                });
            }
            if (style !== HOUSE_STYLES[0]) {
                continue;
            }
            for (const piece of slot.pieces) {
                pieces++;
                furniture += piece.cost;
                const at = `${room.id}.${slot.id}.${piece.id}`;
                const parts =
                    typeof piece.locs === "number"
                        ? [...spotLocs.keys()].map((spot) => [spot, piece.locs as number] as const)
                        : Object.entries(piece.locs).map(([spot, id]) => [+spot, id] as const);
                for (const [spot, id] of parts) {
                    const target = spotLocs.get(spot);
                    if (!target) {
                        problems.push(`${at}: ${spot} isn't one of the slot's spots`);
                        continue;
                    }
                    const loc = locTypes.load(getLocBase(id));
                    const size = `${loc.sizeX}x${loc.sizeY}`;
                    const own = loc.types ? [...loc.types] : undefined;
                    const fits = own
                        ? own.includes(target.type) || (target.type === 5 && own.includes(4))
                        : [10, 11, 22].includes(target.type);
                    if (!loc.models || loc.models.length === 0) {
                        problems.push(`${at}: loc ${id} (${loc.name}) has no model`);
                    } else if (!fits) {
                        problems.push(
                            `${at}: loc ${id} (${loc.name}) is type ${own}, spot ${target.type}`,
                        );
                    } else if (size !== target.size && target.type === 10) {
                        problems.push(
                            `${at}: loc ${id} (${loc.name}) is ${size}, spot ${target.size}`,
                        );
                    }
                }
            }
        }
    }
}

// The land grown on, with each room of a full plot left out in turn
const context = createBuildContext(mapFiles, locTypes);
function getScenery(house: SavedHouse, [x, y]: readonly [number, number]): Set<string> {
    const { grid } = buildHouse(getHousePlan(house), context);
    // A tile round it too: its walls are its neighbours' business, a doorway or a window less
    const near = (at: number, from: number) => at >= from - 1 && at <= from + ROOM_TILES;
    return new Set(
        grid.locs
            .filter(
                (loc) =>
                    !(near(loc.x, PLAN_X + x * ROOM_TILES) && near(loc.y, PLAN_Y + y * ROOM_TILES)),
            )
            .map((loc) => [loc.id, loc.type, loc.rotation, loc.level, loc.x, loc.y].join()),
    );
}
let scenery = 0;
for (const { id } of HOUSE_LANDS) {
    const house = {
        ...createHouse([0, 0]),
        land: id,
        plot: HOUSE_PLOTS[HOUSE_PLOTS.length - 1].size,
    };
    for (const at of [
        [0, 0],
        [5, 1],
        [3, 5],
        [6, 6],
    ] as const) {
        const bare = getScenery(house, at);
        const built = getScenery(
            { ...house, rooms: [...house.rooms, { id: "kitchen", at: [...at] }] },
            at,
        );
        const moved = [...bare].filter((loc) => !built.has(loc)).length;
        scenery = Math.max(scenery, bare.size);
        if (moved > 0 || built.size !== bare.size) {
            problems.push(`${id}: a room at ${at} moves ${moved} of ${bare.size} things past it`);
        }
    }
}
if (scenery < 1000) {
    problems.push(`Only ${scenery} things on a land`);
}

const sum = (list: readonly { cost: number }[]) => list.reduce((n, { cost }) => n + cost, 0);
const comforts = new Map(HOUSE_COMFORTS.map(({ id }) => [id as string, 0]));
for (const room of HOUSE_ROOMS) {
    for (const slot of room.slots) {
        if (slot.comfort) {
            const best = Math.min(
                ...slot.pieces.filter((it) => it.grade === 3).map((it) => it.cost),
            );
            comforts.set(slot.comfort, best + room.cost);
        }
    }
}
console.log(`${HOUSE_ROOMS.length} rooms ${roomsCost}, ${pieces} pieces ${furniture}`);
console.log(`styles ${sum(HOUSE_STYLES)}, lands ${sum(HOUSE_LANDS)}, plots ${sum(HOUSE_PLOTS)}`);
console.log("a comfort at its best, room and all:", Object.fromEntries(comforts));
for (const problem of problems) {
    console.log(problem);
}
console.log(problems.length === 0 ? "All fits." : `${problems.length} problems`);
process.exitCode = problems.length === 0 ? 0 : 1;
