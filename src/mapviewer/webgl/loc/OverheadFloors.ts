import { Model } from "../../../rs/model/Model";
import { Scene } from "../../../rs/scene/Scene";
import { SceneTile } from "../../../rs/scene/SceneTile";
import { getIdFromTag } from "../../../rs/scene/entity/EntityTag";
import { getModelBounds } from "../buffer/CullGrid";
import { isOverheadLoc, isRoofLoc, isTileDrawn } from "./UpperLevels";

const SIZE = Scene.MAP_SQUARE_SIZE;
const TILES = SIZE * SIZE;

// A tile with no floor over it: far underground, where nothing looks up from
const NO_FLOOR = 0x7fff;

// How finely a line's followed, in tiles along the ground and up
const STEP_ALONG = 0.25;
const STEP_UP = 0.5;

// The bottom and top of what's overhead on a tile of an upper level (model units, up negative), if
// it's anything that hides what's under it: a floor, which is as good as flat, or a treetop
function getOverheadSpan(
    scene: Scene,
    tile: SceneTile,
    level: number,
    tileX: number,
    tileY: number,
    maxLevel: number,
): [number, number] | undefined {
    if (!isTileDrawn(scene, tile.minLevel, level, tileX, tileY, maxLevel)) {
        return undefined;
    }
    for (const loc of tile.locs) {
        if (loc.entity instanceof Model && isOverheadLoc(getIdFromTag(loc.tag))) {
            const { minY, maxY } = getModelBounds(loc.entity);
            return [loc.height + maxY, loc.height + minY];
        }
    }
    const floor = tile.floorDecoration;
    const hasFloor =
        (tile.tileModel?.faces.length ?? 0) > 0 ||
        (floor?.entity instanceof Model && floor.entity.faceCount > 0 && !isRoofLoc(floor));
    if (tile.minLevel <= maxLevel || !hasFloor) {
        return undefined;
    }
    const heights = scene.tileHeights[level];
    const height =
        (heights[tileX][tileY] +
            heights[tileX + 1][tileY] +
            heights[tileX][tileY + 1] +
            heights[tileX + 1][tileY + 1]) >>
        2;
    return [height, height];
}

// What's drawn over a square's own floors that someone can be under (UpperLevels: Prifddinas's
// walkways): its bottom and top over each tile, a level after another and x then y in each.
// Undefined for none, as almost everywhere.
export function createOverheadFloors(
    scene: Scene,
    borderSize: number,
    maxLevel: number,
): Int16Array | undefined {
    let floors: Int16Array | undefined;
    for (let level = maxLevel + 1; level < scene.levels; level++) {
        for (let x = 0; x < SIZE; x++) {
            for (let y = 0; y < SIZE; y++) {
                const tileX = x + borderSize;
                const tileY = y + borderSize;
                const tile = scene.tiles[level][tileX][tileY];
                const span = tile && getOverheadSpan(scene, tile, level, tileX, tileY, maxLevel);
                if (span) {
                    floors ??= new Int16Array((scene.levels - maxLevel - 1) * TILES * 2).fill(
                        NO_FLOOR,
                    );
                    floors.set(span, ((level - maxLevel - 1) * TILES + x * SIZE + y) * 2);
                }
            }
        }
    }
    return floors;
}

// A map square's floors (createOverheadFloors)
type GetFloors = (mapX: number, mapY: number) => Int16Array | undefined;

// Whether any of it's between a spot and the camera, both in world tiles as x, height (up
// negative) and z
function isUnderFloor(
    getFloors: GetFloors,
    x: number,
    y: number,
    z: number,
    cameraX: number,
    cameraY: number,
    cameraZ: number,
): boolean {
    const dx = cameraX - x;
    const dy = cameraY - y;
    const dz = cameraZ - z;
    const steps = Math.ceil(Math.max(Math.hypot(dx, dz) / STEP_ALONG, -dy / STEP_UP));
    let below = y;
    for (let i = 0; i < steps; i++) {
        const along = (i + 0.5) / steps;
        const above = y + (dy * (i + 1)) / steps;
        const tileX = Math.floor(x + dx * along);
        const tileZ = Math.floor(z + dz * along);
        const floors = getFloors(Math.floor(tileX / SIZE), Math.floor(tileZ / SIZE));
        if (floors) {
            const tile = (tileX & (SIZE - 1)) * SIZE + (tileZ & (SIZE - 1));
            for (let o = tile * 2; o < floors.length; o += TILES * 2) {
                const bottom = floors[o] / 128;
                const top = floors[o + 1] / 128;
                if (top <= below && bottom > above) {
                    return true;
                }
            }
        }
        below = above;
    }
    return false;
}

// The same for the spot and for margin tiles each way from it, seen from as far off
export function isNearOverheadFloor(
    getFloors: GetFloors,
    x: number,
    y: number,
    z: number,
    camera: ArrayLike<number>,
    margin: number,
): boolean {
    const under = (dx: number, dz: number) =>
        isUnderFloor(getFloors, x + dx, y, z + dz, camera[0] + dx, camera[1], camera[2] + dz);
    return (
        under(0, 0) ||
        under(margin, 0) ||
        under(-margin, 0) ||
        under(0, margin) ||
        under(0, -margin)
    );
}
