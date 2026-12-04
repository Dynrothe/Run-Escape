import { ARCHIVIST_ID } from "../../content/ocellus";
import { createOcellusSlicesFloor, createOcellusSlicesLighting } from "../../content/ocellusSlices";
import {
    OCELLUS_SLICES_ASCII,
    OCELLUS_SLICES_MIDDLE,
    OCELLUS_SLICES_SIZE,
} from "../../content/ocellusSlicesLayout";
import { Ground } from "../Ground";
import { SealRegion, assertReachable, sealFrom } from "../collision";
import { MAP_SQUARE_SIZE, TILE_BLOCKED } from "../format";
import type { GeneratedMap } from "../generator";
import { BuildContext, MapPoint, MapRecipe } from "../recipe";
import { digFloorPit } from "./wardensFloor";

// A prototype (dev server only): the Archive's real floor pieces, its slices and straights, laid
// out our own way over the void (content/ocellusSlices.ts, the layout scripts/cache/ocellus-
// slices-layout.ts writes). The map's only the void and a bridge of the hidden floor on level 1
// over a pit, as the Archive's Heart is (maps/archiveHeart.ts): the game draws the floor.

const MAP_X = 95;
const MAP_Y = 100;
const SQUARES = 3;
const MARGIN = 1;
const SIZE = SQUARES * MAP_SQUARE_SIZE;
// The grid tile of the floor's box's south-west tile
const BOX_X = MARGIN * MAP_SQUARE_SIZE + 14;
const BOX_Y = MARGIN * MAP_SQUARE_SIZE + 14;
const FLOOR_HEIGHT = 200;
const PIT_HEIGHT = 56;

const grid = (x: number, y: number) => ({ x: BOX_X + x, y: BOX_Y + y });
// The player starts on the plateau, south of the centre
const START = grid(OCELLUS_SLICES_MIDDLE.x, OCELLUS_SLICES_MIDDLE.y - 3);

const charAt = (x: number, y: number) =>
    OCELLUS_SLICES_ASCII[OCELLUS_SLICES_SIZE.y - 1 - y]?.[x] ?? ".";

// The floor's box in world tiles, both ends in
export const OCELLUS_SLICES_RECT = {
    x0: MAP_X * MAP_SQUARE_SIZE + BOX_X,
    y0: MAP_Y * MAP_SQUARE_SIZE + BOX_Y,
    x1: MAP_X * MAP_SQUARE_SIZE + BOX_X + OCELLUS_SLICES_SIZE.x - 1,
    y1: MAP_Y * MAP_SQUARE_SIZE + BOX_Y + OCELLUS_SLICES_SIZE.y - 1,
};

const REGION: SealRegion = {
    name: "the slices",
    rect: {
        x0: BOX_X,
        y0: BOX_Y,
        x1: BOX_X + OCELLUS_SLICES_SIZE.x - 1,
        y1: BOX_Y + OCELLUS_SLICES_SIZE.y - 1,
    },
    from: START,
    maxSealed: 0,
};
const POINTS: MapPoint[] = [{ name: "the start", ...START, region: REGION.name }];

function build(context: BuildContext): GeneratedMap {
    const ground = new Ground(SIZE, SIZE);
    for (let y = 0; y <= SIZE; y++) {
        for (let x = 0; x <= SIZE; x++) {
            ground.setHeight(x, y, FLOOR_HEIGHT);
        }
    }
    const sw = grid(0, 0);
    const ne = grid(OCELLUS_SLICES_SIZE.x - 1, OCELLUS_SLICES_SIZE.y - 1);
    const inBox = (x: number, y: number) => x >= sw.x && x <= ne.x && y >= sw.y && y <= ne.y;
    digFloorPit(ground, sw, ne, FLOOR_HEIGHT, PIT_HEIGHT, inBox);
    const { flags: deck } = ground.grid.levels[1];
    const { flags } = ground.level0;
    for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
            const i = ground.tile(x, y);
            if (!inBox(x, y)) {
                flags[i] |= TILE_BLOCKED;
            } else if (charAt(x - BOX_X, y - BOX_Y) === ".") {
                deck[i] |= TILE_BLOCKED;
            }
        }
    }
    const sealed = sealFrom(ground.grid, context.locs, [REGION], {
        outside: "block",
        label: "Archive slices",
    });
    assertReachable(sealed, POINTS, "Archive slices");
    return {
        grid: ground.grid,
        footprint: ground.footprint,
        roadTiles: new Uint8Array(SIZE * SIZE),
        lines: [],
        buildings: [],
        landmarks: [],
        passes: [],
        walkSlope: 12,
        caves: [],
        falls: [],
        waterfalls: [],
        designed: [{ x0: sw.x, y0: sw.y, x1: ne.x, y1: ne.y }],
        squares: [{ x0: sw.x, y0: sw.y, x1: ne.x, y1: ne.y }],
    };
}

export const OCELLUS_SLICES_RECIPE: MapRecipe = {
    id: "scaperune_ocellus_slices",
    mapX: MAP_X,
    mapY: MAP_Y,
    squaresX: SQUARES,
    squaresY: SQUARES,
    margin: MARGIN,
    spawn: START,
    build: (context) => build(context).grid,
    detail: build,
    regions: [REGION],
    points: POINTS,
    mapDef: {
        name: "Archive slices (prototype)",
        description:
            "A prototype for Ocellus's arena: the Fractured Archive's real floor pieces, its " +
            "slices and straights, laid out our own way. ?devtools drops each one.",
        iconObjId: 34681,
        waves: [],
        floor: createOcellusSlicesFloor(OCELLUS_SLICES_RECT),
        lighting: createOcellusSlicesLighting(OCELLUS_SLICES_RECT),
        fun: {
            bosses: { pool: [], firstAt: Infinity, every: [Infinity, Infinity] },
            character: ARCHIVIST_ID,
        },
    },
};
