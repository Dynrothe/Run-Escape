// Plays runs with a simple bot on the real arena (collision from a snapshot of
// the cache, see collision-snapshot.ts) and prints how they go, for balancing waves, weapons and the XP curve.
//
//   bun run tsx scripts/game/simulate-run.ts                 # every character once
//   bun run tsx scripts/game/simulate-run.ts wizard 3        # one character, 3 seeds
//   bun run tsx scripts/game/simulate-run.ts wizard,monk 3   # some characters
//   bun run tsx scripts/game/simulate-run.ts "" 2 5          # everyone, 2 seeds, 5 minutes
//   MAP=barrows bun run tsx scripts/game/simulate-run.ts     # another map (Lumbridge by default)
//   UNLOCKS=none bun run tsx scripts/game/simulate-run.ts    # nothing from map tasks (all by default)
//   META=max bun run tsx scripts/game/simulate-run.ts        # every shop upgrade bought (none by default)
//   ARMOURY=max bun run tsx scripts/game/simulate-run.ts     # all gear upgraded in the Armoury (none by default)
//   ENDLESS=1 bun run tsx scripts/game/simulate-run.ts       # an endless run (up to 90 minutes)
//   HARD=1 bun run tsx scripts/game/simulate-run.ts          # on hard mode
//   PET=butch bun run tsx scripts/game/simulate-run.ts       # with a fighting pet along
//   TROPHIES=dark_relic MAP=theatre_of_blood ...             # with raid chest finds had
//   EXPERT=1 MAP=theatre_of_blood ...  # a raid's expert mode (hard, and the Nylocas's colours)
//   WEAPON=crystal_bow bun run tsx scripts/game/simulate-run.ts ranger  # start with this weapon instead
//   FINAL_BOSS=the_nightmare BOSS_ARENA=48 bun run tsx ...   # another final boss, on a square of the map
//   FRESH=1 ...                                          # straight to it with nothing upgraded
//   DODGE=1 ...     # also keeps off what any boss marks on the ground, sidesteps its bullets and
//                   # makes for a closing ring's way out
//   FLAT=1 ...      # the map's arena with nothing in it: no walls in the bot's way, no cache needed
//   STAGE=1 ...     # a fight in parts (MapDef.stages): the second, as a run that's won the first
//   SAFE_WAVES=1 ... # can't die outside a boss fight: it gets there with what the run earned
//   GOD=1 ...        # can't die at all: with ENDLESS=1, how damage keeps up with the rounds;
//                    # with LAIR=, how long its fight takes a hero who's never hurt (only Yama's
//                    # meteor, unstopped, still kills)
//   FUNNEL=1 ...     # always takes its best weapon's next level when it's offered
//   SMITE=0 ...      # never presses a fight's button (MapDef.fight.ability); by default it does
//   ANCHOR=never ... # the same, said as Ocellus's design says it (his Anchor)
//   GATES=never ...  # a fight with gates to take (Ocellus's islands): never takes one
//   TRACE=1 ...      # where the bot and its boss are, every 2 s of a fight
//                    # whenever the boss's guard is down (BossDef.guard) and it's in reach
//   MAP=tombs_of_amascut ...   # the Tombs of Amascut, the whole raid (tombsBot.ts)
//   INVOCATIONS=run_glass_cannon,run_blood_moon MAP=desert ...  # a run's invocations, on a map
//                                          # that takes them (INVOCATIONS=all for all nine;
//                                          # HARD=1 is hard mode's preset)
//   RELICS=trickster,globetrotter ...      # relics on (content/relics.ts)
//   INVOCATIONS=walk_for_it,insanity ...   # its invocations (INVOCATIONS=all for every one the
//                                          # board allows: one of a group that's one at a time)
//   GAUNTLET=1 DODGE=1 ...  # the Forgotten Four, all four fights chained (runGauntlet: ORDER=,
//                           # RETRIES=3, HARD=1, BLESS=best|none); the seeds are runs
//   SLOPPY=1 ...     # plays a phased fight as a less careful person: backs off from the boss 3 s
//                    # in every 10 (out of a reach-limited weapon's reach), and misses about
//                    # half the chances to use the fight's button
//   CA=1 ...         # Combat Achievements, on a save with none done: which tasks each run did and
//                    # what spoilt the rest, each boss's time from its arrival to its kill (for
//                    # speed tasks' times), and how often each task was done over all the runs
//   REACT=0.25 ...   # moves as a person reacts: each step it decides is taken this many seconds
//                    # later (by default the tick a boss's windup starts); each player's, with PARTY
//   TICKS=1 ...      # what each tick cost: the median, p95, p99, p99.9 and worst tick in ms,
//                    # the most enemies and pickups there were at once, and the heap at the end
//                    # (after a collection, with node --expose-gc). For before-and-after tables:
//                    # see Development, Keeping it light on a phone
//   FROM=101 ...     # the first seed (1 by default), to split a long sweep across processes
//   PARTY_HP=1.6 PARTY_DAMAGE=0.2 ...  # with PARTY: each player past the first adds this much
//                    # of a boss's hitpoints, and of what enemies hit with, in place of the map's
//                    # own (MapDef.party) or co-op's
//   GAZE=never ...   # a hero with their own buttons (the Battle for Varrock's Justiciar) never
//                    # casts the Owl's gaze; GAZE=waste casts it whenever it's ready, not only at
//                    # the meteor it stops (Yama's). A map with one lair to retry at starts there
//                    # (getRetryLair).
//   LAIR=xarth FARM=480 ...  # a map with lairs (MapDef.lairs): the hordes for FARM seconds, kept
//                    # out of every lair, then that lair's fight (Yama's generals beaten for him);
//                    # EMPOWERED=1 as if its rival were beaten first (LairDef.empowered)
import { getUpgradeLine } from "../../src/game/content/armoury";
import { CHARACTERS } from "../../src/game/content/characters";
import { COMBAT_TASKS, describeCombatReason } from "../../src/game/content/combatTasks";
import { getEnemy } from "../../src/game/content/enemies";
import {
    BLESSINGS,
    BLESSING_BY_ID,
    BlessingId,
    GAUNTLET_FIGHTS,
    GauntletFightOptions,
} from "../../src/game/content/gauntlet";
import { INVOCATIONS, RUN_INVOCATIONS } from "../../src/game/content/invocations";
import { CASKET_GEAR, getGear } from "../../src/game/content/items";
import { getMap, getRetryLair } from "../../src/game/content/maps";
import { SHOP_UPGRADES } from "../../src/game/content/shop";
import { emptyStats } from "../../src/game/content/types";
import { RUN_LENGTH } from "../../src/game/content/waves";
import { CombatTracker } from "../../src/game/core/CombatTracker";
import { Sim, TICKS_PER_SECOND } from "../../src/game/core/Sim";
import { Lair, SimEvent } from "../../src/game/core/entities";
import {
    GauntletRun,
    chooseBlessing,
    gauntletFightId,
    gauntletFightOptions,
    gauntletRetries,
    gauntletSeconds,
    isGauntletClean,
    leaveGauntletCamp,
    loseGauntletFight,
    retryGauntletFight,
    startGauntlet,
    winGauntletFight,
} from "../../src/game/core/gauntlet";
import { createSave } from "../../src/game/core/save";
import { ArenaGrid } from "../../src/game/core/world/ArenaGrid";
import { makeGrid } from "../../src/game/core/world/testGrid";
import { chestAction, choiceScore, eventChoice } from "../../src/game/dev/autoPick";
import { pressButton } from "./bossReads";
import { botMove, configureBot, fightMove, kitPlan, setBotMap, uncursed, useKit } from "./botSteer";
import { loadRegionData } from "./collision-snapshot";
import { coxMove } from "./coxBot";
import { StuckReport } from "./stuckReport";
import { TombsLog, tombsMove, useItems } from "./tombsBot";

const [characterArg, seedsArg, minutesArg] = process.argv.slice(2);
// The Tombs' invocations, or a run's (all: every one but hard mode's, which HARD=1 is)
const invocations =
    process.env.INVOCATIONS === "all"
        ? process.env.MAP === "tombs_of_amascut"
            ? INVOCATIONS.map((i) => i.id)
            : RUN_INVOCATIONS.filter((i) => !i.hard).map((i) => i.id)
        : (process.env.INVOCATIONS ?? "").split(",").filter(Boolean);
const relics = (process.env.RELICS ?? "").split(",").filter(Boolean);
// Remixes (content/remixes.ts) on the map: REMIX=overgrown,shadow,frozen,dark (or all)
const remixes =
    process.env.REMIX === "all"
        ? ["overgrown", "shadow", "frozen", "dark"]
        : (process.env.REMIX ?? "").split(",").filter(Boolean);
// Awakened invasions (content/invasions.ts): INVADE=1 rolls by the seed as a run does once
// they're open; INVADE=invading_duke@400 makes that one come at 6:40
const invade = process.env.INVADE;
const invadeAt = invade?.includes("@") ? invade.split("@") : undefined;
const invasionOptions = invade
    ? {
          invasions: true,
          ...(invadeAt && {
              testing: { invasion: { invader: invadeAt[0], at: parseFloat(invadeAt[1]) } },
          }),
      }
    : {};
// An Awakener's orb on the final boss (AWAKEN=1)
const awakened = process.env.AWAKEN === "1";
const characters = characterArg ? characterArg.split(",") : CHARACTERS.map((c) => c.id);
const seeds = parseInt(seedsArg ?? "1");
// How often to print progress (REPORT=15 for every 15 seconds)
const REPORT_SECONDS = parseInt(process.env.REPORT ?? "60");

// The map being played (GAUNTLET=1 changes it fight by fight, with ARENA and grid)
let map = getMap(
    process.env.GAUNTLET === "1" ? "awakened_vardorvis" : (process.env.MAP ?? "lumbridge"),
);
const endless = process.env.ENDLESS === "1";
const hard = process.env.HARD === "1";
const expert = process.env.EXPERT === "1";
// The weapons, passives and items brought in by map tasks: all of them, or none
const unlockedItems = process.env.UNLOCKS === "none" ? new Set<string>() : undefined;
// The shop's permanent upgrades: none, or all of them, as a player has by the
// later maps
const metaStats = emptyStats();
if (process.env.META === "max") {
    for (const upgrade of SHOP_UPGRADES) {
        metaStats[upgrade.stat] += upgrade.perRank * upgrade.maxRank;
    }
}
// The Armoury's upgrades: none, or every piece as far as it goes
const armoury =
    process.env.ARMOURY === "max"
        ? Object.fromEntries(CASKET_GEAR.map((g) => [g.id, getUpgradeLine(g.id).length - 1]))
        : undefined;
let ARENA = map.arena;
// Her map's not on every branch, so she can be tried on any map, in a square
// around its spawn
const finalBoss = process.env.FINAL_BOSS;
const fresh = process.env.FRESH === "1";
const dodges = process.env.DODGE === "1";
// ANCHOR=never is SMITE=0 for a fight whose button's an anchor (Ocellus's), as the design names it
const smites = process.env.SMITE !== "0" && process.env.ANCHOR !== "never";
// GATES=never: a fight with portals for gates (Ocellus's) played without ever taking one
const gatesTaken = process.env.GATES !== "never";
const sloppy = process.env.SLOPPY === "1";
// A person's reaction time (REACT, in seconds): the bot otherwise steps out of a windup on the tick
// it starts, so a shorter warning costs it far less than it costs a person
const reactTicks = Math.round(parseFloat(process.env.REACT ?? "0") * TICKS_PER_SECOND);
const firstSeed = parseInt(process.env.FROM ?? "1");
// A co-op party of this many of the adventurer, each played by the bot on its
// own (it doesn't play as a team: no regrouping, no waiting for the others)
const partySize = parseInt(process.env.PARTY ?? "1");
// A map with lairs (MapDef.lairs: the Battle for Varrock's generals and Yama): the lair LAIR the
// bot goes for, after FARM seconds of the map's hordes (kept out of every lair meanwhile), and
// with EMPOWERED=1 as if its rival were beaten first (LairDef.empowered). Yama's generals are
// beaten for him. The run's over when it's beaten, or the party's dead.
const lairTarget = process.env.LAIR;
const farmSeconds = parseFloat(process.env.FARM ?? "0");
const empoweredLair = process.env.EMPOWERED === "1";
// An act's map's step (content/acts.ts)
const actStep = parseInt(process.env.STEP ?? "0");
// A map of two worlds (RealmRule): whether the bot dives into puddles (REALM=0 never), and how well
// it has to be to
const REALM_DIVES = process.env.REALM !== "0";
// Under the cold (ColdRule): the bot goes to warm itself from this cold (COLD=0 never), until it's
// down to the next, and steps out of a vent's gas
const COLD_SEEKS = process.env.COLD !== "0";
// In the dark (LightingDef.litTargetsOnly): the bot keeps clear of Persten's false lanterns,
// goes for a light leech when there's nothing lit to fight, by a fire when it's dimmed, and stays
// in the pathfinder's circle through the Leviathan's last third (DARK=0 none of it)
const DARK_SEEKS = process.env.DARK !== "0";
configureBot({
    dodges,
    smites,
    gatesTaken,
    sloppy,
    gazePlay: process.env.GAZE ?? "meteor",
    realmDives: REALM_DIVES,
    coldSeeks: COLD_SEEKS,
    darkSeeks: DARK_SEEKS,
    // BOT_TUNE='{"engagePack":3}': the bot's numbers changed for this run (tuning in botSteer.ts)
    tune: process.env.BOT_TUNE ? JSON.parse(process.env.BOT_TUNE) : undefined,
});
// A pet taken along (PET=butch): a fighting one's power plays (PetDef.power)
const pet = process.env.PET || undefined;
// Raid chests' finds already had (TROPHIES=dark_relic): the Dark relic in the bag in a raid, used at once
const trophiesFound = process.env.TROPHIES ? new Set(process.env.TROPHIES.split(",")) : undefined;
// PARTY_HP=1.6, PARTY_DAMAGE=0.2: what each player past the first adds to a boss's hitpoints and
// to what enemies hit with here, to tune a map's own (MapDef.party) without changing it
if (process.env.PARTY_HP || process.env.PARTY_DAMAGE) {
    map.party = {
        ...map.party,
        ...(process.env.PARTY_HP && { bossHp: parseFloat(process.env.PARTY_HP) }),
        ...(process.env.PARTY_DAMAGE && { damage: parseFloat(process.env.PARTY_DAMAGE) }),
    };
}
if (finalBoss) {
    map.events = map.events.map((e) =>
        e.kind === "finalBoss" ? { at: e.at, kind: e.kind, enemyId: finalBoss, hp: e.hp } : e,
    );
    const size = parseInt(process.env.BOSS_ARENA ?? "0");
    if (size > 0) {
        map.bossArena = {
            baseX: Math.round(map.spawn.x - size / 2),
            baseY: Math.round(map.spawn.y - size / 2),
            size,
        };
    }
}
function loadGrid(): ArenaGrid {
    console.time(`${map.name} arena`);
    const loaded =
        process.env.FLAT === "1"
            ? makeGrid(
                  new Array(ARENA.sizeY).fill(".".repeat(ARENA.sizeX)),
                  ARENA.baseX,
                  ARENA.baseY,
              )
            : new ArenaGrid(loadRegionData(map));
    console.timeEnd(`${map.name} arena`);
    return loaded;
}
let grid = loadGrid();
setBotMap(map, grid);
const grids = new Map<string, ArenaGrid>([[map.id, grid]]);

// To another map (the gauntlet's next fight), its grid loaded once
function useMap(id: string): void {
    map = getMap(id);
    ARENA = map.arena;
    let loaded = grids.get(id);
    if (!loaded) {
        loaded = loadGrid();
        grids.set(id, loaded);
    }
    grid = loaded;
    setBotMap(map, grid);
}

// Runs a set was started in (a piece worn), and finished in (its bonus), for
// the summary at the end
const setsStarted = new Map<string, number>();
const setsFinished = new Map<string, number>();
let runs = 0;
// CA=1: each task's runs that followed it and did it, and each boss's arrival-to-kill seconds
const combatReport = process.env.CA === "1";
const combatRuns = new Map<string, { followed: number; done: number }>();
const bossSeconds = new Map<string, number[]>();
let dimTicks = 0;

function runSeconds(): number {
    // The Tombs: as long as a slow raid takes
    if (map.tombs) {
        return 90 * 60;
    }
    // A raid: its waves, and three minutes a room for its fight (the Chambers of Xeric's rooms
    // have no waves at all)
    const rooms = map.raid?.rooms;
    return rooms ? rooms[rooms.length - 1].at + rooms.length * 180 : RUN_LENGTH + 120;
}

// Where a run starts: at a map's lair, as a retry does (getRetryLair), or its spawn; at LAIR's
// with no farming first
const START =
    (lairTarget !== undefined && farmSeconds === 0
        ? map.lairs?.find((lair) => lair.id === lairTarget)?.start
        : getRetryLair(map)?.start) ?? map.spawn;

// The lair the bot goes for (LAIR), set up as it asks: Yama's generals beaten for him, and its
// rival for an empowered one
function prepareLair(sim: Sim): Lair | undefined {
    if (lairTarget === undefined) {
        return undefined;
    }
    const lair = sim.lairById(lairTarget);
    if (!lair) {
        throw new Error(`No lair ${lairTarget} on ${map.id}`);
    }
    for (const id of lair.def.requires?.lairs ?? []) {
        sim.lairById(id)!.state = "beaten";
    }
    // and its unsealing's cinematic (LairUnsealingDef) as good as skipped: open at the first step
    if (lair.def.requires) {
        lair.unsealTick = lair.unsealLiftTick = lair.unsealEndTick = sim.tick;
    }
    if (empoweredLair) {
        if (!lair.def.empowered) {
            throw new Error(`Lair ${lairTarget} is never empowered`);
        }
        lair.empowered = true;
    }
    return lair;
}

// STUCK=1: where enemies and the bot get stuck on scenery, each run and over them all
// (stuckReport.ts); STUCK_JSON=file also writes it all as JSON
const stuckReport =
    process.env.STUCK === "1" || process.env.STUCK_JSON ? new StuckReport() : undefined;

function runOnce(characterId: string, seed: number, gauntlet?: GauntletFightOptions) {
    const sim = new Sim({
        grid,
        characterId,
        metaStats,
        seed,
        mapId: map.id,
        spawnX: START.x,
        spawnY: START.y,
        unlockedItems,
        endless,
        hard,
        actStep,
        expert,
        armoury,
        invocations,
        pet,
        trophiesFound,
        relics,
        remixes,
        // A fight in parts (MapDef.stages): which, STAGE=0 for the first
        stage: parseInt(process.env.STAGE ?? "0"),
        gauntlet,
        ...invasionOptions,
        awakened,
    });
    // Another weapon to start with, to compare weapons on one character
    if (process.env.WEAPON) {
        sim.weapons = [];
        sim.addWeapon(process.env.WEAPON);
    }
    const maxTicks =
        (minutesArg ? parseFloat(minutesArg) * 60 : endless ? 90 * 60 : runSeconds()) *
        TICKS_PER_SECOND;
    // On a save with nothing done, so it follows every task the run can do
    const combat = combatReport ? CombatTracker.forRun(sim, createSave()) : undefined;
    const bossArrived = new Map<string, number>();
    const bossTimes: string[] = [];
    // A raid's rooms: when each boss turned up and went down
    let raidStage = sim.raidStage;
    let bossTick = 0;
    let nextReport = REPORT_SECONDS;
    let stuckTicks = 0;
    let pinnedTicks = 0;
    const stuckRun = stuckReport?.startRun(sim, characterId, seed);
    let lastX = sim.player.x;
    let lastY = sim.player.y;
    let move = { x: 0, y: 0 };
    // The moves decided and not yet taken (REACT), and the one being taken
    const reacting: { tick: number; move: { x: number; y: number } }[] = [];
    let taken = move;
    let chests = 0;
    let powerUps = 0;
    const started = new Set<string>();
    const finished = new Set<string>();
    const recentHits: { tick: number; event: SimEvent }[] = [];
    const invasionLog: { from?: number; down?: number } = {};
    const startTime = performance.now();
    // Each tick's cost in ms (TICKS=1), and the most there was at once
    const tickMs: number[] | undefined = process.env.TICKS === "1" ? [] : undefined;
    const arrivalMs: number[] = [];
    const chaseMs: number[] = [];
    let mostEnemies = 0;
    let mostPickups = 0;
    if (fresh && finalBoss) {
        sim.startIntro(getEnemy(finalBoss), "finalBoss");
    }
    let fightTicks = 0;
    // Ticks stood on roots (MapDef.rule)
    let rootTicks = 0;
    // A map of two worlds' (RealmRule): times into the realm, thrown back out of sanity, and ticks
    // there
    let dives = 0;
    let lapses = 0;
    let realmTicks = 0;
    // Under the cold (ColdRule): times frozen solid, and ticks at 50 or over
    let freezes = 0;
    let coldTicks = 0;
    dimTicks = 0;
    // A boss's finale (its last stand), counted on its own, not in its last phase
    let finaleTicks = 0;
    // A chase between its phases (Ocellus's Rift), counted on its own, not in the phase before
    let chaseTicks = 0;
    // The lair it's going for
    const lair = prepareLair(sim);
    let lairWoken = false;
    let wokenAt = { seconds: 0, level: 0 };
    // Its boss's share of hitpoints left, as last seen in the fight
    let lairHpLeft = 1;
    // A phased fight's time in each phase, and how much of it the boss was in a reach-limited
    // weapon's reach (MapDef.fight.strikeReach)
    const phaseTicks: number[] = [];
    const reachTicks: number[] = [];
    const tombsLog = sim.map.tombs ? new TombsLog() : undefined;
    // Several bosses at once (the Scarab Mages): when each came, changed phase, was enraged and fell
    const bossLog = new Map<
        number,
        { id: string; from: number; phases: number[]; enraged?: number; down?: number }
    >();
    // How many of each walking swarm got to its boss (BossAttackDef summon.walkTo)
    const absorbed: number[] = [];
    const broken: string[] = [];
    // A fight with an anchor for its button: how often it went, bound the boss, and his guard fell
    const guards = { pressed: 0, binds: 0, downs: 0 };
    // Each of the shown boss's exhumes (BossDef.exhumes): how long, and how many were left
    const ordeals: { from: number; seconds?: number; left?: number }[] = [];
    let ordealLeft = 0;
    while (sim.tick < maxTicks && !sim.runOver && lair?.state !== "beaten") {
        tombsLog?.step(sim);
        // Done farming: into the lair it's going for, which wakes it
        if (lair && !lairWoken && lair.state === "asleep" && sim.seconds >= farmSeconds) {
            sim.player.x = lair.def.start.x;
            sim.player.y = lair.def.start.y;
        }
        if (lair && !lairWoken && lair.state === "fighting") {
            lairWoken = true;
            wokenAt = { seconds: sim.seconds, level: sim.level };
        }
        if (lair?.state === "fighting" && lair.boss && !lair.boss.dead) {
            lairHpLeft = Math.max(0, lair.boss.hp) / Math.max(1, lair.boss.maxHp);
        }
        if (sim.state === "levelUp") {
            const ranked = sim.choices
                .map((choice, index) => ({ choice, index }))
                .sort((a, b) => choiceScore(a.choice) - choiceScore(b.choice));
            // As a player who's found their weapon: its next level whenever it's offered
            const best =
                process.env.FUNNEL === "1"
                    ? [...sim.weapons].sort((a, b) => b.bonus - a.bonus || b.level - a.level)[0]
                    : undefined;
            const funnel = sim.choices.findIndex(
                (choice) => choice.kind === "weaponLevel" && choice.weaponId === best?.def.id,
            );
            sim.choose(funnel >= 0 ? funnel : ranked[0].index);
            continue;
        }
        if (sim.state === "chest") {
            chests++;
            sim.resolveChest(chestAction(sim));
            for (const itemId of Object.values(sim.gear)) {
                const set = getGear(itemId).set;
                if (set !== undefined) {
                    started.add(set);
                }
            }
            for (const set of sim.activeSets) {
                finished.add(set);
            }
            continue;
        }
        if (sim.raidStage !== raidStage) {
            if (sim.raidStage === "boss") {
                bossTick = sim.tick;
            } else if (raidStage === "boss") {
                const seconds = Math.round((sim.tick - bossTick) / TICKS_PER_SECOND);
                // A puzzle room with no boss (the Chambers' crabs) is in its boss stage while it's on
                const room = sim.map.raid!.rooms[sim.raidRoom];
                const done = room.boss
                    ? `${room.boss} down in ${seconds}s`
                    : room.puzzle
                      ? `${room.puzzle.kind} solved in ${seconds}s`
                      : "waves cleared";
                console.log(
                    `  room ${sim.raidRoom + 1}: ${done}, ${sim.raidPoints} raid points (${sim.heroes[0].raidPointsEarned} earned), level ${sim.level}`,
                );
            }
            raidStage = sim.raidStage;
        }
        if (sim.state === "event") {
            const choice = eventChoice(sim);
            if (choice === -1 || !sim.chooseEventOption(choice)) {
                sim.leaveEvent();
            }
            continue;
        }
        if (sim.tick % 25 === 0) {
            useItems(sim);
        }
        // The Tombs' bot steers every tick: plates and mirrors want it exact; so does a hero with
        // buttons of their own (CharacterDef.abilities), turned to what each lands on
        const planned = tombsMove(sim) ?? coxMove(sim);
        const kit = planned ? undefined : kitPlan(sim);
        if (planned) {
            move = planned;
        } else if (kit) {
            move = kit.move;
            useKit(sim, kit);
        } else if (sim.tick % 5 === 0) {
            const moved = Math.hypot(sim.player.x - lastX, sim.player.y - lastY);
            // Pressed on and got nowhere (against a wall, or held), for the summary
            if (moved < 0.05 && Math.hypot(move.x, move.y) > 0.5) {
                pinnedTicks += 5;
                stuckRun?.pinned(sim.player.x, sim.player.y, 5);
            }
            move = fightMove(sim) ?? botMove(sim);
            // Stuck against a wall: wiggle sideways for a moment
            if (moved < 0.05) {
                stuckTicks += 5;
            } else {
                stuckTicks = 0;
            }
            if (stuckTicks > 15) {
                const side = (sim.tick / 50) % 2 < 1 ? 1 : -1;
                move = { x: -move.y * side, y: move.x * side };
            }
            lastX = sim.player.x;
            lastY = sim.player.y;
        }
        if (process.env.SAFE_WAVES === "1" && !sim.bossSpawned && sim.lair === undefined) {
            sim.player.hp = sim.player.maxHp;
        }
        if (process.env.GOD === "1") {
            // Untouchable, as a late endless round's hits are bigger than any health bar, and
            // whole, as a rising floor's slabs hurt through that
            sim.player.invulnerable = 1e9;
            sim.player.hp = sim.player.maxHp;
        }
        if (smites) {
            pressButton(sim, sloppy);
        }
        if (reacting[reacting.length - 1]?.move !== move) {
            reacting.push({ tick: sim.tick + reactTicks, move });
        }
        while (reacting.length > 0 && reacting[0].tick <= sim.tick) {
            taken = reacting.shift()!.move;
        }
        const pressed = uncursed(sim, taken);
        if (tickMs) {
            const before = performance.now();
            const arriving = sim.arrival !== undefined;
            sim.step(pressed.x, pressed.y);
            tickMs.push(performance.now() - before);
            // Through an arrival (BossArrivalDef: the cut-scene, the pull, the threshold after)
            if (arriving || sim.arrival) {
                arrivalMs.push(tickMs[tickMs.length - 1]);
            }
            // and a chase's run (BossChaseDef: the Rift's wave, its debris, him ahead)
            if (sim.chase?.stage === "run") {
                chaseMs.push(tickMs[tickMs.length - 1]);
            }
            mostEnemies = Math.max(mostEnemies, sim.enemies.length);
            mostPickups = Math.max(mostPickups, sim.pickups.length);
        } else {
            sim.step(pressed.x, pressed.y);
        }
        stuckRun?.step(sim);
        if (sim.rule?.hurtsAt(sim.player.x, sim.player.y)) {
            rootTicks++;
        }
        if (sim.realm?.layer === 1) {
            realmTicks++;
        }
        if (sim.cold && sim.cold.coldOf(sim.focus) >= 50) {
            coldTicks++;
        }
        if (sim.lighting?.player) {
            const own = sim.lights.find((l) => l.kind === "player" && l.id === sim.focus);
            if (own && own.radius < sim.lighting.player.radius - 0.5) {
                dimTicks++;
            }
        }
        for (const enemy of sim.enemies) {
            const state = enemy.bossState;
            if (!enemy.boss || !state || enemy.leaving) {
                continue;
            }
            let log = bossLog.get(enemy.uid);
            if (!log) {
                log = { id: enemy.def.id, from: sim.tick, phases: [] };
                bossLog.set(enemy.uid, log);
            }
            const index = state.phase?.index ?? 0;
            if (index > log.phases.length) {
                log.phases.push(sim.tick);
            }
            if (state.enraged && log.enraged === undefined) {
                log.enraged = sim.tick;
            }
            if (enemy.dead && log.down === undefined) {
                log.down = sim.tick;
            }
        }
        const ordeal = sim.shownBoss?.bossState?.ordeal;
        const lastOrdeal = ordeals[ordeals.length - 1];
        if (ordeal && sim.shownBoss?.def.boss?.exhumes) {
            if (!lastOrdeal || lastOrdeal.seconds !== undefined) {
                ordeals.push({ from: sim.tick });
            }
            ordealLeft = ordeal.left;
        } else if (lastOrdeal && lastOrdeal.seconds === undefined) {
            lastOrdeal.seconds = (sim.tick - lastOrdeal.from) / TICKS_PER_SECOND;
            lastOrdeal.left = ordealLeft;
        }
        const fighting = sim.shownBoss?.bossState?.phase;
        if (fighting) {
            fightTicks++;
            const at = fighting.index;
            if (fighting.stage === "finale") {
                finaleTicks++;
            } else if (sim.chase) {
                chaseTicks++;
            } else {
                phaseTicks[at] = (phaseTicks[at] ?? 0) + 1;
            }
            const boss = sim.shownBoss!;
            const reach = sim.map.fight?.strikeReach;
            if (
                reach !== undefined &&
                Math.hypot(boss.x - sim.player.x, boss.y - sim.player.y) <= reach
            ) {
                reachTicks[at] = (reachTicks[at] ?? 0) + 1;
            }
        }
        const events = sim.takeEvents();
        combat?.observe(sim, events);
        for (const event of events) {
            // An invader's coming and going (INVADE)
            if (event.type === "bossSpawned" && event.enemyId.startsWith("invading_")) {
                invasionLog.from = sim.seconds;
            } else if (event.type === "kill" && event.enemyId.startsWith("invading_")) {
                invasionLog.down = sim.seconds;
            }
            if (event.type === "playerHit") {
                recentHits.push({ tick: sim.tick, event });
            } else if (event.type === "powerUp") {
                powerUps++;
            } else if (combat && event.type === "bossSpawned") {
                bossArrived.set(event.enemyId, sim.tick);
            } else if (combat && event.type === "kill" && event.boss) {
                const at = bossArrived.get(event.enemyId);
                if (at !== undefined) {
                    const seconds = Math.round((sim.tick - at) / TICKS_PER_SECOND);
                    bossTimes.push(`${event.enemyId} ${seconds}s`);
                    bossSeconds.set(event.enemyId, [
                        ...(bossSeconds.get(event.enemyId) ?? []),
                        seconds,
                    ]);
                }
            } else if (event.type === "frozenSolid") {
                freezes++;
            } else if (event.type === "worldTurned") {
                if (event.layer === 1) {
                    dives++;
                } else if (event.lapse) {
                    lapses++;
                }
            } else if (event.type === "bossAbsorbBlast") {
                absorbed.push(event.absorbed);
            } else if (event.type === "bossGuard" && event.cause.endsWith(" (broken)")) {
                // A channelled spell broken by the fight's button (BossAttackDef.channel)
                broken.push(event.cause.slice(0, -" (broken)".length));
            } else if (event.type === "bossGuard") {
                guards.downs++;
                // Stunned by the fight's button (an anchor's bind)
                if (event.stunned && event.cause === sim.ability?.name) {
                    guards.binds++;
                }
            } else if (event.type === "ability") {
                guards.pressed++;
            }
        }
        while (recentHits.length > 0 && recentHits[0].tick < sim.tick - 30 * TICKS_PER_SECOND) {
            recentHits.shift();
        }
        // TRACE=1: where the bot and its boss are, every couple of seconds of a fight
        if (process.env.TRACE === "1" && sim.tick % (2 * TICKS_PER_SECOND) === 0) {
            const boss = sim.shownBoss;
            const p = sim.player;
            const tile = sim.floor?.index(Math.floor(p.x), Math.floor(p.y)) ?? -1;
            const group = sim.floor
                ? [...sim.floor.layout.groups].find(([, t]) => t.includes(tile))?.[0]
                : undefined;
            console.log(
                `  ${formatClock(sim.seconds)} at ${p.x.toFixed(1)},${p.y.toFixed(1)} ${group ?? "-"}` +
                    ` hp ${p.hp}` +
                    (boss
                        ? ` boss ${boss.x.toFixed(1)},${boss.y.toFixed(1)} hp ${boss.hp}` +
                          ` ${boss.bossState?.windup?.attack.name ?? ""}`
                        : "") +
                    ` frags ${sim.fragments.length} alive ${sim.enemies.filter((e) => !e.dead).length}`,
            );
        }
        if (sim.seconds >= nextReport) {
            nextReport += REPORT_SECONDS;
            const alive = sim.enemies.filter((e) => !e.dead).length;
            const weapons = sim.weapons.map((w) => `${w.def.id}:${w.level}`).join(" ");
            // A map with blessings has those for passives
            const passives = (
                sim.map.blessings
                    ? sim.blessings.map((b) => ({ id: b.id, level: b.count }))
                    : sim.passives
            )
                .map((p) => `${p.id}:${p.level}`)
                .join(" ");
            const gear = Object.values(sim.gear).join(" ");
            console.log(
                `  ${formatClock(sim.seconds)}${endless ? ` r${sim.round}` : ""}  lvl ${String(sim.level).padStart(2)}  ` +
                    `hp ${String(Math.max(0, Math.round(sim.player.hp))).padStart(3)}/${sim.player.maxHp}  ` +
                    `kills ${String(sim.kills).padStart(5)}  alive ${String(alive).padStart(3)}  ` +
                    `coins ${String(sim.coins).padStart(4)}  ${weapons} | ${passives} | ${gear}` +
                    // How much of the ground's rooted (MapDef.rule), and how long the bot's spent
                    // on it
                    (sim.roots
                        ? `  roots ${Math.round(sim.roots.cover * 100)}% (on ${Math.round((100 * rootTicks) / Math.max(1, sim.tick))}%)`
                        : "") +
                    (sim.realm
                        ? `  realm ${dives} dives, ${lapses} lapses, ${Math.round((100 * realmTicks) / Math.max(1, sim.tick))}% there`
                        : "") +
                    (sim.cold
                        ? `  cold ${Math.round(sim.cold.coldOf(sim.focus))}, ${freezes} frozen, ${Math.round((100 * coldTicks) / Math.max(1, sim.tick))}% over 50`
                        : "") +
                    (sim.litTargetsOnly
                        ? `  dark ${Math.round((100 * dimTicks) / Math.max(1, sim.tick))}% dimmed`
                        : ""),
            );
            if (endless) {
                // How the best weapon's damage keeps up with the round's hitpoints: a
                // ratio that climbs round on round means the player outgrows the run
                const best = Math.max(...sim.weapons.map((w) => 1 + w.bonus));
                console.log(
                    `    best weapon x${best.toExponential(2)}, enemy hp x${sim.roundHp.toExponential(2)}, ` +
                        `ratio ${(best / sim.roundHp).toExponential(2)}`,
                );
            }
        }
    }
    if (sim.state === "dead") {
        // What did the damage in the last 30 seconds
        const byEnemy = new Map<string, number>();
        for (const { event } of recentHits) {
            if (event.type === "playerHit") {
                // and by the attack that did it, for a boss's (its name on the hit)
                const key =
                    event.enemyId +
                    (event.elite ? " (elite)" : "") +
                    (event.attack ? ` (${event.attack})` : "");
                byEnemy.set(key, (byEnemy.get(key) ?? 0) + event.amount);
            }
        }
        const sorted = [...byEnemy.entries()].sort((a, b) => b[1] - a[1]);
        console.log(
            "  damage taken in the last 30s: " + sorted.map(([k, v]) => `${k} ${v}`).join(", "),
        );
    }
    const fight = sim.shownBoss?.bossState?.phase;
    if (fightTicks > 0) {
        console.log(
            `  fight: ${(fightTicks / TICKS_PER_SECOND).toFixed(0)}s, ` +
                (fight
                    ? `phase ${fight.index + 1} ${sim.chase ? `chase ${sim.chase.stage}` : fight.stage}, `
                    : "") +
                `maxHp ${sim.player.maxHp}, armour ${sim.stats.armor}, ` +
                `taken ${sim.damageTaken}, dps ${Math.round(sim.dps)}` +
                (sim.ability?.anchor
                    ? `, ${guards.pressed} anchors, ${guards.binds} binds, ${guards.downs} guard downs`
                    : "") +
                (sim.map.features?.gates
                    ? `, ${sim.portalsTaken} gates, ${sim.boltsThroughRifts} bolts back through rifts, ` +
                      `${sim.refusals} refused, ${sim.islandsDevoured} islands devoured, ` +
                      `${sim.unleashesLanded} unleashed (${sim.unleashesHeld} held), ` +
                      `${sim.fragmentsCaught}/${sim.fragmentsCaught + sim.fragmentsLost} fragments, ` +
                      `${sim.stonesShattered} stone tiles shattered, ${sim.beamHealed} siphoned ` +
                      `(${sim.beamBlocked} s stood in), ${sim.ringsTaken} rings taken, ` +
                      `${sim.ringsBack} back, ${sim.dragDowns} drag-downs` +
                      (sim.map.props?.some((prop) => prop.poses)
                          ? `, ${sim.beamsOnBoss} beams on him, ${sim.collapses} pieces collapsed`
                          : "") +
                      (sim.artefacts.length > 0
                          ? `, artefacts ${
                                sim.artefacts
                                    .filter((a) => a.state === "taken")
                                    .map((a) => a.def.id)
                                    .join("+") || "none"
                            } ` + `(${sim.artefactsLost} lost)`
                          : "") +
                      (sim.chases > 0
                          ? `, chase ${sim.chasesDone}/${sim.chases} (` +
                            (sim.chaseLeads.length > 0
                                ? `${sim.chaseLeads[0].toFixed(1)} s ahead of the wave, `
                                : "") +
                            `${sim.chaseAnchors} anchored)`
                          : "") +
                      (sim.arrivals > 0
                          ? `, pull ${sim.pullsAnchored ? "anchored" : "free"}`
                          : "") +
                      (sim.endCause ? `, lost to ${sim.endCause}` : "")
                    : ""),
        );
        if (phaseTicks.length > 1 || sim.map.fight?.strikeReach !== undefined) {
            console.log(
                "  phases: " +
                    phaseTicks
                        .map(
                            (ticks, i) =>
                                `${i + 1} ${(ticks / TICKS_PER_SECOND).toFixed(0)}s` +
                                (sim.map.fight?.strikeReach !== undefined
                                    ? ` (${Math.round((100 * (reachTicks[i] ?? 0)) / ticks)}% in reach)`
                                    : ""),
                        )
                        .join(", ") +
                    (finaleTicks > 0
                        ? `, last stand ${(finaleTicks / TICKS_PER_SECOND).toFixed(0)}s`
                        : "") +
                    (chaseTicks > 0
                        ? `, chase ${(chaseTicks / TICKS_PER_SECOND).toFixed(1)}s`
                        : ""),
            );
        }
        if (bossLog.size > 1) {
            const at = (tick: number) => `${(tick / TICKS_PER_SECOND).toFixed(0)}s`;
            console.log(
                "  bosses: " +
                    [...bossLog.values()]
                        .map(
                            (log) =>
                                `${log.id} from ${at(log.from)}` +
                                log.phases
                                    .map((tick, i) => `, phase ${i + 2} at ${at(tick)}`)
                                    .join("") +
                                (log.enraged !== undefined
                                    ? `, furious at ${at(log.enraged)}`
                                    : "") +
                                (log.down !== undefined ? `, down at ${at(log.down)}` : ""),
                        )
                        .join("; ") +
                    (absorbed.length > 0
                        ? `; walkers absorbed by each blast ${absorbed.join(", ")}`
                        : "") +
                    (broken.length > 0 ? `; spells broken: ${broken.join(", ")}` : ""),
            );
        }
        if (ordeals.length > 0) {
            console.log(
                "  exhumes: " +
                    ordeals
                        .map((o) =>
                            o.seconds === undefined
                                ? "unfinished"
                                : `${o.seconds.toFixed(0)}s, ${o.left} left`,
                        )
                        .join("; "),
            );
        }
        // Which of the boss's attacks did it, over the whole fight
        const byAttack = Object.entries(sim.damageByAttack).sort((a, b) => b[1] - a[1]);
        if (byAttack.length > 0) {
            console.log(
                "  boss attacks that hit: " + byAttack.map(([k, v]) => `${k} ${v}`).join(", "),
            );
        }
    }
    if (combat) {
        const statuses = combat.statuses(sim);
        for (const { task, state } of statuses) {
            const counts = combatRuns.get(task.id) ?? { followed: 0, done: 0 };
            counts.followed++;
            counts.done += state === "done" ? 1 : 0;
            combatRuns.set(task.id, counts);
        }
        const done = statuses.filter((s) => s.state === "done").map((s) => s.task.id);
        const failed = statuses
            .filter((s) => s.state === "failed")
            .map((s) => `${s.task.id} (${s.reason ? describeCombatReason(s.reason) : ""})`);
        console.log(`  combat tasks done: ${done.join(", ") || "none"}`);
        console.log(`  combat tasks failed: ${failed.join(", ") || "none"}`);
        if (bossTimes.length > 0) {
            console.log(`  boss times: ${bossTimes.join(", ")}`);
        }
    }
    if (lair && lairWoken) {
        console.log(
            `  ${lair.def.id}${lair.empowered ? " (empowered)" : ""}: woken at ` +
                `${formatClock(wokenAt.seconds)}, level ${wokenAt.level}, ` +
                (lair.state === "beaten"
                    ? `beaten in ${Math.round(sim.seconds - wokenAt.seconds)}s`
                    : `${sim.state === "dead" ? "killed the bot" : "still up"} at ` +
                      `${Math.round(100 * lairHpLeft)}% ` +
                      `after ${Math.round(sim.seconds - wokenAt.seconds)}s`),
        );
    }
    const result = sim.getResult();
    tombsLog?.report(sim);
    const ms = performance.now() - startTime;
    if (tickMs && tickMs.length > 0) {
        tickMs.sort((a, b) => a - b);
        const at = (share: number) =>
            tickMs[Math.min(tickMs.length - 1, Math.floor(tickMs.length * share))].toFixed(3);
        const mean = tickMs.reduce((sum, t) => sum + t, 0) / tickMs.length;
        (globalThis as { gc?: () => void }).gc?.();
        console.log(
            `  ticks: ${tickMs.length}, mean ${mean.toFixed(3)}ms, p50 ${at(0.5)}, p95 ${at(0.95)}, ` +
                `p99 ${at(0.99)}, p99.9 ${at(0.999)}, worst ${at(1)}; most enemies ${mostEnemies}, ` +
                `most pickups ${mostPickups}; heap ${(process.memoryUsage().heapUsed / 1048576).toFixed(1)} MB` +
                (arrivalMs.length > 0
                    ? `; arrival ${arrivalMs.length} ticks, mean ${(
                          arrivalMs.reduce((sum, t) => sum + t, 0) / arrivalMs.length
                      ).toFixed(3)}ms, worst ${Math.max(...arrivalMs).toFixed(3)}`
                    : "") +
                (chaseMs.length > 0
                    ? `; chase ${chaseMs.length} ticks, mean ${(
                          chaseMs.reduce((sum, t) => sum + t, 0) / chaseMs.length
                      ).toFixed(3)}ms, p99 ${[...chaseMs]
                          .sort((a, b) => a - b)
                          [
                              Math.floor(chaseMs.length * 0.99)
                          ].toFixed(3)}, worst ${Math.max(...chaseMs).toFixed(3)}`
                    : ""),
        );
    }
    runs++;
    for (const set of started) {
        setsStarted.set(set, (setsStarted.get(set) ?? 0) + 1);
    }
    for (const set of finished) {
        setsFinished.set(set, (setsFinished.get(set) ?? 0) + 1);
    }
    stuckRun?.finish(sim);
    if (started.size > 0) {
        console.log(
            `  sets: ${[...started].map((s) => s + (finished.has(s) ? " (bonus)" : "")).join(", ")}`,
        );
    }
    // How far into the Great Olm a raid got: his claws' phases, then the head alone
    const olm = sim.olm;
    if (olm && !result.victory) {
        const head = sim.enemies.find((e) => e.uid === olm.uid);
        console.log(
            `  the Great Olm: phase ${olm.phase + 1}, ${Math.round((sim.tick - bossTick) / TICKS_PER_SECOND)}s in, head at ${Math.round(head?.hp ?? 0)}`,
        );
    }
    console.log(
        `${characterId} seed ${seed}: ${result.victory || lair?.state === "beaten" ? "VICTORY" : sim.state === "dead" ? "died" : "timed out"} at ` +
            `${Math.floor(result.seconds / 60)}:${String(Math.floor(result.seconds % 60)).padStart(2, "0")}, ` +
            (endless ? `round ${result.round}, ` : "") +
            `level ${result.level}, ${result.kills} kills, ${result.coins} coins, ${chests} caskets, ` +
            `${powerUps} power-ups, stuck ${Math.round(pinnedTicks / TICKS_PER_SECOND)}s ` +
            (sim.realm
                ? `realm ${dives} dives ${lapses} lapses ${sim.realm.realmCaskets} caskets ` +
                  `${Math.round((100 * realmTicks) / Math.max(1, sim.tick))}% `
                : "") +
            (sim.cold
                ? `cold ${freezes} frozen ${Math.round((100 * coldTicks) / Math.max(1, sim.tick))}% over 50 `
                : "") +
            (sim.litTargetsOnly
                ? `dark ${Math.round((100 * dimTicks) / Math.max(1, sim.tick))}% dimmed `
                : "") +
            `(${(ms / sim.tick).toFixed(3)}ms per tick)`,
    );
    if (sim.invasion) {
        const { invader, at } = sim.invasion;
        console.log(
            `  invasion: ${invader.id} due ${formatClock(at)}, ` +
                (invasionLog.from === undefined
                    ? "never came"
                    : `came ${formatClock(invasionLog.from)}, ` +
                      (invasionLog.down !== undefined
                          ? `down ${formatClock(invasionLog.down)} (${Math.round(invasionLog.down - invasionLog.from)}s)`
                          : "still up")),
        );
    }
    if (result.awakened) {
        console.log(
            `  awakened: ${result.awakened.seen ? "came" : "never came"}` +
                (result.awakened.casketCoins !== undefined
                    ? `, master casket ${result.awakened.casketCoins} coins`
                    : ""),
        );
    }
    return result;
}

// A co-op run, the bot deciding for each player whenever the run waits on
// them, and moving each as it would on their own
function runParty(characterId: string, seed: number) {
    const sim = new Sim({
        grid,
        characterId,
        metaStats,
        seed,
        mapId: map.id,
        spawnX: START.x,
        spawnY: START.y,
        endless,
        hard,
        actStep,
        expert,
        invocations,
        party: Array.from({ length: partySize }, (_, i) => ({
            name: "bot" + (i + 1),
            characterId,
            metaStats,
            unlockedItems,
            armoury,
            pet,
            trophiesFound,
            relics,
        })),
        remixes,
    });
    const maxTicks = (endless ? 90 * 60 : runSeconds()) * TICKS_PER_SECOND;
    const moves = sim.heroes.map(() => ({ x: 0, y: 0 }));
    // Each player's moves decided and not yet taken (REACT), and the one being taken
    const reacting = sim.heroes.map((): { tick: number; move: { x: number; y: number } }[] => []);
    const taken = sim.heroes.map(() => ({ x: 0, y: 0 }));
    let firstDown: number | undefined;
    let downs = 0;
    let fightTicks = 0;
    // A phased fight's time in each phase (a chase between them on its own)
    const phaseTicks: number[] = [];
    let chaseTicks = 0;
    const tombsLog = sim.map.tombs ? new TombsLog() : undefined;
    while (sim.tick < maxTicks && !sim.runOver) {
        tombsLog?.step(sim);
        if (sim.state !== "playing") {
            for (const hero of sim.waitingOn) {
                sim.as(hero.index, () => {
                    if (sim.state === "levelUp") {
                        const ranked = sim.choices
                            .map((choice, index) => ({ choice, index }))
                            .sort((a, b) => choiceScore(a.choice) - choiceScore(b.choice));
                        sim.choose(ranked[0].index);
                    } else if (sim.state === "chest") {
                        sim.resolveChest(chestAction(sim));
                    } else {
                        const choice = eventChoice(sim);
                        if (choice === -1 || !sim.chooseEventOption(choice)) {
                            sim.leaveEvent();
                        }
                    }
                });
            }
            continue;
        }
        for (const hero of sim.heroes) {
            if (hero.down || hero.left) {
                continue;
            }
            sim.as(hero.index, () => {
                if (sim.tick % 25 === 0) {
                    useItems(sim);
                }
                const planned = tombsMove(sim) ?? coxMove(sim);
                const kit = planned ? undefined : kitPlan(sim);
                if (planned) {
                    moves[hero.index] = planned;
                } else if (kit) {
                    moves[hero.index] = kit.move;
                    useKit(sim, kit);
                } else if (sim.tick % 5 === 0) {
                    moves[hero.index] = fightMove(sim) ?? botMove(sim);
                }
                if (smites) {
                    pressButton(sim, sloppy);
                }
                const queue = reacting[hero.index];
                if (queue[queue.length - 1]?.move !== moves[hero.index]) {
                    queue.push({ tick: sim.tick + reactTicks, move: moves[hero.index] });
                }
                while (queue.length > 0 && queue[0].tick <= sim.tick) {
                    taken[hero.index] = queue.shift()!.move;
                }
                const pressed = uncursed(sim, taken[hero.index]);
                sim.setInput(hero.index, pressed.x, pressed.y);
            });
        }
        sim.step();
        const phase = sim.shownBoss?.bossState?.phase;
        if (phase) {
            fightTicks++;
            if (sim.chase) {
                chaseTicks++;
            } else {
                phaseTicks[phase.index] = (phaseTicks[phase.index] ?? 0) + 1;
            }
        }
        for (const event of sim.takeEvents()) {
            if (event.type === "heroDown") {
                firstDown ??= sim.seconds;
                downs++;
            }
        }
    }
    const result = sim.getResult();
    const gear = sim.heroes.map((hero) => Object.keys(hero.gear).length);
    const outcome =
        result.victory || sim.lair?.state === "beaten"
            ? "VICTORY"
            : sim.state === "dead"
              ? "died"
              : "timed out";
    runs++;
    console.log(
        characterId +
            " seed " +
            seed +
            " party of " +
            partySize +
            ": " +
            outcome +
            " at " +
            formatClock(result.seconds) +
            ", level " +
            result.level +
            ", " +
            result.kills +
            " kills, first down " +
            (firstDown === undefined ? "never" : formatClock(firstDown)) +
            ", worn gear " +
            (gear.reduce((a, b) => a + b, 0) / gear.length).toFixed(1) +
            " each" +
            (fightTicks > 0 ? ", fight " + (fightTicks / TICKS_PER_SECOND).toFixed(0) + "s" : "") +
            // A phased fight: how far it got, each phase's time, the downs, and what ended it
            (phaseTicks.length > 1
                ? `, phase ${sim.shownBoss?.bossState?.phase ? sim.shownBoss.bossState.phase.index + 1 : "-"}` +
                  ` (${phaseTicks.map((t, i) => `${i + 1} ${(t / TICKS_PER_SECOND).toFixed(0)}s`).join(", ")}` +
                  (chaseTicks > 0 ? `, chase ${(chaseTicks / TICKS_PER_SECOND).toFixed(0)}s` : "") +
                  `), ${downs} downs, ${sim.heroes.reduce((n, h) => n + h.revived, 0)} revives` +
                  (sim.ability?.anchor
                      ? `, ${sim.dragDowns} drag-downs, ${sim.ringsTaken} rings, ${sim.ringsBack} back`
                      : "") +
                  (sim.endCause ? `, lost to ${sim.endCause}` : "")
                : "") +
            // Where a raid that timed out was held up
            (outcome === "timed out" && sim.map.raid
                ? `, in ${sim.map.raid.rooms[sim.raidRoom].name} (${sim.raidStage})`
                : ""),
    );
}

// The Forgotten Four (GAUNTLET=1, content/gauntlet.ts), on core/gauntlet.ts as the game runs it:
// the four fights in ORDER (fight map ids, comma separated; the act's by default), each as its
// adventurer, wounds carried, the camp's blessing bought by gauntletBlessing, and a fight lost
// retried up to RETRIES times (3 by default) before the run's given up. Each seed is one run;
// each try of a fight plays on its own seed.
function runGauntlet(seed: number): void {
    const order = process.env.ORDER ? process.env.ORDER.split(",") : [...GAUNTLET_FIGHTS];
    const retries = parseInt(process.env.RETRIES ?? "3");
    let run = startGauntlet(order, hard);
    const bought: string[] = [];
    while (run.phase === "fight") {
        useMap(gauntletFightId(run));
        const options = gauntletFightOptions(run);
        const character = map.fight!.character;
        const trySeed = seed * 1000 + run.index * 10 + run.tries;
        console.log(
            `\ngauntlet seed ${seed}, fight ${run.index + 1} ${map.id} as ${character}, try ` +
                `${run.tries + 1}: climb x${options.climb}, starts at ` +
                `${Math.round(options.hp * 100)}% hp, blessing ${options.blessing ?? "none"}`,
        );
        const result = runOnce(character, trySeed, options);
        const end = result.gauntlet!;
        if (!result.victory) {
            run = loseGauntletFight(run);
            if (run.tries >= retries) {
                break;
            }
            run = retryGauntletFight(run);
            continue;
        }
        run = winGauntletFight(run, {
            seconds: result.seconds,
            hp: end.hp,
            maxHp: end.maxHp,
            damageTaken: result.stats.damageTaken,
            guardDowns: end.guardDowns,
        });
        const done = run.done[run.done.length - 1];
        console.log(
            `  won in ${formatClock(done.seconds)}: ${done.points.total} points ` +
                `(speed ${done.points.speed}, safe ${done.points.safe}, guard ${done.points.guard}), ` +
                `left at ${Math.round(end.hp)}/${end.maxHp} hp -> wounds ${Math.round(done.wound * 100)}%`,
        );
        if (run.phase === "camp") {
            const blessing = gauntletBlessing(run);
            if (blessing) {
                run = chooseBlessing(run, blessing);
                bought.push(blessing);
            }
            console.log(
                `  camp: ${run.points} points left, bought ${blessing ?? "nothing"}, next starts at ` +
                    `${Math.round((1 - run.wound) * 100)}% hp`,
            );
            run = leaveGauntletCamp(run);
        }
    }
    const cleared = run.phase === "cleared";
    console.log(
        `gauntlet seed ${seed}: ${cleared ? (isGauntletClean(run) ? "CLEARED clean" : "CLEARED with retries") : `stopped at fight ${run.index + 1} (${gauntletFightId(run)})`}, ` +
            `${run.done.length}/4 won, ${gauntletRetries(run)} retries, fight time ${formatClock(gauntletSeconds(run))}, ` +
            `order ${order.join(" ")}, blessings ${bought.join(" ") || "none"}, ` +
            `fights ${run.done.map((d) => `${d.fightId.replace("awakened_", "")} ${formatClock(d.seconds).trim()} r${d.retries}`).join(", ")}`,
    );
}

// The camp's pick, as a careful player might: Rest when the wounds are a tenth or more, else the
// dearest blessing the points run to (BLESS=best: never Rest, so the wounds carry; BLESS=none)
function gauntletBlessing(run: GauntletRun): BlessingId | undefined {
    const rest = BLESSING_BY_ID.get("rest")!;
    if (process.env.BLESS === "none") {
        return undefined;
    }
    if (process.env.BLESS !== "best" && run.wound >= 0.1 && run.points >= rest.price) {
        return "rest";
    }
    const affordable = BLESSINGS.filter((b) => b.id !== "rest" && b.price <= run.points);
    return affordable.sort((a, b) => b.price - a.price)[0]?.id;
}

if (process.env.GAUNTLET === "1") {
    for (let seed = firstSeed; seed < firstSeed + seeds; seed++) {
        runGauntlet(seed);
    }
} else {
    for (const characterId of characters) {
        for (let seed = firstSeed; seed < firstSeed + seeds; seed++) {
            if (partySize > 1) {
                runParty(characterId, seed);
                continue;
            }
            console.log(`\n${characterId} seed ${seed}`);
            runOnce(characterId, seed);
        }
    }
}
if (stuckReport) {
    stuckReport.print();
    if (process.env.STUCK_JSON) {
        stuckReport.writeJson(process.env.STUCK_JSON, {
            map: process.env.MAP,
            characters: characterArg,
            seeds: seedsArg,
            from: process.env.FROM,
            meta: process.env.META,
            armoury: process.env.ARMOURY,
        });
    }
}
if (setsStarted.size > 0) {
    const total = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
    console.log(
        `\nSets started in ${runs} runs: ${total(setsStarted)}, finished: ${total(setsFinished)} ` +
            `(${[...setsStarted].map(([set, n]) => `${set} ${setsFinished.get(set) ?? 0}/${n}`).join(", ")})`,
    );
}

if (combatRuns.size > 0) {
    console.log(`\nCombat tasks done in ${runs} runs (done / followed):`);
    for (const task of COMBAT_TASKS) {
        const counts = combatRuns.get(task.id);
        if (counts) {
            console.log(`  ${task.id} (${task.tier}): ${counts.done} / ${counts.followed}`);
        }
    }
    if (bossSeconds.size > 0) {
        console.log("Boss times, arrival to kill (fastest, median, slowest):");
        for (const [id, times] of bossSeconds) {
            const sorted = [...times].sort((a, b) => a - b);
            const median = sorted[Math.floor(sorted.length / 2)];
            console.log(`  ${id}: ${sorted[0]}s, ${median}s, ${sorted[sorted.length - 1]}s`);
        }
    }
}

function formatClock(seconds: number): string {
    const s = Math.round(seconds);
    return `${String(Math.floor(s / 60)).padStart(2)}:${String(s % 60).padStart(2, "0")}`;
}
