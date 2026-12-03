import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";

import { GAME_CACHE_NAME } from "../cache";
import { getGameSoundIds } from "../client/GameSounds";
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

// H8 (Dynny: "no sound effects on any of the attacks"): every attack of his and the Guardian's
// has its tell or its hit (or both), and every sound of the fight's is loaded, which the arrival's
// and the chase's weren't
describe("Ocellus's sounds", () => {
    const ocellus = getEnemy(OCELLUS_ID);
    const loaded = new Set(getGameSoundIds());

    it("every attack in the fight has a sound, and each is loaded", () => {
        const silent: string[] = [];
        for (const attack of ocellus.boss!.attacks) {
            const sounds = [attack.windupSound, attack.sound, attack.hitSound].filter(
                (id): id is number => id !== undefined,
            );
            if (sounds.length === 0) {
                silent.push(attack.name);
            }
            for (const id of sounds) {
                expect(loaded.has(id), `${attack.name}'s ${id}`).toBe(true);
            }
        }
        expect(silent).toEqual([]);
    });

    it("the arrival, the Pull, the chase, the Guardian's pin, the lash and the floor are heard", () => {
        const phases = ocellus.boss!.phases!.phases;
        const arrival = phases.find((p) => p.arrival)!.arrival!;
        const chase = phases.find((p) => p.chase)!.chase!;
        const lash = getEnemy("ocellus_blade").charge!.lash!;
        const ids = [
            arrival.crash.sound,
            arrival.explode.sound,
            ...(arrival.explode.again ?? []).map((burst) => burst.sound),
            arrival.appear.sound,
            arrival.pull.sound,
            chase.teleport.sound,
            ocellus.boss!.hazardActor!.pin!.sound,
            lash.sound,
            getEnemy("ocellus_void_rift").bursts!.sound,
        ];
        for (const [k, id] of ids.entries()) {
            expect(id, `sound ${k}`).toBeDefined();
            expect(loaded.has(id!), `sound ${k}: ${id}`).toBe(true);
        }
    });

    // H9: phase 4's new blows, each with its tell and its hit, from the real fight's own: the
    // shockwave as he's dragged down (PHASE3_DEFLECT_FALL, _SWORD_STAB), and the led chains the
    // chains' own (VOID_CHAIN_WARN, VOID_CHAIN)
    it("phase 4's shockwave and led chains have a tell and a hit, each loaded", () => {
        const lift = ocellus.boss!.phases!.phases[3].lift!;
        const named = (name: string) => ocellus.boss!.attacks.find((a) => a.name === name)!;
        const shock = named(lift.land!);
        const chains = named("Void Chains");
        expect(chains.ground!.spots[0]).toMatchObject({ shape: "tile", lead: {} });
        for (const attack of [shock, chains]) {
            for (const id of [attack.windupSound, attack.sound ?? attack.hitSound]) {
                expect(id, attack.name).toBeDefined();
                expect(loaded.has(id!), `${attack.name}'s ${id}`).toBe(true);
            }
        }
        expect([shock.windupSound, shock.sound]).toEqual([12584, 12587]);
    });
});
