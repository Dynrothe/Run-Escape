// Finds enemies that get stuck on a map's scenery instead of reaching the player: plays a map (or a
// raid's room) with a hero who can't die and stands still, and reports every enemy that stayed in
// one spot for a while short of them (src/game/dev/stuckWatch.ts says what counts).
//
//   bun run tsx scripts/dev/stuck-monsters.ts                         # Theatre of Blood, every room
//   bun run tsx scripts/dev/stuck-monsters.ts --room 3                # only its third room
//   bun run tsx scripts/dev/stuck-monsters.ts --map morytania --seconds 300
//   bun run tsx scripts/dev/stuck-monsters.ts --room 3 --seeds 3 --json > stuck.json
//
// Options:
//   --map <id>         the map (theatre_of_blood by default)
//   --room <n>         a raid's room, 1 for the first; every room when left out
//   --seconds <s>      how long each room (or the map) is played: 120 by default, inside a room's
//                      waves, so its boss doesn't come
//   --seeds <n>        how many seeds, from 1 (3 by default; each is a different run)
//   --character <id>   the adventurer (warrior by default)
//   --stand <x,y>      where the hero stands, in world tiles (the room's or map's start otherwise)
//   --stuck <s>        seconds in one spot before an enemy counts as stuck (2 by default)
//   --bosses           count bosses too (left out, as they stand still on purpose)
//   --json             JSON on stdout instead of the table, for agents and for comparing runs
//
// The hero never moves, so every enemy should end up next to them: one that doesn't, while its
// flow field says there's a way, is what this is for. "wall" means it was pressed against the
// map's collision, "crowd" only against other enemies. Positions are world tiles: in dev,
// game.sim.player.x = x; game.sim.player.y = y puts the hero there to look.
import { getCharacter } from "../../src/game/content/characters";
import { getMap } from "../../src/game/content/maps";
import { emptyStats } from "../../src/game/content/types";
import { Sim, TICKS_PER_SECOND } from "../../src/game/core/Sim";
import { ArenaGrid } from "../../src/game/core/world/ArenaGrid";
import { chestAction } from "../../src/game/dev/autoPick";
import { StuckEpisode, StuckWatch, summarise } from "../../src/game/dev/stuckWatch";
import { loadRegionData } from "../game/collision-snapshot";

type Args = {
    map: string;
    room?: number;
    seconds: number;
    seeds: number;
    character: string;
    stand?: { x: number; y: number };
    stuck: number;
    bosses: boolean;
    json: boolean;
};

function parseArgs(argv: string[]): Args {
    const args: Args = {
        map: "theatre_of_blood",
        seconds: 120,
        seeds: 3,
        character: "warrior",
        stuck: 2,
        bosses: false,
        json: false,
    };
    for (let i = 0; i < argv.length; i++) {
        const flag = argv[i];
        const value = () => {
            const next = argv[++i];
            if (next === undefined) {
                fail(`${flag} needs a value`);
            }
            return next;
        };
        if (flag === "--map") {
            args.map = value();
        } else if (flag === "--room") {
            args.room = positive(flag, value());
        } else if (flag === "--seconds") {
            args.seconds = positive(flag, value());
        } else if (flag === "--seeds") {
            args.seeds = positive(flag, value());
        } else if (flag === "--character") {
            args.character = value();
        } else if (flag === "--stand") {
            const [x, y] = value().split(",").map(Number);
            if (!Number.isFinite(x) || !Number.isFinite(y)) {
                fail("--stand takes x,y in world tiles");
            }
            args.stand = { x, y };
        } else if (flag === "--stuck") {
            args.stuck = positive(flag, value());
        } else if (flag === "--bosses") {
            args.bosses = true;
        } else if (flag === "--json") {
            args.json = true;
        } else {
            fail(`Unknown option ${flag} (see the top of scripts/dev/stuck-monsters.ts)`);
        }
    }
    return args;
}

function positive(flag: string, text: string): number {
    const value = Number(text);
    if (!(value > 0)) {
        fail(`${flag} takes a number over 0`);
    }
    return value;
}

function fail(message: string): never {
    console.error(message);
    process.exit(2);
}

// What one room (or a map off a raid) came to on one seed
type RoomRun = {
    seed: number;
    room?: number;
    roomName?: string;
    seconds: number;
    stand: { x: number; y: number };
    enemiesSeen: number;
    episodes: StuckEpisode[];
};

function playRoom(args: Args, grid: ArenaGrid, seed: number, room?: number): RoomRun {
    const map = getMap(args.map);
    const sim = new Sim({
        grid,
        characterId: args.character,
        // Nothing bought: the run as a new player has it
        metaStats: emptyStats(),
        mapId: map.id,
        spawnX: map.spawn.x,
        spawnY: map.spawn.y,
        seed,
    });
    sim.devGod = true;
    if (room !== undefined) {
        // Straight into the room's waves, as the raid gets there (private: tests call it too)
        sim["beginRaidRoom"](room - 1);
    }
    if (args.stand) {
        sim.player.x = sim.player.prevX = args.stand.x;
        sim.player.y = sim.player.prevY = args.stand.y;
    }
    const stand = { x: round(sim.player.x), y: round(sim.player.y) };
    const watch = new StuckWatch({ seconds: args.stuck, bosses: args.bosses });
    const seen = new Set<number>();
    const endTick = sim.tick + args.seconds * TICKS_PER_SECOND;
    while (sim.tick < endTick && !sim.runOver) {
        if (sim.state === "levelUp") {
            sim.choose(0);
            continue;
        }
        if (sim.state === "chest") {
            sim.resolveChest(chestAction(sim));
            continue;
        }
        if (sim.state === "event") {
            sim.leaveEvent();
            continue;
        }
        // The waves only: a boss's arrival or the next room would be a different test
        if (room !== undefined && (sim.raidRoom !== room - 1 || sim.raidStage !== "waves")) {
            break;
        }
        sim.step(0, 0);
        watch.step(sim);
        for (const enemy of sim.enemies) {
            seen.add(enemy.uid);
        }
    }
    watch.finish(sim);
    return {
        seed,
        room,
        roomName: room !== undefined ? map.raid?.rooms[room - 1].name : undefined,
        seconds: round((sim.tick - (endTick - args.seconds * TICKS_PER_SECOND)) / TICKS_PER_SECOND),
        stand,
        enemiesSeen: seen.size,
        episodes: watch.episodes,
    };
}

function round(value: number): number {
    return Math.round(value * 10) / 10;
}

function main(): void {
    const args = parseArgs(process.argv.slice(2));
    const map = getMap(args.map);
    getCharacter(args.character);
    const rooms = map.raid?.rooms;
    if (args.room !== undefined && (!rooms || args.room > rooms.length)) {
        fail(`${map.id} has ${rooms ? `${rooms.length} rooms` : "no rooms (it isn't a raid)"}`);
    }
    const roomList: (number | undefined)[] = !rooms
        ? [undefined]
        : args.room !== undefined
          ? [args.room]
          : rooms.map((_, index) => index + 1);
    // Timings and the like go to stderr, so --json's stdout is only the JSON
    const log = args.json ? console.error : console.log;
    const started = performance.now();
    const grid = new ArenaGrid(loadRegionData(map));
    log(`${map.name}: collision loaded in ${Math.round(performance.now() - started)} ms`);

    const runs: RoomRun[] = [];
    for (const room of roomList) {
        for (let seed = 1; seed <= args.seeds; seed++) {
            runs.push(playRoom(args, grid, seed, room));
        }
    }

    const report = {
        map: map.id,
        character: args.character,
        settings: {
            seconds: args.seconds,
            seeds: args.seeds,
            stuckSeconds: args.stuck,
            bosses: args.bosses,
        },
        rooms: roomList.map((room) => {
            const own = runs.filter((run) => run.room === room);
            const episodes = own.flatMap((run) => run.episodes);
            return {
                room,
                name: own[0]?.roomName,
                stand: own[0]?.stand,
                secondsPlayed: round(own.reduce((sum, run) => sum + run.seconds, 0)),
                enemiesSeen: own.reduce((sum, run) => sum + run.enemiesSeen, 0),
                stuckEpisodes: episodes.length,
                stuckSeconds: round(episodes.reduce((sum, e) => sum + e.seconds, 0)),
                byEnemy: summarise(episodes),
                episodes: own.flatMap((run) =>
                    run.episodes.map((episode) => ({ seed: run.seed, ...episode })),
                ),
            };
        }),
    };

    if (args.json) {
        console.log(JSON.stringify(report, null, 2));
        return;
    }
    for (const room of report.rooms) {
        const title = room.room !== undefined ? `Room ${room.room}: ${room.name}` : map.name;
        console.log(
            `\n${title}  (standing at ${room.stand?.x}, ${room.stand?.y}; ` +
                `${room.secondsPlayed}s over ${args.seeds} seed(s), ${room.enemiesSeen} enemies)`,
        );
        if (room.byEnemy.length === 0) {
            console.log("  nothing got stuck");
            continue;
        }
        console.log(
            `  ${"enemy".padEnd(28)}${"size".padStart(6)}${"times".padStart(7)}` +
                `${"wall".padStart(6)}${"crowd".padStart(7)}${"total s".padStart(9)}${"longest".padStart(9)}`,
        );
        for (const row of room.byEnemy) {
            console.log(
                `  ${`${row.name} (${row.enemyId})`.slice(0, 27).padEnd(28)}` +
                    `${row.radius.toFixed(2).padStart(6)}${String(row.episodes).padStart(7)}` +
                    `${String(row.wall).padStart(6)}${String(row.crowd).padStart(7)}` +
                    `${row.totalSeconds.toFixed(1).padStart(9)}${row.longestSeconds.toFixed(1).padStart(9)}`,
            );
        }
        const worst = [...room.episodes].sort((a, b) => b.seconds - a.seconds).slice(0, 5);
        console.log("  longest:");
        for (const e of worst) {
            console.log(
                `    seed ${e.seed} ${e.name} at ${e.x}, ${e.y} from ${e.atSeconds}s for ` +
                    `${e.seconds}s (${e.cause}, ${e.distance} tiles off)`,
            );
        }
    }
    console.log(
        `\nDone in ${((performance.now() - started) / 1000).toFixed(1)}s. --json for the data.`,
    );
}

main();
