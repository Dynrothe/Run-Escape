import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";

import { GAME_CACHE_NAME } from "../cache";
import { getEnemy } from "./enemies";
import { OCELLUS_ID, OCELLUS_SEQ_SKELETONS, OCELLUS_SKELETONS } from "./ocellus";

// A seq made for one of his forms' skeletons, baked on another, moves the wrong bones: the Keeper's
// cast and teleports on his reaching form were what disfigured him in phase 2 and the chase (H6)
describe("Ocellus's forms", () => {
    const ocellus = getEnemy(OCELLUS_ID);
    const looks = ocellus.looks!;
    const lookSeqs = ocellus.lookSeqs!;

    it("bake only seqs made for their own skeleton", () => {
        looks.forEach((npcId, variant) => {
            const skeleton = OCELLUS_SKELETONS[npcId];
            expect(skeleton, `form ${npcId}`).toBeDefined();
            for (const seq of lookSeqs[variant]) {
                expect(OCELLUS_SEQ_SKELETONS[seq], `seq ${seq} on form ${npcId}`).toBe(skeleton);
            }
        });
    });

    it("bake each phase's idle and walk on that phase's form, for what it hasn't got", () => {
        for (const phase of ocellus.boss!.phases!.phases) {
            const look = phase.look!;
            const baked = lookSeqs[look.variant];
            expect(baked).toContain(look.idleSeq);
            if (look.walkSeq !== undefined) {
                expect(baked).toContain(look.walkSeq);
            }
        }
    });
});

// Against the real cache, when there's one (in a script: the cache's loaders don't load under vitest)
describe.skipIf(!existsSync(`caches/${GAME_CACHE_NAME}`))("Ocellus's skeletons", () => {
    it("are what the cache says", async () => {
        const { stdout } = await promisify(execFile)(
            process.execPath,
            ["--import", "tsx", "scripts/cache/ocellus-skeletons.ts"],
            { encoding: "utf8", timeout: 60000 },
        );
        expect(stdout).toContain("Ocellus's skeletons are up to date");
    }, 70000);
});

// The Guardian's wreckage's heaps: each model's extent, which the client fits to its footprint
describe.skipIf(!existsSync(`caches/${GAME_CACHE_NAME}`))("Ocellus's rubble", () => {
    it("is what the cache says", async () => {
        const { stdout } = await promisify(execFile)(
            process.execPath,
            ["--import", "tsx", "scripts/cache/ocellus-rubble.ts"],
            { encoding: "utf8", timeout: 60000 },
        );
        expect(stdout).toContain("Ocellus's rubble is up to date");
    }, 70000);
});
