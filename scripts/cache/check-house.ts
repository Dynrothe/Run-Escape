// Checks the player-owned house's data (src/game/content/house.ts, houseRooms.ts and
// houseFurniture.ts) against the cache:
//   bun run tsx scripts/cache/check-house.ts          (--write, after a change to the furniture)
// Every room's template has the doorways it says, in every building style, and every piece is
// scenery that's as big and as solid as its kind says, and stands or hangs as it does. And on each
// land, a room put up changes nothing past its own walls. Prints what's wrong, and what the whole
// house costs. --write writes how much there is to draw of each piece (houseDetail.ts), which is
// checked otherwise.
import { writeFileSync } from "node:fs";

import {
    HOUSE_COMFORTS,
    HOUSE_LANDS,
    HOUSE_PLOTS,
    HOUSE_STYLES,
} from "../../src/game/content/house";
import { HOUSE_DETAIL } from "../../src/game/content/houseDetail";
import { HOUSE_KINDS, getPieceKey } from "../../src/game/content/houseFurniture";
import { HOUSE_ROOMS } from "../../src/game/content/houseRooms";
import { SavedHouse, cleanPieces, createHouse, getHousePlan } from "../../src/game/core/house";
import { HOUSE_SIDES, getRoomLocs, getWayTiles, makePiece } from "../../src/game/core/housePlacing";
import { getSamplePieces } from "../../src/game/core/houseSamples";
import { getLocBlocking } from "../../src/game/scaperune/collision";
import { TileGrid, createTileGrid, readLocs, readTerrain } from "../../src/game/scaperune/format";
import { PLAN_X, PLAN_Y, ROOM_TILES, buildHouse } from "../../src/game/scaperune/house";
import { createBuildContext } from "../../src/game/scaperune/squares";
import { CacheSystem } from "../../src/rs/cache/CacheSystem";
import { getCacheLoaderFactory } from "../../src/rs/cache/loader/CacheLoaderFactory";
import { LocModelType } from "../../src/rs/config/loctype/LocModelType";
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

// How many triangles a loc of a type is, or the first there is of one that changes
const modelLoader = factory.getModelLoader();
function countTriangles(id: number, type: number): number {
    let info = locTypes.load(getLocBase(id));
    const first = info.transforms?.find((other) => other > 0);
    if (first !== undefined) {
        info = locTypes.load(first);
    }
    const at = info.types ? Math.max([...info.types].indexOf(type), 0) : undefined;
    const models = (at === undefined ? info.models?.flat() : info.models?.[at]) ?? [];
    return [...models].reduce(
        (sum, model) => sum + (modelLoader.getModel(model)?.faceCount ?? 0),
        0,
    );
}

const context = createBuildContext(mapFiles, locTypes);
const problems: string[] = [];
let roomsCost = 0;
for (const room of HOUSE_ROOMS) {
    const [mapY, cx, cy] = room.chunk;
    roomsCost += room.cost;
    for (const style of HOUSE_STYLES) {
        const doors = getSquare(style.mapX, mapY).locs.filter(
            (loc) =>
                loc.level === style.level &&
                loc.x >> 3 === cx &&
                loc.y >> 3 === cy &&
                locTypes.load(loc.id).name === "Door hotspot",
        );
        const sides = HOUSE_SIDES.filter((_, i) => doors.some(({ rotation }) => rotation === i));
        // A garden's sides are open, and its template's doorways are the house's round it
        if (
            !room.outdoors &&
            sides.join() !== HOUSE_SIDES.filter((s) => room.doors.includes(s)).join()
        ) {
            problems.push(`${style.id} ${room.id}: doorways ${sides}, not ${room.doors}`);
        }
    }
    const { loose } = cleanPieces(room, room.furnished);
    if (loose.length > 0) {
        problems.push(`${room.id}: can't be furnished with ${loose.map(([key]) => key)}`);
    }
}

const DETAIL_FILE = "src/game/content/houseDetail.ts";
const detail: Record<string, number[]> = {};
// To two figures, in hundreds: for one, or for a tile of the most that can be laid of it
function getTriangles(key: string, on: string): number {
    const [w, h] =
        on === "fence" || on === "hedge"
            ? [8, 1]
            : on === "rug" || on === "tiles"
              ? [8, 8]
              : [1, 1];
    const triangles = getRoomLocs([makePiece(key, 0, 0, 0, w, h)]).reduce(
        (sum, { id, type }) => sum + countTriangles(id, type),
        0,
    );
    return Number((triangles / (w * h) / 100).toPrecision(2));
}

let furniture = 0;
let pieces = 0;
const garden = HOUSE_ROOMS.find(({ outdoors }) => outdoors)!;
for (const kind of HOUSE_KINDS) {
    detail[kind.id] = kind.pieces.map((piece) =>
        getTriangles(getPieceKey(kind, piece), kind.place.on),
    );
    for (const piece of kind.pieces) {
        pieces++;
        furniture += piece.cost;
        const key = getPieceKey(kind, piece);
        const sample = getSamplePieces(key);
        const blocked = new Set<string>();
        const taken = new Set<string>();
        for (const { id, type, rotation, x, y, w, h } of getRoomLocs(sample)) {
            const info = locTypes.load(getLocBase(id));
            const at = `${key}: loc ${id} (${info.name})`;
            const own = info.types ? [...info.types] : undefined;
            const fits = own
                ? own.includes(type) ||
                  (type === LocModelType.NORMAL_DIAGIONAL && own.includes(LocModelType.NORMAL)) ||
                  (type === LocModelType.WALL_DECORATION_OUTSIDE &&
                      own.includes(LocModelType.WALL_DECORATION_INSIDE))
                : type >= LocModelType.NORMAL;
            if (!info.models || info.models.length === 0) {
                problems.push(`${at} has no model`);
            } else if (!fits) {
                problems.push(`${at} is type ${own}, not ${type}`);
            }
            const [sizeX, sizeY] =
                rotation & 1 ? [info.sizeY, info.sizeX] : [info.sizeX, info.sizeY];
            if (type === LocModelType.NORMAL && (sizeX !== w || sizeY !== h)) {
                problems.push(`${at} is ${sizeX}x${sizeY}, not ${w}x${h}`);
            }
            if (type >= LocModelType.NORMAL) {
                const blocks = getLocBlocking(type, context.locs(id)) === "tiles";
                for (let i = 0; i < w * h; i++) {
                    const tile = `${x + (i % w)},${y + Math.floor(i / w)}`;
                    taken.add(tile);
                    if (blocks) {
                        blocked.add(tile);
                    }
                }
            }
        }
        const canWalk = getWayTiles(garden.doors, sample);
        for (const tile of taken) {
            const [x, y] = tile.split(",").map(Number);
            if (blocked.has(tile) === canWalk(x, y)) {
                const is = blocked.has(tile) ? "is" : "isn't";
                problems.push(`${key} ${is} in the way at ${tile}, whatever its kind says`);
            }
        }
    }
}

if (process.argv.includes("--write")) {
    const rows = Object.entries(detail).map(([id, list]) => `    ${id}: [${list.join(", ")}],\n`);
    writeFileSync(
        DETAIL_FILE,
        `// Written by scripts/cache/check-house.ts --write, from the cache: don't edit by hand.
//
// How much there is to draw of each piece of house furniture, by its kind and its place in it: for
// one, or for each tile of what's laid by the tile, in hundreds of triangles (MAX_HOUSE_DETAIL).
export const HOUSE_DETAIL: Readonly<Record<string, readonly number[]>> = {
${rows.join("")}};
`,
    );
    console.log(`Wrote ${DETAIL_FILE}: run Prettier on it`);
} else if (JSON.stringify(detail) !== JSON.stringify(HOUSE_DETAIL)) {
    problems.push(`${DETAIL_FILE} is out of date: run this with --write`);
}

// The land grown on, with each room of a full plot left out in turn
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
for (const kind of HOUSE_KINDS) {
    if (kind.comfort) {
        const best = Math.min(...kind.pieces.filter((it) => it.grade === 3).map((it) => it.cost));
        const rooms = kind.rooms.map((id) => HOUSE_ROOMS.find((room) => room.id === id)!.cost);
        comforts.set(kind.comfort, best + Math.min(...rooms));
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
