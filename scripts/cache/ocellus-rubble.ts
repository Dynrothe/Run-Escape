// Checks content/ocellus.ts's rubble (OCELLUS_RUBBLE, the Guardian's wreckage in the Vault) against
// the cache: each loc's model, baked as the game bakes it, unturned, spans the extent the table
// says (to a hundredth of a tile). The client stretches that extent over each heap's footprint,
// which is what blocks (client/rubble.ts, design 16.14), so a stale table would draw a heap off
// what stops you.
//
//   bun run tsx scripts/cache/ocellus-rubble.ts
import { GAME_CACHE_NAME } from "../../src/game/cache";
import { OCELLUS_RUBBLE } from "../../src/game/content/ocellus";
import { CacheSystem } from "../../src/rs/cache/CacheSystem";
import { getCacheLoaderFactory } from "../../src/rs/cache/loader/CacheLoaderFactory";
import { LocModelLoader } from "../../src/rs/config/loctype/LocModelLoader";
import { LocModelType } from "../../src/rs/config/loctype/LocModelType";
import { loadCache, loadCacheInfos } from "./load-util";

const cacheInfo = loadCacheInfos().find((c) => c.name === GAME_CACHE_NAME)!;
const loaded = loadCache(cacheInfo);
const factory = getCacheLoaderFactory(cacheInfo, CacheSystem.fromFiles(loaded.type, loaded.files));
const locs = factory.getLocTypeLoader();
const models = new LocModelLoader(
    locs,
    factory.getModelLoader(),
    factory.getTextureLoader(),
    factory.getSeqTypeLoader(),
    factory.getSeqFrameLoader(),
    factory.getSkeletalSeqLoader(),
);

const wrong: string[] = [];
for (const { loc, extent } of OCELLUS_RUBBLE) {
    const model = models.getModelAnimated(locs.load(loc), LocModelType.NORMAL, 0, -1, -1);
    if (!model) {
        wrong.push(`loc ${loc}: no model`);
        continue;
    }
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < model.verticesCount; i++) {
        x0 = Math.min(x0, model.verticesX[i]);
        x1 = Math.max(x1, model.verticesX[i]);
        z0 = Math.min(z0, model.verticesZ[i]);
        z1 = Math.max(z1, model.verticesZ[i]);
    }
    const found = { x0: x0 / 128, z0: z0 / 128, x1: x1 / 128, z1: z1 / 128 };
    for (const key of ["x0", "z0", "x1", "z1"] as const) {
        if (Math.abs(found[key] - extent[key]) > 0.01) {
            wrong.push(
                `loc ${loc}: ${key} ${extent[key]} in the table, ${found[key]} in the cache`,
            );
        }
    }
}
if (wrong.length > 0) {
    console.log(wrong.join("\n"));
    process.exit(1);
}
console.log("Ocellus's rubble is up to date");
