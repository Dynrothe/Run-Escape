import { vec4 } from "gl-matrix";

import { MapFileIndex, getMapSquareId } from "../rs/map/MapFileIndex";
import { Scene } from "../rs/scene/Scene";
import { Camera } from "./Camera";

function getMapDistance(x: number, z: number, mapX: number, mapY: number): number {
    const centerX = mapX * Scene.MAP_SQUARE_SIZE + 32;
    const centerY = mapY * Scene.MAP_SQUARE_SIZE + 32;
    const dx = Math.max(Math.abs(x - centerX) - 32, 0);
    const dz = Math.max(Math.abs(z - centerY) - 32, 0);
    return Math.sqrt(dx * dx + dz * dz);
}

type LoadMapFunction = (mapX: number, mapY: number) => void;

// Tiles a square's geometry can reach past its edge (a model on the edge), for
// whether a square loaded for one load area is the same for another
const SQUARE_OVERHANG = 4;

// Whether a square is wholly inside an area (world tiles, x0, z0, x1, z1)
function isSquareInside(area: vec4 | undefined, mapX: number, mapY: number): boolean {
    if (!area) {
        return true;
    }
    const x = mapX * Scene.MAP_SQUARE_SIZE;
    const z = mapY * Scene.MAP_SQUARE_SIZE;
    const size = Scene.MAP_SQUARE_SIZE;
    return (
        area[0] <= x - SQUARE_OVERHANG &&
        area[1] <= z - SQUARE_OVERHANG &&
        area[2] >= x + size + SQUARE_OVERHANG &&
        area[3] >= z + size + SQUARE_OVERHANG
    );
}

// Whether any of a square is inside an area
function isSquareTouching(area: vec4 | undefined, mapX: number, mapY: number): boolean {
    if (!area) {
        return true;
    }
    const x = mapX * Scene.MAP_SQUARE_SIZE;
    const z = mapY * Scene.MAP_SQUARE_SIZE;
    const size = Scene.MAP_SQUARE_SIZE;
    return area[0] < x + size && area[2] > x && area[1] < z + size && area[3] > z;
}

export interface MapSquare {
    mapX: number;
    mapY: number;

    canRender(frameCount: number): boolean;

    delete(): void;
}

export class MapManager<T extends MapSquare> {
    static readonly MAX_MAP_X = 100;
    static readonly MAX_MAP_Y = 200;

    static mapIntersectBox: number[][] = [
        [0, (-Scene.UNITS_LEVEL_HEIGHT * 10) / 128, 0],
        [0, (Scene.UNITS_LEVEL_HEIGHT * 3) / 128, 0],
    ];

    invalidMapIds: Set<number> = new Set();
    loadingMapIds: Set<number> = new Set();

    renderBounds: vec4 = vec4.fromValues(-1, -1, -1, -1);

    renderDistMapCount: number = 0;
    renderDistMapIds: number[] = [];

    visibleMapCount: number = 0;
    visibleMaps: T[] = [];

    mapSquares: Map<number, T> = new Map();

    // World tiles (x0, z0, x1, z1) the squares are loaded for: one wholly
    // outside isn't loaded at all. Unset loads everything in range.
    loadArea?: vec4;

    // Squares (ids) loaded whether or not the camera sees them, and kept until they're unpinned:
    // all an opening cinematic's camera will see, loaded behind the loading screen so nothing
    // pops in as it flies (the game's GameClient.enterRun)
    pinned: ReadonlySet<number> = new Set();

    // A twin of a set of squares (the game's MapDef.twin): squares x0 to x1 by y0 to y1, and
    // their twins dx squares along. Both are kept loaded; while shown, each square in the set is
    // drawn as its twin, in its place.
    twin?: { x0: number; y0: number; x1: number; y1: number; dx: number; shown: boolean };

    constructor(
        readonly maxQueuedTasks: number,
        readonly loadMapFunction: LoadMapFunction,
    ) {}

    init(mapFileIndex: MapFileIndex, fillEmptyTerrain: boolean): void {
        this.cleanUp();
        for (let x = 0; x < MapManager.MAX_MAP_X; x++) {
            for (let y = 0; y < MapManager.MAX_MAP_Y; y++) {
                const exists = mapFileIndex.getTerrainArchiveId(x, y) !== -1;
                if (exists) {
                    continue;
                }
                if (y < 100 && fillEmptyTerrain) {
                    let hasNeighbour = false;
                    loop: for (let nx = x - 2; nx <= x + 2; nx++) {
                        for (let ny = y - 2; ny <= y + 2; ny++) {
                            const neighbourExists = mapFileIndex.getTerrainArchiveId(nx, ny) !== -1;
                            if (neighbourExists) {
                                hasNeighbour = true;
                                break loop;
                            }
                        }
                    }
                    if (hasNeighbour) {
                        continue;
                    }
                }
                this.invalidMapIds.add(getMapSquareId(x, y));
            }
        }
        console.log("Invalid map count", this.invalidMapIds.size);
    }

    isMapVisible(camera: Camera, mapX: number, mapY: number): boolean {
        const baseX = mapX * Scene.MAP_SQUARE_SIZE;
        const baseY = mapY * Scene.MAP_SQUARE_SIZE;
        const endX = baseX + Scene.MAP_SQUARE_SIZE;
        const endY = baseY + Scene.MAP_SQUARE_SIZE;

        MapManager.mapIntersectBox[0][0] = baseX;
        MapManager.mapIntersectBox[0][2] = baseY;

        MapManager.mapIntersectBox[1][0] = endX;
        MapManager.mapIntersectBox[1][2] = endY;

        return camera.frustum.intersectsBox(MapManager.mapIntersectBox);
    }

    clearMaps(): void {
        this.invalidMapIds.clear();
        this.loadingMapIds.clear();
        for (const map of this.mapSquares.values()) {
            map.delete();
        }
        this.mapSquares.clear();
    }

    // A square loaded for the last area that isn't wholly inside this one too is
    // loaded again: what it leaves out depends on the area
    setLoadArea(area: vec4 | undefined): void {
        const last = this.loadArea;
        if (last === area || (last && area && vec4.equals(last, area))) {
            return;
        }
        this.loadArea = area && vec4.clone(area);
        for (const map of Array.from(this.mapSquares.values())) {
            const x = this.drawnX(map.mapX, map.mapY);
            if (!isSquareInside(last, x, map.mapY) || !isSquareInside(area, x, map.mapY)) {
                this.removeMap(map.mapX, map.mapY);
            }
        }
        // What's on its way was asked for with the last area
        this.loadingMapIds.clear();
        this.renderBounds = vec4.fromValues(-1, -1, -1, -1);
    }

    setTwin(twin: MapManager<T>["twin"]): void {
        const last = this.twin;
        if (
            last?.x0 !== twin?.x0 ||
            last?.y0 !== twin?.y0 ||
            last?.x1 !== twin?.x1 ||
            last?.y1 !== twin?.y1 ||
            last?.dx !== twin?.dx
        ) {
            this.renderBounds = vec4.fromValues(-1, -1, -1, -1);
        }
        this.twin = twin && { ...twin };
    }

    setTwinShown(shown: boolean): void {
        if (this.twin) {
            this.twin.shown = shown;
        }
    }

    // Whether a square's one of the twins (drawn dx squares back from where it is)
    isTwinSquare(mapX: number, mapY: number): boolean {
        const twin = this.twin;
        return (
            !!twin &&
            mapX >= twin.x0 + twin.dx &&
            mapX <= twin.x1 + twin.dx &&
            mapY >= twin.y0 &&
            mapY <= twin.y1
        );
    }

    // Where a square's drawn: a twin in its city's place
    drawnX(mapX: number, mapY: number): number {
        return this.isTwinSquare(mapX, mapY) ? mapX - this.twin!.dx : mapX;
    }

    // A square's in the load area where it's drawn
    private inLoadArea(mapX: number, mapY: number): boolean {
        return isSquareTouching(this.loadArea, this.drawnX(mapX, mapY), mapY);
    }

    setPinned(ids: Iterable<number>): void {
        this.pinned = new Set(ids);
    }

    // How many of the pinned squares there are to load, and how many are still to come: one
    // outside the load area or with nothing there is never loaded, and isn't waited for
    getPinnedProgress(): { total: number; left: number } {
        let total = 0;
        let left = 0;
        for (const mapId of this.pinned) {
            if (this.invalidMapIds.has(mapId) || !this.inLoadArea(mapId >> 8, mapId & 0xff)) {
                continue;
            }
            total++;
            if (!this.mapSquares.has(mapId)) {
                left++;
            }
        }
        return { total, left };
    }

    getMap(mapX: number, mapY: number): T | undefined {
        return this.mapSquares.get(getMapSquareId(mapX, mapY));
    }

    addMap(mapX: number, mapY: number, mapSquare: T): void {
        const mapId = getMapSquareId(mapX, mapY);
        // Asked for twice (the load area changed meanwhile)
        this.mapSquares.get(mapId)?.delete();
        this.loadingMapIds.delete(mapId);
        this.invalidMapIds.delete(mapId);
        this.mapSquares.set(mapId, mapSquare);
    }

    // Loads a square again for what's changed in it, drawing it as it was until the new one's in
    // its place (addMap). One not loaded yet is asked for afresh: what's on its way was asked
    // for before the change, and the renderer drops it (isValidMapData).
    reloadMap(mapX: number, mapY: number): void {
        const mapId = getMapSquareId(mapX, mapY);
        this.loadingMapIds.delete(mapId);
        if (this.mapSquares.has(mapId)) {
            this.loadingMapIds.add(mapId);
            this.loadMapFunction(mapX, mapY);
        }
    }

    // Squares (ids) whose map files have changed under them (MapViewer.addCustomMapSquares), loaded
    // again as reloadMap does. Everything on its way was asked for before the change and will be
    // dropped, so that's asked for afresh too.
    reloadMaps(ids: Iterable<number>): void {
        const again = new Set([...ids, ...this.loadingMapIds]);
        this.loadingMapIds.clear();
        for (const mapId of again) {
            this.reloadMap(mapId >> 8, mapId & 0xff);
        }
    }

    removeMap(mapX: number, mapY: number): void {
        const mapId = getMapSquareId(mapX, mapY);
        const map = this.mapSquares.get(mapId);
        if (map) {
            map.delete();
            this.mapSquares.delete(mapId);
        }
    }

    addInvalidMap(mapX: number, mapY: number): void {
        const mapId = getMapSquareId(mapX, mapY);
        this.invalidMapIds.add(mapId);
        this.loadingMapIds.delete(mapId);
    }

    loadMap(mapX: number, mapY: number): void {
        const mapId = getMapSquareId(mapX, mapY);
        if (
            this.mapSquares.has(mapId) ||
            this.invalidMapIds.has(mapId) ||
            this.loadingMapIds.has(mapId) ||
            this.loadingMapIds.size > this.maxQueuedTasks
        ) {
            return;
        }
        console.log("Loading map", mapX, mapY);
        this.loadingMapIds.add(mapId);
        this.loadMapFunction(mapX, mapY);
    }

    update(
        camera: Camera,
        frameCount: number,
        renderDistance: number,
        unloadDistance: number,
    ): void {
        const cameraX = camera.getPosX();
        const cameraZ = camera.getPosZ();

        // Calculate which map square id to start and end on based on camera location and render distance (in tiles).
        const mapStartX = Math.floor((cameraX - renderDistance) / Scene.MAP_SQUARE_SIZE);
        const mapStartY = Math.floor((cameraZ - renderDistance) / Scene.MAP_SQUARE_SIZE);

        const mapEndX = Math.ceil((cameraX + renderDistance) / Scene.MAP_SQUARE_SIZE);
        const mapEndY = Math.ceil((cameraZ + renderDistance) / Scene.MAP_SQUARE_SIZE);

        const renderBoundsChanged =
            this.renderBounds[0] !== mapStartX ||
            this.renderBounds[1] !== mapStartY ||
            this.renderBounds[2] !== mapEndX ||
            this.renderBounds[3] !== mapEndY;

        if (renderBoundsChanged) {
            this.renderDistMapCount = 0;

            for (let x = mapStartX; x < mapEndX; x++) {
                for (let y = mapStartY; y < mapEndY; y++) {
                    if (x < 0 || y < 0 || x >= MapManager.MAX_MAP_X || y >= MapManager.MAX_MAP_Y) {
                        continue;
                    }
                    const mapId = getMapSquareId(x, y);
                    if (this.invalidMapIds.has(mapId) || !isSquareTouching(this.loadArea, x, y)) {
                        continue;
                    }

                    this.renderDistMapIds[this.renderDistMapCount++] = mapId;
                }
            }

            // Calculate which map squares to unload based on the unload distance and remove them.
            // Unload distance is the distance in number of map squares.

            for (const map of this.mapSquares.values()) {
                const { mapX, mapY } = map;
                // A twin's kept as long as it is, to be shown at once
                if (this.pinned.has(getMapSquareId(mapX, mapY)) || this.isTwinSquare(mapX, mapY)) {
                    continue;
                }
                if (
                    mapX < mapStartX - unloadDistance ||
                    mapX > mapEndX + unloadDistance ||
                    mapY < mapStartY - unloadDistance ||
                    mapY > mapEndY + unloadDistance ||
                    !isSquareTouching(this.loadArea, mapX, mapY)
                ) {
                    this.removeMap(mapX, mapY);
                }
            }
        }

        // Sort the maps to render based on a front to back distance.
        if (renderBoundsChanged || camera.updatedPosition) {
            this.renderDistMapIds.length = this.renderDistMapCount;
            // sort front to back
            this.renderDistMapIds.sort((a, b) => {
                const distA = getMapDistance(cameraX, cameraZ, a >> 8, a & 0xff);
                const distB = getMapDistance(cameraX, cameraZ, b >> 8, b & 0xff);
                return distA - distB;
            });
        }

        this.visibleMapCount = 0;
        for (let i = 0; i < this.renderDistMapCount; i++) {
            const mapId = this.renderDistMapIds[i];
            const mapX = mapId >> 8;
            const mapY = mapId & 0xff;
            if (!this.isMapVisible(camera, mapX, mapY)) {
                continue;
            }
            // A square of the twinned set, while its twin's shown, is drawn as its twin
            const twin = this.twin;
            const twinned =
                twin?.shown &&
                mapX >= twin.x0 &&
                mapX <= twin.x1 &&
                mapY >= twin.y0 &&
                mapY <= twin.y1;
            const drawnId = twinned ? getMapSquareId(mapX + twin.dx, mapY) : mapId;
            const mapSquare = this.mapSquares.get(drawnId);
            if (mapSquare) {
                if (mapSquare.canRender(frameCount)) {
                    this.visibleMaps[this.visibleMapCount++] = mapSquare;
                }
            } else {
                this.loadMap(drawnId >> 8, drawnId & 0xff);
            }
        }

        // Both sets of a twin are loaded wherever the camera is, so either can be shown at once
        const twin = this.twin;
        if (twin) {
            for (let x = twin.x0; x <= twin.x1; x++) {
                for (let y = twin.y0; y <= twin.y1; y++) {
                    if (this.inLoadArea(x, y)) {
                        this.loadMap(x, y);
                        this.loadMap(x + twin.dx, y);
                    }
                }
            }
        }

        // The pinned ones are loaded wherever the camera is
        for (const mapId of this.pinned) {
            if (isSquareTouching(this.loadArea, mapId >> 8, mapId & 0xff)) {
                this.loadMap(mapId >> 8, mapId & 0xff);
            }
        }

        // Probably a better way to do this, maybe set null
        if (this.visibleMapCount > this.visibleMaps.length) {
            // Delete 1 per frame
            this.visibleMaps.length -= 1;
        }

        // Update the render bounds based on the map squares we are rendering.
        this.renderBounds[0] = mapStartX;
        this.renderBounds[1] = mapStartY;
        this.renderBounds[2] = mapEndX;
        this.renderBounds[3] = mapEndY;
    }

    cleanUp(): void {
        this.renderBounds = vec4.fromValues(-1, -1, -1, -1);
        this.clearMaps();
    }
}
