import { LocModelLoader } from "../../../rs/config/loctype/LocModelLoader";
import { LocModelType } from "../../../rs/config/loctype/LocModelType";
import { Model } from "../../../rs/model/Model";
import { Scene } from "../../../rs/scene/Scene";
import { getModelBounds } from "../buffer/CullGrid";
import { ContourGroundType, SceneModel } from "../buffer/SceneBuffer";

// Karamja's Jungle plants, wherever they are
const JUNGLE_PLANTS = new Set([1204, 1398, 1399, 1400, 1401, 1402]);
// The Plants of the Barrows and the swamp around it. The same locs stand all over the world,
// so only in the Barrows map's squares (54-56 x 50-52, its arena in content/maps.ts).
const BARROWS_PLANTS = new Set([1391, 1393, 5331, 5332, 5333, 5334, 9604, 9605, 9606]);
const TREE_STUMP = 1354;

// Skeleton and Bones locs in the Wilderness arena, including the Bone Yard.
function isWildernessBones(id: number): boolean {
    return (
        (id >= 14573 && id <= 14585) || (id >= 14602 && id <= 14616) || (id >= 14644 && id <= 14653)
    );
}

// Only the render list gets bases: changing the cache models would also change collision.
// Animated and transforming locs never reach it (getSceneLocs keeps them as entities).
export function addSceneryBarrierBases(
    loader: Pick<LocModelLoader, "locTypeLoader" | "getModelAnimated">,
    sceneModels: SceneModel[],
    scene: Pick<Scene, "tileHeights">,
    borderSize: number,
    mapX: number,
    mapY: number,
): void {
    const barrows = mapX >= 54 && mapX <= 56 && mapY >= 50 && mapY <= 52;
    const wilderness = mapX >= 49 && mapX <= 51 && mapY >= 57 && mapY <= 59;
    const bases: SceneModel[] = [];
    const sizes = new Map<string, Model>();
    let stump: Model | undefined;
    for (const loc of sceneModels) {
        const id = loc.interactId;
        const bones = wilderness && isWildernessBones(id);
        if (!bones && !JUNGLE_PLANTS.has(id) && !(barrows && BARROWS_PLANTS.has(id))) continue;
        if (loader.locTypeLoader.load(id).clipType === 0) continue;

        const bounds = getModelBounds(loc.model);
        let width = Math.floor((bounds.maxX - bounds.minX) * 0.75);
        let depth = Math.floor((bounds.maxZ - bounds.minZ) * 0.75);
        if (!bones) {
            width = Math.min(128, width);
            depth = Math.min(128, depth);
        }
        if (!(width > 0 && depth > 0)) continue;
        // Bones lie close to the ground; keep their bases lower so they still show.
        const heightScale = bones ? 32 : 64;
        const key = `${width},${depth},${heightScale}`;
        let model = sizes.get(key);
        if (!model) {
            stump ??= loader.getModelAnimated(
                loader.locTypeLoader.load(TREE_STUMP),
                LocModelType.NORMAL,
                0,
                -1,
                -1,
            );
            if (!stump) {
                console.error("Missing the scenery bases' Tree stump model, loc", TREE_STUMP);
                return;
            }
            const stumpBounds = getModelBounds(stump);
            model = Model.copyAnimated(stump, true, true);
            model.translate(
                -(stumpBounds.minX + stumpBounds.maxX) / 2,
                0,
                -(stumpBounds.minZ + stumpBounds.maxZ) / 2,
            );
            model.scale(
                (width * 128) / (stumpBounds.maxX - stumpBounds.minX),
                heightScale,
                (depth * 128) / (stumpBounds.maxZ - stumpBounds.minZ),
            );
            sizes.set(key, model);
        }
        bases.push({
            ...loc,
            model: model.contourGround(
                1,
                0,
                scene.tileHeights[loc.level],
                undefined,
                loc.sceneX + borderSize * 128,
                loc.sceneHeight,
                loc.sceneZ + borderSize * 128,
            ),
            forceMerge: false,
            contourGround: ContourGroundType.VERTEX,
        });
    }
    sceneModels.push(...bases);
}
