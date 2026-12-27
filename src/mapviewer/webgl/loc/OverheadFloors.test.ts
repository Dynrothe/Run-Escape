import { describe, expect, test } from "vitest";

import { LocModelType } from "../../../rs/config/loctype/LocModelType";
import { Model } from "../../../rs/model/Model";
import { FloorDecoration } from "../../../rs/scene/FloorDecoration";
import { Loc } from "../../../rs/scene/Loc";
import { Scene } from "../../../rs/scene/Scene";
import { SceneTile } from "../../../rs/scene/SceneTile";
import { EntityType, calculateEntityTag } from "../../../rs/scene/entity/EntityTag";
import { createOverheadFloors, isNearOverheadFloor } from "./OverheadFloors";

const BORDER = 6;
const FLOORS_SHOWN = 0x2;
const WALKWAY_FLOOR_LOC = 36363;
const PRIFDDINAS_ROOF_LOC = 36270;
const GIANT_TREE_CROWN_LOC = 36375;

// Walkways 4 tiles up, on level 2, from x 20 to 24 and all along y
const HEIGHT = 4;

function makeScene(flags = FLOORS_SHOWN, floorLoc = WALKWAY_FLOOR_LOC): Scene {
    const size = Scene.MAP_SQUARE_SIZE + BORDER * 2;
    const scene = new Scene(Scene.MAX_LEVELS, size, size);
    for (let x = 20; x < 24; x++) {
        for (let y = 0; y < Scene.MAP_SQUARE_SIZE; y++) {
            const tileX = x + BORDER;
            const tileY = y + BORDER;
            const model = new Model();
            model.faceCount = 2;
            const tile = new SceneTile(2, tileX, tileY);
            tile.floorDecoration = new FloorDecoration(
                model,
                0,
                0,
                0,
                calculateEntityTag(0, 0, EntityType.LOC, true, floorLoc),
                LocModelType.FLOOR_DECORATION,
            );
            scene.tiles[2][tileX][tileY] = tile;
            scene.tileRenderFlags[0][tileX][tileY] = flags;
        }
    }
    for (const column of scene.tileHeights[2]) {
        column.fill(-HEIGHT * 128);
    }
    scene.setTileMinLevels();
    return scene;
}

describe("overhead floors", () => {
    const floors = createOverheadFloors(makeScene(), BORDER, 0);
    // The square's at 1, 1
    const getFloors = (mapX: number, mapY: number) =>
        mapX === 1 && mapY === 1 ? floors : undefined;
    // Whether they hide for a hero at a tile in the square, with the camera so far south and up
    const near = (x: number, z: number, margin = 0, south = 6, up = 17) =>
        isNearOverheadFloor(
            getFloors,
            64 + x,
            -0.6,
            64 + z,
            [64 + x, -0.6 - up, 64 + z - south],
            margin,
        );

    test("are found where they're drawn, and nowhere else", () => {
        expect(floors).toBeDefined();
        expect(near(22, 30)).toBe(true);
        expect(near(19, 30)).toBe(false);
        expect(near(25, 30)).toBe(false);
    });

    test("a square that draws nothing above has none", () => {
        expect(createOverheadFloors(makeScene(0), BORDER, 0)).toBeUndefined();
        // Prifddinas's roofs aren't drawn, so they don't count
        const roof = makeScene(FLOORS_SHOWN, PRIFDDINAS_ROOF_LOC);
        expect(createOverheadFloors(roof, BORDER, 0)).toBeUndefined();
        // Nor does what's on the levels the map draws anyway
        expect(createOverheadFloors(makeScene(), BORDER, 2)).toBeUndefined();
    });

    test("count from the side they're seen from, not only from right underneath", () => {
        // Seen from the west, the floor's in the way of someone east of it, and not of someone
        // under its west edge, whose line to the camera passes it by
        const fromWest = (x: number) =>
            isNearOverheadFloor(getFloors, 64 + x, 0, 94, [64 + x - 10, -10, 94], 0);
        expect(fromWest(26)).toBe(true);
        expect(fromWest(22)).toBe(false);
        // A camera below the floor doesn't look through it
        expect(near(22, 30, 0, 6, 3)).toBe(false);
    });

    test("a treetop counts all the way up, on whatever floor the cache has it", () => {
        const size = Scene.MAP_SQUARE_SIZE + BORDER * 2;
        const scene = new Scene(Scene.MAX_LEVELS, size, size);
        // A crown from 8 tiles up to 15 over one tile, forced down to the ground floor
        const crown = new Model();
        crown.verticesCount = 2;
        crown.verticesX = new Int32Array([-64, 64]);
        crown.verticesY = new Int32Array([-3 * 128, -10 * 128]);
        crown.verticesZ = new Int32Array([-64, 64]);
        const tileX = 40 + BORDER;
        const tileY = 40 + BORDER;
        const tile = new SceneTile(3, tileX, tileY);
        tile.locs.push(
            new Loc(
                calculateEntityTag(0, 0, EntityType.LOC, true, GIANT_TREE_CROWN_LOC),
                LocModelType.NORMAL,
                3,
                0,
                0,
                -5 * 128,
                crown,
                0,
                tileX,
                tileY,
                tileX,
                tileY,
            ),
        );
        scene.tiles[3][tileX][tileY] = tile;
        const tops = createOverheadFloors(scene, BORDER, 0);
        // How far north of it the hero is, with the camera 20 up and 10 south
        const under = (north: number) =>
            isNearOverheadFloor(() => tops, 40.5, 0, 40.5 + north, [40.5, -20, 30.5 + north], 0);
        // The line's over it from 4 tiles north (8 up) to 7.5 (15 up)
        expect(under(2)).toBe(false);
        expect(under(4.5)).toBe(true);
        expect(under(7)).toBe(true);
        expect(under(9)).toBe(false);
    });

    test("a margin finds them from that far out", () => {
        expect(near(19.5, 30, 0.75)).toBe(true);
        expect(near(18.5, 30, 0.75)).toBe(false);
        expect(near(18.5, 30, 2)).toBe(true);
    });

    test("a line that leaves the square it starts in is still followed", () => {
        // Just north of the square, which has nothing there itself
        expect(near(22, 64.5)).toBe(true);
        expect(near(22, 70)).toBe(false);
    });
});
