import { existsSync } from "node:fs";

import { anchorFightMove, anchorPress, chaseMove } from "../../../scripts/game/bossReads";
import { CollisionFlag } from "../../rs/pathfinder/flag/CollisionFlag";
import { rubbleDrawnBox } from "../client/rubble";
import {
    ARCHIVE_GATES,
    ARCHIVE_HEART_FLOOR,
    ARCHIVE_HEART_MIDDLE,
    ARCHIVE_HEART_SPAWN,
    ARCHIVE_PORTALS,
    ARCHIVE_ROOM_MIDDLE,
    OCELLUS_ANCHOR,
    OCELLUS_BLADE_ID,
    OCELLUS_HITPOINTS,
    OCELLUS_PHASE_HITPOINTS,
    OCELLUS_START_DISTANCE,
    RUBBLE_GAP,
} from "../content/archiveHeart";
import { getCharacter } from "../content/characters";
import { getEnemy } from "../content/enemies";
import { getMap, isCoopMap } from "../content/maps";
import {
    ARCHIVIST_ID,
    ASCENSION_CROSSBOWS,
    ASCENSION_CROSSBOWS_ID,
    OCELLUS_ID,
} from "../content/ocellus";
import { PET_BY_ID } from "../content/pets";
import { getPlayerStance } from "../content/stances";
import { TROPHY_BY_ID } from "../content/trophies";
import { BossAttackDef, emptyStats } from "../content/types";
import { getWeapon } from "../content/weapons";
import { getCollisionFlags } from "../scaperune/collision";
import { MAP_SQUARE_SIZE, createTileGrid, writeLocs, writeTerrain } from "../scaperune/format";
import {
    ARCHIVE_HEART,
    ARCHIVE_HEART_RECIPE,
    SOLID_LOCS,
    WALK_THROUGH,
    buildArchiveHeart,
} from "../scaperune/maps/archiveHeart";
import { layRift } from "../scaperune/maps/ocellusRift";
import { BuildContext } from "../scaperune/recipe";
import { Rng } from "./Rng";
import { Sim, TICKS_PER_SECOND } from "./Sim";
import { Enemy, Projectile } from "./entities";
import { TYPE_PILLAR } from "./floorLayout";
import { mouthFront } from "./portals";
import { createSave, isMapUnlocked } from "./save";
import { SOLID_FLAGS } from "./world/ArenaGrid";
import { makeGrid } from "./world/testGrid";

// Ocellus on the Archive's Heart, as far as it's built (docs/design/ocellus.md, 13: the hero and
// the crossbows, the arena, the Anchor and his four phases). On the real map, built without the cache as
// its own test does. Each warning's tested as a person meets it: a quarter of a second to react
// (REACT), then the step the design's 7.5 says, at the Archivist's pace, and clear of it.

const sizes = new Map(SOLID_LOCS.map(([id, sizeX, sizeY]) => [id, { sizeX, sizeY }]));
const walkThrough = new Set(WALK_THROUGH);
const emptySquare = (() => {
    const grid = createTileGrid(64, 64);
    return { terrain: writeTerrain(grid, 0, 0), locs: writeLocs(grid, 0, 0) };
})();
const context: BuildContext = {
    maps: { getTerrainData: () => emptySquare.terrain, getLocData: () => emptySquare.locs },
    locs: (id) => ({
        name: String(id),
        ...(sizes.get(id) ?? { sizeX: 1, sizeY: 1 }),
        clipType: walkThrough.has(id) ? 0 : 2,
        blocksProjectile: !walkThrough.has(id),
        drawn: true,
    }),
};

const O = ARCHIVE_HEART.origin;
// The whole map inside its margin: the Vault's square, the Rift's two and the Archive's
const ROWS = (() => {
    const { grid } = buildArchiveHeart(context);
    const flags = getCollisionFlags(grid, context.locs);
    const size = ARCHIVE_HEART_RECIPE.squaresX * MAP_SQUARE_SIZE;
    const base = ARCHIVE_HEART_RECIPE.margin * MAP_SQUARE_SIZE;
    const tall =
        (ARCHIVE_HEART_RECIPE.squaresY - 2 * ARCHIVE_HEART_RECIPE.margin) * MAP_SQUARE_SIZE;
    const rows: string[] = [];
    for (let row = 0; row < tall; row++) {
        const y = tall - 1 - row;
        let line = "";
        for (let x = 0; x < MAP_SQUARE_SIZE; x++) {
            line += flags[base + x + (base + y) * size] & SOLID_FLAGS ? "#" : ".";
        }
        rows.push(line);
    }
    return rows;
})();

function createSim(seed = 1, hard = false): Sim {
    const map = getMap(OCELLUS_ID);
    return new Sim({
        hard,
        grid: makeGrid(ROWS, O.x, O.y),
        mapId: OCELLUS_ID,
        characterId: ARCHIVIST_ID,
        metaStats: emptyStats(),
        seed,
        spawnX: map.spawn.x,
        spawnY: map.spawn.y,
    });
}

function run(sim: Sim, seconds: number, moveX = 0, moveY = 0): void {
    const ticks = Math.round(seconds * TICKS_PER_SECOND);
    for (let i = 0; i < ticks && !sim.runOver; i++) {
        sim.step(moveX, moveY);
    }
}

describe("the map", () => {
    test("is one fight, open from the start and solo, with the Archivist at the crossbows' top", () => {
        const map = getMap(OCELLUS_ID);
        expect(map.fight).toEqual({
            character: ARCHIVIST_ID,
            weaponLevel: 5,
            solo: true,
            ability: OCELLUS_ANCHOR,
            weaponDamage: 0.5,
        });
        expect(isMapUnlocked(createSave(), OCELLUS_ID)).toBe(true);
        expect(isCoopMap(map)).toBe(false);
        expect(map.waves).toEqual([]);
        expect(map.events).toEqual([
            { at: 0, kind: "finalBoss", enemyId: OCELLUS_ID, hp: OCELLUS_HITPOINTS },
        ]);
        expect(map.spawn).toEqual(ARCHIVE_HEART_SPAWN);
        expect(map.floor).toBe(ARCHIVE_HEART_FLOOR);
        expect(map.hits?.throughArmor).toBe(true);
        expect(getWeapon(ASCENSION_CROSSBOWS_ID).levels).toHaveLength(5);
    });

    test("the Archive's braziers and the Rift's go with the floor they stand by, their lights too", () => {
        const sim = createSim();
        const riders = ARCHIVE_HEART_FLOOR.riders!;
        expect(riders).toHaveLength(8);
        const floor = sim.floor!;
        const tileOn = (r: (typeof riders)[number]) =>
            floor.index(Math.floor(r.on!.x), Math.floor(r.on!.y));
        for (const rider of riders) {
            // Beside the floor's edge, over the void, each tied to a tile of floor beside it
            const i = tileOn(rider);
            expect(floor.layout.mask[i]).toBe(1);
            expect(floor.layout.mask[floor.index(Math.floor(rider.x), Math.floor(rider.y))]).toBe(
                0,
            );
            expect(Math.hypot(rider.on!.x - rider.x, rider.on!.y - rider.y)).toBeLessThan(1.5);
            expect(rider.locs.map((l) => l.loc)).toEqual([62894, 62895]);
        }
        // Their light out once that tile's gone: the north-east quadrant's, as phase 2's collapse
        // takes it
        startFight(sim);
        const lit = () => sim.lights.filter((l) => l.kind === "map").length;
        const before = lit();
        const ne = riders[0];
        const piece = ARCHIVE_HEART_FLOOR.pieces!.find((p) => p.group === "a_slice_ne")!;
        for (const action of piece.fall!) {
            sim.floorAct(action);
        }
        run(sim, 6);
        expect(floor.isGone(tileOn(ne), sim.tick)).toBe(true);
        expect(lit()).toBe(before - 1);
        expect(
            sim.lights.some((l) => l.kind === "map" && Math.hypot(l.x - ne.x, l.y - ne.y) < 0.01),
        ).toBe(false);
    });

    test("plays Artifacts of Old, and Ascension from phase 3", () => {
        expect(getMap(OCELLUS_ID).music).toBe("Artifacts of Old");
        expect(ocellus().boss!.phases!.phases.map((p) => p.music)).toEqual([
            undefined,
            undefined,
            "Ascension",
            undefined,
        ]);
        expect(existsSync("src/media/music/artifacts_of_old.ogg")).toBe(true);
        expect(existsSync("src/media/music/ascension.ogg")).toBe(true);
    });

    test("names the floor's parts as groups for the fight to act on", () => {
        const sim = createSim();
        const groups = sim.floor!.layout.groups;
        expect(groups.get("heart")).toHaveLength(25);
        for (const name of ["ne", "nw", "se", "sw"]) {
            expect(groups.get(`quadrant_${name}`)!.length).toBeGreaterThan(90);
            expect(groups.get(`island_${name}`)).toHaveLength(49);
        }
        for (const name of ["ne", "nw", "se", "sw"]) {
            // Its two slices, but its ruin; its three collapse pieces' tiles
            expect(groups.get(`slice_${name}`)).toHaveLength(86);
            expect([0, 1, 2].map((p) => groups.get(`slice_${name}_${p}`)!.length)).toEqual(
                expect.arrayContaining([expect.any(Number)]),
            );
        }
        for (const name of ["n", "e", "s", "w"]) {
            // Our tiles from the Heart's stairs out, and the straight but its stones
            expect(groups.get(`seam_${name}`)).toHaveLength(27);
            expect(groups.get(`straight_${name}`)).toHaveLength(18);
            expect(groups.get(`stones_${name}`)).toHaveLength(12);
        }
        // The Archive's and the Vault's
        expect(groups.get("bridge")).toHaveLength(60);
        // The Archive's: its centre, each quadrant (two slices and its aprons) and straight
        expect(groups.get("a_centre")).toHaveLength(25);
        for (const name of ["ne", "nw", "se", "sw"]) {
            // Its two slices, whole (no pillars on them now: design 16.10)
            expect(groups.get(`a_slice_${name}`)).toHaveLength(87);
            expect(groups.get(`a_quadrant_${name}`)!.length).toBeGreaterThan(90);
        }
        for (const name of ["n", "e", "s", "w"]) {
            expect(groups.get(`a_straight_${name}`)).toHaveLength(30);
        }
        expect(groups.get("a_pillars")).toBeUndefined();
        // Each place, all its tiles, none in two
        const places = ["archive", "rift", "vault"].map((p) => groups.get(p)!);
        expect(places.every((tiles) => tiles.length > 0)).toBe(true);
        expect(new Set(places.flat()).size).toBe(places.flat().length);
        // The gates' mouths are on the floor, the rim's walked to from the start
        for (const gate of ARCHIVE_GATES) {
            expect(sim.grid.isSolid(gate.rim.mouth.x, gate.rim.mouth.y)).toBe(false);
            expect(sim.grid.isSolid(gate.island.mouth.x, gate.island.mouth.y)).toBe(false);
        }
    });

    // Nothing round the Heart is a ledge (none's drawn): its four corners, a landing raised between
    // the stairs, blocked the floor round it where it looked open (H6, design 16.13). What blocks
    // there now is the Guardian's wreckage, drawn (H7, 16.14): its tiles and no others
    test("the floor drawn round the Heart is walked on: no ledges, every way out of every tile but the rubble's", () => {
        const sim = createSim();
        startFight(sim);
        expect(sim.moveToPlace("vault")).toBe(true);
        expect(sim.throwRubble(true)).toBe(true);
        const floor = sim.floor!;
        const rubbleTile = (ax: number, ay: number) => sim.rubbleAt(ax + 0.5, ay + 0.5);
        const cx = Math.floor(M.x);
        const cy = Math.floor(M.y);
        const ways = [
            [1, 0],
            [1, 1],
            [0, 1],
            [-1, 1],
            [-1, 0],
            [-1, -1],
            [0, -1],
            [1, -1],
        ];
        const shut: string[] = [];
        for (let y = cy - 6; y <= cy + 6; y++) {
            for (let x = cx - 6; x <= cx + 6; x++) {
                const i = floor.index(x, y);
                expect(floor.layout.mask[i], `${x - cx},${y - cy}`).toBeTruthy();
                for (const [dx, dy] of ways.slice(0, 4)) {
                    const j = floor.index(x + dx, y + dy);
                    if (dx * dy === 0 && floor.ledgeBetween(i, j)) {
                        shut.push(`ledge ${x - cx},${y - cy} to ${x + dx - cx},${y + dy - cy}`);
                    }
                }
                // Walked from its middle a third of a second each way, it gets out (but into
                // the map's own solid tiles, and the Heart's middle 3 by 3: the test's map is
                // built without the cache, and something of it stands there that the game's
                // doesn't; shots-build-h6/collision-02 has the game's)
                const solid = (ax: number, ay: number) =>
                    sim.grid.isSolid(ax, ay) || (Math.abs(ax - cx) <= 1 && Math.abs(ay - cy) <= 1);
                // The rubble's tiles block, and nothing else does (but that 3 by 3)
                if (Math.abs(x - cx) > 1 || Math.abs(y - cy) > 1) {
                    expect(sim.grid.isSolid(x, y), `${x - cx},${y - cy}`).toBe(rubbleTile(x, y));
                }
                if (solid(x, y)) {
                    continue;
                }
                for (const [dx, dy] of ways) {
                    if (solid(x + dx, y + dy) || solid(x + dx, y) || solid(x, y + dy)) {
                        continue;
                    }
                    place(sim, x + 0.5, y + 0.5);
                    const length = Math.hypot(dx, dy);
                    run(sim, 0.3, dx / length, dy / length);
                    const moved = Math.hypot(sim.player.x - x - 0.5, sim.player.y - y - 0.5);
                    if (moved < 0.9) {
                        shut.push(`${x - cx},${y - cy} going ${dx},${dy}: ${moved.toFixed(2)}`);
                    }
                }
            }
        }
        expect(shut).toEqual([]);
    }, 60000);
});

describe("the Archivist", () => {
    test("is the fight's alone, in Guthix's vestments, a little faster", () => {
        const archivist = getCharacter(ARCHIVIST_ID);
        expect(archivist.only).toBe(OCELLUS_ID);
        expect(archivist.unlock).toBeUndefined();
        expect(archivist.startingWeapon).toBe(ASCENSION_CROSSBOWS_ID);
        expect(archivist.bonus).toEqual({ moveSpeed: 0.2 });
        expect(createSave().unlockedCharacters).not.toContain(ARCHIVIST_ID);
    });

    test("holds the crossbows as a pair, his reward for other runs, at half their damage here", () => {
        const weapon = getWeapon(ASCENSION_CROSSBOWS_ID);
        expect(weapon.pickOnly).toBeUndefined();
        expect(weapon.unlock).toEqual({ kind: "killBoss", mapId: OCELLUS_ID, enemyId: OCELLUS_ID });
        // As the fight was tuned: 23 a bolt at their top
        expect(weapon.levels[4].damage * getMap(OCELLUS_ID).fight!.weaponDamage!).toBe(23);
        const sim = createSim();
        expect(sim["weaponDamageMultipliers"][`weapon:${ASCENSION_CROSSBOWS_ID}`]).toBe(0.5);
        expect(weapon.levels.every((l) => l.objId === ASCENSION_CROSSBOWS.objId)).toBe(true);
        expect(weapon.levels.every((l) => l.projectileObjId === ASCENSION_CROSSBOWS.boltItem)).toBe(
            true,
        );
        expect(getPlayerStance(ASCENSION_CROSSBOWS.objId)).toMatchObject({
            idle: ASCENSION_CROSSBOWS.ready,
            run: ASCENSION_CROSSBOWS.run,
        });
    });

    test("fires left and right in turn at Ocellus, standing off the Archive's centre", () => {
        const sim = createSim();
        expect(sim.weapons.map((w) => [w.def.id, w.level])).toEqual([[ASCENSION_CROSSBOWS_ID, 5]]);
        const seqs: number[] = [];
        let last = -1;
        for (let i = 0; i < 12 * TICKS_PER_SECOND && seqs.length < 4; i++) {
            sim.player.invulnerable = 100;
            sim.step(0, 0.6);
            if (sim.player.attackStart !== last && sim.player.attackSeq !== -1) {
                last = sim.player.attackStart;
                seqs.push(sim.player.attackSeq);
            }
        }
        const { fireLeft, fireRight } = ASCENSION_CROSSBOWS;
        expect(seqs).toEqual([fireLeft, fireRight, fireLeft, fireRight]);
        const boss = sim.enemies.find((e) => e.def.id === OCELLUS_ID)!;
        expect(boss.hp).toBeLessThan(boss.maxHp);
        // Off the Archive's centre (the Guardian's), between it and you
        const off = ocellus().boss!.intro!.offMiddle!;
        expect(Math.hypot(boss.x - A.x, boss.y - (A.y - off))).toBeLessThan(1);
        run(sim, 1);
    });
});

// ---- Phase 1 and the Anchor ----

// A person's reaction, as the design's 7.5 and the bots' REACT take it
const REACT = 0.25;

function ocellus() {
    return getEnemy(OCELLUS_ID);
}

// What's left of him as a phase ends (0-based), a share of his hitpoints
function until(phase: number): number {
    return ocellus().boss!.phases!.phases[phase].until!;
}

function attackNamed(name: string): BossAttackDef {
    return ocellus().boss!.attacks.find((a) => a.name === name)!;
}

// Through his intro and the seal, with nothing of his going after, nothing of theirs hitting him
function startFight(sim: Sim): Enemy {
    run(sim, ocellus().boss!.intro!.seconds + 0.5);
    const boss = sim.enemies.find((e) => e.def.id === OCELLUS_ID)!;
    quiet(sim, boss);
    sim.weapons.length = 0;
    return boss;
}

function quiet(sim: Sim, boss: Enemy): void {
    boss.attackCooldown = 1e9;
    const state = boss.bossState!;
    state.windup = undefined;
    state.chain = undefined;
    state.follow = undefined;
    state.channelEnd = 0;
    sim.hazards = [];
    sim.enemyProjectiles = [];
    // The Guardian too (its own tests wake it)
    sim["stepHazardActor"]();
    if (sim.hazardActor) {
        sim.hazardActor.quiet = true;
        sim.hazardActor.focus = undefined;
    }
}

function place(sim: Sim, x: number, y: number): void {
    const player = sim.player;
    player.x = player.prevX = x;
    player.y = player.prevY = y;
}

function use(sim: Sim, boss: Enemy, name: string): void {
    sim["startBossAttack"](boss, attackNamed(name));
    boss.attackCooldown = 1e9;
}

// Through the rest of what's coming, keeping still, the player's hitpoints before and after
function hitBy(sim: Sim, seconds: number, moveX = 0, moveY = 0): boolean {
    const before = sim.player.hp;
    run(sim, seconds, moveX, moveY);
    return sim.player.hp < before;
}

// The middle of the Vault's Heart (phases 3 and 4), and of the Archive (phases 1 and 2: the
// Guardian's centre), and a spot so far from one, by angle (radians from east)
const M = ARCHIVE_HEART_MIDDLE;
const A = ARCHIVE_ROOM_MIDDLE;
const from = (distance: number, angle: number, at = M) => ({
    x: at.x + Math.cos(angle) * distance,
    y: at.y + Math.sin(angle) * distance,
});
const fromA = (distance: number, angle: number) => from(distance, angle, A);

// The floor's index of the tile a point's on
const tileOf = (sim: Sim, x: number, y: number) => sim.floor!.index(Math.floor(x), Math.floor(y));
// The names of the groups a tile's in
const groupOf = (sim: Sim, i: number) =>
    [...sim.floor!.layout.groups]
        .filter(([, tiles]) => tiles.includes(i))
        .map(([name]) => name)
        .join(" ");

describe("Ocellus, phase 1", () => {
    test("four phases by his hitpoints, a full bar each, a pause between", () => {
        const phases = ocellus().boss!.phases!;
        // Each phase's end what's left of him after its share (OCELLUS_PHASE_HITPOINTS)
        const all = OCELLUS_PHASE_HITPOINTS.reduce((a, b) => a + b, 0);
        expect(all).toBe(OCELLUS_HITPOINTS);
        OCELLUS_PHASE_HITPOINTS.slice(0, 3).forEach((_, k) => {
            const left = all - OCELLUS_PHASE_HITPOINTS.slice(0, k + 1).reduce((a, b) => a + b, 0);
            expect(phases.phases[k].until).toBeCloseTo(left / all, 4);
        });
        expect(phases.phases[3].until).toBeUndefined();
        expect(phases.barPerPhase).toBe(true);
        expect(phases.threshold?.seconds).toBe(2.4);
        expect(ocellus().hp).toBe(OCELLUS_HITPOINTS);
    });

    test("the Hooded Figure becomes him off the Guardian's centre; the bridge falls behind you, for good", () => {
        const sim = createSim();
        run(sim, 1);
        const boss = sim.enemies.find((e) => e.def.id === OCELLUS_ID)!;
        // South of the centre, between it and you, off the Guardian's
        const off = ocellus().boss!.intro!.offMiddle!;
        expect(off).toBeGreaterThanOrEqual(ocellus().boss!.hazardActor!.keepsOff!);
        expect(Math.hypot(boss.x - A.x, boss.y - (A.y - off))).toBeLessThan(0.01);
        expect(boss.attackSeq).toBe(ocellus().boss!.intro!.seq);
        // Held on the platform, south of him, turned to him
        expect(sim.player.y).toBeCloseTo(A.y - OCELLUS_START_DISTANCE, 5);
        run(sim, 2, 0, -1);
        expect(sim.player.y).toBeCloseTo(A.y - OCELLUS_START_DISTANCE, 5);
        const bridge = sim.floor!.layout.groups.get("bridge")!;
        expect(bridge.every((i) => sim.floor!.dropWarnAt[i] === -1)).toBe(true);
        run(sim, ocellus().boss!.intro!.seconds + 4 - 3);
        expect(bridge.every((i) => sim.floor!.isGone(i, sim.tick))).toBe(true);
        // and it's never back, though the rest of the floor comes back in 10 s
        quiet(sim, boss);
        run(sim, 15);
        expect(bridge.every((i) => sim.floor!.isGone(i, sim.tick))).toBe(true);
    });

    test("earth: on where you stood, 1.3 round it; a reaction and a straight step clear it", () => {
        const earth = attackNamed("Earth");
        // To be clear of it from its middle at 4 tiles a second, a reaction first
        const clear = (earth.radius! + 0.35) / 4;
        expect(earth.windup - clear).toBeGreaterThanOrEqual(REACT);
        for (const [react, hit] of [
            [Infinity, true],
            [REACT, false],
        ] as const) {
            const sim = createSim();
            const boss = startFight(sim);
            const spot = fromA(8, -Math.PI / 4);
            place(sim, spot.x, spot.y);
            use(sim, boss, "Earth");
            const stood = react === Infinity ? earth.windup + 0.2 : react;
            let got = hitBy(sim, stood);
            got = hitBy(sim, earth.windup + 0.2 - Math.min(stood, earth.windup + 0.2), 1, 0) || got;
            expect([react, got]).toEqual([react, hit]);
        }
    });

    test("earth cracks the tile it lands on: it falls 3 s later, and is back 10 s after", () => {
        const sim = createSim();
        const boss = startFight(sim);
        // A quadrant's tile of our own, its apron beside the north straight (the slices are the
        // real Archive's, and go only whole)
        const spot = { x: A.x - 2, y: A.y + 6 };
        place(sim, spot.x, spot.y);
        use(sim, boss, "Earth");
        run(sim, 0.95, 1, 0);
        const i = tileOf(sim, spot.x, spot.y);
        const floor = sim.floor!;
        expect(floor.dropWarnAt[i]).not.toBe(-1);
        expect((floor.dropAt[i] - floor.dropWarnAt[i]) / TICKS_PER_SECOND).toBeCloseTo(3, 1);
        run(sim, 3.1);
        expect(floor.isGone(i, sim.tick)).toBe(true);
        expect(sim.grid.isSolid(Math.floor(spot.x), Math.floor(spot.y))).toBe(true);
        // Coming up 10 s after, in place a moment later
        run(sim, 9.8);
        expect(floor.isGone(i, sim.tick)).toBe(true);
        run(sim, 1.2);
        expect(floor.isGone(i, sim.tick)).toBe(false);
    });

    test("water: fast down where you stood as he began, a push; a reaction and a sidestep clear it", () => {
        const water = attackNamed("Water");
        const clear = (water.radius! + 0.35) / 4;
        expect(water.windup - clear).toBeGreaterThanOrEqual(REACT);
        for (const [react, hit] of [
            [Infinity, true],
            [REACT, false],
        ] as const) {
            const sim = createSim();
            const boss = startFight(sim);
            const spot = fromA(8, -Math.PI / 2);
            place(sim, spot.x, spot.y);
            use(sim, boss, "Water");
            const stood = react === Infinity ? 2 : react;
            const y = sim.player.y;
            let got = hitBy(sim, stood);
            got = hitBy(sim, Math.max(0, 2 - stood), 1, 0) || got;
            expect([react, got]).toEqual([react, hit]);
            if (hit) {
                // Pushed on, away from him
                expect(y - sim.player.y).toBeGreaterThan(1.2);
            }
        }
    });

    test("Keeper's Step: round the rim from where he was, 6 to 13 tiles from you, turned to you", () => {
        for (const seed of [1, 2, 3]) {
            const sim = createSim(seed);
            const boss = startFight(sim);
            const rim = attackNamed("Keeper's Step").rim!.distance;
            const start = fromA(rim, Math.PI / 2);
            boss.x = boss.prevX = start.x;
            boss.y = boss.prevY = start.y;
            const spot = fromA(4, 0);
            place(sim, spot.x, spot.y);
            use(sim, boss, "Keeper's Step");
            run(sim, 1);
            // (pushed off a ledge, a terrace's or the Heart's, by up to his radius's give)
            expect(Math.abs(Math.hypot(boss.x - A.x, boss.y - A.y) - rim)).toBeLessThanOrEqual(1);
            const away = Math.hypot(boss.x - sim.player.x, boss.y - sim.player.y);
            expect(away).toBeGreaterThanOrEqual(6);
            expect(away).toBeLessThanOrEqual(13.5);
            // Well round from the north, where he was
            expect(boss.y - A.y).toBeLessThan(3);
            expect(boss.attackSeq).toBe(attackNamed("Keeper's Step").rim!.arriveSeq);
        }
    });

    test("the Rending Charge: from where he stands, spokes across the room; between them is safe", () => {
        const charge = attackNamed("Rending Charge");
        // Never back to the middle: the Guardian's
        expect(charge.toMiddle).toBeUndefined();
        expect(ocellus().boss!.leash!.jump).toBeUndefined();
        // From a spoke's middle off it sideways, after a reaction
        const clear = (charge.ground!.radius + 0.35) / 4;
        expect(charge.windup - clear).toBeGreaterThanOrEqual(REACT);
        for (const [angle, react, hit] of [
            // On the east spoke, staying; stepping off it a reaction in; between two spokes
            [0, Infinity, true],
            [0, REACT, false],
            [Math.PI / 4, Infinity, false],
        ] as const) {
            const sim = createSim();
            const boss = startFight(sim);
            // Round the rim, south-west
            const at = fromA(10, (-3 * Math.PI) / 4);
            boss.x = boss.prevX = at.x;
            boss.y = boss.prevY = at.y;
            place(sim, at.x + Math.cos(angle) * 6, at.y + Math.sin(angle) * 6);
            use(sim, boss, "Rending Charge");
            const windup = boss.bossState!.windup!;
            const seconds = (windup.landTick - sim.tick) / TICKS_PER_SECOND + 0.1;
            // His own warning, no step anywhere first
            expect(seconds).toBeCloseTo(charge.windup + 0.1, 1);
            // Four strips out from him, shown from the start, east, north, west, south
            expect(sim.hazards.map((h) => [h.x, h.y])).toEqual(Array(4).fill([at.x, at.y]));
            expect(
                sim.hazards.map((h) => Math.round(Math.atan2(h.strip!.dirY, h.strip!.dirX) * 100)),
            ).toEqual([0, 157, 314, -157]);
            // East and north across the room to the floor's edge, past the centre's side; west
            // and south off the rim behind him, short
            const [east, north, west, south] = sim.hazards.map((h) => h.strip!.length);
            expect(east).toBeGreaterThan(15);
            expect(north).toBeGreaterThan(15);
            expect(west).toBeLessThan(6);
            expect(south).toBeLessThan(6);
            const stood = react === Infinity ? seconds : react;
            let got = hitBy(sim, stood);
            got = hitBy(sim, seconds - Math.min(stood, seconds), 0, 1) || got;
            expect([angle, react, got]).toEqual([angle, react, hit]);
            // Where he stood
            expect(Math.hypot(boss.x - at.x, boss.y - at.y)).toBeLessThan(0.01);
        }
    });

    test("its spokes crack the tiles on them, and drop the ones they cracked before", () => {
        const sim = createSim();
        const boss = startFight(sim);
        // West of the centre, his east spoke across it
        boss.x = boss.prevX = A.x - 6;
        boss.y = boss.prevY = A.y;
        place(sim, A.x + 6, A.y + 6);
        const floor = sim.floor!;
        // The ring of our tiles round the centre, in from the east straight
        const east = tileOf(sim, A.x + 3, A.y);
        const beside = tileOf(sim, A.x + 3, A.y + 1);
        const straight = tileOf(sim, A.x + 7, A.y);
        const heart = tileOf(sim, A.x + 1, A.y);
        use(sim, boss, "Rending Charge");
        run(sim, 2.6);
        expect([floor.cracked[east], floor.cracked[beside], floor.cracked[heart]]).toEqual([
            1, 0, 0,
        ]);
        expect(floor.dropWarnAt[east]).toBe(-1);
        quiet(sim, boss);
        use(sim, boss, "Rending Charge");
        run(sim, 1.4);
        expect(floor.dropWarnAt[east]).not.toBe(-1);
        run(sim, 2);
        expect(floor.isGone(east, sim.tick)).toBe(true);
        // The Heart never goes, nor the real straight: it goes only whole
        expect(floor.isGone(heart, sim.tick)).toBe(false);
        expect([floor.cracked[straight], floor.dropWarnAt[straight]]).toEqual([0, -1]);
    });

    test("the slices and straights go only whole: earth landing on one leaves it", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const floor = sim.floor!;
        for (const spot of [fromA(9, Math.PI * 0.3), fromA(10, -Math.PI / 2)]) {
            place(sim, spot.x, spot.y);
            use(sim, boss, "Earth");
            run(sim, 4.2, 1, 0);
            const i = tileOf(sim, spot.x, spot.y);
            expect(/slice_|straight_/.test(groupOf(sim, i))).toBe(true);
            expect(floor.dropWarnAt[i]).toBe(-1);
            expect(floor.isGone(i, sim.tick)).toBe(false);
            quiet(sim, boss);
        }
    });

    test("a charge that catches no one leaves him spent, his guard down; one that does, not", () => {
        for (const [angle, open] of [
            [Math.PI / 4, true],
            [0, false],
        ] as const) {
            const sim = createSim();
            const boss = startFight(sim);
            place(sim, boss.x + Math.cos(angle) * 6, boss.y + Math.sin(angle) * 6);
            use(sim, boss, "Rending Charge");
            run(sim, 1.4);
            expect([angle, sim.isExposed(boss)]).toEqual([angle, open]);
            if (open) {
                expect(boss.attackSeq).toBe(attackNamed("Rending Charge").missSeq);
                run(sim, 2.1);
                expect(sim.isExposed(boss)).toBe(false);
            }
        }
    });

    test("60% into phase 1 a pair, straight then the diagonals 0.6 s later, both shown from the start", () => {
        const pair = attackNamed("Rending Charges");
        // 60% of the way into phase 1
        const from = 1 - 0.6 * (1 - until(0));
        expect(pair.whileHp!.below).toBeCloseTo(from, 3);
        expect(attackNamed("Rending Charge").whileHp!.above).toBe(pair.whileHp!.below);
        const sim = createSim();
        const boss = startFight(sim);
        // Between a straight spoke and a diagonal, three tiles out from him: clear of both
        place(sim, boss.x + Math.cos(Math.PI / 8) * 3.2, boss.y + Math.sin(Math.PI / 8) * 3.2);
        use(sim, boss, "Rending Charges");
        expect(sim.hazards).toHaveLength(8);
        const lands = [...new Set(sim.hazards.map((h) => h.landTick))];
        expect(lands.map((t) => (t - lands[0]) / TICKS_PER_SECOND)).toEqual([0, 0.6]);
        expect(sim.hazards.every((h) => h.startTick === sim.tick)).toBe(true);
        expect(hitBy(sim, 2.2)).toBe(false);
        // Missed, both: spent
        expect(sim.isExposed(boss)).toBe(true);
    });

    test("he uses phase 1's kit by his hitpoints: the pair only from 60% into it", () => {
        const sim = createSim(5);
        const boss = startFight(sim);
        boss.attackCooldown = 0;
        sim.player.invulnerable = 1e9;
        const seen = new Set<string>();
        for (let i = 0; i < 60 * TICKS_PER_SECOND; i++) {
            sim.player.hp = sim.player.maxHp;
            sim.step(Math.cos(i / 90) * 0.5, Math.sin(i / 90) * 0.5);
            const name = boss.bossState?.windup?.attack.name;
            if (name) {
                seen.add(name);
            }
        }
        expect([...seen].sort()).toEqual([
            "Earth",
            "Keeper's Step",
            "Rending Charge",
            "Rending Charge (diagonal)",
            "Water",
        ]);
    });

    test("nothing cuts the floor into more pieces: the Heart's always reached", () => {
        const sim = createSim(2);
        startFight(sim);
        const boss = sim.enemies.find((e) => e.def.id === OCELLUS_ID)!;
        boss.attackCooldown = 0;
        boss.hp = boss.maxHp * (until(0) + 0.05);
        const floor = sim.floor!;
        const pieces = () => floor["pieces"]([]).pieces;
        const start = pieces();
        for (let i = 0; i < 90 * TICKS_PER_SECOND; i++) {
            sim.player.hp = sim.player.maxHp;
            sim.player.invulnerable = 100;
            sim.step(Math.cos(i / 70) * 0.7, Math.sin(i / 110) * 0.7);
            if (i % 50 === 0) {
                expect(pieces()).toBeLessThanOrEqual(start);
            }
        }
    });
});

describe("the Anchor", () => {
    test("thrown down where you stand, boss near or not, every 10 s, standing for 6", () => {
        const sim = createSim();
        startFight(sim);
        place(sim, A.x, A.y - 10);
        expect(sim.useAbility()).toBe(true);
        expect(sim.anchors).toHaveLength(1);
        expect(sim.anchors[0]).toMatchObject({ x: A.x, y: A.y - 10 });
        run(sim, 5.9);
        expect(sim.anchors).toHaveLength(1);
        run(sim, 0.2);
        expect(sim.anchors).toHaveLength(0);
        // Not again till its 10 s are up (a press a moment early is held, as Smite's is)
        run(sim, 3.5);
        expect(sim.useAbility()).toBe(false);
        run(sim, 0.5);
        expect(sim.useAbility()).toBe(true);
    });

    test("it holds the floor within 2: earth landing there cracks the tile, and it stays", () => {
        const sim = createSim();
        const boss = startFight(sim);
        // The ring of our tiles round the centre, in from the south straight
        const spot = fromA(3, -Math.PI / 2);
        place(sim, spot.x, spot.y);
        use(sim, boss, "Earth");
        run(sim, 0.95);
        const i = tileOf(sim, spot.x, spot.y);
        const floor = sim.floor!;
        expect(floor.dropWarnAt[i]).not.toBe(-1);
        // Thrown down a tile off, as it shakes: kept, cracked
        place(sim, spot.x + 1, spot.y);
        sim.useAbility();
        expect(floor.dropWarnAt[i]).toBe(-1);
        expect(floor.cracked[i]).toBe(1);
        quiet(sim, boss);
        use(sim, boss, "Earth");
        run(sim, 4);
        expect(floor.isGone(tileOf(sim, spot.x + 1, spot.y), sim.tick)).toBe(false);
        expect(floor.isGone(i, sim.tick)).toBe(false);
    });

    test("it binds him within 4 as it lands: stunned 2.5 s, his guard down; further, nothing", () => {
        for (const [distance, bound] of [
            [3.8, true],
            [4.6, false],
        ] as const) {
            const sim = createSim();
            const boss = startFight(sim);
            place(sim, boss.x, boss.y - distance);
            sim.useAbility();
            expect([distance, sim.isStunned(boss), sim.isExposed(boss)]).toEqual([
                distance,
                bound,
                bound,
            ]);
            if (bound) {
                expect(sim.anchors[0].bound?.uid).toBe(boss.uid);
                run(sim, 2.6);
                expect(sim.isStunned(boss)).toBe(false);
            }
        }
    });

    test("spent, he's bound from 5; and not stunned again for 8 s, only his guard dropped", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const way = -Math.PI / 2 + 0.4;
        place(sim, boss.x + Math.cos(way) * 4.8, boss.y + Math.sin(way) * 4.8);
        use(sim, boss, "Rending Charge");
        run(sim, 1.35);
        expect(sim.isExposed(boss)).toBe(true);
        sim.useAbility();
        expect(sim.isStunned(boss)).toBe(true);
        run(sim, 10.1);
        place(sim, A.x, A.y - 3.5);
        sim.useAbility();
        // 8 s after the stun ended is 10.5 s after it: still in its grace
        expect(sim.isStunned(boss)).toBe(false);
        expect(sim.isExposed(boss)).toBe(true);
    });
});

// ---- Portals and phase 2 ----

// Brought down to a phase's threshold and through it (its pause over), quiet after
function toPhase(sim: Sim, boss: Enemy, phase: number): void {
    const until = ocellus().boss!.phases!.phases[phase - 2].until!;
    boss.hp = Math.round(boss.maxHp * until) + 1;
    sim.damageEnemy(boss, 50, 0, boss.x, boss.y, 0);
    // Through the chase before phase 3 at once (its own tests run it)
    if (sim.chase) {
        expect(sim.devEndChase()).toBe(true);
    }
    // and through the arrival in the Vault and the Pull (their own tests run them)
    if (sim.arrival) {
        expect(sim.devNextPhase()).toBe(true);
    }
    expect(boss.bossState!.phase!.index).toBe(phase - 1);
    const pause = boss.bossState!.phase!.pauseEnd!;
    run(sim, (pause - sim.tick) / TICKS_PER_SECOND + 0.05);
    quiet(sim, boss);
    sim.projectiles.length = 0;
}

// The gates are the Vault's (its islands'), open from phase 3: their own tests take the fight there
// in phase 2 and open them, so the Blade's and the Hand's tests need nothing of phase 3's
function toVault(sim: Sim, boss: Enemy): void {
    toPhase(sim, boss, 2);
    expect(sim.moveToPlace("vault")).toBe(true);
    sim["setGates"](true);
    quiet(sim, boss);
}

// Into phase 3 in the Vault, and an island whose artefact's still there and floor's still up (the
// Sundering takes two at once), its gate
function toIslands(sim: Sim, boss: Enemy): (typeof ARCHIVE_PORTALS)[number] {
    toPhase(sim, boss, 2);
    toPhase(sim, boss, 3);
    run(sim, 4);
    quiet(sim, boss);
    sim.enemies.filter((e) => e !== boss).forEach((e) => (e.dead = true));
    const gate = ARCHIVE_PORTALS.find((p) => {
        const artefact = sim.artefacts.find((a) => a.def.group === p.island);
        return (
            artefact?.state === "standing" &&
            noneGone(sim, sim.floor!.layout.groups.get(p.island!)!)
        );
    })!;
    expect(gate).toBeDefined();
    return gate;
}

function blade(sim: Sim): Enemy | undefined {
    return sim.enemies.find((e) => e.def.id === OCELLUS_BLADE_ID && !e.dead);
}

// Pressing into a mouth from just in front of it, for a tick
function walkInto(sim: Sim, mouth: { x: number; y: number; nx: number; ny: number }): void {
    place(sim, mouth.x + mouth.nx * 0.55, mouth.y + mouth.ny * 0.55);
    run(sim, 0.04, -mouth.nx, -mouth.ny);
}

describe("the gates", () => {
    const gate = ARCHIVE_PORTALS[0];

    test("are shut in phase 1: walking at one, you stay on the rim", () => {
        const sim = createSim();
        startFight(sim);
        walkInto(sim, gate.a);
        run(sim, 0.3, -gate.a.nx, -gate.a.ny);
        expect(Math.hypot(sim.player.x - gate.a.x, sim.player.y - gate.a.y)).toBeLessThan(1);
        expect(sim.portalsTaken).toBe(0);
    });

    test("open, the rim's takes you to its island, untouchable a moment, and back", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toVault(sim, boss);
        expect(sim.portals.filter((p) => p.kind === "gate")).toHaveLength(4);
        walkInto(sim, gate.a);
        expect(sim.portalsTaken).toBe(1);
        // Out on the island's mouth tile, in front of its gate
        const island = sim.floor!.layout.groups.get(gate.island!)!;
        expect(island).toContain(tileOf(sim, sim.player.x, sim.player.y));
        expect(Math.hypot(sim.player.x - gate.b.x, sim.player.y - gate.b.y)).toBeLessThan(0.95);
        // Untouchable for 0.4 s: a boss's hit doesn't land
        const hp = sim.player.hp;
        sim["bossHit"](boss.def.id, boss, attackNamed("Earth"), 5);
        expect(sim.player.hp).toBe(hp);
        run(sim, 0.45);
        sim["bossHit"](boss.def.id, boss, attackNamed("Earth"), 5);
        expect(sim.player.hp).toBeLessThan(hp);
        // Not taken back the moment you turn round, but after 1.5 s
        walkInto(sim, gate.b);
        expect(sim.portalsTaken).toBe(1);
        run(sim, 1.1);
        walkInto(sim, gate.b);
        expect(sim.portalsTaken).toBe(2);
        expect(Math.hypot(sim.player.x - gate.a.x, sim.player.y - gate.a.y)).toBeLessThan(0.95);
    });

    test("walking past one along the rim doesn't take you", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toVault(sim, boss);
        // Along its face, through its mouth tile's middle
        const sideX = -gate.a.ny;
        const sideY = gate.a.nx;
        place(
            sim,
            gate.a.x + gate.a.nx * 0.75 - sideX * 2,
            gate.a.y + gate.a.ny * 0.75 - sideY * 2,
        );
        run(sim, 1, sideX, sideY);
        expect(sim.portalsTaken).toBe(0);
    });

    test("is shut while its island's floor is gone", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toVault(sim, boss);
        sim.floorAct({ kind: "drop", group: gate.island! });
        run(sim, 3.5);
        walkInto(sim, gate.a);
        expect(sim.portalsTaken).toBe(0);
    });

    test("a bolt of yours crossing one comes out of its twin once, the same way on", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toVault(sim, boss);
        const speed = 0.36;
        const bolt = {
            x: gate.a.x + gate.a.nx * 0.1,
            y: gate.a.y + gate.a.ny * 0.1,
            prevX: gate.a.x + gate.a.nx * 0.3,
            prevY: gate.a.y + gate.a.ny * 0.3,
            vx: -gate.a.nx * speed,
            vy: -gate.a.ny * speed,
            life: 5,
            yaw: 0,
        } as Projectile;
        bolt.x = gate.a.x - gate.a.nx * 0.1;
        bolt.y = gate.a.y - gate.a.ny * 0.1;
        sim["boltThroughPortal"](bolt);
        expect(bolt.through).toBeDefined();
        expect(mouthFront(gate.b, bolt.x, bolt.y)).toBeCloseTo(0.1, 5);
        expect(bolt.vx * gate.b.nx + bolt.vy * gate.b.ny).toBeCloseTo(speed, 5);
        expect(bolt.life).toBeGreaterThan(5);
        // And not back through again: stepProjectiles asks only of a bolt that hasn't been
        expect(sim.projectiles.every((p) => p.through === undefined)).toBe(true);
    });

    test("a bolt or a boss's bullet crossing one comes out of its twin, the same way on", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toVault(sim, boss);
        // A bullet of his, out from the platform into the rim's gate
        const source = sim["bulletSourceFor"](boss, attackNamed("Rift Volley"));
        const start = { x: gate.a.x + gate.a.nx * 1, y: gate.a.y + gate.a.ny * 1 };
        const speed = 0.2;
        sim.bullets.add(
            start.x,
            start.y,
            -gate.a.nx * speed,
            -gate.a.ny * speed,
            0,
            0.3,
            1,
            100,
            source,
            sim.tick,
        );
        sim["boltsOnBosses"] = () => {};
        for (let i = 0; i < 8; i++) {
            sim.bullets.step([]);
            sim["bulletsThroughPortals"]();
        }
        const slot = sim.bullets.order[0];
        expect(sim.bullets.through[slot]).toBe(1);
        // In front of the island's gate, going on into the island
        expect(
            (sim.bullets.x[slot] - gate.b.x) * gate.b.nx +
                (sim.bullets.y[slot] - gate.b.y) * gate.b.ny,
        ).toBeGreaterThan(0);
        expect(sim.bullets.vx[slot] * gate.b.nx + sim.bullets.vy[slot] * gate.b.ny).toBeCloseTo(
            speed,
            5,
        );
    });
});

describe("Ocellus, phase 2", () => {
    test("he reaches for the Blade: his reaching form, the Blade stood at the centre, him off the Guardian", () => {
        const sim = createSim();
        const boss = startFight(sim);
        expect(boss.variant).toBe(0);
        boss.hp = Math.round(boss.maxHp * until(0)) + 1;
        sim.damageEnemy(boss, 50, 0, boss.x, boss.y, 0);
        expect(boss.variant).toBe(1);
        expect(boss.attackSeq).toBe(ocellus().boss!.phases!.phases[1].threshold!.seq);
        const stood = blade(sim)!;
        expect([stood.x, stood.y]).toEqual([A.x, A.y]);
        // Off the pinned Guardian it's in: its centre's its own
        expect(Math.hypot(boss.x - A.x, boss.y - A.y)).toBeCloseTo(
            ocellus().boss!.phases!.phases[1].standsBeside!,
            5,
        );
        expect(ocellus().boss!.phases!.phases[1].standsBeside!).toBeGreaterThanOrEqual(
            ocellus().boss!.hazardActor!.keepsOff!,
        );
        // Its hand's there from the threshold's end, not before
        expect(sim.hands).toHaveLength(1);
        expect(sim.hands[0].startTick).toBe(boss.bossState!.phase!.pauseEnd);
    });

    test("his kit by phase: phase 2's own, none of phase 1's charges; none of it in phase 1", () => {
        const sim = createSim(7);
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        boss.attackCooldown = 0;
        sim.player.invulnerable = 1e9;
        const seen = new Set<string>();
        for (let i = 0; i < 70 * TICKS_PER_SECOND; i++) {
            sim.player.hp = sim.player.maxHp;
            boss.hp = Math.max(boss.hp, boss.maxHp * (until(1) + 0.1));
            sim.step(Math.cos(i / 90) * 0.5, Math.sin(i / 90) * 0.5);
            const name = boss.bossState?.windup?.attack.name;
            if (name) {
                seen.add(name);
            }
        }
        expect([...seen].sort()).toEqual(["Discharge", "Earth", "Keeper's Step", "Rift Volley"]);
        for (const name of ["Rift Volley", "Discharge"]) {
            expect(attackNamed(name).phases).toEqual([2]);
        }
    });

    test("the Hand turns 31 degrees a second from the Heart's edge to the rim, 7 once a second", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        const hand = sim.hands[0];
        const a0 = sim.handAngle(hand);
        run(sim, 1);
        expect(sim.handAngle(hand) - a0).toBeCloseTo(TURN, 3);
        // Stood on its line, out of its notch, ahead of it: hit as it comes, once a second
        const angle = sim.handAngle(hand) + 0.3;
        const notch = sim.handNotch(hand, sim.tick + 6);
        const r = notch > 7.5 ? 3.5 : 11.5;
        const at = fromA(r, angle);
        place(sim, at.x, at.y);
        const hp = sim.player.hp;
        run(sim, 0.2);
        expect(hp - sim.player.hp).toBe(attackNamed("The Hand").damage);
        const after = sim.player.hp;
        run(sim, 0.5);
        expect(sim.player.hp).toBe(after);
    });

    test("its notch passes over you; inside the Heart's edge it never reaches", () => {
        for (const where of ["notch", "heart"] as const) {
            const sim = createSim();
            const boss = startFight(sim);
            toPhase(sim, boss, 2);
            const hand = sim.hands[0];
            // A spot a quarter turn ahead of it
            const angle = sim.handAngle(hand) + Math.PI / 2;
            const ticks = Math.round((Math.PI / 2 / TURN) * TICKS_PER_SECOND);
            const notch = sim.handNotch(hand, sim.tick + ticks);
            const at = fromA(where === "notch" ? notch : 1.1 + 0.36, angle);
            place(sim, at.x, at.y);
            expect([where, hitBy(sim, 2.6)]).toEqual([where, false]);
        }
    });

    test("near the Heart its middle moves slower than you: you can keep ahead of it", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        const hand = sim.hands[0];
        const radius = 3.3;
        let angle = sim.handAngle(hand) + 0.4;
        let hit = false;
        for (let i = 0; i < 6 * TICKS_PER_SECOND; i++) {
            // Round the Heart ahead of it, at the Archivist's pace
            const at = fromA(radius, angle);
            const before = sim.player.hp;
            place(sim, at.x, at.y);
            sim.step(0, 0);
            hit ||= sim.player.hp < before;
            angle += 3.9 / radius / TICKS_PER_SECOND;
        }
        expect(hit).toBe(false);
        // Its middle there is slower than the Archivist
        expect(radius * TURN).toBeLessThan(4);
    });

    test("a second hand opposite from 68% into phase 2", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        expect(sim.hands).toHaveLength(1);
        // 68% of the way into phase 2 (and not a hitpoint over it, rounded)
        boss.hp = Math.floor(boss.maxHp * (until(0) - 0.68 * (until(0) - until(1))));
        run(sim, 0.1);
        expect(sim.hands).toHaveLength(2);
        const [one, two] = sim.hands;
        const apart = Math.abs(sim.handAngle(two) - sim.handAngle(one)) % (Math.PI * 2);
        expect(apart).toBeCloseTo(Math.PI, 3);
    });

    test("Rift Volley: a rift behind him, its twin behind you; five bolts out of it at you", () => {
        const volley = attackNamed("Rift Volley");
        // Its warning in phase 2 (a pattern's windup goes by its phase's tempo), a reaction and a
        // sidestep clear
        const tempo = ocellus().boss!.phases!.phases[1].tempo!;
        const warning = volley.windup * tempo;
        expect(warning).toBeCloseTo(1.2, 5);
        expect(warning - (volley.pattern!.radius + 0.35) / 4).toBeGreaterThanOrEqual(REACT);
        for (const [react, hit] of [
            [Infinity, true],
            [REACT, false],
        ] as const) {
            const sim = createSim();
            const boss = startFight(sim);
            toPhase(sim, boss, 2);
            hidehands(sim);
            // South-east of the Blade, him south of it: the twin's off north-east, the Blade out
            // of the bolts' way
            const spot = fromA(5, -Math.PI / 3);
            place(sim, spot.x, spot.y);
            use(sim, boss, "Rift Volley");
            const rift = sim.portals.find((p) => p.kind === "rift")!;
            // By him, behind him, turned to him; the twin behind you, turned to you
            const toYou = Math.atan2(sim.player.y - boss.y, sim.player.x - boss.x);
            expect(Math.atan2(rift.a.ny, rift.a.nx)).toBeCloseTo(toYou, 3);
            expect(Math.hypot(rift.a.x - boss.x, rift.a.y - boss.y)).toBeCloseTo(2.4, 3);
            const behind = Math.hypot(rift.b.x - sim.player.x, rift.b.y - sim.player.y);
            expect(behind).toBeGreaterThan(3.9);
            expect(behind).toBeLessThanOrEqual(8);
            const stood = react === Infinity ? 3 : react;
            let got = hitBy(sim, stood);
            // Across their way, and keeping on
            const way = Math.atan2(sim.player.y - rift.b.y, sim.player.x - rift.b.x) + Math.PI / 2;
            got = hitBy(sim, Math.max(0, 3 - stood), Math.cos(way), Math.sin(way)) || got;
            expect([react, got]).toEqual([react, hit]);
        }
    });

    test("its bolts stop on the Blade between you and the twin, charging it three times a bolt", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        hidehands(sim);
        // He's on the rim to the north; you with the Blade at your back, 3 tiles off, 125 degrees
        // round from him: the twin opens past it, on its side
        boss.x = boss.prevX = A.x;
        boss.y = boss.prevY = A.y + 10.5;
        const back = Math.PI / 2 + (125 * Math.PI) / 180;
        place(sim, A.x - Math.cos(back) * 3, A.y - Math.sin(back) * 3);
        sim.player.invulnerable = 1e9;
        use(sim, boss, "Rift Volley");
        run(sim, 0.1);
        const rift = sim.portals.find((p) => p.kind === "rift")!;
        const twin = Math.hypot(rift.b.x - A.x, rift.b.y - A.y);
        expect(twin).toBeLessThan(3.5);
        expect(Math.hypot(rift.b.x - sim.player.x, rift.b.y - sim.player.y)).toBeGreaterThan(4.9);
        const stood = blade(sim)!;
        stood.charge = 0;
        run(sim, 2.6);
        expect(stood.charge).toBe(5 * stood.def.charge!.bullet);
    });

    test("your bolts into the twin come out by him, behind his guard: half as much again", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        hidehands(sim);
        boss.x = boss.prevX = A.x + 10;
        boss.y = boss.prevY = A.y;
        place(sim, A.x + 3, A.y + 4);
        sim.player.invulnerable = 1e9;
        use(sim, boss, "Rift Volley");
        run(sim, 2.6);
        const rift = sim.portals.find((p) => p.kind === "rift")!;
        // Stepped in front of the twin, shooting: every bolt goes in, and out by him
        place(sim, rift.b.x + rift.b.nx * 2, rift.b.y + rift.b.ny * 2);
        sim.weapons.push(...createSim().weapons);
        const hits: number[] = [];
        for (let i = 0; i < 2.4 * TICKS_PER_SECOND; i++) {
            sim.step(0, 0);
            for (const event of sim.takeEvents()) {
                if (event.type === "damage" && event.enemyUid === boss.uid && event.amount > 0) {
                    hits.push(event.amount);
                }
            }
        }
        expect(sim.boltsThroughRifts).toBeGreaterThanOrEqual(2);
        expect(hits.length).toBeGreaterThanOrEqual(2);
        // Half as much again as a bolt straight at him (23, give or take its 15%)
        const bolt =
            getWeapon(ASCENSION_CROSSBOWS_ID).levels[4].damage *
            getMap(OCELLUS_ID).fight!.weaponDamage!;
        // (the bolts out of the rift: one fired before it's stood in front of can go straight)
        const through = [...hits].sort((a, b) => b - a).slice(0, sim.boltsThroughRifts);
        for (const hit of through) {
            expect(hit).toBeGreaterThanOrEqual(Math.floor(bolt * 1.5 * 0.85));
        }
    });

    test("the Blade: charged by your bolts, never aimed at while he's in reach", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        hidehands(sim);
        const stood = blade(sim)!;
        // South of it, him north of it: your bolts go through it to him
        boss.x = boss.prevX = A.x;
        boss.y = boss.prevY = A.y + 3;
        place(sim, A.x, A.y - 5);
        sim.player.invulnerable = 1e9;
        sim.weapons.push(...createSim().weapons);
        const hp = boss.hp;
        run(sim, 3);
        expect(stood.charge).toBeGreaterThan(0);
        expect(boss.hp).toBeLessThan(hp);
        expect(sim.projectiles.every((p) => p.targetUid !== stood.uid)).toBe(true);
        expect(stood.hp).toBe(stood.maxHp);
    });

    test("full, it lashes out at him where he stands: stunned 4 s, his guard down, 6% of his hitpoints", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        hidehands(sim);
        const stood = blade(sim)!;
        boss.x = boss.prevX = A.x + 10;
        boss.y = boss.prevY = A.y;
        // Not doubled by the guard it drops
        const hp = boss.hp;
        stood.charge = stood.def.charge!.full - 1;
        sim["chargeUp"](stood, 10);
        run(sim, 0.05);
        expect(sim.refusals).toBe(1);
        expect(stood.charge).toBe(0);
        const share = boss.maxHp * stood.def.charge!.share;
        expect(hp - boss.hp).toBeGreaterThan(share * 0.84);
        expect(hp - boss.hp).toBeLessThan(share * 1.16);
        expect(sim.isStunned(boss)).toBe(true);
        expect(sim.isExposed(boss)).toBe(true);
        // Its discharge laid from it out to him, east, and the root fire on him
        const lash = stood.def.charge!.lash!;
        const laid = sim.effects.filter((e) => e.spotAnim === lash.spotAnim && e.enemyUid === 0);
        expect(laid.length).toBeGreaterThanOrEqual(6);
        for (const e of laid) {
            expect(Math.abs(e.y - A.y)).toBeLessThan(0.01);
            expect(e.x).toBeGreaterThan(A.x);
            expect(e.x).toBeLessThan(A.x + 10);
        }
        expect(
            sim.effects.some((e) => e.spotAnim === lash.hitSpotAnim && e.enemyUid === boss.uid),
        ).toBe(true);
        // bigger than it's made (it's small from the game's camera), and its line along the floor
        // from it to him, for the view
        expect(laid.every((e) => e.fitRadius === lash.fit)).toBe(true);
        expect(sim.lashes).toMatchObject([{ x: stood.x, y: stood.y, toX: A.x + 10, toY: A.y }]);
        // Not brought to it, nor thrown: where he stood
        run(sim, 1);
        expect(boss.flung).toBeUndefined();
        expect([boss.x, boss.y]).toEqual([A.x + 10, A.y]);
        run(sim, 3.1);
        expect(sim.isStunned(boss)).toBe(false);
    });

    test("Discharge: a ring out from the Blade; its gaps, one where the hand is, pass you by", () => {
        const discharge = attackNamed("Discharge");
        for (const where of ["gap", "ring", "island"] as const) {
            const sim = createSim();
            const boss = startFight(sim);
            toPhase(sim, boss, 2);
            hidehands(sim, false);
            use(sim, boss, "Discharge");
            const gaps = boss.bossState!.windup!.gaps!;
            expect(gaps).toHaveLength(4);
            // One where the hand will be as it goes
            const land = boss.bossState!.windup!.landTick;
            expect(gaps[0]).toBeCloseTo(sim.handAngle(sim.hands[0], land), 5);
            const angle = where === "gap" ? gaps[1] : gaps[1] + Math.PI / 4;
            const at =
                where === "island"
                    ? { x: ARCHIVE_PORTALS[0].b.x + 2, y: ARCHIVE_PORTALS[0].b.y + 2 }
                    : fromA(8, angle);
            place(sim, at.x, at.y);
            sim.hands = [];
            expect([where, hitBy(sim, 3.5)]).toEqual([where, where === "ring"]);
        }
        expect(discharge.windup).toBe(1);
    });

    test("Discharge's warning: from anywhere on the platform, a gap's reached in time", () => {
        const def = attackNamed("Discharge");
        const ring = def.discharge!;
        const gaps = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2 + 0.3);
        const half = (ring.gapWidth * Math.PI) / 360;
        let worst = Infinity;
        for (let r = 2; r <= 13.4; r += 0.2) {
            for (let a = 0; a < Math.PI * 2; a += 0.05) {
                // Till the ring's there (its inner edge, less your radius), after a reaction
                const arrives = def.windup + (r - 0.35 - ring.width / 2 - ring.from) / ring.speed;
                const off = Math.min(
                    ...gaps.map((g) =>
                        Math.abs(
                            ((((a - g) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI,
                        ),
                    ),
                );
                // Into the gap far enough to be wholly in it, along the arc
                const need = Math.max(0, off - half + Math.asin(0.35 / r)) * r;
                worst = Math.min(worst, arrives - REACT - need / 4);
            }
        }
        expect(worst).toBeGreaterThanOrEqual(0);
    });

    test("in phase 3, an island you stay on 6 s starts to go, and goes 3 s later; leave in time and it stays", () => {
        for (const stay of [7, 4]) {
            const sim = createSim();
            const boss = startFight(sim);
            const gate = toIslands(sim, boss);
            walkInto(sim, gate.a);
            const island = sim.floor!.layout.groups.get(gate.island!)!;
            run(sim, stay);
            if (stay < 6) {
                place(sim, gate.a.x + gate.a.nx * 1.5, gate.a.y + gate.a.ny * 1.5);
            }
            run(sim, 3.5);
            const floor = sim.floor!;
            const gone = island.every(
                (i) => floor.layout.type[i] === TYPE_PILLAR || floor.isGone(i, sim.tick),
            );
            expect([stay, gone]).toEqual([stay, stay >= 6]);
        }
    });

    test("an island he's begun on, kept in part by an anchor, starts again", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const gate = toIslands(sim, boss);
        const devoured = sim.islandsDevoured;
        walkInto(sim, gate.a);
        run(sim, 6.1);
        expect(sim.islandsDevoured).toBe(devoured + 1);
        // The anchor down where they stand as it shakes: some of it stays, and so do they
        sim.useAbility();
        run(sim, 4.5);
        expect(sim.heroes[0].island?.group).toBe(gate.island);
        run(sim, 6.5);
        expect(sim.islandsDevoured).toBe(devoured + 2);
    });

    test("the Blade goes as phase 3 begins, with its hands; the fight's moved to the Vault, its gates open", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        expect(blade(sim)).toBeDefined();
        expect(sim.place?.id).toBe("archive");
        expect(sim.portals.filter((p) => p.kind === "gate")).toHaveLength(0);
        toPhase(sim, boss, 3);
        expect(blade(sim)).toBeUndefined();
        expect(sim.hands).toHaveLength(0);
        expect(sim.portals.filter((p) => p.kind === "gate")).toHaveLength(4);
        // The Vault's: the player on its south-west quadrant, him at its Heart, its square the fight's
        expect(sim.place?.id).toBe("vault");
        const arrive = ARCHIVE_HEART.vaultArrive;
        expect(
            Math.hypot(
                sim.player.x - (O.x + arrive.x + 0.5),
                sim.player.y - (O.y + arrive.y + 0.5),
            ),
        ).toBeLessThan(0.01);
        expect(Math.hypot(boss.x - M.x, boss.y - M.y)).toBeLessThan(3);
        expect(sim.arenaMiddle).toEqual(M);
        // In the Blade in his root arm from partway through the threshold
        expect(boss.variant).toBe(2);
    });
});

// ---- The islands' artefacts ----

// Through a gate to an artefact's island and onto it, in phase 2
function takeArtefact(sim: Sim, id: string): void {
    const artefact = sim.artefacts.find((a) => a.def.id === id)!;
    place(sim, artefact.def.x, artefact.def.y);
    run(sim, 0.04);
    expect(artefact.state).toBe("taken");
}

// ---- The chase (the design's 16.3): through the Rift between phases 2 and 3 ----

const RIFT = ARCHIVE_HEART.rift;
// An arena tile's middle, in world tiles
const riftAt = (t: { x: number; y: number }) => ({ x: O.x + t.x + 0.5, y: O.y + t.y + 0.5 });
type Chase = NonNullable<Sim["chase"]>;

// Phase 2 brought to its end: the chase begun
function startChase(sim: Sim, boss: Enemy): Chase {
    toPhase(sim, boss, 2);
    boss.hp = Math.round(boss.maxHp * ocellus().boss!.phases!.phases[1].until!) + 1;
    sim.damageEnemy(boss, 50, 0, boss.x, boss.y, 0);
    return sim.chase!;
}

// Through his portal into the Rift
function toRift(sim: Sim, boss: Enemy): Chase {
    const chase = startChase(sim, boss);
    run(sim, (chase.runTick - sim.tick) / TICKS_PER_SECOND + 0.02);
    expect(chase.stage).toBe("run");
    return chase;
}

// No debris and no volleys (a test of the wave)
function calm(chase: Chase): void {
    chase.debrisNext = Infinity;
    chase.volleyNext = Infinity;
}

// The wave held back (a test of what falls on the way, or of him)
function still(chase: Chase): void {
    chase.waveTick = 1e9;
}

// The way's tiles (floor indices) by the run's carve, and the world tiles kept, for a seed
const keptTiles = (sim: Sim) =>
    (sim.floor!.layout.groups.get("rift") ?? []).filter((i) => sim.floor!.layout.mask[i]);

describe("the chase", () => {
    test("is laid afresh each run from its seed: uneven islands, forking twice, a long way and a short", () => {
        const lays = Array.from({ length: 60 }, (_, seed) => {
            const rng = new Rng(seed + 1);
            return layRift(() => rng.next());
        });
        for (const lay of lays) {
            // The short ways' walk from the start's back to the portal, and the long ways' more:
            // about 25 to 32 s at the Archivist's 4 a second, with its turns
            expect(lay.shortest).toBeGreaterThanOrEqual(92);
            expect(lay.shortest).toBeLessThanOrEqual(110);
            expect(lay.longest - lay.shortest).toBeGreaterThanOrEqual(8);
            expect(lay.tiles.some((t) => t.way === "short")).toBe(true);
            expect(lay.tiles.some((t) => t.way === "long")).toBe(true);
            expect(lay.perches).toHaveLength(5);
            // The start and the end where they always are
            expect(lay.tiles.some((t) => t.x === RIFT.start.x && t.y === RIFT.start.y)).toBe(true);
            expect(lay.tiles.some((t) => t.x === RIFT.end.x && t.y === RIFT.end.y)).toBe(true);
        }
        // Never the same twice: no two of them alike, and their islands of all sizes
        const shapes = new Set(
            lays.map((l) =>
                l.tiles
                    .map((t) => `${t.x},${t.y}`)
                    .sort()
                    .join(" "),
            ),
        );
        expect(shapes.size).toBe(lays.length);
        const sizes = new Set(
            lays.flatMap((l) => {
                const count = new Map<number, number>();
                for (const t of l.tiles.filter((t) => !t.neck && !t.junction)) {
                    count.set(t.island, (count.get(t.island) ?? 0) + 1);
                }
                return [...count.values()];
            }),
        );
        expect(Math.min(...sizes)).toBeLessThan(12);
        expect(Math.max(...sizes)).toBeGreaterThan(20);
        // Each run's floor keeps its own: the same seed, the same tiles; another, others; the rest
        // of the box isn't floor, nor walked on
        const a = createSim(4);
        const b = createSim(4);
        const c = createSim(5);
        expect(keptTiles(a)).toEqual(keptTiles(b));
        expect(keptTiles(a)).not.toEqual(keptTiles(c));
        const floor = a.floor!;
        const box = RIFT.box;
        let out = 0;
        for (let y = box.y0; y <= box.y1; y++) {
            for (let x = box.x0; x <= box.x1; x++) {
                const i = floor.index(O.x + x, O.y + y);
                if (!floor.layout.mask[i]) {
                    out++;
                    expect(a.grid.isSolid(O.x + x, O.y + y)).toBe(true);
                }
            }
        }
        expect(out + keptTiles(a).length).toBe((box.x1 - box.x0 + 1) * (box.y1 - box.y0 + 1));
    }, 30000);

    test("at phase 2's end he steps through his portal, and you're taken after him into the Rift", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const chase = startChase(sim, boss);
        const at = Math.round(boss.maxHp * ocellus().boss!.phases!.phases[1].until!);
        expect([chase.stage, boss.hp, boss.bossState!.phase!.index]).toEqual(["exit", at, 1]);
        expect(chase.def.status).toBe("Pursue");
        // The Blade's left in the Guardian; nothing hurts him, his bar holds
        expect(sim.enemies.some((e) => e.def.id === OCELLUS_BLADE_ID && !e.dead)).toBe(false);
        sim.damageEnemy(boss, 900, 0, boss.x, boss.y, 0);
        expect(boss.hp).toBe(at);
        expect(sim.place!.id).toBe("archive");
        run(sim, 1.8);
        // Gone into it
        expect(boss.dropIn!.startTick).toBeGreaterThan(sim.tick + 1000);
        run(sim, 0.9);
        expect(chase.stage).toBe("run");
        expect(sim.place!.id).toBe("rift");
        const start = riftAt(RIFT.start);
        expect(Math.hypot(sim.player.x - start.x, sim.player.y - start.y)).toBeLessThan(0.6);
        // Seen ahead, at the first fork (this run's)
        const perch = chase.perches[0];
        expect([boss.x, boss.y]).toEqual([perch.x, perch.y]);
        expect(chase.perches).toEqual(sim.floor!.carved!.points);
        expect(boss.dropIn).toBeUndefined();
        expect([boss.hp, boss.bossState!.phase!.index]).toEqual([at, 1]);
    });

    test("the wave's front: from a second in, 3.1 tiles a second and quicker to 3.7, under your 4", () => {
        for (const hard of [false, true]) {
            const sim = createSim(1, hard);
            const boss = startFight(sim);
            const chase = toRift(sim, boss);
            const wave = chase.def.wave;
            const at = (s: number) => sim.chaseFront(chase, chase.waveTick + s * TICKS_PER_SECOND);
            expect(chase.waveTick - chase.runTick).toBe(wave.delay * TICKS_PER_SECOND);
            expect(at(0)).toBe(0);
            const [speed, top] = hard ? [wave.hard.speed, wave.hard.top] : [wave.speed, wave.top];
            expect(at(1) - at(0)).toBeCloseTo(speed + wave.accel / 2, 5);
            expect(at(40) - at(39)).toBeCloseTo(top, 5);
            expect(top).toBeLessThan(4);
            // and its inverse
            for (const d of [0.5, 10, 60, 120]) {
                const tick = sim.chaseFrontTick(chase, d);
                expect(sim.chaseFront(chase, tick)).toBeGreaterThanOrEqual(d - 1e-6);
                expect(sim.chaseFront(chase, tick - 1)).toBeLessThan(d);
            }
        }
    });

    for (const hard of [false, true]) {
        test(`the wave: tile by tile from the start's back, each shaking 0.6 s; standing still, it takes you${hard ? " (hard)" : ""}`, () => {
            const sim = createSim(1, hard);
            const boss = startFight(sim);
            const chase = toRift(sim, boss);
            calm(chase);
            const floor = sim.floor!;
            const shake = Math.round(chase.def.wave.shake * TICKS_PER_SECOND);
            const here = floor.index(Math.floor(sim.player.x), Math.floor(sim.player.y));
            const falls = sim.chaseFrontTick(chase, chase.from[here]);
            // Nothing before a shake before the front sets off
            run(sim, chase.def.wave.delay - chase.def.wave.shake - 0.1);
            expect(chase.waved).toBe(0);
            let went = 0;
            for (let t = 0; sim.tick < falls - 1; t++) {
                sim.step(0, 0);
                // Each tile it's reached shaking from when its front was its shake away
                for (const i of chase.order.slice(0, chase.waved)) {
                    if (floor.dropAt[i] === sim.tick) {
                        went++;
                        expect(floor.dropAt[i] - floor.dropWarnAt[i]).toBeLessThanOrEqual(
                            shake + 1,
                        );
                        expect(floor.dropAt[i]).toBe(sim.chaseFrontTick(chase, chase.from[i]));
                        expect(floor.lost[i]).toBe(1);
                    }
                }
            }
            expect(went).toBeGreaterThan(0);
            // The nearest the start first, and what's yet to go farther along
            const waved = chase.order.slice(0, chase.waved);
            expect(Math.max(...waved.map((i) => chase.from[i]))).toBeLessThanOrEqual(
                Math.min(...chase.order.slice(chase.waved).map((i) => chase.from[i])),
            );
            expect(floor.dropWarnAt[here]).toBe(falls - shake);
            expect(sim.runOver).toBe(false);
            run(sim, 0.1);
            expect(sim.runOver).toBe(true);
            expect(sim.endCause).toBe("rift");
        });
    }

    test("the Anchor holds the way round it 4 s against the wave, then it shakes its full time", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const chase = toRift(sim, boss);
        calm(chase);
        const floor = sim.floor!;
        run(sim, chase.def.wave.delay + 0.3);
        // Shaking under you as you throw it
        const here = floor.index(Math.floor(sim.player.x), Math.floor(sim.player.y));
        expect(floor.dropWarnAt[here]).not.toBe(-1);
        expect(sim.useAbility()).toBe(true);
        const thrown = sim.tick;
        const anchor = sim.anchors[sim.anchors.length - 1];
        const within = (i: number) => {
            const t = floor.tileOf(i);
            return Math.hypot(t.x + 0.5 - anchor.x, t.y + 0.5 - anchor.y) <= chase.def.holdRadius;
        };
        expect(floor.dropWarnAt[here]).toBe(-1);
        expect(floor.cracked[here]).toBe(1);
        expect(sim.chaseAnchors).toBe(1);
        const there = chase.order.filter((i) => within(i) && !floor.isGone(i, sim.tick));
        run(sim, 3.9);
        // Round it, nothing more's gone; past it, the wave's gone on
        const round = there;
        expect(round.every((i) => !floor.isGone(i, sim.tick))).toBe(true);
        expect(chase.order.filter((i) => !within(i)).some((i) => floor.isGone(i, sim.tick))).toBe(
            true,
        );
        expect(sim.runOver).toBe(false);
        run(sim, 0.2);
        const falls = thrown + (chase.def.hold + chase.def.wave.shake) * TICKS_PER_SECOND;
        expect(Math.abs(floor.dropAt[here] - falls)).toBeLessThanOrEqual(2);
        expect(sim.chaseFalls(chase, here)).toBe(floor.dropAt[here]);
    });

    // H8 (Dynny: "after few seconds you don't even see the floor collapsing anymore"): pulled up
    // behind you, the wave's front is never more than its 4 tiles along the way behind you, and
    // stopping is falling
    for (const hard of [false, true]) {
        test(`the wave can't be outrun: never more than 4 tiles behind you; stopping, you fall${hard ? " (hard)" : ""}`, () => {
            const sim = createSim(2, hard);
            const boss = startFight(sim);
            sim.weapons.length = 0;
            const chase = toRift(sim, boss);
            calm(chase);
            const floor = sim.floor!;
            const behind =
                (hard ? chase.def.wave.hard.behind : undefined) ?? chase.def.wave.behind!;
            expect(behind).toBe(4);
            // How far on you are (the way just ahead of you, round a bend: Sim.chaseLead)
            const along = () => {
                const i = floor.index(Math.floor(sim.player.x), Math.floor(sim.player.y));
                return i >= 0 && chase.way[i] > 0 ? sim.chaseLead(chase, i) : -1;
            };
            let move = { x: 0, y: 0 };
            let most = 0;
            for (let t = 0; t < 12 * TICKS_PER_SECOND; t++) {
                if (t % 5 === 0) {
                    move = chaseMove(sim) ?? { x: 0, y: 0 };
                }
                sim.player.invulnerable = 1e9;
                sim.step(move.x, move.y);
                expect(sim.runOver).toBe(false);
                if (sim.tick > chase.waveTick && along() >= 0) {
                    most = Math.max(most, along() - sim.chaseFront(chase, sim.tick));
                }
            }
            // Run 12 s at your 4 tiles a second it'd be 10 or more behind at its own pace
            expect(chase.pulled).toBeGreaterThan(3);
            expect(most).toBeLessThanOrEqual(behind + 0.1);
            expect(most).toBeGreaterThan(behind - 1);
            // Stood still a second and a half: the floor under you's gone
            run(sim, 1.5);
            expect(sim.runOver).toBe(true);
            expect(sim.endCause).toBe("rift");
        });
    }

    test("debris: its shadow 1 s, 8 where it lands, its tile gone 0.5 s after; 1 to 3, ahead", () => {
        const sim = createSim(3);
        const boss = startFight(sim);
        const chase = toRift(sim, boss);
        still(chase);
        chase.volleyNext = Infinity;
        const floor = sim.floor!;
        const seen = new Set<number>();
        let most = 0;
        // Walking on along the way, a tile a second (the bot's way, a quarter of the time)
        let move = { x: 0, y: 0 };
        for (let t = 0; t < 14 * TICKS_PER_SECOND; t++) {
            if (t % 5 === 0) {
                move = chaseMove(sim) ?? { x: 0, y: 0 };
            }
            const live = sim.hazards.filter((h) => h.attack.name === "Rift Debris");
            most = Math.max(most, live.length);
            for (const h of live) {
                if (seen.has(h.uid)) {
                    continue;
                }
                seen.add(h.uid);
                expect(h.landTick - h.startTick).toBe(TICKS_PER_SECOND);
                expect(h.damage).toBe(8);
                const i = floor.index(Math.floor(h.x), Math.floor(h.y));
                const here = floor.index(Math.floor(sim.player.x), Math.floor(sim.player.y));
                const ahead = chase.toPortal[here] - chase.toPortal[i];
                expect(ahead).toBeGreaterThanOrEqual(2.5);
                expect(ahead).toBeLessThanOrEqual(6.5);
            }
            sim.step(t % 50 < 12 ? move.x : 0, t % 50 < 12 ? move.y : 0);
        }
        expect(seen.size).toBeGreaterThanOrEqual(3);
        expect(most).toBeGreaterThanOrEqual(1);
        expect(most).toBeLessThanOrEqual(3);
        // One landing on you, a way on from the start
        const on = chase.order.find((i) => !chase.junction[i] && chase.from[i] > 25)!;
        place(sim, floor.tileOf(on).x + 0.5, floor.tileOf(on).y + 0.5);
        run(sim, 0.5);
        sim.hazards = [];
        chase.debrisFalling = [];
        chase.debrisNext = sim.tick;
        chase.def.debris.ahead = [-1, 1];
        try {
            run(sim, 0.02);
        } finally {
            chase.def.debris.ahead = [2.5, 6.5];
        }
        chase.debrisNext = Infinity;
        const mark = sim.hazards.find((h) => h.attack.name === "Rift Debris")!;
        expect(mark).toBeDefined();
        place(sim, mark.x, mark.y);
        const before = sim.player.hp;
        run(sim, (mark.landTick - sim.tick + 1) / TICKS_PER_SECOND);
        expect(before - sim.player.hp).toBe(8);
        const i = floor.index(Math.floor(mark.x), Math.floor(mark.y));
        expect(floor.dropAt[i]).toBe(mark.landTick + 25);
        expect(floor.lost[i]).toBe(1);
    });

    test("he stands ahead, throws a volley back at you, and moves on as you near him", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const chase = toRift(sim, boss);
        still(chase);
        chase.debrisNext = Infinity;
        const def = chase.def;
        // At the start, 14 tiles off: his volley after 2.5 s
        run(sim, def.volley.first - 0.04);
        expect(boss.bossState!.windup).toBeUndefined();
        run(sim, 0.1);
        expect(boss.bossState!.windup?.attack.name).toBe("Parting Volley");
        let bolts = 0;
        for (let t = 0; t < 2.6 * TICKS_PER_SECOND; t++) {
            sim.step(0, 0);
            bolts = Math.max(bolts, sim.bullets.count);
        }
        expect(bolts).toBeGreaterThanOrEqual(3);
        // Near him: out, unseen, in at the next perch
        const perch = chase.perches[0];
        const near = chase.order.find((i) => {
            const t = sim.floor!.tileOf(i);
            return Math.hypot(t.x + 0.5 - perch.x, t.y + 0.5 - perch.y) < 8.5;
        })!;
        place(sim, sim.floor!.tileOf(near).x + 0.5, sim.floor!.tileOf(near).y + 0.5);
        run(sim, 0.02);
        expect(chase.perch).toBe(1);
        expect(boss.dropIn).toBeDefined();
        const next = chase.perches[1];
        expect([boss.x, boss.y]).toEqual([next.x, next.y]);
        run(sim, 0.9);
        expect(boss.dropIn).toBeUndefined();
        // At the last, through the portal ahead of you
        const last = chase.perches[chase.perches.length - 1];
        chase.perch = chase.perches.length - 1;
        boss.x = last.x;
        boss.y = last.y;
        place(sim, last.x, last.y + 6);
        run(sim, 0.02);
        expect(chase.gone).toBe(true);
    });

    test("reaching the portal: a white flash, and phase 3 begun in the Vault, its arrival first", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const chase = toRift(sim, boss);
        sim.takeEvents();
        place(sim, chase.def.portal.x, chase.def.portal.y + 0.4);
        run(sim, 0.02);
        expect(chase.stage).toBe("out");
        const flash = sim.takeEvents().find((e) => e.type === "bossImpact" && e.flash);
        expect(flash).toMatchObject({ flash: "#ffffff", strength: 1 });
        run(sim, 0.4);
        expect(sim.chase).toBeUndefined();
        expect(sim.chasesDone).toBe(1);
        expect(sim.place!.id).toBe("vault");
        const phase = boss.bossState!.phase!;
        expect(phase.index).toBe(2);
        expect(phase.pauseEnd).toBeGreaterThan(sim.tick);
        // Its arrival's cut-scene (its own tests run it): him unseen till he steps out of his
        // portal, Ascension and phase 3's name from the crash
        expect(sim.arrival?.stage).toBe("scene");
        expect(boss.dropIn).toBeDefined();
        expect(sim.takeEvents().some((e) => e.type === "bossStage")).toBe(false);
        run(sim, 1.5);
        expect(sim.takeEvents().some((e) => e.type === "bossStage" && e.phase === 3)).toBe(true);
        expect(sim.runOver).toBe(false);
    });

    // The bot's run of it (simulate-run's), as a careful person runs it and a quarter of a second
    // behind: what falls, falls where there's always a way on, past it and in time
    test("has a clean way through, seed after seed, and for a quarter of a second's reaction", () => {
        const through: string[] = [];
        for (const [seed, hard, react] of [
            [1, false, 0],
            [2, false, 0],
            [3, true, 0],
            [11, true, 0],
            [5, false, 0.25],
            [6, false, 0.25],
            [7, false, 0.25],
            [8, false, 0.25],
            [9, false, 0.25],
            [10, false, 0.25],
        ] as const) {
            const sim = createSim(seed, hard);
            const boss = startFight(sim);
            sim.weapons.length = 0;
            startChase(sim, boss);
            const late = Math.round(react * TICKS_PER_SECOND);
            const moves: { tick: number; move: { x: number; y: number } }[] = [];
            let move = { x: 0, y: 0 };
            let taken = move;
            for (let t = 0; t < 70 * TICKS_PER_SECOND && sim.chase && !sim.runOver; t++) {
                if (t % 5 === 0) {
                    move = chaseMove(sim) ?? { x: 0, y: 0 };
                }
                sim.player.invulnerable = 1e9;
                if (moves[moves.length - 1]?.move !== move) {
                    moves.push({ tick: sim.tick + late, move });
                }
                while (moves.length > 0 && moves[0].tick <= sim.tick) {
                    taken = moves.shift()!.move;
                }
                sim.step(taken.x, taken.y);
            }
            if (!sim.runOver && sim.chasesDone === 1) {
                through.push(`${seed}${react ? " late" : ""}`);
            }
        }
        // Every careful run, and most a quarter of a second late (the bot, late, dithers more than
        // a person would: 90 of 100 through, simulate-run's REACT=0.25)
        expect(through.filter((t) => !t.endsWith("late"))).toHaveLength(4);
        expect(through.filter((t) => t.endsWith("late")).length).toBeGreaterThanOrEqual(4);
    }, 120000);
});

// ---- The arrival in the Vault, and the Pull (BossArrivalDef, the design's 16.4) ----

const ARRIVAL = ocellus().boss!.phases!.phases[2].arrival!;
type Arrival = NonNullable<Sim["arrival"]>;

// Through the chase to its portal and its flash: the arrival's cut-scene begun in the Vault
function toArrival(sim: Sim, boss: Enemy): Arrival {
    const chase = toRift(sim, boss);
    place(sim, chase.def.portal.x, chase.def.portal.y + 0.4);
    run(sim, 0.02);
    run(sim, (chase.doneTick - sim.tick) / TICKS_PER_SECOND + 0.01);
    expect(sim.chase).toBeUndefined();
    const arrival = sim.arrival!;
    expect(arrival.stage).toBe("scene");
    return arrival;
}

// On to so many seconds into the arrival
function arrivalAt(sim: Sim, arrival: Arrival, seconds: number): void {
    run(
        sim,
        (arrival.startTick + Math.round(seconds * TICKS_PER_SECOND) - sim.tick) / TICKS_PER_SECOND,
    );
}

// Through the cut-scene to the Pull's start, the player within the Anchor's reach of him
function toPull(sim: Sim, boss: Enemy): Arrival {
    const arrival = toArrival(sim, boss);
    arrivalAt(sim, arrival, ARRIVAL.seconds + 0.02);
    expect(arrival.stage).toBe("pull");
    return arrival;
}

describe("the arrival in the Vault", () => {
    test("a cut-scene: you're held and can't be hurt, the Guardian falls with the Blade and blows apart, he steps out and walks to it", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const arrival = toArrival(sim, boss);
        const phase = boss.bossState!.phase!;
        // Phase 3 begun (its bar), its threshold to come, in the Vault
        expect(phase.index).toBe(2);
        expect(sim.place!.id).toBe("vault");
        expect([arrival.x, arrival.y]).toEqual([M.x, M.y]);
        // Held and untouchable to its end
        const scene = arrival.pullTick - sim.tick;
        expect(sim.player.frozen).toBeGreaterThanOrEqual(scene - 1);
        const at = { x: sim.player.x, y: sim.player.y };
        const hp = sim.player.hp;
        run(sim, 1, 1, 0);
        expect([sim.player.x, sim.player.y]).toEqual([at.x, at.y]);
        sim["damagePlayer"](20, OCELLUS_ID, false);
        expect(sim.player.hp).toBe(hp);
        // Nor the Anchor
        sim.heroes[0].abilityReadyTick = 0;
        sim.useAbility();
        run(sim, 0.1);
        expect(sim.anchors).toHaveLength(0);
        sim.heroes[0].abilityHeldUntil = -1;
        // Falling together out of the sky, unseen till then
        const guardian = sim.propPoses.get("vault_guardian")!;
        const blade = sim.propPoses.get("vault_blade")!;
        expect(guardian.fall).toMatchObject({ height: ARRIVAL.fall.height });
        expect(blade.fall).toEqual(guardian.fall);
        expect(guardian.pose).toBe("ground");
        // Him unseen till his portal, and nothing his can be hit
        expect(boss.dropIn).toBeDefined();
        expect(boss.shieldEnd).toBeGreaterThan(sim.tick + 10 * TICKS_PER_SECOND);
        // The crash: slammed down, fire and debris, the camera shaking, Ascension and phase 3
        sim.takeEvents();
        arrivalAt(sim, arrival, ARRIVAL.fall.at + ARRIVAL.fall.seconds + 0.02);
        expect(sim.propPoses.get("vault_guardian")!.pose).toBe("land");
        const events = sim.takeEvents();
        // One toast: the crash's line, as the phase's (its name's on the bar)
        expect(events.filter((e) => e.type === "bossStage")).toMatchObject([
            { phase: 3, enemyId: OCELLUS_ID, message: ARRIVAL.crash.message },
        ]);
        expect(events.some((e) => e.type === "notice")).toBe(false);
        expect(events.some((e) => e.type === "bossImpact" && e.shake > 0)).toBe(true);
        expect(sim.effects.some((e) => e.spotAnim === 4281)).toBe(true);
        // It blows apart, and is gone; the Blade stands in the wreck
        arrivalAt(sim, arrival, ARRIVAL.explode.at + 0.02);
        expect(sim.propPoses.get("vault_guardian")!.pose).toBe("death");
        for (const spotAnim of [4261, 4262, 4263, 4264, 4265]) {
            expect(sim.effects.some((e) => e.spotAnim === spotAnim)).toBe(true);
        }
        expect(sim.takeEvents().some((e) => e.type === "bossImpact" && e.flash)).toBe(true);
        // and bursts again as it goes, so the blast holds: wider, then smaller, past its going
        const crashes = () => sim.effects.filter((e) => e.spotAnim === 4339).length;
        const again = ARRIVAL.explode.again!;
        expect(again.map((b) => b.at)).toEqual([...again.map((b) => b.at)].sort());
        expect(again[again.length - 1].at).toBeGreaterThan(ARRIVAL.explode.goneAt);
        expect(again[0].at).toBeLessThan(ARRIVAL.explode.goneAt);
        arrivalAt(sim, arrival, again[0].at + 0.02);
        expect(crashes()).toBeGreaterThanOrEqual(1);
        expect(sim.effects.some((e) => e.spotAnim === 4339 && e.fitRadius === 4.6)).toBe(true);
        expect(sim.takeEvents().some((e) => e.type === "bossImpact" && e.shake > 0)).toBe(true);
        arrivalAt(sim, arrival, ARRIVAL.explode.goneAt + 0.02);
        expect(sim.propPoses.get("vault_guardian")!.hidden).toBe(true);
        expect(sim.propPoses.get("vault_blade")!.hidden).toBeUndefined();
        // His portal opens toward you, and he steps out of it
        arrivalAt(sim, arrival, ARRIVAL.appear.open + 0.02);
        expect(sim.portals.some((p) => p.kind === "rift" && p.shown)).toBe(true);
        expect(boss.dropIn).toBeDefined();
        arrivalAt(sim, arrival, ARRIVAL.appear.at + 0.02);
        expect(boss.dropIn).toBeUndefined();
        expect(boss.attackSeq).toBe(ARRIVAL.appear.seq);
        const out = Math.hypot(boss.x - M.x, boss.y - M.y);
        expect(out).toBeCloseTo(ARRIVAL.appear.from, 1);
        // between the wreck and you
        expect(Math.hypot(boss.x - sim.player.x, boss.y - sim.player.y)).toBeLessThan(
            Math.hypot(M.x - sim.player.x, M.y - sim.player.y),
        );
        // and walks to it
        arrivalAt(sim, arrival, ARRIVAL.seconds - 0.1);
        expect(Math.hypot(boss.x - M.x, boss.y - M.y)).toBeCloseTo(ARRIVAL.appear.beside, 1);
        expect(sim.player.hp).toBe(hp);
        expect(sim.runOver).toBe(false);
        // About 5 to 7 seconds of it
        expect(ARRIVAL.seconds).toBeGreaterThanOrEqual(5);
        expect(ARRIVAL.seconds).toBeLessThanOrEqual(7);
    });

    test("the Pull: his guard's down (double damage) for 6 s and he does nothing; then the Sundering, once", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const arrival = toArrival(sim, boss);
        sim.takeEvents();
        const events: string[] = [];
        const take = () => {
            for (const e of sim.takeEvents()) {
                if (e.type === "bossStage") {
                    events.push(`stage ${e.phase}`);
                } else if (e.type === "bossShout") {
                    events.push(e.text);
                }
            }
        };
        arrivalAt(sim, arrival, ARRIVAL.seconds + 0.02);
        take();
        expect(arrival.stage).toBe("pull");
        expect(sim.player.frozen).toBe(0);
        expect(sim.isExposed(boss)).toBe(true);
        expect(sim.isStunned(boss)).toBe(false);
        expect(boss.attackSeq).toBe(ARRIVAL.pull.seq);
        // Double what a hit would be with his guard up
        const state = boss.bossState!;
        const open = state.exposedEnd!;
        const hit = () => {
            const before = boss.hp;
            sim.damageEnemy(boss, 100, 0, boss.x, boss.y, 0);
            return before - boss.hp;
        };
        const doubled = hit();
        state.exposedEnd = sim.tick;
        const plain = hit();
        state.exposedEnd = open;
        expect(plain).toBeGreaterThan(0);
        // (each hit's its own roll)
        expect(doubled / plain).toBeGreaterThan(1.8);
        expect(doubled / plain).toBeLessThan(2.2);
        // Nothing of his own through it, kept at the wreck
        const where = { x: boss.x, y: boss.y };
        for (let i = 0; i < 5.5 * TICKS_PER_SECOND; i++) {
            sim.step(0, 0);
            take();
            expect(boss.bossState!.windup).toBeUndefined();
        }
        expect([boss.x, boss.y]).toEqual([where.x, where.y]);
        expect(sim.isExposed(boss)).toBe(true);
        expect(boss.bossState!.phase!.pauseEnd).toBeUndefined();
        // 6 s on: the Sundering (his threshold into phase 3), untouchable, its first Unleash quick
        run(sim, (arrival.pullEnd - sim.tick) / TICKS_PER_SECOND + 0.02);
        take();
        const phase = boss.bossState!.phase!;
        expect(arrival.pullEnd - arrival.pullTick).toBe(Math.round(6 * TICKS_PER_SECOND));
        expect(arrival.stage).toBe("threshold");
        expect(phase.index).toBe(2);
        expect(phase.pauseEnd).toBeGreaterThan(sim.tick);
        expect(boss.shieldEnd).toBe(phase.pauseEnd);
        expect(sim.isExposed(boss)).toBe(false);
        expect(phase.quickUnleash).toBe(ARRIVAL.pull.quick);
        // The Blade's in his hand as his new form comes, and he walks after you from its end
        const formTick = phase.formTick!;
        run(sim, (formTick - sim.tick) / TICKS_PER_SECOND + 0.02);
        expect(sim.propPoses.get("vault_blade")!.hidden).toBe(true);
        expect(sim.arrival).toBeUndefined();
        expect(boss.variant).toBe(2);
        run(sim, (phase.pauseEnd! - sim.tick) / TICKS_PER_SECOND + 0.5);
        take();
        expect(phase.pauseEnd).toBeUndefined();
        expect(phase.index).toBe(2);
        // One stage into phase 3 (at the crash), one Sundering, the HUD's phase 3 Unbound
        expect(events.filter((e) => e.startsWith("stage"))).toEqual(["stage 3"]);
        expect(events.filter((e) => e === "At last, it answers me!")).toHaveLength(1);
        expect(events).toContain(ARRIVAL.pull.shout);
        expect(ocellus().boss!.phases!.phases[phase.index].status).toBe("Unbound");
    });

    test("anchored in the Pull: bound 4 s more, stunned, and his first Unleash with its full warning", () => {
        const results: number[] = [];
        for (const anchored of [true, false]) {
            const sim = createSim();
            const boss = startFight(sim);
            const arrival = toPull(sim, boss);
            if (anchored) {
                place(
                    sim,
                    boss.x + (sim.player.x - boss.x) * 0.1,
                    boss.y + 3.5 * Math.sign(sim.player.y - boss.y),
                );
                sim.heroes[0].abilityReadyTick = 0;
                expect(sim.useAbility()).toBe(true);
                expect(arrival.anchored).toBe(true);
                expect(sim.pullsAnchored).toBe(1);
                expect(arrival.pullEnd - arrival.pullTick).toBe(Math.round(10 * TICKS_PER_SECOND));
                // Stunned through the whole of it, not only the Anchor's 2.5 s
                run(sim, 9.5);
                expect(arrival.stage).toBe("pull");
                expect(sim.isStunned(boss)).toBe(true);
                expect(sim.isExposed(boss)).toBe(true);
            }
            run(sim, (arrival.pullEnd - sim.tick) / TICKS_PER_SECOND + 0.02);
            const phase = boss.bossState!.phase!;
            expect(arrival.stage).toBe("threshold");
            expect(sim.isStunned(boss)).toBe(false);
            expect(phase.quickUnleash).toBe(anchored ? undefined : ARRIVAL.pull.quick);
            run(sim, (phase.pauseEnd! - sim.tick) / TICKS_PER_SECOND + 0.1);
            quiet(sim, boss);
            // His first Unleash, then his second
            boss.hp = Math.round(boss.maxHp * (until(1) - 0.05));
            use(sim, boss, "Unleash");
            const first = boss.bossState!.windup!;
            results.push((first.landTick - first.startTick) / TICKS_PER_SECOND);
            boss.bossState!.windup = undefined;
            use(sim, boss, "Unleash");
            const second = boss.bossState!.windup!;
            expect((second.landTick - second.startTick) / TICKS_PER_SECOND).toBeCloseTo(3, 1);
        }
        expect(results[0]).toBeCloseTo(3, 1);
        expect(results[1]).toBeCloseTo(ARRIVAL.pull.quick, 1);
    });

    test("out of reach in the Pull, the Anchor binds nothing and the Pull's 6 s", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const arrival = toPull(sim, boss);
        expect(Math.hypot(sim.player.x - boss.x, sim.player.y - boss.y)).toBeGreaterThan(5);
        sim.heroes[0].abilityReadyTick = 0;
        expect(sim.useAbility()).toBe(true);
        expect(arrival.anchored).toBe(false);
        expect(arrival.pullEnd - arrival.pullTick).toBe(Math.round(6 * TICKS_PER_SECOND));
    });

    // H8 (Dynny: he faced the player, not the Blade, and the animation restarted over and over):
    // the whole Pull he's turned to the Blade, wherever you are, and its seq plays once from its
    // start (held at its end), hit or not, anchored or not
    test("in the Pull he faces the Blade the whole time, and plays the pull once", () => {
        for (const anchored of [false, true]) {
            const sim = createSim();
            const boss = startFight(sim);
            const arrival = toPull(sim, boss);
            // RS yaw (0 south, 512 west, 1024 north) from him to the wreck
            const to =
                Math.round(
                    (Math.atan2(-(arrival.x - boss.x), -(arrival.y - boss.y)) / (2 * Math.PI)) *
                        2048,
                ) & 2047;
            if (anchored) {
                place(
                    sim,
                    boss.x + (sim.player.x - boss.x) * 0.1,
                    boss.y + 3.5 * Math.sign(sim.player.y - boss.y),
                );
                sim.heroes[0].abilityReadyTick = 0;
                expect(sim.useAbility()).toBe(true);
                expect(arrival.anchored).toBe(true);
            }
            const yaws = new Set<number>();
            const starts = new Set<number>();
            for (let i = 0; sim.arrival?.stage === "pull"; i++) {
                if (i % 7 === 0) {
                    sim.damageEnemy(boss, 50, 0, boss.x, boss.y, 0);
                }
                // walking round him
                run(sim, 1 / TICKS_PER_SECOND, Math.cos(i * 0.05), Math.sin(i * 0.05));
                if (sim.arrival?.stage !== "pull") {
                    break;
                }
                yaws.add(boss.yaw);
                starts.add(boss.animStart);
                expect(boss.anim).toBe("attack");
                expect(boss.attackSeq).toBe(ARRIVAL.pull.seq);
            }
            // One way all through: at the Blade
            expect([...yaws]).toEqual([to]);
            expect([...starts]).toEqual([arrival.pullTick]);
        }
    });

    test("a run ended mid-way stops it there, a new run has none of it; Next phase (dev) skips it", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const arrival = toArrival(sim, boss);
        arrivalAt(sim, arrival, 2);
        sim["endRun"]("dead");
        run(sim, 0.1);
        sim.step(0, 0);
        expect(sim.runOver).toBe(true);
        // A fresh run of the map has none of it
        const again = createSim(2);
        expect(again.arrival).toBeUndefined();
        expect(again.propPoses.size).toBe(0);
        // Skipped by a dev mid-way: straight into the Sundering, the Guardian gone, the Blade there
        const other = createSim(3);
        const him = startFight(other);
        const second = toArrival(other, him);
        arrivalAt(other, second, 1);
        expect(other.devNextPhase()).toBe(true);
        expect(second.stage).toBe("threshold");
        expect(other.player.frozen).toBe(0);
        expect(other.propPoses.get("vault_guardian")!.hidden).toBe(true);
        expect(other.propPoses.get("vault_blade")!.hidden).toBeUndefined();
        expect(him.bossState!.phase!.pauseEnd).toBeGreaterThan(other.tick);
        expect(other.devNextPhase()).toBe(false);
    });
});

// The Guardian's wreckage (FloorDef.rubble, design 16.14): thrown out as it blows apart, lying on
// the Heart's four corners, blocking exactly what's drawn, going with its floor
describe("the Guardian's wreckage", () => {
    const RUBBLE = ARCHIVE_HEART_FLOOR.rubble!;

    test("thrown out as the Guardian blows apart, it lands on the Heart's four corners", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const arrival = toArrival(sim, boss);
        expect(ARRIVAL.explode.rubble).toBe(true);
        arrivalAt(sim, arrival, ARRIVAL.explode.at - 0.1);
        expect(sim.rubble).toBeUndefined();
        expect(sim.rubbleBoxes()).toEqual([]);
        arrivalAt(sim, arrival, ARRIVAL.explode.at + 0.02);
        expect(sim.rubble).toBeDefined();
        expect(sim.rubbleBoxes()).toEqual([]);
        // Down by the time the Guardian's gone, before he's out of his portal
        const lands = Math.max(...sim.rubble!.landTicks) - arrival.startTick;
        expect(lands / TICKS_PER_SECOND).toBeLessThanOrEqual(ARRIVAL.explode.goneAt + 0.2);
        expect(lands / TICKS_PER_SECOND).toBeLessThan(ARRIVAL.appear.at);
        arrivalAt(sim, arrival, lands / TICKS_PER_SECOND + 0.02);
        expect(sim.rubble!.there).toEqual(RUBBLE.pieces.map(() => true));
        expect(sim.rubbleBoxes()).toHaveLength(RUBBLE.pieces.length);
        // On each corner, one over its landing (the purple spoke tile), out from the stairs'
        // corner: the same on each, turned
        const corners = sim.rubbleBoxes().map((b) => ({
            x: Math.sign((b.x0 + b.x1) / 2 - M.x),
            y: Math.sign((b.y0 + b.y1) / 2 - M.y),
        }));
        for (const c of ["1,1", "1,-1", "-1,1", "-1,-1"]) {
            expect(corners.filter((k) => `${k.x},${k.y}` === c)).toHaveLength(
                RUBBLE.pieces.length / 4,
            );
        }
        const inner = sim
            .rubbleBoxes()
            .filter((b) => Math.min(Math.abs(b.x0 - M.x), Math.abs(b.x1 - M.x)) === 2.5);
        expect(inner).toHaveLength(4);
        for (const box of inner) {
            expect(Math.min(Math.abs(box.y0 - M.y), Math.abs(box.y1 - M.y))).toBe(2.5);
            const spoke = tileOf(
                sim,
                M.x + 3 * Math.sign(box.x0 - M.x),
                M.y + 3 * Math.sign(box.y0 - M.y),
            );
            expect(groupOf(sim, spoke)).toMatch(/quadrant/);
            expect(
                sim.rubbleAt(sim.floor!.tileOf(spoke).x + 0.5, sim.floor!.tileOf(spoke).y + 0.5),
            ).toBe(true);
        }
        // He's out of his portal and at the wreck without walking into any of it
        arrivalAt(sim, arrival, ARRIVAL.seconds - 0.1);
        expect(sim.rubbleAt(boss.x, boss.y, boss.radius)).toBe(false);
    });

    test("it blocks exactly what's drawn: its model's box is its footprint, and so's what stops you", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        expect(sim.rubble!.there).toEqual(RUBBLE.pieces.map(() => true));
        const box = { x0: 0, y0: 0, x1: 0, y1: 0 };
        for (const piece of RUBBLE.pieces) {
            const drawn = rubbleDrawnBox(piece);
            for (const key of ["x0", "y0", "x1", "y1"] as const) {
                expect(drawn[key]).toBeCloseTo(piece[key], 9);
            }
            // Every tile of it solid, all of each, and none round it for it
            for (let y = piece.y0 - 1; y < piece.y1 + 1; y++) {
                for (let x = piece.x0 - 1; x < piece.x1 + 1; x++) {
                    const inside = x >= piece.x0 && x < piece.x1 && y >= piece.y0 && y < piece.y1;
                    // (the heap beside it on its diagonal touches it corner to corner)
                    const other = RUBBLE.pieces.some(
                        (o) => o !== piece && x >= o.x0 && x < o.x1 && y >= o.y0 && y < o.y1,
                    );
                    expect(sim.rubbleAt(x + 0.5, y + 0.5)).toBe(inside || other);
                    if (inside) {
                        expect(sim.grid.isSolid(x, y)).toBe(true);
                        expect(sim.grid.getSolidBox(x, y, box)).toEqual({
                            x0: x,
                            y0: y,
                            x1: x + 1,
                            y1: y + 1,
                        });
                        // Bolts and his void go over it
                        expect(
                            sim.grid.getFlags(x, y) & CollisionFlag.OBJECT_PROJECTILE_BLOCKER,
                        ).toBe(0);
                        expect(sim.floor!.isPillarTile(x, y)).toBe(false);
                    }
                }
            }
            // Walked at, you stop at its edge, not short of it nor in it
            const cx = (piece.x0 + piece.x1) / 2;
            const cy = (piece.y0 + piece.y1) / 2;
            const out = Math.sign(cx - M.x);
            place(sim, cx + out * 2.6, cy);
            run(sim, 1, -out, 0);
            const edge = out > 0 ? piece.x1 : piece.x0;
            expect(Math.abs(sim.player.x - edge)).toBeCloseTo(sim.player.radius, 2);
        }
    });

    test("it falls with the first of its tiles to go, and is back with the last; never onto anyone", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        const floor = sim.floor!;
        const k = RUBBLE.pieces.findIndex((p) => p.x0 > M.x && p.y0 > M.y);
        const piece = RUBBLE.pieces[k];
        // Its landing (the corner nearest the Heart, our tile), and the slice's corner under it,
        // which a quadrant's drop leaves (the slices go only whole)
        const landing = { x: piece.x0, y: piece.y0 };
        const stays = { x: piece.x1 - 1, y: piece.y1 - 1 };
        const tile = floor.index(landing.x, landing.y);
        // The north-east quadrant shaking: it lies there, blocking, through the warning
        sim.floorAct({ kind: "drop", group: "quadrant_ne" });
        run(sim, 0.1);
        expect(floor.dropWarnAt[tile]).not.toBe(-1);
        expect(sim.rubble!.there[k]).toBe(true);
        expect(sim.grid.isSolid(stays.x, stays.y)).toBe(true);
        // Gone with it, and nothing stands in the hole
        run(sim, (floor.dropAt[tile] - sim.tick) / TICKS_PER_SECOND + 0.05);
        expect(sim.rubble!.there[k]).toBe(false);
        expect(sim.rubbleAt(stays.x + 0.5, stays.y + 0.5)).toBe(false);
        expect(floor.isGone(tile, sim.tick)).toBe(true);
        // its tiles that went are holes, those still standing walked on
        const tiles: number[] = [];
        for (let y = piece.y0; y < piece.y1; y++) {
            for (let x = piece.x0; x < piece.x1; x++) {
                const i = floor.index(x, y);
                tiles.push(i);
                expect(sim.grid.isSolid(x, y)).toBe(floor.isGone(i, sim.tick));
            }
        }
        expect(floor.isGone(floor.index(stays.x, stays.y), sim.tick)).toBe(false);
        // The other corners' are where they were
        const ne = RUBBLE.pieces.map((p) => p.x0 > M.x && p.y0 > M.y);
        expect(sim.rubble!.there.filter((there, n) => there && !ne[n])).toHaveLength(
            ne.filter((x) => !x).length,
        );
        // Back with its floor, but not onto you: it waits till you're off it (stood on its tile
        // that stayed)
        place(sim, stays.x + 0.5, stays.y + 0.5);
        for (
            let t = 0;
            t < 20 * TICKS_PER_SECOND && tiles.some((i) => floor.isGone(i, sim.tick));
            t++
        ) {
            run(sim, 1 / TICKS_PER_SECOND);
        }
        run(sim, 0.1);
        expect(tiles.some((i) => floor.isGone(i, sim.tick))).toBe(false);
        expect(sim.rubble!.there[k]).toBe(false);
        expect(sim.grid.isSolid(stays.x, stays.y)).toBe(false);
        // off it, east onto the apron beside it
        place(sim, piece.x1 + 1.5, piece.y0 + 0.5);
        run(sim, 0.05);
        expect(sim.rubble!.there[k]).toBe(true);
        expect(sim.grid.isSolid(stays.x, stays.y)).toBe(true);
    });

    test("Obliteration takes it all with the rim (each has a tile past the disc), so phase 4's disc is clear", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        expect(sim.rubble!.there).toEqual(RUBBLE.pieces.map(() => false));
        expect(sim.rubbleBoxes()).toEqual([]);
        const floor = sim.floor!;
        const near = (p: { x0: number; x1: number }) =>
            Math.min(Math.abs(p.x0 - M.x), Math.abs(p.x1 - M.x)) === 2.5;
        for (const piece of RUBBLE.pieces.filter(near)) {
            // its landing's on the disc, standing and walked on again
            const landing = {
                x: piece.x0 > M.x ? piece.x0 : piece.x1 - 1,
                y: piece.y0 > M.y ? piece.y0 : piece.y1 - 1,
            };
            expect(floor.isGone(floor.index(landing.x, landing.y), sim.tick)).toBe(false);
            expect(sim.grid.isSolid(landing.x, landing.y)).toBe(false);
        }
    });

    // H8 (Dynny: "there should also be a gap between the 2 rubbles"): on each corner the far heap
    // stands two tiles clear of the near one, and you walk through between them, across the
    // diagonal either way
    test("between each corner's two heaps, a way two tiles wide you walk through", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        const boxes = sim.rubbleBoxes();
        expect(boxes).toHaveLength(8);
        let crossed = 0;
        for (const sx of [1, -1]) {
            for (const sy of [1, -1]) {
                const mine = boxes
                    .filter(
                        (b) =>
                            Math.sign((b.x0 + b.x1) / 2 - M.x) === sx &&
                            Math.sign((b.y0 + b.y1) / 2 - M.y) === sy,
                    )
                    .sort((a, b) => a.x1 - a.x0 - (b.x1 - b.x0));
                expect(mine).toHaveLength(2);
                const [far, near] = mine;
                // Two tiles clear either way, x and y
                const gapX = sx > 0 ? far.x0 - near.x1 : near.x0 - far.x1;
                const gapY = sy > 0 ? far.y0 - near.y1 : near.y0 - far.y1;
                expect([gapX, gapY]).toEqual([RUBBLE_GAP, RUBBLE_GAP]);
                // Walked across the diagonal through the gap's middle, both ways
                const mx = sx > 0 ? near.x1 + RUBBLE_GAP / 2 : near.x0 - RUBBLE_GAP / 2;
                const my = sy > 0 ? near.y1 + RUBBLE_GAP / 2 : near.y0 - RUBBLE_GAP / 2;
                for (const k of [1, -1]) {
                    const dx = (k * sx) / Math.SQRT2;
                    const dy = (-k * sy) / Math.SQRT2;
                    place(sim, mx - dx * 2.5, my - dy * 2.5);
                    quiet(sim, boss);
                    run(sim, 1.4, dx, dy);
                    const gone = (sim.player.x - mx) * dx + (sim.player.y - my) * dy;
                    expect(gone, `${sx},${sy} way ${k}`).toBeGreaterThan(1.5);
                    crossed++;
                }
            }
        }
        expect(crossed).toBe(8);
    });

    test("nothing's cut off by it: every tile walked on within 10 of the Heart reaches every other", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        const floor = sim.floor!;
        const cx = Math.floor(M.x);
        const cy = Math.floor(M.y);
        // As the hero walks: a tile that's standing and not solid, diagonally only past two
        const open = (x: number, y: number) => {
            const i = floor.index(x, y);
            return i >= 0 && !floor.isGone(i, sim.tick) && !sim.grid.isSolid(x, y);
        };
        const near = (x: number, y: number) => Math.max(Math.abs(x - cx), Math.abs(y - cy)) <= 10;
        const key = (x: number, y: number) => `${x},${y}`;
        const start = { x: cx + 2, y: cy + 2 };
        expect(open(start.x, start.y)).toBe(true);
        const seen = new Set([key(start.x, start.y)]);
        const queue = [start];
        while (queue.length > 0) {
            const { x, y } = queue.pop()!;
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const nx = x + dx;
                    const ny = y + dy;
                    if (
                        seen.has(key(nx, ny)) ||
                        !open(nx, ny) ||
                        (dx !== 0 && dy !== 0 && !(open(nx, y) && open(x, ny))) ||
                        Math.max(Math.abs(nx - cx), Math.abs(ny - cy)) > 14
                    ) {
                        continue;
                    }
                    seen.add(key(nx, ny));
                    queue.push({ x: nx, y: ny });
                }
            }
        }
        const cut: string[] = [];
        let walked = 0;
        for (let y = cy - 10; y <= cy + 10; y++) {
            for (let x = cx - 10; x <= cx + 10; x++) {
                if (near(x, y) && open(x, y)) {
                    walked++;
                    if (!seen.has(key(x, y))) {
                        cut.push(`${x - cx},${y - cy}`);
                    }
                }
            }
        }
        expect(walked).toBeGreaterThan(60);
        expect(cut).toEqual([]);
        // and the Heart's corner by each, the way round it by him, is open
        for (const piece of RUBBLE.pieces) {
            const sx = Math.sign(piece.x0 - M.x);
            const sy = Math.sign(piece.y0 - M.y);
            expect(open(cx + 2 * sx, cy + 2 * sy)).toBe(true);
        }
    });
});

describe("the islands' artefacts", () => {
    test("four, one on the middle of each island; none on hard mode", () => {
        const sim = createSim();
        expect(sim.artefacts.map((a) => [a.def.id, a.def.locId, a.state])).toEqual([
            ["lantern", 62969, "standing"],
            ["mask", 62967, "standing"],
            ["fresnel_casing", 62964, "standing"],
            ["chainlinks", 62965, "standing"],
        ]);
        const floor = sim.floor!;
        for (const { def } of sim.artefacts) {
            const i = floor.index(Math.floor(def.x), Math.floor(def.y));
            expect(floor.layout.groups.get(def.group)).toContain(i);
            expect(floor.layout.type[i]).not.toBe(TYPE_PILLAR);
            // The island's middle, three in from its gate's mouth either way
            const gate = ARCHIVE_PORTALS.find((p) => p.island === def.group)!;
            expect(Math.hypot(def.x - gate.b.x, def.y - gate.b.y)).toBeGreaterThan(3.5);
        }
        expect(createSim(1, true).artefacts).toEqual([]);
    });

    test("walked onto, one's yours for the rest of the fight", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toVault(sim, boss);
        hidehands(sim);
        const gate = ARCHIVE_PORTALS.find((p) => p.island === "island_se")!;
        walkInto(sim, gate.a);
        expect(sim.floor!.layout.groups.get("island_se")).toContain(
            tileOf(sim, sim.player.x, sim.player.y),
        );
        const lantern = sim.artefacts.find((a) => a.def.id === "lantern")!;
        // Walked to from the island's gate, it's taken on the way in
        const ticks = Math.round(2 * TICKS_PER_SECOND);
        for (let i = 0; i < ticks && lantern.state === "standing"; i++) {
            const player = sim.player;
            const away = Math.hypot(lantern.def.x - player.x, lantern.def.y - player.y);
            sim.step((lantern.def.x - player.x) / away, (lantern.def.y - player.y) / away);
        }
        expect(lantern.state).toBe("taken");
        expect(sim.heroes[0].artefacts).toEqual([{ id: "lantern" }]);
        expect(sim.takeEvents()).toContainEqual({
            type: "artefact",
            artefactId: "lantern",
            taken: true,
        });
    });

    test("the Lantern: every warning of his a quarter of a second longer", () => {
        const windup = (taken: boolean) => {
            const sim = createSim();
            const boss = startFight(sim);
            if (taken) {
                takeArtefact(sim, "lantern");
            }
            place(sim, A.x, A.y - 6);
            use(sim, boss, "Earth");
            const state = boss.bossState!.windup!;
            return (state.landTick - state.startTick) / TICKS_PER_SECOND;
        };
        expect(windup(true) - windup(false)).toBeCloseTo(0.25, 1);
    });

    test("the Mask: a hit that would kill you leaves you at 1, once", () => {
        const sim = createSim();
        const boss = startFight(sim);
        takeArtefact(sim, "mask");
        sim.player.hp = 5;
        place(sim, A.x, A.y - 6);
        sim["damagePlayer"](40, boss.def.id, false, undefined, true);
        expect(sim.player.hp).toBe(1);
        expect(sim.runOver).toBe(false);
        sim.player.invulnerable = 0;
        sim["damagePlayer"](40, boss.def.id, false, undefined, true);
        expect(sim.player.hp).toBeLessThanOrEqual(0);
    });

    test("the Fresnel casing: your next ten bolts hit three times as hard", () => {
        const sim = createSim();
        const boss = startFight(sim);
        takeArtefact(sim, "fresnel_casing");
        sim.addWeapon(ASCENSION_CROSSBOWS_ID);
        place(sim, A.x, A.y - 6);
        const damages: number[] = [];
        for (let i = 0; i < 12 * TICKS_PER_SECOND && damages.length < 12; i++) {
            sim.step(0, 0);
            for (const p of sim.projectiles) {
                if (p.startTick === sim.tick && p.weapon?.id === ASCENSION_CROSSBOWS_ID) {
                    damages.push(p.damage);
                }
            }
            quiet(sim, boss);
        }
        expect(damages.length).toBeGreaterThanOrEqual(11);
        expect(damages[0]).toBeCloseTo(damages[10] * 3, 5);
        expect(damages[9]).toBeCloseTo(damages[10] * 3, 5);
        expect(sim.heroes[0].artefacts![0].shots).toBe(0);
    });

    test("the Chainlinks: the Anchor binds him from 2 further, a second longer", () => {
        for (const taken of [false, true]) {
            const sim = createSim();
            const boss = startFight(sim);
            if (taken) {
                takeArtefact(sim, "chainlinks");
            }
            place(sim, boss.x, boss.y - 5.6);
            sim.useAbility();
            expect([taken, sim.isStunned(boss)]).toEqual([taken, taken]);
            if (taken) {
                run(sim, 3.3);
                expect(sim.isStunned(boss)).toBe(true);
                run(sim, 0.3);
                expect(sim.isStunned(boss)).toBe(false);
            }
        }
    });

    test("an island he devours takes its artefact, healing him 3%, never past his phase's top", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const gate = toIslands(sim, boss);
        const artefact = sim.artefacts.find((a) => a.def.group === gate.island)!;
        const lost = sim.artefactsLost;
        walkInto(sim, gate.a);
        boss.hp = Math.round(boss.maxHp * 0.3);
        const before = boss.hp;
        // Stood on the island by its gate, never stepping onto the stand
        run(sim, 6.1);
        place(sim, gate.a.x + gate.a.nx * 1.5, gate.a.y + gate.a.ny * 1.5);
        run(sim, 3.5);
        expect(artefact.state).toBe("lost");
        expect(sim.artefactsLost).toBe(lost + 1);
        expect(boss.hp - before).toBe(Math.round(boss.maxHp * 0.03));
        expect(sim.takeEvents()).toContainEqual({
            type: "bossShout",
            enemyUid: boss.uid,
            text: "The Archive is mine to read.",
        });
    });

    test("the Sundering takes the islands with their artefacts first", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        takeArtefact(sim, "lantern");
        takeArtefact(sim, "mask");
        place(sim, M.x, M.y - 6);
        toPhase(sim, boss, 3);
        run(sim, 6);
        const floor = sim.floor!;
        const gone = ["ne", "nw", "se", "sw"].filter((c) =>
            goneFor(sim, floor.layout.groups.get(`island_${c}`)!),
        );
        // The Chainlinks' and the Fresnel casing's, not the two taken
        expect(gone.sort()).toEqual(["ne", "nw"]);
        expect(sim.artefacts.filter((a) => a.state === "lost").map((a) => a.def.id)).toEqual([
            "fresnel_casing",
            "chainlinks",
        ]);
    });
});

// The hand's turn, radians a second
const TURN = (attackNamed("The Hand").hand!.turn * Math.PI) / 180;

// Its hands put where they won't reach the spots a test stands on: turned on from now, far round
function hidehands(sim: Sim, away = true): void {
    if (away) {
        sim.hands = [];
    }
}

// ---- Phases 3 and 4 ----

// Through the earlier phases to this one's threshold and through it, quiet after
function toLatePhase(sim: Sim, boss: Enemy, phase: number): void {
    for (let p = boss.bossState!.phase!.index + 2; p <= phase; p++) {
        toPhase(sim, boss, p);
    }
    // Phase 4's Obliteration still falling a moment after its threshold: all of it gone
    if (phase === 4) {
        run(sim, 1.5);
        quiet(sim, boss);
    }
    sim.hands = [];
    sim.anchors = [];
    sim.fragments = [];
    sim.enemies.filter((e) => e !== boss).forEach((e) => (e.dead = true));
}

// Walks straight to a point at the hero's pace: the seconds it took
function walkTo(sim: Sim, to: { x: number; y: number }): number {
    let seconds = 0;
    for (let i = 0; i < 4 * TICKS_PER_SECOND && !sim.runOver; i++) {
        const dx = to.x - sim.player.x;
        const dy = to.y - sim.player.y;
        const length = Math.hypot(dx, dy);
        if (length < 0.15) {
            break;
        }
        sim.step(dx / length, dy / length);
        seconds += 1 / TICKS_PER_SECOND;
    }
    return seconds;
}

const QUADRANT = (sim: Sim, corner: string) => sim.floor!.layout.groups.get(`quadrant_${corner}`)!;
const goneFor = (sim: Sim, tiles: number[]) =>
    tiles.every((i) => sim.floor!.layout.type[i] === TYPE_PILLAR || sim.floor!.isGone(i, sim.tick));
const noneGone = (sim: Sim, tiles: number[]) =>
    tiles.every((i) => !sim.floor!.isGone(i, sim.tick) && sim.floor!.dropWarnAt[i] === -1);

describe("Ocellus, phase 3", () => {
    test("the Sundering: the seams fall for good, the stones stay, two islands go; he walks", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        const floor = sim.floor!;
        const seams = floor.layout.groups.get("seams")!;
        const stones = floor.layout.groups.get("stones")!;
        expect(goneFor(sim, seams)).toBe(true);
        expect(noneGone(sim, stones)).toBe(true);
        const islands = ["ne", "nw", "se", "sw"].map(
            (c) => floor.layout.groups.get(`island_${c}`)!,
        );
        expect(islands.filter((tiles) => goneFor(sim, tiles))).toHaveLength(2);
        run(sim, 15);
        expect(goneFor(sim, seams)).toBe(true);
        expect(islands.filter((tiles) => goneFor(sim, tiles))).toHaveLength(2);
        expect(boss.variant).toBe(2);
        expect(boss.speed * TICKS_PER_SECOND).toBeCloseTo(3, 5);
        // Every quadrant's still joined to the Heart, by its corner and the stones
        const heart = floor.layout.groups.get("heart")!;
        const gates = sim.portals.filter((p) => p.kind === "gate" && sim.portalUsable(p));
        const kept = gates.flatMap((p) => floor.layout.groups.get(p.island!)!);
        // (in the Vault: the Archive's and the Rift's floor is far off, apart)
        const vault = new Set(floor.layout.groups.get("vault")!);
        expect(floor.cutOff([], [...heart, ...kept]).filter((i) => vault.has(i))).toEqual([]);
    });

    test("a boss on a quadrant that falls is put on the platform, never on an island", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        // Him and you out on the north-west quadrant's rim, nearer its island than anything else
        const rim = from(13, (3 * Math.PI) / 4);
        boss.x = boss.prevX = rim.x;
        boss.y = boss.prevY = rim.y;
        const spot = from(11, (3 * Math.PI) / 4 - 0.15);
        place(sim, spot.x, spot.y);
        use(sim, boss, "Unleash");
        run(sim, 3.4, 1, -1);
        const i = tileOf(sim, boss.x, boss.y);
        expect(groupOf(sim, i)).not.toMatch(/island/);
        expect(sim.floor!.isStanding(i)).toBe(true);
    });

    test("the Sundering: each straight cracks, then collapses from the Heart out, band by band", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        const floor = sim.floor!;
        const groups = floor.layout.groups;
        const times = (name: string) => new Set(groups.get(name)!.map((i) => floor.dropAt[i]));
        const ours = times("seams_ours");
        expect(ours.size).toBe(1);
        const first = [...ours][0];
        for (const [k, s] of ["n", "e", "s", "w"].entries()) {
            // Each band as one, the first with our tiles (the four round the Heart in turn), the
            // outer two as its collapse reaches them
            const bands = [0, 1, 2].map((band) => [...times(`straight_${s}_${band}`)]);
            expect(bands.map((b) => b.length)).toEqual([1, 1, 1]);
            expect(bands.map((b) => (b[0] - first) / TICKS_PER_SECOND)).toEqual(
                [0, 0.3, 0.7].map((at) => Math.round((at + k * 0.6) * 100) / 100),
            );
            // and shaken the seams' whole warning first, never less
            for (const i of groups.get(`straight_${s}`)!) {
                expect(floor.dropAt[i] - floor.dropWarnAt[i]).toBeGreaterThanOrEqual(
                    3 * TICKS_PER_SECOND,
                );
            }
        }
    });

    test("only phase 3's attacks, and phase 4's only in phase 4", () => {
        const names = (phase: number) =>
            ocellus()
                .boss!.attacks.filter((a) => a.weight > 0 && !a.hard && a.phases?.includes(phase))
                .map((a) => a.name)
                .sort();
        expect(names(3)).toEqual(
            [
                "Cleave",
                "Shadow Slash",
                "Soul Siphon",
                "Unleash",
                "Void Bolt",
                "Void Rift",
                "Void Siphon",
            ].sort(),
        );
        expect(names(4)).toEqual(["Soul Siphon", "The Beam", "Void Bolt", "Void Chains"]);
        expect(names(1)).not.toContain("Cleave");
    });

    test("Shadow Slash: a 100 degree wedge 3.2 out; a reaction and a step back clear it", () => {
        const slash = attackNamed("Shadow Slash");
        // From 2 tiles out to 3.2 + 0.35 at 4 tiles a second, after a reaction
        expect(slash.windup - (slash.radius! + 0.35 - 2) / 4).toBeGreaterThanOrEqual(REACT);
        for (const [react, hit] of [
            [Infinity, true],
            [REACT, false],
        ] as const) {
            const sim = createSim();
            const boss = startFight(sim);
            toLatePhase(sim, boss, 3);
            boss.speed = 0;
            const at = from(5, Math.PI / 4);
            boss.x = boss.prevX = at.x;
            boss.y = boss.prevY = at.y;
            const spot = from(7, Math.PI / 4);
            place(sim, spot.x, spot.y);
            use(sim, boss, "Shadow Slash");
            const stood = react === Infinity ? slash.windup + 0.1 : react;
            let got = hitBy(sim, stood);
            const out = Math.SQRT1_2;
            got =
                hitBy(sim, slash.windup + 0.1 - Math.min(stood, slash.windup + 0.1), out, out) ||
                got;
            expect([react, got]).toEqual([react, hit]);
        }
    });

    test("Shadow Slash leaves void cracks across its wedge that hurt for 4 s", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        place(sim, boss.x + 6, boss.y);
        use(sim, boss, "Shadow Slash");
        run(sim, 0.9);
        const cracks = sim.hazards.filter((h) => h.lingerEnd > sim.tick);
        expect(cracks).toHaveLength(3);
        const crack = cracks[1];
        place(sim, crack.x, crack.y);
        expect(hitBy(sim, 1)).toBe(true);
        run(sim, 3.5);
        place(sim, crack.x, crack.y);
        expect(hitBy(sim, 1)).toBe(false);
    });

    test("Cleave: off its strip in time; it shatters the stones it crosses, back 8 s later", () => {
        const cleave = attackNamed("Cleave");
        expect(cleave.windup - (cleave.line!.width / 2 + 0.35) / 4).toBeGreaterThanOrEqual(REACT);
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        // Him on the Heart, the strip down the south seam over both its stones
        boss.x = boss.prevX = M.x;
        boss.y = boss.prevY = M.y;
        place(sim, M.x + 0.3, M.y - 4);
        use(sim, boss, "Cleave");
        run(sim, REACT);
        expect(hitBy(sim, cleave.windup, 1, 0)).toBe(false);
        // Its inner stone, which the strip runs over
        const stones = sim
            .floor!.layout.groups.get("stones_s")!
            .filter((i) => M.y - sim.floor!.tileOf(i).y < 8);
        run(sim, 0.1);
        expect(goneFor(sim, stones)).toBe(true);
        // Missed: his guard's down
        expect(sim.isExposed(boss)).toBe(true);
        run(sim, 7.5);
        expect(goneFor(sim, stones)).toBe(true);
        run(sim, 2);
        expect(noneGone(sim, stones)).toBe(true);
    });

    test("Unleash takes the quadrant you're on, for good; a reaction and a walk to the Heart clear it", () => {
        const unleash = attackNamed("Unleash");
        // At most 6 tiles to the Heart, a stone or a gate
        expect(unleash.windup - 6 / 4).toBeGreaterThanOrEqual(REACT);
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        const spot = from(7, Math.PI / 4);
        place(sim, spot.x, spot.y);
        use(sim, boss, "Unleash");
        const ne = QUADRANT(sim, "ne");
        expect(ne.every((i) => sim.floor!.dropWarnAt[i] !== -1)).toBe(true);
        run(sim, REACT);
        // Up the quadrant's stair onto the Heart (its corner's a ledge)
        const before = sim.player.hp;
        const left =
            walkTo(sim, { x: M.x + 2, y: M.y + 3.4 }) + walkTo(sim, { x: M.x + 2, y: M.y + 1.5 });
        expect(REACT + left).toBeLessThanOrEqual(unleash.windup);
        run(sim, unleash.windup - REACT - left + 0.2);
        expect(sim.player.hp).toBe(before);
        expect(goneFor(sim, ne)).toBe(true);
        run(sim, 20);
        expect(goneFor(sim, ne)).toBe(true);
        expect(sim.unleashesLanded).toBe(1);
    });

    test("Unleash: standing on it, you're hit and put on the nearest floor", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        const spot = from(7, (3 * Math.PI) / 4);
        place(sim, spot.x, spot.y);
        use(sim, boss, "Unleash");
        expect(hitBy(sim, 3.3)).toBe(true);
        const tile = sim.floor!.index(Math.floor(sim.player.x), Math.floor(sim.player.y));
        expect(sim.floor!.isGone(tile, sim.tick)).toBe(false);
    });

    test("Unleash: an anchor on the quadrant holds it, cracked", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        const spot = from(9, -Math.PI / 4);
        place(sim, spot.x, spot.y);
        use(sim, boss, "Unleash");
        run(sim, 1);
        sim.useAbility();
        run(sim, 2.5);
        const se = QUADRANT(sim, "se");
        expect(noneGone(sim, se)).toBe(true);
        expect(se.every((i) => sim.floor!.cracked[i] === 1)).toBe(true);
        expect(sim.unleashesHeld).toBe(1);
    });

    test("Unleash takes two at most, never while only two stand", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        const unleash = attackNamed("Unleash");
        for (const angle of [Math.PI / 4, (3 * Math.PI) / 4]) {
            const spot = from(8, angle);
            place(sim, spot.x, spot.y);
            expect(sim["attackOpen"](boss, unleash)).toBe(true);
            use(sim, boss, "Unleash");
            run(sim, 0.3);
            // Up its stair onto the Heart
            const side = Math.sign(Math.cos(angle));
            const left =
                walkTo(sim, { x: M.x + 2 * side, y: M.y + 3.4 }) +
                walkTo(sim, { x: M.x + 2 * side, y: M.y + 1.5 });
            run(sim, Math.max(0, 3 - left));
            quiet(sim, boss);
        }
        expect(sim.unleashesLanded).toBe(2);
        expect(sim["attackOpen"](boss, unleash)).toBe(false);
        // The north stones, between two quadrants that are gone, went with them
        expect(goneFor(sim, sim.floor!.layout.groups.get("stones_n")!)).toBe(true);
        // and what's left is still joined to the Heart
        const floor = sim.floor!;
        const heart = floor.layout.groups.get("heart")!;
        const islands = ["ne", "nw", "se", "sw"].flatMap(
            (c) => floor.layout.groups.get(`island_${c}`)!,
        );
        expect(floor.cutOff([], [...heart, ...islands])).toEqual([]);
    });

    test("Soul Siphon: half your hitpoints into a fragment, flung across your quadrant; fetched, a quarter more than it took", () => {
        expect(attackNamed("Soul Siphon").siphon!.back).toBe(1.25);
        // Hurt (15 of 25): 7 torn, 8.75 back. Whole: 12 torn, 15 back, but never past the top.
        for (const start of [0.6, 0]) {
            const sim = createSim();
            const boss = startFight(sim);
            toLatePhase(sim, boss, 3);
            boss.speed = 0;
            const spot = from(4, -Math.PI / 4);
            place(sim, spot.x, spot.y);
            const top = sim.player.maxHp;
            expect(top).toBe(25);
            const hp = Math.round(top * start) || top;
            sim.player.hp = hp;
            use(sim, boss, "Soul Siphon");
            run(sim, 1.05);
            const torn = Math.floor(hp / 2);
            expect(sim.player.hp).toBe(hp - torn);
            expect(sim.fragments).toHaveLength(1);
            const fragment = sim.fragments[0];
            expect(QUADRANT(sim, "se")).toContain(tileOf(sim, fragment.x, fragment.y));
            expect(
                Math.hypot(fragment.x - sim.player.x, fragment.y - sim.player.y),
            ).toBeGreaterThan(8);
            run(sim, 1.1);
            const healed = sim.healed;
            place(sim, fragment.x, fragment.y);
            run(sim, 0.05);
            expect(sim.fragments).toHaveLength(0);
            expect(sim.fragmentsCaught).toBe(1);
            expect(sim.player.hp).toBeCloseTo(Math.min(top, hp - torn + torn * 1.25), 5);
            // (counted as healed, what it really gave)
            expect(sim.healed - healed).toBeCloseTo(sim.player.hp - (hp - torn), 5);
            if (start) {
                expect(sim.player.hp).toBeGreaterThan(hp);
            } else {
                expect(sim.player.hp).toBe(top);
            }
        }
    });

    test("Soul Siphon: left, the fragment drifts to him and heals him ten times what it held", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        const at = from(5, Math.PI / 4);
        boss.x = boss.prevX = at.x;
        boss.y = boss.prevY = at.y;
        boss.hp -= 2000;
        const bossHp = boss.hp;
        // Beyond him, out of its way back
        const spot = from(9, Math.PI / 4);
        place(sim, spot.x, spot.y);
        sim.player.hp = 1;
        use(sim, boss, "Soul Siphon");
        run(sim, 1.05);
        // Never the last hitpoint
        expect(sim.fragments).toHaveLength(0);
        expect(sim.player.hp).toBe(1);
        sim.player.hp = 20;
        use(sim, boss, "Soul Siphon");
        run(sim, 1.05);
        const held = sim.fragments[0].hp;
        expect(held).toBe(10);
        run(sim, 40);
        expect(sim.fragmentsLost).toBe(1);
        expect(boss.hp).toBe(bossHp + held * 10);
    });

    test("a drifting fragment is drawn between where it was and where it is (fragmentAt)", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        const at = from(5, Math.PI / 4);
        boss.x = boss.prevX = at.x;
        boss.y = boss.prevY = at.y;
        const spot = from(9, Math.PI / 4);
        place(sim, spot.x, spot.y);
        sim.player.hp = 20;
        use(sim, boss, "Soul Siphon");
        run(sim, 1.05);
        const fragment = sim.fragments[0];
        // Landed, and drifting
        while (sim.tick <= fragment.landTick + 1) {
            sim.step(0, 0);
        }
        const before = { x: fragment.x, y: fragment.y };
        sim.step(0, 0);
        const now = { x: fragment.x, y: fragment.y };
        expect(Math.hypot(now.x - before.x, now.y - before.y)).toBeGreaterThan(0);
        const half = sim.fragmentAt(fragment, sim.tick - 0.5);
        expect(half.x).toBeCloseTo((before.x + now.x) / 2, 6);
        expect(half.y).toBeCloseTo((before.y + now.y) / 2, 6);
        expect(sim.fragmentAt(fragment)).toEqual(now);
    });

    test("a Void Rift lands on a quadrant you're not on and bursts 8 s later, unless shot down", () => {
        for (const shot of [false, true]) {
            const sim = createSim();
            const boss = startFight(sim);
            toLatePhase(sim, boss, 3);
            boss.speed = 0;
            const spot = from(8, -Math.PI / 4);
            place(sim, spot.x, spot.y);
            use(sim, boss, "Void Rift");
            run(sim, 0.9);
            const rift = sim.enemies.find((e) => e.def.id === "ocellus_void_rift" && !e.dead)!;
            expect(rift).toBeDefined();
            run(sim, 1);
            const se = new Set(QUADRANT(sim, "se"));
            expect(se.has(sim.floor!.index(Math.floor(rift.x), Math.floor(rift.y)))).toBe(false);
            // Stood by it as it bursts
            place(sim, rift.x + 1.5, rift.y);
            if (shot) {
                sim.damageEnemy(rift, 200, 0, rift.x, rift.y, 0);
            }
            expect(hitBy(sim, 8)).toBe(!shot);
        }
    });

    test("a Void Siphon heals him unless you stand across its beam", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        boss.hp -= 2000;
        const spot = from(8, -Math.PI / 4);
        place(sim, spot.x, spot.y);
        use(sim, boss, "Void Siphon");
        run(sim, 2);
        const siphon = sim.enemies.find((e) => e.def.id === "ocellus_void_siphon" && !e.dead)!;
        const before = boss.hp;
        run(sim, 3);
        expect(boss.hp).toBeGreaterThan(before);
        // Across its beam, halfway along
        place(sim, (siphon.x + boss.x) / 2, (siphon.y + boss.y) / 2);
        sim.player.hp = 10;
        const healed = boss.hp;
        run(sim, 3);
        expect(boss.hp).toBe(healed);
        expect(sim.player.hp).toBeGreaterThan(10);
    });
});

describe("Ocellus, phase 4", () => {
    const rings = () => ocellus().boss!.phases!.phases[3].rings!;
    const away = (sim: Sim, i: number) => {
        const tile = sim.floor!.tileOf(i);
        return Math.hypot(tile.x + 0.5 - M.x, tile.y + 0.5 - M.y);
    };

    test("Obliteration: all of the Vault but the disc falls for good, the seams in it come back; he rises", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        const floor = sim.floor!;
        const disc = rings().radii[0];
        // The Vault's: the Archive and the Rift, far off, are left as they are
        const vault = new Set(floor.layout.groups.get("vault")!);
        const archive = floor.layout.groups.get("a_centre")!;
        expect(archive.every((i) => !floor.isGone(i, sim.tick))).toBe(true);
        let outside = 0;
        for (let i = 0; i < floor.layout.mask.length; i++) {
            if (!floor.layout.mask[i] || floor.layout.type[i] === TYPE_PILLAR || !vault.has(i)) {
                continue;
            }
            if (away(sim, i) > disc) {
                outside++;
                expect(floor.isGone(i, sim.tick)).toBe(true);
            } else {
                expect(floor.isGone(i, sim.tick)).toBe(false);
            }
        }
        expect(outside).toBeGreaterThan(500);
        // Up over the Heart's middle at its threshold's end, drifting from it since (H9) at its
        // pace, never walking
        const drift = ocellus().boss!.phases!.phases[3].lift!.drift!;
        expect(Math.hypot(boss.x - M.x, boss.y - M.y)).toBeLessThan(drift.speed * 1.6 + 0.05);
        expect(sim.isLifted(boss)).toBe(true);
        expect(boss.speed).toBe(0);
    });

    test("Obliteration takes each slice and straight whole, its pieces staged, none sooner", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        const floor = sim.floor!;
        const start = sim.tick;
        place(sim, M.x, M.y - 3.5);
        toLatePhase(sim, boss, 4);
        // (the straights went at the Sundering, as it staged them)
        for (const unit of floor.def.units!.filter((u) => u.group.startsWith("slice_"))) {
            const firsts = unit.stages.map((stage) => {
                const at = new Set(
                    floor.layout.groups.get(stage.group)!.map((i) => floor.dropAt[i]),
                );
                expect(at.size).toBe(1);
                return [...at][0];
            });
            unit.stages.forEach((stage, k) =>
                expect((firsts[k] - firsts[0]) / TICKS_PER_SECOND).toBeCloseTo(stage.after, 5),
            );
            // Shaking from the start of it: the rim's whole fall in, at the least
            for (const i of floor.layout.groups.get(unit.group)!) {
                expect(floor.dropWarnAt[i]).toBeLessThan(floor.dropAt[i] - 4 * TICKS_PER_SECOND);
                expect(floor.dropWarnAt[i]).toBeGreaterThanOrEqual(start);
            }
        }
    });

    test("a quadrant lost in phase 3 is lost from the disc too", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        const spot = from(7, Math.PI / 4);
        place(sim, spot.x, spot.y);
        use(sim, boss, "Unleash");
        run(sim, 3.2, -1, -1);
        place(sim, M.x, M.y - 4);
        toLatePhase(sim, boss, 4);
        const ne = QUADRANT(sim, "ne").filter((i) => away(sim, i) <= rings().radii[0]);
        expect(ne.length).toBeGreaterThan(0);
        expect(goneFor(sim, ne)).toBe(true);
    });

    test("lifted, he takes a share of a hit; an anchor under him drags him down 4 s, open", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        // (4 from the point under him, wherever he's drifted, H9)
        place(sim, boss.x, boss.y - 4);
        const hp = boss.hp;
        sim.damageEnemy(boss, 400, 0, boss.x, boss.y, 0);
        const lifted = hp - boss.hp;
        expect(lifted).toBeGreaterThan(0);
        sim.useAbility();
        expect(sim.isLifted(boss)).toBe(false);
        expect(sim.isExposed(boss)).toBe(true);
        expect(sim.dragDowns).toBe(1);
        const down = boss.hp;
        sim.damageEnemy(boss, 400, 0, boss.x, boss.y, 0);
        // Grounded and open: his whole over the share, and twice that (give or take what's added
        // to every hit)
        const share = ocellus().boss!.phases!.phases[3].lift!.share;
        const ratio = (down - boss.hp) / lifted;
        expect(ratio).toBeGreaterThan((2 / share) * 0.75);
        expect(ratio).toBeLessThan((2 / share) * 1.25);
        run(sim, 4.1);
        expect(sim.isLifted(boss)).toBe(true);
    });

    test("the void takes a ring every 12 s; a drag-down puts the last back; the Heart's last, and the run's lost", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        quiet(sim, boss);
        const def = rings();
        place(sim, M.x + 0.3, M.y - 2.9);
        const floor = sim.floor!;
        const ring1 = [] as number[];
        for (let i = 0; i < floor.layout.mask.length; i++) {
            const d = away(sim, i);
            if (floor.layout.mask[i] && d > def.radii[1] && d <= def.radii[0]) {
                ring1.push(i);
            }
        }
        const due = boss.bossState!.rings!.dueTick;
        run(sim, (due - sim.tick) / TICKS_PER_SECOND - def.warn - 0.1);
        quiet(sim, boss);
        expect(noneGone(sim, ring1)).toBe(true);
        run(sim, def.warn + 0.2);
        expect(goneFor(sim, ring1)).toBe(true);
        expect(sim.ringsTaken).toBe(1);
        // Drag him down, from under him wherever he's drifted (H9): it's back
        place(sim, boss.x + 0.3, boss.y - 2.4);
        sim.useAbility();
        run(sim, 1);
        expect(noneGone(sim, ring1)).toBe(true);
        expect(sim.ringsBack).toBe(1);
        // Nothing more done: the rings go, then the Heart, and he's ascended
        for (let k = 0; k < 6 && !sim.runOver; k++) {
            quiet(sim, boss);
            run(sim, def.every);
        }
        expect(sim.runOver).toBe(true);
        expect(sim.state).toBe("dead");
        expect(sim.endCause).toBe("ascension");
    });

    test("Void Chains: on your tile, six times; a reaction and a step out of its tile clear each", () => {
        const chains = attackNamed("Void Chains");
        // From its tile's middle, 0.7 + 0.35 out, after a reaction
        expect(chains.windup - (chains.ground!.radius + 0.35) / 4).toBeGreaterThanOrEqual(REACT);
        expect(chains.chain!.times + 1).toBe(6);
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        // North up the west seam's slope west of the Heart (no ledge on the way), never back onto
        // a tile a crash has cracked
        place(sim, M.x - 4, M.y - 3.4);
        use(sim, boss, "Void Chains");
        boss.bossState!.chain = { attack: chains, left: chains.chain!.times };
        const hp = sim.player.hp;
        for (let k = 0; k < 4; k++) {
            // Each link's begun a tick after the last lands
            let mark = sim.hazards.find((h) => h.landTick > sim.tick);
            while (!mark && !sim.runOver) {
                run(sim, 0.02);
                mark = sim.hazards.find((h) => h.landTick > sim.tick);
            }
            expect(mark).toBeDefined();
            const since = (sim.tick - mark!.startTick) / TICKS_PER_SECOND;
            run(sim, REACT - since);
            // Out of its reach, north, before it lands
            const clear = chains.ground!.radius + sim.player.radius + 0.05;
            while (
                Math.hypot(sim.player.x - mark!.x, sim.player.y - mark!.y) < clear &&
                sim.tick < mark!.landTick
            ) {
                sim.step(0, 1);
            }
            run(sim, (mark!.landTick - sim.tick) / TICKS_PER_SECOND);
        }
        expect(sim.player.hp).toBe(hp);
    });

    test("Void Chains: stood still, each crash lands, and its tile cracks", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        place(sim, M.x + 0.5, M.y - 3.5);
        use(sim, boss, "Void Chains");
        expect(hitBy(sim, 1.3)).toBe(true);
        const tile = sim.floor!.index(Math.floor(sim.player.x), Math.floor(sim.player.y));
        expect(sim.floor!.cracked[tile]).toBe(1);
    });

    test("the Beam: from under him through you; a reaction and a sidestep clear it", () => {
        const beam = attackNamed("The Beam");
        expect(beam.windup - (beam.line!.width / 2 + 0.35) / 4).toBeGreaterThanOrEqual(REACT);
        for (const [react, hit] of [
            [Infinity, true],
            [REACT, false],
        ] as const) {
            const sim = createSim();
            const boss = startFight(sim);
            toLatePhase(sim, boss, 4);
            place(sim, M.x, M.y - 4);
            use(sim, boss, "The Beam");
            const stood = react === Infinity ? beam.windup + 0.1 : react;
            let got = hitBy(sim, stood);
            got = hitBy(sim, beam.windup + 0.1 - Math.min(stood, beam.windup + 0.1), 1, 0) || got;
            expect([react, got]).toEqual([react, hit]);
        }
    });

    // ---- H9 (a playtest: "keep running in circles and activating anchor on cooldown") ----

    // A run round the Heart 3 out, the same way round all along, as the playtest's; the way
    // round (1 or -1), and the step that keeps it on its circle
    const loop = (sim: Sim, way: number): [number, number] => {
        const dx = sim.player.x - M.x;
        const dy = sim.player.y - M.y;
        const d = Math.hypot(dx, dy);
        const back = (3 - d) * 0.8;
        const mx = (-dy / d) * way + (dx / d) * back;
        const my = (dx / d) * way + (dy / d) * back;
        const length = Math.hypot(mx, my);
        return [mx / length, my / length];
    };
    // Void Chains begun as a fight begins them: its chain's links to come first
    const chainsNow = (sim: Sim, boss: Enemy) => {
        const chains = attackNamed("Void Chains");
        boss.bossState!.chain = { attack: chains, left: chains.chain!.times };
        use(sim, boss, "Void Chains");
    };
    // Through a chain of Void Chains, moving as told each tick: each mark, where the hero's tile
    // was as it was laid, and whether it caught them as it landed
    const throughChains = (sim: Sim, boss: Enemy, move: (mark?: number) => [number, number]) => {
        const chains = attackNamed("Void Chains");
        const marks: {
            x: number;
            y: number;
            startTick: number;
            landTick: number;
            fromX: number;
            fromY: number;
            standing: boolean;
            caught?: boolean;
        }[] = [];
        const seen = new Set<number>();
        chainsNow(sim, boss);
        for (let t = 0; t < 9 * TICKS_PER_SECOND && !sim.runOver; t++) {
            for (const h of sim.hazards) {
                if (h.attack === chains && !seen.has(h.uid)) {
                    seen.add(h.uid);
                    const i = sim.floor!.index(Math.floor(h.x), Math.floor(h.y));
                    marks.push({
                        x: h.x,
                        y: h.y,
                        startTick: h.startTick,
                        landTick: h.landTick,
                        fromX: Math.floor(sim.player.x) + 0.5,
                        fromY: Math.floor(sim.player.y) + 0.5,
                        standing: sim.floor!.isStanding(i) && sim.floor!.dropWarnAt[i] === -1,
                    });
                }
            }
            for (const mark of marks) {
                if (mark.caught === undefined && sim.tick === mark.landTick - 1) {
                    const d = Math.hypot(sim.player.x - mark.x, sim.player.y - mark.y);
                    mark.caught = d < chains.ground!.radius + sim.player.radius;
                }
            }
            const led = marks.findIndex((m, k) => k % 2 === 1 && m.landTick > sim.tick);
            const [mx, my] = move(led < 0 ? undefined : led);
            sim.step(mx, my);
            boss.attackCooldown = Math.max(boss.attackCooldown, 1);
            if (boss.bossState!.windup?.attack.name === "The Beam") {
                boss.bossState!.windup = undefined;
            }
        }
        return marks;
    };

    test("Void Chains, led: running, every other crash is on where your way takes you as it lands, on floor, its full warning", () => {
        const chains = attackNamed("Void Chains");
        const spots = chains.ground!.spots[0];
        const lead = spots.shape === "tile" ? spots.lead! : undefined;
        expect(lead).toBeDefined();
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        place(sim, M.x, M.y - 3);
        run(sim, 0.6, ...loop(sim, 1));
        const marks = throughChains(sim, boss, () => loop(sim, 1));
        expect(marks).toHaveLength(chains.chain!.times + 1);
        for (const [k, mark] of marks.entries()) {
            // Every one its full warning, on floor that's there and staying
            expect((mark.landTick - mark.startTick) / TICKS_PER_SECOND).toBeCloseTo(
                chains.windup,
                5,
            );
            expect(mark.standing).toBe(true);
            const off = Math.hypot(mark.x - mark.fromX, mark.y - mark.fromY);
            if (k % lead!.every === lead!.every - 1) {
                // Ahead of you, as far as your way takes you in its warning, no further than most
                expect(off).toBeGreaterThanOrEqual(1);
                expect(off).toBeLessThanOrEqual(lead!.most + Math.SQRT1_2);
            } else {
                expect(off).toBe(0);
            }
        }
        // The loop runs into the led ones, and never into one on the tile it left
        const led = marks.filter((_, k) => k % 2 === 1);
        expect(led.filter((m) => m.caught).length).toBeGreaterThanOrEqual(2);
        expect(marks.filter((m, k) => k % 2 === 0 && m.caught)).toHaveLength(0);
    });

    test("Void Chains, led: a reaction and a turn back as each led one's shown clears them all", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        place(sim, M.x, M.y - 3);
        run(sim, 0.6, ...loop(sim, 1));
        let way = 1;
        let turnedFor = -1;
        const marks = throughChains(sim, boss, (led) => {
            // A quarter of a second after it's shown, the other way round
            const mark = led === undefined ? undefined : led;
            if (mark !== undefined && mark !== turnedFor) {
                const shown = sim.hazards.filter((h) => h.attack.name === "Void Chains");
                const newest = shown[shown.length - 1];
                if (newest && sim.tick - newest.startTick >= REACT * TICKS_PER_SECOND) {
                    way = -way;
                    turnedFor = mark;
                }
            }
            return loop(sim, way);
        });
        expect(marks.length).toBe(6);
        expect(marks.filter((m) => m.caught)).toHaveLength(0);
    });

    test("up, he drifts: away from you round the disc, over floor that holds round him all along as the rings go", () => {
        const drift = ocellus().boss!.phases!.phases[3].lift!.drift!;
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        quiet(sim, boss);
        place(sim, M.x, M.y - 2.5);
        const floor = sim.floor!;
        let farthest = 0;
        let apart = 0;
        let ticks = 0;
        let shaking = 0;
        // Through the rings, down to the Heart and his ascension (the player near its middle)
        for (let t = 0; t < 40 * TICKS_PER_SECOND && !sim.runOver; t++) {
            const before = { x: boss.x, y: boss.y };
            sim.step(0, 0);
            quiet(sim, boss);
            const moved = Math.hypot(boss.x - before.x, boss.y - before.y);
            expect(moved).toBeLessThanOrEqual((drift.speed / TICKS_PER_SECOND) * 1.01);
            const i = floor.index(Math.floor(boss.x), Math.floor(boss.y));
            // Never over the void: over floor that's there and, but as the last ring's going
            // under him on his way back to the Heart, staying
            if (sim.runOver) {
                // (the Heart gone, he's ascended)
                break;
            }
            expect(floor.layout.mask[i] === 1 && !floor.isGone(i, sim.tick)).toBe(true);
            if (floor.dropWarnAt[i] !== -1) {
                shaking++;
                expect(floor.dropAt[i] - sim.tick).toBeGreaterThan(0);
            }
            farthest = Math.max(farthest, Math.hypot(boss.x - M.x, boss.y - M.y));
            apart += Math.hypot(boss.x - sim.player.x, boss.y - sim.player.y);
            ticks++;
        }
        // Over floor shaking under him only as the last of it goes (the Heart, his ascension)
        expect(shaking / TICKS_PER_SECOND).toBeLessThanOrEqual(rings().warn + 0.05);
        // Off the middle, to the far side from you
        expect(farthest).toBeGreaterThan(drift.radius - 0.3);
        expect(apart / ticks).toBeGreaterThan(4);
        // With only the Heart's middle left round him, he's back over it
        expect(sim.endCause).toBe("ascension");
        expect(Math.hypot(boss.x - M.x, boss.y - M.y)).toBeLessThan(0.5);
    });

    test("the drag-down's from the point under him, wherever he's drifted: in its reach of that", () => {
        const lift = ocellus().boss!.phases!.phases[3].lift!;
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        quiet(sim, boss);
        place(sim, M.x, M.y - 3);
        run(sim, 3);
        expect(Math.hypot(boss.x - M.x, boss.y - M.y)).toBeGreaterThan(2);
        // Out past its reach of him, though within it of the Heart's middle: nothing
        const ux = (boss.x - M.x) / Math.hypot(boss.x - M.x, boss.y - M.y);
        const uy = (boss.y - M.y) / Math.hypot(boss.x - M.x, boss.y - M.y);
        place(sim, boss.x - ux * (lift.reach + 0.4), boss.y - uy * (lift.reach + 0.4));
        expect(Math.hypot(sim.player.x - M.x, sim.player.y - M.y)).toBeLessThan(lift.reach);
        sim.useAbility();
        expect(sim.isLifted(boss)).toBe(true);
        // Within it of him: dragged down where he is, and grounded there
        sim.heroes[0].abilityReadyTick = 0;
        sim.anchors = [];
        place(sim, boss.x - ux * (lift.reach - 0.4), boss.y - uy * (lift.reach - 0.4));
        const at = { x: boss.x, y: boss.y };
        sim.useAbility();
        expect(sim.isLifted(boss)).toBe(false);
        run(sim, lift.seconds - 0.5);
        expect(Math.hypot(boss.x - at.x, boss.y - at.y)).toBeLessThan(1e-6);
    });

    test("dragged down, he strikes back: a ring out from where he lands, shown 1 s, gaps evenly round with you halfway between two", () => {
        const shock = attackNamed(ocellus().boss!.phases!.phases[3].lift!.land!);
        const ring = shock.discharge!;
        // At 3 tiles out, from halfway between two gaps to inside one (its half less the body's),
        // after a reaction, before the ring's out to you
        const into =
            2 *
            3 *
            Math.sin(
                (Math.PI / ring.gaps - (ring.gapWidth * Math.PI) / 360 + Math.asin(0.35 / 3)) / 2,
            );
        expect(REACT + into / 4).toBeLessThan(shock.windup + (3 - ring.from - 0.85) / ring.speed);
        for (const dodge of [false, true]) {
            const sim = createSim();
            const boss = startFight(sim);
            toLatePhase(sim, boss, 4);
            quiet(sim, boss);
            place(sim, M.x, M.y - 3);
            run(sim, 2);
            place(sim, boss.x, boss.y - 3);
            sim.useAbility();
            const wave = sim.discharges.find((d) => d.attack === shock)!;
            expect(wave).toBeDefined();
            expect(sim.landShocks).toBe(1);
            expect([wave.x, wave.y]).toEqual([boss.x, boss.y]);
            expect((wave.startTick - wave.warnTick!) / TICKS_PER_SECOND).toBeCloseTo(
                shock.windup,
                5,
            );
            expect(wave.gaps).toHaveLength(ring.gaps);
            // You halfway between two of them: out of every gap where you stand
            const yours = Math.atan2(sim.player.y - wave.y, sim.player.x - wave.x);
            const offs = wave.gaps.map((g) =>
                Math.abs(Math.atan2(Math.sin(yours - g), Math.cos(yours - g))),
            );
            expect(Math.min(...offs)).toBeCloseTo(Math.PI / ring.gaps, 5);
            const p = sim.player;
            expect(sim.inDischargeGap(shock, wave.gaps, wave, p.x, p.y, p.radius)).toBe(false);
            const hp = p.hp;
            if (dodge) {
                run(sim, REACT);
                const gap = wave.gaps[offs.indexOf(Math.min(...offs))];
                const d = Math.hypot(p.x - wave.x, p.y - wave.y);
                walkTo(sim, { x: wave.x + Math.cos(gap) * d, y: wave.y + Math.sin(gap) * d });
                expect(sim.inDischargeGap(shock, wave.gaps, wave, p.x, p.y, p.radius)).toBe(true);
            }
            run(sim, shock.windup + (ring.to - ring.from) / ring.speed + 0.2);
            expect([dodge, p.hp < hp]).toEqual([dodge, !dodge]);
        }
    });

    test("his death: the floor comes back from the Heart out, and the run's won", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        sim.useAbility();
        sim.damageEnemy(boss, 1e6, 0, boss.x, boss.y, 0);
        expect(boss.dead).toBe(true);
        run(sim, ocellus().boss!.fallSeconds! + 0.5);
        expect(sim.state).toBe("victory");
        const floor = sim.floor!;
        const platform = floor.layout.groups.get("quadrant_ne")!;
        expect(noneGone(sim, platform)).toBe(true);
    });
});

// ---- Hard mode, rewards and a dev's way through the phases ----

describe("hard mode", () => {
    test("the void takes a ring every 10 s, not 12", () => {
        for (const [hard, every] of [
            [false, 12],
            [true, 10],
        ] as const) {
            const sim = createSim(1, hard);
            const boss = startFight(sim);
            toLatePhase(sim, boss, 4);
            quiet(sim, boss);
            place(sim, M.x + 0.3, M.y - 2.9);
            const first = boss.bossState!.rings!.dueTick;
            run(sim, (first - sim.tick) / TICKS_PER_SECOND + 0.1);
            quiet(sim, boss);
            expect([hard, (boss.bossState!.rings!.dueTick - first) / TICKS_PER_SECOND]).toEqual([
                hard,
                every,
            ]);
        }
    });

    test("the Void Augmenter, his only on hard mode: while it's up, he attacks 15% quicker", () => {
        const augmenter = attackNamed("Void Augmenter");
        expect(augmenter.hard).toBe(true);
        expect(augmenter.phases).toEqual([3]);
        // Never chosen on normal: only by name
        const gap = (hard: boolean, up: boolean) => {
            const sim = createSim(1, hard);
            const boss = startFight(sim);
            toLatePhase(sim, boss, 3);
            boss.speed = 0;
            place(sim, M.x + 0.3, M.y - 8);
            if (up) {
                use(sim, boss, "Void Augmenter");
                run(sim, 2);
                expect(
                    sim.enemies.some((e) => e.def.id === "ocellus_void_augmenter" && !e.dead),
                ).toBe(true);
            }
            quiet(sim, boss);
            sim["startBossAttack"](boss, attackNamed("Earth"));
            return boss.attackCooldown;
        };
        expect(gap(true, true) / gap(true, false)).toBeCloseTo(0.85, 1);
    });

    test("Orion: 1 in 10 for killing him, always on hard; he follows you after", () => {
        const orion = TROPHY_BY_ID.get("orion")!;
        expect(orion.objId).toBe(34646);
        expect(orion.from).toEqual({
            kind: "boss",
            enemyId: OCELLUS_ID,
            mapId: OCELLUS_ID,
            chance: 1 / 10,
            hardChance: 1,
        });
        expect(PET_BY_ID.get("orion")).toEqual({
            id: "orion",
            npcId: 16631,
            idleSeq: 14882,
            walkSeq: 14883,
        });
    });
});

// ---- The Soul Siphon's fragment, always where you can walk to it (H10, the design's 16.17) ----

// The floor walked to on foot from some tiles (indices): there (shaking or not), nothing solid on
// it, 4-way and never up or down a ledge, through open gates
function walkedFrom(sim: Sim, seeds: number[]): Set<number> {
    const floor = sim.floor!;
    const open = (i: number) => {
        if (i < 0 || !floor.layout.mask[i] || floor.isGone(i, sim.tick)) {
            return false;
        }
        const tile = floor.tileOf(i);
        return !sim.grid.isSolid(tile.x, tile.y);
    };
    const gates = new Map<number, number>();
    for (const portal of sim.portals) {
        if (portal.kind === "gate" && sim.portalUsable(portal)) {
            const [a, b] = [portal.a, portal.b].map((m) =>
                floor.index(Math.floor(m.x + m.nx * 0.7), Math.floor(m.y + m.ny * 0.7)),
            );
            gates.set(a, b);
            gates.set(b, a);
        }
    }
    const seen = new Set(seeds.filter(open));
    const queue = [...seen];
    while (queue.length > 0) {
        const i = queue.pop()!;
        const x = i % floor.sizeX;
        const y = Math.floor(i / floor.sizeX);
        const near = [
            x + 1 < floor.sizeX ? i + 1 : -1,
            x > 0 ? i - 1 : -1,
            y + 1 < floor.sizeY ? i + floor.sizeX : -1,
            y > 0 ? i - floor.sizeX : -1,
        ].filter((n) => n >= 0 && !floor.ledgeBetween(i, n));
        const twin = gates.get(i);
        for (const n of twin === undefined ? near : [...near, twin]) {
            if (!seen.has(n) && open(n)) {
                seen.add(n);
                queue.push(n);
            }
        }
    }
    return seen;
}

// From where the player stands: the tiles under them
function walkedByPlayer(sim: Sim): Set<number> {
    const floor = sim.floor!;
    const { x, y, radius } = sim.player;
    const seeds: number[] = [];
    for (let ty = Math.floor(y) - 1; ty <= Math.floor(y) + 1; ty++) {
        for (let tx = Math.floor(x) - 1; tx <= Math.floor(x) + 1; tx++) {
            const nx = Math.max(tx, Math.min(tx + 1, x));
            const ny = Math.max(ty, Math.min(ty + 1, y));
            if (Math.hypot(nx - x, ny - y) <= radius) {
                seeds.push(floor.index(tx, ty));
            }
        }
    }
    return walkedFrom(sim, seeds);
}

// Whether a fragment at a point can be walked into from that floor
function fetchable(sim: Sim, walked: Set<number>, at: { x: number; y: number }): boolean {
    const floor = sim.floor!;
    const reach = attackNamed("Soul Siphon").siphon!.reach + sim.player.radius - 0.05;
    for (const i of walked) {
        const tile = floor.tileOf(i);
        const nx = Math.max(tile.x, Math.min(tile.x + 1, at.x));
        const ny = Math.max(tile.y, Math.min(tile.y + 1, at.y));
        if (Math.hypot(nx - at.x, ny - at.y) <= reach) {
            return true;
        }
    }
    return false;
}

// Steps till the boss tears a fragment out (at most so long): it, flung, or undefined
function tear(sim: Sim, seconds = 1.5, moveX = 0, moveY = 0) {
    const before = new Set(sim.fragments.map((f) => f.uid));
    for (let k = 0; k < seconds * TICKS_PER_SECOND; k++) {
        sim.step(moveX, moveY);
        const torn = sim.fragments.find((f) => !before.has(f.uid));
        if (torn) {
            return torn;
        }
    }
    return undefined;
}

// Where a fragment's flung checks out: standing and staying floor the player can walk to now
function expectFlungWell(sim: Sim, fragment: Sim["fragments"][number]): void {
    const floor = sim.floor!;
    const i = floor.index(Math.floor(fragment.x), Math.floor(fragment.y));
    expect(floor.isStanding(i)).toBe(true);
    expect(floor.dropWarnAt[i]).toBe(-1);
    expect(walkedByPlayer(sim).has(i)).toBe(true);
}

describe("the Soul Siphon's fragment, always where you can walk to it", () => {
    test("with a quadrant fallen, it's flung only to floor you can walk to, standing and not shaking", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        // The north-east unleashed, and gone (as Unleash's own test walks off it)
        place(sim, from(7, Math.PI / 4).x, from(7, Math.PI / 4).y);
        use(sim, boss, "Unleash");
        run(sim, REACT);
        walkTo(sim, { x: M.x + 2, y: M.y + 3.4 });
        walkTo(sim, { x: M.x + 2, y: M.y + 1.5 });
        run(sim, 3);
        quiet(sim, boss);
        const ne = QUADRANT(sim, "ne");
        expect(goneFor(sim, ne)).toBe(true);
        let flung = 0;
        for (const angle of [-Math.PI / 4, (-3 * Math.PI) / 4, (3 * Math.PI) / 4, Math.PI / 2, 0]) {
            for (const distance of [3, 6, 9]) {
                const spot = from(distance, angle);
                const i = tileOf(sim, spot.x, spot.y);
                if (
                    !sim.floor!.isStanding(i) ||
                    sim.grid.isSolid(Math.floor(spot.x), Math.floor(spot.y))
                ) {
                    continue;
                }
                sim.fragments = [];
                place(sim, spot.x, spot.y);
                sim.player.hp = sim.player.maxHp;
                use(sim, boss, "Soul Siphon");
                const fragment = tear(sim)!;
                expect(fragment).toBeDefined();
                expectFlungWell(sim, fragment);
                expect(ne).not.toContain(tileOf(sim, fragment.x, fragment.y));
                flung++;
            }
        }
        expect(flung).toBeGreaterThanOrEqual(8);
        // and with the south-west shaking to a second unleash, you on it: not there either
        sim.fragments = [];
        const sw = from(8, (-3 * Math.PI) / 4);
        place(sim, sw.x, sw.y);
        use(sim, boss, "Unleash");
        run(sim, 0.2);
        sim.player.hp = sim.player.maxHp;
        use(sim, boss, "Soul Siphon");
        const fragment = tear(sim)!;
        expectFlungWell(sim, fragment);
        expect(QUADRANT(sim, "sw")).not.toContain(tileOf(sim, fragment.x, fragment.y));
    });

    test("a quadrant going under a fragment that's landed: it's flung on to floor you can walk to", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        // Him across the Heart from it, so its way back crosses the seams' void
        const at = from(7, (-3 * Math.PI) / 4);
        boss.x = boss.prevX = at.x;
        boss.y = boss.prevY = at.y;
        const spot = from(7, -Math.PI / 4);
        place(sim, spot.x, spot.y);
        use(sim, boss, "Soul Siphon");
        const fragment = tear(sim)!;
        run(sim, 1.05);
        // Laid on the north-east, where you then stand as he unleashes it
        const ne = QUADRANT(sim, "ne");
        const on = from(8, Math.PI / 4);
        fragment.x = on.x;
        fragment.y = on.y;
        place(sim, on.x - 2, on.y - 1);
        sim.player.hp = sim.player.maxHp;
        use(sim, boss, "Unleash");
        expect(ne.every((i) => sim.floor!.dropWarnAt[i] !== -1)).toBe(true);
        let flown = 0;
        for (let k = 0; k < 4 * TICKS_PER_SECOND && sim.fragments.length > 0; k++) {
            sim.step(0, 0);
            if (sim.tick < fragment.landTick) {
                flown++;
                continue;
            }
            const i = tileOf(sim, fragment.x, fragment.y);
            expect(sim.floor!.isGone(i, sim.tick)).toBe(false);
            expect(sim.floor!.dropWarnAt[i]).toBe(-1);
            expect(ne).not.toContain(i);
        }
        expect(flown).toBeGreaterThan(0);
        expect(goneFor(sim, ne)).toBe(true);
        // You, put on the nearest floor as it fell: it's still there to walk to
        expect(sim.fragments).toHaveLength(1);
        expect(fetchable(sim, walkedByPlayer(sim), fragment)).toBe(true);
    });

    test("flung to an island, it comes back through its gate, over floor all the way", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const gate = toIslands(sim, boss);
        boss.speed = 0;
        const island = sim.floor!.layout.groups.get(gate.island!)!;
        // On the island (since H11 it's flung to the island you're on in phase 3), then across
        // the Heart from it, on the far side of its quadrant, out of its way
        walkInto(sim, gate.a);
        use(sim, boss, "Soul Siphon");
        const fragment = tear(sim)!;
        const islands = new Set(
            ["ne", "nw", "se", "sw"].flatMap((c) => sim.floor!.layout.groups.get(`island_${c}`)!),
        );
        expect(islands.has(tileOf(sim, fragment.x, fragment.y))).toBe(true);
        expectFlungWell(sim, fragment);
        const tile = sim.floor!.tileOf(island[Math.floor(island.length / 2)]);
        const angle = Math.atan2(tile.y + 0.5 - M.y, tile.x + 0.5 - M.x) + Math.PI;
        const spot = from(8, angle);
        place(sim, spot.x, spot.y);
        let off = false;
        for (let k = 0; k < 40 * TICKS_PER_SECOND && sim.fragments.length > 0; k++) {
            run(sim, 1 / TICKS_PER_SECOND);
            if (sim.tick < fragment.landTick || sim.fragments.length === 0) {
                continue;
            }
            const i = tileOf(sim, fragment.x, fragment.y);
            expect(sim.floor!.isStanding(i)).toBe(true);
            off ||= !islands.has(i);
        }
        // Off the island by its gate, and on to him
        expect(off).toBe(true);
        expect(sim.fragments).toHaveLength(0);
        expect(sim.fragmentsLost).toBe(1);
    });

    test("in phase 4, with a ring gone: on what's left, never on a ring about to shake", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        const def = ocellus().boss!.phases!.phases[3].rings!;
        const away = (i: number) => {
            const tile = sim.floor!.tileOf(i);
            return Math.hypot(tile.x + 0.5 - M.x, tile.y + 0.5 - M.y);
        };
        // A ring taken (after two more, the next's all that's left: the Heart's, the last)
        for (let k = 0; k < 1; k++) {
            quiet(sim, boss);
            place(sim, M.x + 0.3, M.y - 1.2);
            run(sim, (boss.bossState!.rings!.dueTick - sim.tick) / TICKS_PER_SECOND + 0.1);
        }
        expect(sim.ringsTaken).toBe(1);
        quiet(sim, boss);
        for (const angle of [0, Math.PI / 2, Math.PI, (-3 * Math.PI) / 4]) {
            for (const shakesIn of [10, 2]) {
                const rings = boss.bossState!.rings!;
                rings.dueTick = sim.tick + Math.round((def.warn + shakesIn) * TICKS_PER_SECOND);
                sim.fragments = [];
                const spot = from(2.4, angle);
                place(sim, spot.x, spot.y);
                sim.player.hp = sim.player.maxHp;
                use(sim, boss, "Soul Siphon");
                const fragment = tear(sim)!;
                expectFlungWell(sim, fragment);
                const d = away(tileOf(sim, fragment.x, fragment.y));
                expect(d).toBeLessThanOrEqual(def.radii[1]);
                // The next ring's to shake before it could be fetched: inside it
                if (shakesIn === 2) {
                    expect(d).toBeLessThanOrEqual(def.radii[2]);
                }
                quiet(sim, boss);
            }
        }
    });

    test("a sweep: siphon after siphon in phases 3 and 4, played; every fragment flung to and staying on floor you can walk to", () => {
        const siphon = attackNamed("Soul Siphon");
        let torn = 0;
        let torn4 = 0;
        let ticks = 0;
        for (const seed of [1, 2, 3, 4, 5, 6]) {
            const sim = createSim(seed);
            const boss = startFight(sim);
            toLatePhase(sim, boss, 3);
            // Low in the phase, for his Unleashes
            boss.hp = Math.round(boss.maxHp * (until(2) + 0.04));
            boss.attackCooldown = 0;
            const seen = new Set<number>();
            let due = 0;
            const play = (seconds: number) => {
                for (let k = 0; k < seconds * TICKS_PER_SECOND && !sim.runOver; k++) {
                    sim.player.hp = sim.player.maxHp;
                    // A siphon every 3 s, as soon as he's free, besides his own
                    const state = boss.bossState!;
                    if (sim.tick >= due && !state.windup && !state.chain && !state.follow) {
                        sim["startBossAttack"](boss, siphon);
                        due = sim.tick + 3 * TICKS_PER_SECOND;
                    }
                    anchorPress(sim);
                    const move = anchorFightMove(sim, boss) ?? { x: 0, y: 0 };
                    sim.step(move.x, move.y);
                    // (the Heart's own ring shaking, the last: none of the floor's to stay, and
                    // the run's lost as it falls)
                    const rings = boss.bossState!.rings;
                    const def = ocellus().boss!.phases!.phases[3].rings!;
                    if (
                        rings &&
                        rings.next >= def.radii.length - 1 &&
                        sim.tick >= rings.dueTick - def.warn * TICKS_PER_SECOND
                    ) {
                        break;
                    }
                    const walked = walkedByPlayer(sim);
                    // (cut off a moment on stones a Cleave's shattered round them: not the fragment's doing)
                    const heart = tileOf(sim, M.x, M.y);
                    for (const fragment of sim.fragments) {
                        if (!seen.has(fragment.uid)) {
                            seen.add(fragment.uid);
                            torn++;
                            torn4 += state.phase!.index === 3 ? 1 : 0;
                            const i = tileOf(sim, fragment.x, fragment.y);
                            expect(sim.floor!.isStanding(i)).toBe(true);
                            expect(walked.has(i)).toBe(true);
                        }
                        if (sim.tick < fragment.landTick) {
                            continue;
                        }
                        ticks++;
                        const i = tileOf(sim, fragment.x, fragment.y);
                        expect(sim.floor!.isStanding(i)).toBe(true);
                        if (walked.has(heart)) {
                            expect(fetchable(sim, walked, fragment)).toBe(true);
                        }
                    }
                }
            };
            play(60);
            expect(sim.runOver).toBe(false);
            toPhase(sim, boss, 4);
            run(sim, 1.5);
            boss.attackCooldown = 0;
            play(36);
        }
        expect(torn).toBeGreaterThanOrEqual(100);
        expect(torn4).toBeGreaterThanOrEqual(30);
        expect(ticks).toBeGreaterThan(300 * TICKS_PER_SECOND);
    }, 120_000);
});

// ---- The Soul Siphon's fragment, on the quadrant you're on (H11, the design's 16.18) ----

const CORNER_ANGLE: Record<string, number> = {
    ne: Math.PI / 4,
    nw: (3 * Math.PI) / 4,
    se: -Math.PI / 4,
    sw: (-3 * Math.PI) / 4,
};
const CORNERS = ["ne", "nw", "se", "sw"];

// A quadrant unleashed and fallen for good, you off it on the Heart meanwhile
function unleashQuadrant(sim: Sim, boss: Enemy, corner: string): void {
    const on = from(7, CORNER_ANGLE[corner]);
    place(sim, on.x, on.y);
    use(sim, boss, "Unleash");
    place(sim, M.x, M.y);
    run(sim, attackNamed("Unleash").windup + 0.5);
    quiet(sim, boss);
    expect(goneFor(sim, QUADRANT(sim, corner))).toBe(true);
}

// Steps on foot from where the player stands to each tile they can walk to (4-way, never up or
// down a ledge, through open gates), never off within when it's given
function walkSteps(sim: Sim, within?: Set<number>): Map<number, number> {
    const floor = sim.floor!;
    const open = (i: number) => {
        if (i < 0 || !floor.layout.mask[i] || floor.isGone(i, sim.tick)) {
            return false;
        }
        const tile = floor.tileOf(i);
        return !sim.grid.isSolid(tile.x, tile.y) && (!within || within.has(i));
    };
    const gates = new Map<number, number>();
    for (const portal of sim.portals) {
        if (portal.kind === "gate" && sim.portalUsable(portal)) {
            const [a, b] = [portal.a, portal.b].map((m) =>
                floor.index(Math.floor(m.x + m.nx * 0.7), Math.floor(m.y + m.ny * 0.7)),
            );
            gates.set(a, b);
            gates.set(b, a);
        }
    }
    const steps = new Map<number, number>();
    const queue = [tileOf(sim, sim.player.x, sim.player.y)].filter(open);
    queue.forEach((i) => steps.set(i, 0));
    for (let head = 0; head < queue.length; head++) {
        const i = queue[head];
        const x = i % floor.sizeX;
        const y = Math.floor(i / floor.sizeX);
        const near = [
            x + 1 < floor.sizeX ? i + 1 : -1,
            x > 0 ? i - 1 : -1,
            y + 1 < floor.sizeY ? i + floor.sizeX : -1,
            y > 0 ? i - floor.sizeX : -1,
        ].filter((n) => n >= 0 && !floor.ledgeBetween(i, n));
        const twin = gates.get(i);
        for (const n of twin === undefined ? near : [...near, twin]) {
            if (!steps.has(n) && open(n)) {
                steps.set(n, steps.get(i)! + 1);
                queue.push(n);
            }
        }
    }
    return steps;
}

// The quadrant a tile's in, if any
const quadrantOf = (sim: Sim, i: number) => CORNERS.find((c) => QUADRANT(sim, c).includes(i));

// The quadrants standing and not shaking, nearest on foot first: each with its steps
function nearestQuadrants(sim: Sim): { corner: string; steps: number }[] {
    const steps = walkSteps(sim);
    const floor = sim.floor!;
    return CORNERS.map((corner) => ({
        corner,
        steps: Math.min(
            ...QUADRANT(sim, corner)
                .filter((i) => floor.isStanding(i) && steps.has(i))
                .map((i) => steps.get(i)!),
        ),
    }))
        .filter((q) => Number.isFinite(q.steps))
        .sort((a, b) => a.steps - b.steps);
}

// A siphon torn from where the player stands, at their full hitpoints: its fragment
function siphonHere(sim: Sim, boss: Enemy, x: number, y: number) {
    sim.fragments = [];
    place(sim, x, y);
    sim.player.hp = sim.player.maxHp;
    use(sim, boss, "Soul Siphon");
    return tear(sim);
}

describe("the Soul Siphon's fragment, on the quadrant you're on (phase 3)", () => {
    test("the designer's case: the north-east and south-west gone, you on the south-east: it's on the far side of the south-east, walked to without leaving it", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        unleashQuadrant(sim, boss, "ne");
        unleashQuadrant(sim, boss, "sw");
        // Him on the north-west, across the Heart
        const at = from(7, CORNER_ANGLE.nw);
        boss.x = boss.prevX = at.x;
        boss.y = boss.prevY = at.y;
        const se = new Set(QUADRANT(sim, "se"));
        const heart = new Set(sim.floor!.layout.groups.get("heart")!);
        let flung = 0;
        for (const turn of [0, -0.35, 0.35]) {
            for (const distance of [4, 7, 10, 12]) {
                const spot = from(distance, CORNER_ANGLE.se + turn);
                const i = tileOf(sim, spot.x, spot.y);
                if (!se.has(i) || sim.grid.isSolid(Math.floor(spot.x), Math.floor(spot.y))) {
                    continue;
                }
                const fragment = siphonHere(sim, boss, spot.x, spot.y)!;
                expect(fragment).toBeDefined();
                const at = tileOf(sim, fragment.x, fragment.y);
                expect(se.has(at)).toBe(true);
                expectFlungWell(sim, fragment);
                // Walked to without leaving the south-east: never across the Heart, nor past him
                const within = walkSteps(sim, se);
                expect(within.has(at)).toBe(true);
                expect(heart.has(at)).toBe(false);
                // and the far side of it from you
                const away = (j: number) => {
                    const tile = sim.floor!.tileOf(j);
                    return Math.hypot(tile.x + 0.5 - spot.x, tile.y + 0.5 - spot.y);
                };
                const farthest = Math.max(...[...within.keys()].map(away));
                expect(away(at)).toBeGreaterThan(farthest - 1.5);
                flung++;
            }
        }
        expect(flung).toBeGreaterThanOrEqual(8);
    });

    test("on any quadrant standing, on that one", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        for (const corner of CORNERS) {
            for (const distance of [5, 9]) {
                const spot = from(distance, CORNER_ANGLE[corner] + 0.2);
                const fragment = siphonHere(sim, boss, spot.x, spot.y)!;
                expect(quadrantOf(sim, tileOf(sim, fragment.x, fragment.y))).toBe(corner);
                expectFlungWell(sim, fragment);
            }
        }
    });

    test("on the Heart or a stepping stone: the nearest quadrant standing you walk to", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        const floor = sim.floor!;
        const heart = floor.layout.groups.get("heart")!;
        const stones = floor.layout.groups.get("stones")!;
        const check = (i: number) => {
            const tile = floor.tileOf(i);
            const fragment = siphonHere(sim, boss, tile.x + 0.5, tile.y + 0.5)!;
            expect(fragment).toBeDefined();
            expectFlungWell(sim, fragment);
            const nearest = nearestQuadrants(sim);
            const corner = quadrantOf(sim, tileOf(sim, fragment.x, fragment.y));
            expect(corner).toBeDefined();
            expect(nearest.find((q) => q.corner === corner)!.steps).toBe(nearest[0].steps);
            return corner;
        };
        // The Heart's corner tile nearest each quadrant: that quadrant
        for (const corner of CORNERS) {
            const dir = { x: Math.cos(CORNER_ANGLE[corner]), y: Math.sin(CORNER_ANGLE[corner]) };
            const toward = (i: number) => {
                const tile = floor.tileOf(i);
                return (tile.x + 0.5 - M.x) * dir.x + (tile.y + 0.5 - M.y) * dir.y;
            };
            const i = heart.reduce((a, b) => (toward(b) > toward(a) ? b : a));
            expect(check(i)).toBe(corner);
        }
        // Stones, a few of each seam's
        let stood = 0;
        for (const [k, i] of stones.entries()) {
            if (k % 5 === 0 && floor.isStanding(i)) {
                check(i);
                stood++;
            }
        }
        expect(stood).toBeGreaterThanOrEqual(6);
        // With the north-east and south-west gone, the Heart's north-east corner: the nearest of
        // the two left
        unleashQuadrant(sim, boss, "ne");
        unleashQuadrant(sim, boss, "sw");
        const ne = heart.reduce((a, b) => {
            const at = (i: number) => floor.tileOf(i).x + floor.tileOf(i).y;
            return at(b) > at(a) ? b : a;
        });
        expect(["nw", "se"]).toContain(check(ne));
    });

    test("on an island: that island; with it going under you, the nearest quadrant through its gate", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const gate = toIslands(sim, boss);
        boss.speed = 0;
        const island = new Set(sim.floor!.layout.groups.get(gate.island!)!);
        walkInto(sim, gate.a);
        expect(island.has(tileOf(sim, sim.player.x, sim.player.y))).toBe(true);
        const fragment = siphonHere(sim, boss, sim.player.x, sim.player.y)!;
        expect(island.has(tileOf(sim, fragment.x, fragment.y))).toBe(true);
        expectFlungWell(sim, fragment);
        // Stayed on till it's devoured, shaking: the nearest quadrant, through the gate
        const devoured = sim.islandsDevoured;
        sim.fragments = [];
        run(sim, 6.2);
        expect(sim.islandsDevoured).toBe(devoured + 1);
        const under = tileOf(sim, sim.player.x, sim.player.y);
        expect(sim.floor!.dropWarnAt[under]).not.toBe(-1);
        const next = siphonHere(sim, boss, sim.player.x, sim.player.y)!;
        expectFlungWell(sim, next);
        const corner = quadrantOf(sim, tileOf(sim, next.x, next.y));
        const nearest = nearestQuadrants(sim);
        expect(nearest.find((q) => q.corner === corner)!.steps).toBe(nearest[0].steps);
    });

    test("your quadrant shaking to an Unleash: the nearest other standing, on foot", () => {
        for (const gone of [undefined, "ne"]) {
            const sim = createSim();
            const boss = startFight(sim);
            toLatePhase(sim, boss, 3);
            boss.speed = 0;
            if (gone) {
                unleashQuadrant(sim, boss, gone);
            }
            const spot = from(8, CORNER_ANGLE.se);
            place(sim, spot.x, spot.y);
            use(sim, boss, "Unleash");
            run(sim, 0.2);
            expect(QUADRANT(sim, "se").every((i) => !sim.floor!.isStanding(i))).toBe(true);
            const fragment = siphonHere(sim, boss, spot.x, spot.y)!;
            expectFlungWell(sim, fragment);
            const corner = quadrantOf(sim, tileOf(sim, fragment.x, fragment.y));
            expect(corner).not.toBe("se");
            expect(corner).not.toBe(gone);
            const nearest = nearestQuadrants(sim);
            expect(nearest.map((q) => q.corner)).not.toContain("se");
            expect(nearest.find((q) => q.corner === corner)!.steps).toBe(nearest[0].steps);
        }
    });

    test("nowhere to fling it (every quadrant shaking, you on the Heart): it's not torn out", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 3);
        boss.speed = 0;
        const floor = sim.floor!;
        for (const corner of CORNERS) {
            floor.doom(QUADRANT(sim, corner), sim.tick, sim.tick + 10 * TICKS_PER_SECOND, true);
        }
        const hp = sim.player.maxHp;
        expect(siphonHere(sim, boss, M.x, M.y)).toBeUndefined();
        expect(sim.player.hp).toBe(hp);
        expect(sim.fragments).toHaveLength(0);
    });

    test("in phase 4 as before: the disc's far side from you, whatever quadrant that was", () => {
        const sim = createSim();
        const boss = startFight(sim);
        toLatePhase(sim, boss, 4);
        for (const corner of CORNERS) {
            quiet(sim, boss);
            const spot = from(4, CORNER_ANGLE[corner]);
            const fragment = siphonHere(sim, boss, spot.x, spot.y)!;
            expectFlungWell(sim, fragment);
            // Across the Heart from you
            const dx = fragment.x - M.x;
            const dy = fragment.y - M.y;
            expect(dx * (spot.x - M.x) + dy * (spot.y - M.y)).toBeLessThan(0);
            expect(Math.hypot(fragment.x - spot.x, fragment.y - spot.y)).toBeGreaterThan(6);
            expect(quadrantOf(sim, tileOf(sim, fragment.x, fragment.y))).not.toBe(corner);
        }
    });
});

// ---- The Archive Guardian (the design's 16.2) ----

// Its clocks stopped, but awake to what a test begins (Sim.hazardActorAttack)
function wake(sim: Sim): NonNullable<Sim["hazardActor"]> {
    const actor = sim.hazardActor!;
    actor.quiet = false;
    actor.next = actor.next.map(() => Infinity);
    return actor;
}
function guardianDoes(sim: Sim, name: string): void {
    expect(sim["hazardActorAttack"](name)).toBe(true);
}
// The Archive's floor there for good (not a pillar), and what of it the centre reaches (4-way)
function archiveHeld(sim: Sim): { present: Set<number>; reached: Set<number> } {
    const floor = sim.floor!;
    const present = new Set(
        floor.layout.groups
            .get("archive")!
            .filter(
                (i) =>
                    floor.layout.mask[i] && !floor.lost[i] && floor.layout.type[i] !== TYPE_PILLAR,
            ),
    );
    const seed = tileOf(sim, A.x, A.y);
    const reached = new Set([seed]);
    const queue = [seed];
    while (queue.length > 0) {
        const i = queue.pop()!;
        for (const j of [i - 1, i + 1, i - floor.sizeX, i + floor.sizeX]) {
            if (present.has(j) && !reached.has(j)) {
                reached.add(j);
                queue.push(j);
            }
        }
    }
    return { present, reached };
}

describe("the Archive Guardian", () => {
    test("isn't a target: no enemy, no bar; flying over the centre in phase 1, its clocks its own", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const actor = sim.hazardActor!;
        expect(actor.state).toBe("flying");
        expect([actor.x, actor.y]).toEqual([A.x, A.y]);
        expect(sim.enemies.filter((e) => !e.dead).map((e) => e.def.id)).toEqual([OCELLUS_ID]);
        // Phase 1's: a beam every 12 s, mushrooms between
        const phase1 = ocellus().boss!.hazardActor!.phases[0];
        expect(phase1.attacks.map((a) => [a.attack, a.interval])).toEqual([
            ["Hyper Beam", 12],
            ["Mushrooms", 12],
        ]);
        expect((phase1.attacks[1].delay! - phase1.attacks[0].delay!) % 12).toBe(6);
        // Left alone, it focuses on you 6 s in
        actor.quiet = false;
        actor.next = [sim.tick + 3 * TICKS_PER_SECOND, Infinity];
        run(sim, 2.9);
        expect(actor.focus).toBeUndefined();
        run(sim, 0.2);
        expect(actor.focus?.attack.name).toBe("Hyper Beam");
        expect(boss.dead).toBe(false);
    });

    test("never begins anything while he kneels (a threshold) or is stunned", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const actor = sim.hazardActor!;
        actor.quiet = false;
        actor.next = [sim.tick + 10, sim.tick + 10];
        sim["dropGuard"](boss, 3, true, "test");
        run(sim, 2.5);
        expect(actor.focus).toBeUndefined();
        expect(sim.hazards).toHaveLength(0);
        // Into phase 2: its threshold, the Blade falling onto it, nothing of its till he's up
        boss.hp = Math.round(boss.maxHp * until(0)) + 1;
        sim.damageEnemy(boss, 50, 0, boss.x, boss.y, 0);
        const pause = boss.bossState!.phase!.pauseEnd!;
        while (sim.tick < pause) {
            sim.step(0, 0);
            expect(sim.hazards.filter((h) => h.attack.name === "Vines")).toHaveLength(0);
        }
    });

    test("Hyper Beam: follows you 1.4 s, holds 0.6 s; then 20 down its line. A reaction and a sidestep clear it", () => {
        const beam = attackNamed("Hyper Beam");
        const def = beam.beam!;
        expect([def.lock, def.hold, beam.damage, def.width]).toEqual([1.4, 0.6, 20, 1.4]);
        // From its middle, half its width and the Archivist's 0.35 at his 4 tiles a second
        expect(def.hold - (def.width / 2 + 0.35) / 4).toBeGreaterThanOrEqual(REACT + 0.05);
        const sweep = def.sweep[def.sweep.length - 1].ticks / TICKS_PER_SECOND;
        for (const [react, hit] of [
            [Infinity, true],
            [REACT, false],
        ] as const) {
            const sim = createSim();
            startFight(sim);
            const actor = wake(sim);
            const spot = fromA(8, -Math.PI / 2 - 0.2);
            place(sim, spot.x, spot.y);
            guardianDoes(sim, "Hyper Beam");
            const focus = actor.focus!;
            // It follows: a step east, and it's turned that way
            run(sim, 0.5, 1, 0);
            const to = Math.atan2(sim.player.y - A.y, sim.player.x - A.x);
            expect(Math.atan2(focus.dirY, focus.dirX)).toBeCloseTo(to, 3);
            run(sim, (focus.lockTick - sim.tick) / TICKS_PER_SECOND);
            // Held still: its strip shown, gone as it fires (the beam does the hurting)
            const strip = sim.hazards.find((h) => h.attack === beam)!;
            expect(strip.landTick).toBe(focus.fireTick);
            expect(strip.damage).toBe(0);
            const before = sim.player.hp;
            if (react === Infinity) {
                run(sim, def.hold + sweep);
            } else {
                run(sim, react);
                run(sim, 0.45, -Math.sin(to), Math.cos(to));
                run(sim, def.hold - react - 0.45 + sweep);
            }
            expect([react, sim.player.hp < before]).toEqual([react, hit]);
            if (hit) {
                expect(before - sim.player.hp).toBe(20);
            }
            expect(sim.hazards.some((h) => h.attack === beam)).toBe(false);
        }
    });

    test("Hyper Beam: the cache's beam (4204), turned down its line, out of the floor as it fires", () => {
        const def = attackNamed("Hyper Beam").beam!;
        expect(def.spotAnim).toBe(4204);
        const sim = createSim();
        startFight(sim);
        const actor = wake(sim);
        const spot = fromA(8, -Math.PI / 2 - 0.6);
        place(sim, spot.x, spot.y);
        guardianDoes(sim, "Hyper Beam");
        const focus = actor.focus!;
        const effect = sim.effects.find((e) => e.spotAnim === def.spotAnim)!;
        expect([effect.x, effect.y, effect.height]).toEqual([A.x, A.y, 0]);
        // Its charge round the eye through the warning, its beam's frame as it fires
        expect(focus.fireTick - effect.startTick).toBe(def.fireFrame);
        // Turned with the Guardian as it follows, and held there as it locks
        run(sim, 0.6, 1, 0);
        expect(effect.yaw).toBe(actor.yaw);
        run(sim, (focus.lockTick - sim.tick) / TICKS_PER_SECOND);
        const locked = effect.yaw;
        run(sim, 0.3, -1, 0);
        expect(effect.yaw).toBe(locked);
        // There till its beam's gone over the floor, and no longer
        const last = def.sweep[def.sweep.length - 1].ticks;
        expect(effect.endTick).toBe(focus.fireTick + last);
    });

    test("Hyper Beam: it sweeps out along the floor as it's drawn, hurting there; nothing stops it", () => {
        const beam = attackNamed("Hyper Beam");
        const def = beam.beam!;
        // No pillars in the Archive now
        const sim0 = createSim();
        expect(sim0.floor!.layout.groups.get("a_pillars")).toBeUndefined();
        // Hit where it's over the floor and when: by how far out you stand
        for (const [away, from, to] of [
            [4, 0, 8],
            [8, 12, 22],
            [12, 27, 31],
        ] as const) {
            const sim = createSim();
            startFight(sim);
            const actor = wake(sim);
            const way = -Math.PI / 2 - 0.3;
            const spot = fromA(away, way);
            place(sim, spot.x, spot.y);
            guardianDoes(sim, "Hyper Beam");
            const focus = actor.focus!;
            // Its warning, to the floor's edge past you
            expect(focus.length).toBeGreaterThan(11.5);
            run(sim, (focus.fireTick - sim.tick) / TICKS_PER_SECOND);
            const before = sim.player.hp;
            let at = -1;
            for (let t = 0; t < 70 && at < 0; t++) {
                sim.step(0, 0);
                if (sim.player.hp < before) {
                    at = sim.tick - focus.fireTick;
                }
            }
            expect([away, at >= from && at <= to]).toEqual([away, true]);
            // and it's over the floor there then
            const stretch = sim.beamStretch(def, at)!;
            expect(stretch.front + 0.35).toBeGreaterThanOrEqual(away);
        }
    });

    test("Hyper Beam: through him, he takes 6% of his hitpoints, his guard down 2 s; and on through", () => {
        for (const step of [false, true]) {
            const sim = createSim();
            const boss = startFight(sim);
            const actor = wake(sim);
            const way = -Math.PI / 2 - 0.2;
            const him = fromA(6, way);
            boss.x = boss.prevX = him.x;
            boss.y = boss.prevY = him.y;
            // Lined up behind him as it follows; stepped out sideways as it's held, or not
            const spot = fromA(10, way);
            place(sim, spot.x, spot.y);
            sim.projectiles.length = 0;
            const hp = boss.hp;
            guardianDoes(sim, "Hyper Beam");
            const focus = actor.focus!;
            run(sim, (focus.lockTick - sim.tick) / TICKS_PER_SECOND);
            run(sim, REACT);
            const hit = hitBy(sim, 0.5, step ? -Math.sin(way) : 0, step ? Math.cos(way) : 0);
            const rest = hitBy(sim, 1.4);
            expect([step, hit || rest]).toEqual([step, !step]);
            // (a hit's roll either way)
            expect(hp - boss.hp).toBeGreaterThan(boss.maxHp * 0.06 * 0.84);
            expect(hp - boss.hp).toBeLessThan(boss.maxHp * 0.06 * 1.16);
            expect(actor.beam!.boss).toBe(true);
            expect(sim.beamsOnBoss).toBe(1);
            expect(sim.isStunned(boss)).toBe(false);
            run(sim, 0.7);
            expect(sim.isExposed(boss)).toBe(false);
        }
    });

    test("the centre's the Guardian's: he's never within 5.5 of it in the Archive, phase 1 and 2", () => {
        const keep = ocellus().boss!.hazardActor!.keepsOff!;
        expect(keep).toBeGreaterThanOrEqual(5.5);
        for (const seed of [1, 2, 3]) {
            const sim = createSim(seed);
            let nearest = Infinity;
            let boss: Enemy | undefined;
            let charged = false;
            const check = () => {
                boss ??= sim.enemies.find((e) => e.def.id === OCELLUS_ID);
                if (boss && !boss.dead && sim.place?.id === "archive") {
                    nearest = Math.min(nearest, Math.hypot(boss.x - A.x, boss.y - A.y));
                }
            };
            // Through his intro, phase 1 with everything of his and the Guardian's, then phase 2
            // (its threshold, the collapse, the Blade lashing out) till before its end
            for (let i = 0; i < 150 * TICKS_PER_SECOND && !sim.runOver; i++) {
                sim.player.hp = sim.player.maxHp;
                sim.player.invulnerable = 100;
                sim.step(Math.cos(i / 80) * 0.8, Math.sin(i / 130) * 0.8);
                check();
                if (!boss) {
                    continue;
                }
                const phase = boss.bossState?.phase?.index ?? 0;
                if (i === 60 * TICKS_PER_SECOND && phase === 0) {
                    boss.hp = Math.round(boss.maxHp * until(0)) + 1;
                    sim.damageEnemy(boss, 50, 0, boss.x, boss.y, 0);
                }
                if (phase === 1) {
                    boss.hp = Math.max(boss.hp, Math.round(boss.maxHp * (until(1) + 0.1)));
                    const stood = blade(sim);
                    if (stood && !charged && i > 80 * TICKS_PER_SECOND) {
                        charged = true;
                        sim["chargeUp"](stood, stood.def.charge!.full);
                    }
                }
            }
            expect(boss!.bossState!.phase!.index).toBe(1);
            expect(sim.refusals).toBeGreaterThanOrEqual(1);
            expect(sim.collapses).toBeGreaterThan(1);
            expect([seed, nearest >= keep - 1e-6]).toEqual([seed, true]);
        }
    }, 120_000);

    test("Hyper Beam: the tiles it crosses crack and fall 3 s later, back 10 s after", () => {
        const sim = createSim();
        startFight(sim);
        wake(sim);
        // Off south-south-west, across the ring of our tiles round the centre
        const way = -Math.PI / 2 - 0.35;
        const spot = fromA(9, way);
        place(sim, spot.x, spot.y);
        guardianDoes(sim, "Hyper Beam");
        run(sim, 2.05, 0, 0);
        const near = fromA(3.3, way);
        const i = tileOf(sim, near.x, near.y);
        expect(groupOf(sim, i)).toContain("a_core");
        const floor = sim.floor!;
        expect(floor.dropWarnAt[i]).not.toBe(-1);
        run(sim, 3);
        expect(floor.isGone(i, sim.tick)).toBe(true);
        run(sim, 9.8);
        expect(floor.isGone(i, sim.tick)).toBe(true);
        run(sim, 1.3);
        expect(floor.isGone(i, sim.tick)).toBe(false);
    });

    test("Mushrooms: three round you, one over you, a tile each; bursting 3 s later, 6 and slowed 2 s", () => {
        const mushrooms = attackNamed("Mushrooms");
        expect([mushrooms.windup, mushrooms.damage, mushrooms.ground!.radius]).toEqual([3, 6, 1]);
        for (const walk of [false, true]) {
            const sim = createSim();
            startFight(sim);
            wake(sim);
            const spot = fromA(7, -Math.PI / 2 - 0.3);
            place(sim, spot.x, spot.y);
            guardianDoes(sim, "Mushrooms");
            const marks = sim.hazards.filter((h) => h.attack === mushrooms);
            expect(marks).toHaveLength(3);
            for (const m of marks) {
                expect(Math.hypot(m.x - spot.x, m.y - spot.y)).toBeCloseTo(1, 3);
            }
            const before = sim.player.hp;
            run(sim, REACT);
            // Out between two of them (60 degrees off the first), 2 tiles
            run(
                sim,
                walk ? 0.6 : 0,
                walk ? Math.cos(Math.PI / 3) : 0,
                walk ? Math.sin(Math.PI / 3) : 0,
            );
            run(sim, 3 - REACT - (walk ? 0.6 : 0) + 0.05);
            expect(before - sim.player.hp).toBe(walk ? 0 : 6);
            expect(sim.debuffs.some((d) => d.id === "guardian_spores")).toBe(!walk);
        }
    });

    test("the pin: as phase 2's threshold begins the Blade falls out of the sky onto it; it's slammed down", () => {
        const sim = createSim();
        const boss = startFight(sim);
        const actor = sim.hazardActor!;
        boss.hp = Math.round(boss.maxHp * until(0)) + 1;
        sim.damageEnemy(boss, 50, 0, boss.x, boss.y, 0);
        sim.step(0, 0);
        const pin = ocellus().boss!.hazardActor!.pin!;
        const stood = blade(sim)!;
        // Up in the sky over it, not yet seen, then falling, landing as the Guardian goes down
        expect(stood.dropIn).toBeDefined();
        expect(stood.dropIn!.height).toBe(pin.height);
        expect((stood.dropIn!.endTick - stood.dropIn!.startTick) / TICKS_PER_SECOND).toBeCloseTo(
            pin.drop,
            5,
        );
        expect(actor.state).toBe("flying");
        run(sim, pin.fall + pin.drop);
        expect(actor.state).toBe("pinned");
        expect(stood.dropIn).toBeUndefined();
        expect(sim.propPoses.get("guardian")!.pose).toBe("land");
        expect(sim.effects.some((e) => e.spotAnim === pin.spotAnims![0])).toBe(true);
        // All of it within his threshold, his knee still down
        expect(sim.tick).toBeLessThan(boss.bossState!.phase!.pauseEnd!);
        // He can't pull it out of it: what's full lashes out at him (its own test)
        expect(stood.def.charge!.message).toContain("can't pull the Blade out of the Guardian");
    });

    test("Vines: 2 to 4 squares of 3 round the centre, one by you; glowing 1.2 s, 8. A reaction and a step clear it", () => {
        const vines = attackNamed("Vines");
        expect([vines.windup, vines.damage]).toEqual([1.2, 8]);
        // From its middle, its half and the Archivist's 0.35
        expect(vines.windup - (1.5 + 0.35) / 4).toBeGreaterThanOrEqual(REACT);
        const counts = new Set<number>();
        for (let seed = 1; seed <= 6; seed++) {
            const sim = createSim(seed);
            const boss = startFight(sim);
            toPhase(sim, boss, 2);
            hidehands(sim);
            wake(sim);
            const spot = fromA(5, -Math.PI / 2 - 0.4);
            place(sim, spot.x, spot.y);
            guardianDoes(sim, "Vines");
            const marks = sim.hazards.filter((h) => h.attack === vines);
            counts.add(marks.length);
            expect(marks.length).toBeGreaterThanOrEqual(2);
            expect(marks.length).toBeLessThanOrEqual(4);
            for (const m of marks) {
                expect(m.half).toBe(1.5);
                const out = Math.hypot(m.x - A.x, m.y - A.y);
                expect(out).toBeGreaterThan(2.5);
                expect(out).toBeLessThan(8);
            }
            // one by you
            const by = marks.find(
                (m) => Math.max(Math.abs(m.x - spot.x), Math.abs(m.y - spot.y)) < 2,
            );
            expect(by).toBeDefined();
            if (seed === 1) {
                // Away from the centre, out of its square
                const way = Math.atan2(spot.y - A.y, spot.x - A.x);
                const before = sim.player.hp;
                run(sim, REACT);
                run(sim, 1.2 - REACT + 0.05, Math.cos(way), Math.sin(way));
                const inside = marks.some(
                    (m) =>
                        Math.abs(sim.player.x - m.x) < 1.5 + 0.35 &&
                        Math.abs(sim.player.y - m.y) < 1.5 + 0.35,
                );
                expect(sim.player.hp < before).toBe(inside);
            }
        }
        expect(counts.size).toBeGreaterThan(1);
    });

    test("Thrash: a ring out from the centre, shown 1 s first, 5 tiles a second to 9; its gaps pass you by", () => {
        const thrash = attackNamed("Thrash");
        expect(thrash.discharge).toMatchObject({ speed: 5, width: 1, to: 9 });
        const sim = createSim();
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        hidehands(sim);
        wake(sim);
        const spot = fromA(6, -Math.PI / 2 - 0.4);
        place(sim, spot.x, spot.y);
        guardianDoes(sim, "Thrash");
        const ring = sim.discharges.find((d) => d.attack === thrash)!;
        expect((ring.startTick - ring.warnTick!) / TICKS_PER_SECOND).toBeCloseTo(1, 5);
        // Nothing while it's shown
        expect(hitBy(sim, 0.95)).toBe(false);
        const inGap = sim.inDischargeGap(thrash, ring.gaps, ring, spot.x, spot.y, 0.35);
        expect(hitBy(sim, 1.5)).toBe(!inGap);
        // Beyond 9, it never reaches
        const sim2 = createSim();
        const boss2 = startFight(sim2);
        toPhase(sim2, boss2, 2);
        hidehands(sim2);
        wake(sim2);
        const far = fromA(10.5, -Math.PI / 2 - 0.4);
        place(sim2, far.x, far.y);
        guardianDoes(sim2, "Thrash");
        expect(hitBy(sim2, 3)).toBe(false);
    });

    test("phase 2's collapse: a piece every 16 s, about half by the end; never cutting you off, always time to walk off", () => {
        const def = ocellus().boss!.phases!.phases[1].collapse!;
        expect([def.first, def.every, def.most, def.pieces.length]).toEqual([10, 16, 4, 8]);
        const warn = ARCHIVE_HEART_FLOOR.drop.warn;
        for (let seed = 1; seed <= 6; seed++) {
            const sim = createSim(seed);
            const boss = startFight(sim);
            toPhase(sim, boss, 2);
            hidehands(sim);
            const rng = (k: number) => ((seed * 9301 + k * 49297) % 233280) / 233280;
            let seen = 0;
            let checkAt = -1;
            for (let t = 0; t < 70 * TICKS_PER_SECOND && !sim.runOver; t++) {
                // Wandering the Archive, a new spot every 2 s (kept up)
                if (t % (2 * TICKS_PER_SECOND) === 0) {
                    const { reached } = archiveHeld(sim);
                    const tiles = [...reached];
                    const tile = sim.floor!.tileOf(tiles[Math.floor(rng(t) * tiles.length)]);
                    place(sim, tile.x + 0.5, tile.y + 0.5);
                }
                sim.player.hp = sim.player.maxHp;
                sim.step(0, 0);
                // What's left for good is all joined to the centre, once a piece's last band's
                // begun to go
                if (sim.tick === checkAt) {
                    const { present, reached } = archiveHeld(sim);
                    expect([...present].every((i) => reached.has(i))).toBe(true);
                }
                if (sim.collapses > seen) {
                    seen = sim.collapses;
                    checkAt = sim.tick + 2 * TICKS_PER_SECOND;
                    // The player on what stays, or able to walk off what's going in its warning,
                    // a reaction to spare
                    const { reached } = archiveHeld(sim);
                    const at = tileOf(sim, sim.player.x, sim.player.y);
                    if (!reached.has(at)) {
                        let away = Infinity;
                        for (const i of reached) {
                            const tile = sim.floor!.tileOf(i);
                            away = Math.min(
                                away,
                                Math.hypot(
                                    tile.x + 0.5 - sim.player.x,
                                    tile.y + 0.5 - sim.player.y,
                                ),
                            );
                        }
                        expect(REACT + away / 4).toBeLessThan(warn - REACT);
                    }
                }
            }
            expect(sim.collapses).toBe(4);
            expect(boss.bossState!.phase!.collapsed).toBe(4);
        }
    }, 30000);

    test("phase 2's collapse takes the piece you're on, sooner as his hitpoints go", () => {
        const sim = createSim(3);
        const boss = startFight(sim);
        toPhase(sim, boss, 2);
        hidehands(sim);
        const phase = boss.bossState!.phase!;
        // On the north-east quadrant's slices
        const spot = fromA(8, Math.PI / 4 + 0.15);
        expect(groupOf(sim, tileOf(sim, spot.x, spot.y))).toContain("a_quadrant_ne");
        place(sim, spot.x, spot.y);
        // Most of the phase's hitpoints gone: due at once (not at 8 s)
        const phases = ocellus().boss!.phases!.phases;
        boss.hp = Math.round(boss.maxHp * (phases[1].until! + 0.04));
        run(sim, 0.1);
        expect(phase.collapsed).toBe(1);
        const quadrant = sim.floor!.layout.groups.get("a_quadrant_ne")!;
        expect(quadrant.every((i) => sim.floor!.lost[i] === 1)).toBe(true);
        // and the next not before its spacing
        run(sim, ocellus().boss!.phases!.phases[1].collapse!.apart - 0.5);
        expect(phase.collapsed).toBe(1);
        run(sim, 0.6);
        expect(phase.collapsed).toBe(2);
    });
});

describe("a dev's way through", () => {
    test("the fight moves between its places, the camera's cut by placeIndex, him with it mid-throw", () => {
        const sim = createSim();
        const boss = startFight(sim);
        expect(sim.place?.id).toBe("archive");
        expect(sim.bossSquare).toEqual(getMap(OCELLUS_ID).features!.places![0].bossArena);
        // On the rim, mid-charge (cast where he stands: no leap to the centre now, design 16.10)
        boss.x = boss.prevX = A.x + 10;
        boss.y = boss.prevY = A.y;
        use(sim, boss, "Rending Charge");
        expect(boss.bossState!.leap).toBeUndefined();
        expect(sim.hazards.length).toBeGreaterThan(0);
        // and thrown through the air, as a boss can be as a phase ends
        const t = sim.tick;
        boss.flung = {
            fromX: boss.x,
            fromY: boss.y,
            toX: A.x,
            toY: A.y - 3,
            startTick: t,
            endTick: t + 30,
        };
        place(sim, A.x, A.y - 6);
        expect(sim.moveToPlace("rift")).toBe(true);
        expect(sim.moveToPlace("rift")).toBe(false);
        expect(sim.moveToPlace("vault")).toBe(true);
        expect(sim.placeIndex).toBe(2);
        expect([sim.player.x, sim.player.prevX]).toEqual([
            O.x + ARCHIVE_HEART.vaultArrive.x + 0.5,
            O.x + ARCHIVE_HEART.vaultArrive.x + 0.5,
        ]);
        run(sim, 2);
        expect(Math.hypot(boss.x - M.x, boss.y - M.y)).toBeLessThan(0.01);
        expect(sim.arenaMiddle).toEqual(M);
        expect(sim.hazards).toEqual([]);
    });

    test("the Archive Guardian is a prop over the Archive's centre, in the pose the sim says", () => {
        const sim = createSim();
        const guardian = getMap(OCELLUS_ID).props!.find((p) => p.id === "guardian")!;
        expect([guardian.npcId, guardian.x, guardian.y, guardian.place]).toEqual([
            16660,
            A.x,
            A.y,
            "archive",
        ]);
        expect(sim.setPropPose("guardian", "land")).toBe(true);
        expect(sim.propPoses.get("guardian")).toEqual({ pose: "land", tick: sim.tick });
        expect(guardian.poses!.land.then).toBe("ground");
        expect(sim.setPropPose("guardian", "nothing")).toBe(false);
        // Not a target: no enemy of its
        expect(sim.enemies.some((e) => e.def.npcId === 16660)).toBe(false);
    });

    test("Next phase (dev) takes him to each phase's threshold and through it", () => {
        const sim = createSim();
        const boss = startFight(sim);
        for (const phase of [2, 3, 4]) {
            expect(sim.devNextPhase()).toBe(true);
            // Phase 3's comes after the chase: it first, then through it
            if (phase === 3) {
                expect(sim.chase?.stage).toBe("exit");
                expect(boss.bossState!.phase!.index).toBe(1);
                expect(sim.devNextPhase()).toBe(true);
                expect(sim.chase).toBeUndefined();
                // and its arrival in the Vault, and the Pull
                expect(sim.arrival?.stage).toBe("scene");
                expect(sim.devNextPhase()).toBe(true);
                expect(sim.arrival?.stage).toBe("threshold");
            }
            expect(boss.bossState!.phase!.index).toBe(phase - 1);
            // Not again mid-threshold
            expect(sim.devNextPhase()).toBe(false);
            run(sim, (boss.bossState!.phase!.pauseEnd! - sim.tick) / TICKS_PER_SECOND + 0.1);
        }
        expect(sim.devNextPhase()).toBe(false);
    });
});
