// Checks content/ocellus.ts's skeletons against the cache: each of Ocellus's forms' (its idle's
// skeleton) and each of his seqs'. A stale table would let a seq made for one form be baked on
// another, which disfigures him (design 16.13).
//
//   bun run tsx scripts/cache/ocellus-skeletons.ts
import { GAME_CACHE_NAME } from "../../src/game/cache";
import { OCELLUS_SEQ_SKELETONS, OCELLUS_SKELETONS } from "../../src/game/content/ocellus";
import { CacheSystem } from "../../src/rs/cache/CacheSystem";
import { getCacheLoaderFactory } from "../../src/rs/cache/loader/CacheLoaderFactory";
import { loadCache, loadCacheInfos } from "./load-util";

const cacheInfo = loadCacheInfos().find((c) => c.name === GAME_CACHE_NAME)!;
const loaded = loadCache(cacheInfo);
const factory = getCacheLoaderFactory(cacheInfo, CacheSystem.fromFiles(loaded.type, loaded.files));
const seqs = factory.getSeqTypeLoader();
const frames = factory.getSeqFrameLoader();
const skeletal = factory.getSkeletalSeqLoader();
const npcs = factory.getNpcTypeLoader();

function skeletonOf(seqId: number): number {
    const seq = seqs.load(seqId);
    if (seq.isSkeletalSeq()) {
        return skeletal?.load(seq.skeletalId)?.base.id ?? -1;
    }
    return seq.frameIds?.length ? (frames.load(seq.frameIds[0])?.base.id ?? -1) : -1;
}

const wrong: string[] = [];
for (const [npcId, skeleton] of Object.entries(OCELLUS_SKELETONS)) {
    const found = skeletonOf(npcs.load(Number(npcId)).idleSeqId);
    if (found !== skeleton) {
        wrong.push(`npc ${npcId}: ${skeleton} in the table, ${found} in the cache`);
    }
}
for (const [seqId, skeleton] of Object.entries(OCELLUS_SEQ_SKELETONS)) {
    const found = skeletonOf(Number(seqId));
    if (found !== skeleton) {
        wrong.push(`seq ${seqId}: ${skeleton} in the table, ${found} in the cache`);
    }
}
if (wrong.length > 0) {
    console.log(wrong.join("\n"));
    process.exit(1);
}
console.log("Ocellus's skeletons are up to date");
