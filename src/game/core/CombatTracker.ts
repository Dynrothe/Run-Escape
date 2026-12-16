import { getCharacter } from "../content/characters";
import {
    COMBAT_TASKS,
    COMBAT_TASK_BY_ID,
    CombatReason,
    canTrackOn,
    getGoalMaps,
} from "../content/combatTasks";
import { ENEMY_BY_ID } from "../content/enemies";
import { ITEM_BY_ID } from "../content/items";
import { isDevMap, isFunMap } from "../content/maps";
import { CombatGoal, CombatStyle, CombatTaskDef, RaidRoomDef } from "../content/types";
import { Sim, TICKS_PER_SECOND } from "./Sim";
import { Enemy, SimEvent } from "./entities";
import { fm } from "./fmath";
import { QuestProgress, SaveData, getCombatProgress } from "./save";

// Follows a run for its Combat Achievements (content/combatTasks.ts): a solo run for the solo
// tasks, a co-op run for co-op's. It only watches: it reads the sim and the events each tick or
// action drains, and never writes to either, so the run plays and hashes exactly as it would
// without it. Time is the sim's ticks. Runs that don't count get none (forRun).
//
// In co-op every player's game runs the same sim, with every hero in it, so each player's tracker
// sees the whole party (who's down, who revived whom, each one's damage to a boss) and comes to
// the same tasks at the same tick, and each player's own game banks them on their own save.

type Hero = Sim["heroes"][number];

type Watch = {
    task: CombatTaskDef;
    done: boolean;
    // Given up on for the rest of the run (a rule broken)
    failed: boolean;
    // Why it can't be done now: for the rest of the run (failed), or until its boss comes again
    // (an endless run's next round) or its room starts over (a wipe in the Tombs). Undefined
    // while it still can be.
    reason?: CombatReason;
    // A boss's window (kill, stayInReach): open from its arrival (or last stand) to its kill
    open: boolean;
    openTick: number;
    // The damage that counts (countedDamage), and the avoided attacks', as it opened
    damageAtOpen: number;
    attacksAtOpen: number;
    // hurtCursed: the damage that counted as the curse on now began; undefined while there's none
    curseBase?: number;
    boss?: Enemy;
    // stayInReach: the tick they went out of reach, -1 while in it. A tick, not a count of looks,
    // as it's looked at between ticks too (a casket, an item, the fight's button).
    outSince: number;
    // killEachWithin: arrival ticks, the ones killed in time, and the ones that weren't (until
    // they arrive again); killTogether: kill ticks; killBeforeNext, and a kill of all: the bosses
    // killed
    arrived?: Map<string, number>;
    inTime?: Set<string>;
    late?: Set<string>;
    kills?: number[];
    killed?: Set<string>;
    // guardDown, abilityHits, artefacts, revive: how many times so far
    count?: number;
    // revive: the tick each hero (by index) last went down
    downAt?: Map<number, number>;
    // teamKill: a window for each boss that's come, by its first form's id, until it's down or
    // gone (a boss with no window of its own: any boss that comes)
    teams?: Map<string, TeamWindow>;
    // allOf: its tasks' own watches
    parts?: Watch[];
};

// A teamKill's look at one boss: the tick it came, its forms' ids, and what each hero (by index)
// had dealt them by then
type TeamWindow = { openTick: number; ids: readonly string[]; dealtAtOpen: number[] };

// Where a task the run follows has got: still to do, done this run, or out of reach (reason says
// why), with how far it's come for one that counts (kills, Smites, maps)
export type CombatTaskState = "on" | "done" | "failed";
export type CombatTaskStatus = {
    task: CombatTaskDef;
    state: CombatTaskState;
    reason?: CombatReason;
    progress?: QuestProgress;
};

const NO_TASKS: readonly CombatTaskDef[] = [];

export class CombatTracker {
    private readonly watches: Watch[];
    private readonly doneIds: string[] = [];
    // Progress this run made on tasks over more runs that the save can't see from the run's
    // summary (combatProgress keys: each style a map was beaten with)
    private readonly earnedKeys: string[] = [];
    // Tasks that went out of reach since takeFailed last looked
    private failedNow: Watch[] = [];
    private over = false;
    private readonly teleportsAtStart: number;
    // The adventurer's combat style, for beatWithEach
    private readonly style: CombatStyle;

    // The tracker for a run, or none for one Combat Achievements don't follow: the fun and dev
    // maps, the raid test (?raidtest), and a fight of the Forgotten Four's gauntlet, which records
    // the gauntlet rather than the run (and starts on the last fight's hitpoints). A party follows
    // the co-op tasks, and only those; a player on their own, the rest.
    static forRun(sim: Sim, save: Readonly<SaveData>): CombatTracker | undefined {
        if (
            sim.testing ||
            sim.gauntlet !== undefined ||
            isFunMap(sim.map.id) ||
            isDevMap(sim.map.id)
        ) {
            return undefined;
        }
        return new CombatTracker(sim, save);
    }

    private constructor(
        sim: Sim,
        private readonly save: Readonly<SaveData>,
    ) {
        const hero = sim.heroes[sim.focus];
        this.teleportsAtStart = sim.raidTeleportsLeft;
        this.style = getCharacter(hero.characterId).style;
        const party = sim.heroes.length > 1;
        this.watches = COMBAT_TASKS.filter(
            (task) =>
                (task.coop === true) === party &&
                !save.combatTasks.includes(task.id) &&
                canTrackOn(task, sim.map) &&
                this.canDoInRun(task.goal, sim),
        ).map((task) => startWatch(task));
        // A boss there before the first tick (nothing yet, but cheap to be sure of)
        for (const watch of this.watches) {
            for (const each of [watch, ...(watch.parts ?? [])]) {
                const goal = each.task.goal;
                if (
                    (goal.kind === "kill" && goal.from === undefined) ||
                    goal.kind === "stayInReach"
                ) {
                    const ids = goal.kind === "kill" ? goal.bossIds : [goal.bossId];
                    const boss = sim.enemies.find(
                        (e) => e.boss && !e.dead && ids.includes(e.def.id),
                    );
                    if (boss) {
                        this.openWindow(each, sim, boss);
                    }
                }
                if (goal.kind === "teamKill") {
                    for (const e of sim.enemies) {
                        if (e.boss && !e.dead) {
                            openTeamWindow(each, sim, e.def.id);
                        }
                    }
                }
            }
        }
    }

    // The tasks this run is following
    get tasks(): readonly CombatTaskDef[] {
        return this.watches.map((w) => w.task);
    }

    // The ids of the tasks done so far this run, in order
    get done(): readonly string[] {
        return this.doneIds;
    }

    // The progress this run made that its summary doesn't show (RunSummary.combatProgress)
    get earned(): readonly string[] {
        return this.earnedKeys;
    }

    // Where each task the run follows has got, in the list's order
    statuses(sim: Sim): CombatTaskStatus[] {
        return this.watches.map((watch) => {
            const state = watch.done
                ? "done"
                : watch.failed || watch.reason !== undefined
                  ? "failed"
                  : "on";
            const progress = this.progressOf(watch, sim);
            return {
                task: watch.task,
                state,
                ...(state === "failed" && { reason: watch.reason }),
                ...(progress && { progress }),
            };
        });
    }

    // The tasks that have gone out of reach since the last call, and why
    takeFailed(): { task: CombatTaskDef; reason: CombatReason }[] {
        if (this.failedNow.length === 0) {
            return [];
        }
        const failed = this.failedNow.map((w) => ({ task: w.task, reason: w.reason! }));
        this.failedNow = [];
        return failed;
    }

    // Whether this run can do it at all, by its mode
    private canDoInRun(goal: CombatGoal, sim: Sim): boolean {
        switch (goal.kind) {
            case "beatMap":
                return (
                    !sim.endless &&
                    (!goal.hard || sim.hard) &&
                    (!goal.expert || sim.expert) &&
                    getGoalMaps(goal.maps).includes(sim.map.id)
                );
            case "win":
                return (
                    !sim.endless &&
                    (!goal.hard || sim.hard) &&
                    getGoalMaps(goal.maps).includes(sim.map.id) &&
                    (!goal.awakened || sim.awakened) &&
                    sim.remixes.length >= (goal.remixes ?? 0) &&
                    sim.invocationPoints >= (goal.points ?? 0) &&
                    sim.raidLevel >= (goal.raidLevel ?? 0) &&
                    partyStyles(sim) >= (goal.styles ?? 0)
                );
            case "beatWithEach":
                return (
                    !sim.endless &&
                    getGoalMaps(goal.maps).includes(sim.map.id) &&
                    goal.styles.includes(this.style)
                );
            case "endlessRound":
                return sim.endless && (!goal.hard || sim.hard);
            case "killCount":
                return !goal.hard || sim.hard;
            case "kill":
                return this.roomPlayed(sim, (room) =>
                    [room.boss, ...(room.others ?? []).map((o) => o.boss)].some(
                        (id) => id !== undefined && goal.bossIds.includes(id),
                    ),
                );
            case "cleanPuzzle":
                return this.roomPlayed(sim, (room) => room.puzzle?.kind === goal.puzzle);
            case "stayInReach":
                return sim.map.fight?.strikeReach !== undefined;
            case "artefacts":
                return sim.artefacts.length >= goal.count;
            case "allOf":
                return (
                    (!goal.win || !sim.endless) &&
                    goal.taskIds.every((id) =>
                        this.canDoInRun(COMBAT_TASK_BY_ID.get(id)!.goal, sim),
                    )
                );
            default:
                return true;
        }
    }

    // A task's raid room skipped this raid (RaidDef.rolls) takes the task with it
    private roomPlayed(sim: Sim, isIts: (room: RaidRoomDef) => boolean): boolean {
        const rooms = sim.map.raid?.rooms ?? [];
        return !rooms.some(isIts) || rooms.some((room, i) => isIts(room) && !sim.raidSkipped[i]);
    }

    // After every tick (and anything else that drains the sim's events), with those events.
    // Returns the tasks done just now.
    observe(sim: Sim, events: readonly SimEvent[]): readonly CombatTaskDef[] {
        if (this.over || this.watches.length === 0) {
            return NO_TASKS;
        }
        let newly: CombatTaskDef[] | undefined;
        for (const watch of this.watches) {
            if (watch.done || watch.failed) {
                continue;
            }
            const before = watch.reason;
            if (this.check(watch, sim, events)) {
                watch.done = true;
                watch.reason = undefined;
                this.doneIds.push(watch.task.id);
                (newly ??= []).push(watch.task);
            } else if (watch.reason !== undefined && before === undefined) {
                this.failedNow.push(watch);
            }
        }
        // Nothing more counts once it's won or lost, though the sim ticks on for its animations
        if (sim.runOver) {
            this.over = true;
        }
        return newly ?? NO_TASKS;
    }

    private check(watch: Watch, sim: Sim, events: readonly SimEvent[]): boolean {
        const hero = sim.heroes[sim.focus];
        const goal = watch.task.goal;
        switch (goal.kind) {
            case "beatMap":
                if (sim.state !== "victory") {
                    return false;
                }
                if (!goal.all) {
                    return true;
                }
                // This map, and every other one beaten before
                return getGoalMaps(goal.maps).every(
                    (id) => id === sim.map.id || this.save.combatProgress[`${watch.task.id}:${id}`],
                );
            case "beatWithEach": {
                if (sim.state !== "victory") {
                    return false;
                }
                // This adventurer's style, and every other one won with before
                const key = `${watch.task.id}:${this.style}`;
                if (!this.earnedKeys.includes(key)) {
                    this.earnedKeys.push(key);
                }
                return goal.styles.every(
                    (style) =>
                        style === this.style ||
                        this.save.combatProgress[`${watch.task.id}:${style}`],
                );
            }
            case "killCount": {
                if (!events.some((e) => e.type === "kill" && goal.enemyIds.includes(e.enemyId))) {
                    return false;
                }
                const progress = getCombatProgress(this.save, watch.task, sim.enemyKills)!;
                return progress.done >= progress.of;
            }
            case "endlessRound":
                return sim.round >= goal.round;
            case "reachPhase":
                return events.some(
                    (e) =>
                        e.type === "bossStage" &&
                        e.enemyId === goal.bossId &&
                        e.phase >= goal.phase,
                );
            case "kill":
                return this.checkKill(watch, goal, sim, events);
            case "teamKill":
                return this.checkTeamKill(watch, goal, sim, events);
            case "revive": {
                const downAt = (watch.downAt ??= new Map());
                const limit = goal.within === undefined ? Infinity : goal.within * TICKS_PER_SECOND;
                for (const e of events) {
                    if (e.hero === undefined) {
                        continue;
                    }
                    if (e.type === "heroDown") {
                        downAt.set(e.hero, sim.tick);
                    } else if (e.type === "heroRevived") {
                        const at = downAt.get(e.hero);
                        if (at !== undefined && sim.tick - at <= limit) {
                            watch.count = (watch.count ?? 0) + 1;
                        }
                    }
                }
                return (watch.count ?? 0) >= goal.count;
            }
            case "killEachWithin": {
                const arrived = (watch.arrived ??= new Map());
                const inTime = (watch.inTime ??= new Set());
                const late = (watch.late ??= new Set());
                const limit = goal.seconds * TICKS_PER_SECOND;
                for (const e of events) {
                    if (e.type === "bossSpawned" && goal.bossIds.includes(e.enemyId)) {
                        arrived.set(e.enemyId, sim.tick);
                        late.delete(e.enemyId);
                    } else if (e.type === "kill" && goal.bossIds.includes(e.enemyId)) {
                        const at = arrived.get(e.enemyId);
                        if (at !== undefined && sim.tick - at <= limit) {
                            inTime.add(e.enemyId);
                        }
                    }
                }
                // Up too long, or killed too late, and not in time before
                for (const [id, at] of arrived) {
                    if (!inTime.has(id) && sim.tick - at > limit) {
                        late.add(id);
                    }
                }
                watch.reason =
                    late.size > 0
                        ? { kind: "tookTooLong", enemyIds: [...late], seconds: goal.seconds }
                        : undefined;
                return inTime.size === goal.bossIds.length;
            }
            case "killBeforeNext": {
                const bosses = getBossOrder(sim);
                const killed = (watch.killed ??= new Set());
                for (const e of events) {
                    if (e.type === "kill" && e.boss) {
                        killed.add(e.enemyId);
                    } else if (e.type === "bossSpawned") {
                        // The one before it is still up
                        const i = bosses.indexOf(e.enemyId);
                        if (i > 0 && !killed.has(bosses[i - 1])) {
                            watch.failed = true;
                            watch.reason = {
                                kind: "roseBefore",
                                enemyId: e.enemyId,
                                before: bosses[i - 1],
                            };
                            return false;
                        }
                    }
                }
                // Up to the last: there's none after it to beat
                return bosses.length > 1 && bosses.slice(0, -1).every((id) => killed.has(id));
            }
            case "killTogether": {
                const kills = (watch.kills ??= []);
                for (const e of events) {
                    if (e.type === "kill" && goal.bossIds.includes(e.enemyId)) {
                        kills.push(sim.tick);
                    }
                }
                const n = kills.length;
                return (
                    n >= goal.count &&
                    kills[n - 1] - kills[n - goal.count] <= goal.seconds * TICKS_PER_SECOND
                );
            }
            case "win": {
                // Each rule only ever gets broken for good, so it's checked as it goes, for the
                // HUD, and once more as the run's won
                const broke = this.whatBroke(goal, sim, events);
                if (broke) {
                    watch.failed = true;
                    watch.reason = broke;
                    return false;
                }
                return sim.state === "victory";
            }
            case "evolve":
                return hero.evolutionsMade.length >= goal.count;
            case "clearRoom":
                return (
                    sim.raidRoom > goal.room ||
                    (sim.raidRoom === goal.room && sim.raidStage === "cleared")
                );
            case "coinsBack":
                return events.some((e) => e.type === "coinsReturned" && e.enemyId === goal.enemyId);
            case "stayInReach":
                return this.checkReach(watch, goal, sim, events);
            case "guardDown":
                for (const e of events) {
                    if (
                        e.type === "bossGuard" &&
                        e.enemyId === goal.bossId &&
                        (e.stunned || !goal.stunned) &&
                        goal.causes.includes(e.cause)
                    ) {
                        watch.count = (watch.count ?? 0) + 1;
                    }
                }
                return (watch.count ?? 0) >= goal.count;
            case "artefacts": {
                for (const e of events) {
                    if (e.type === "artefact" && e.taken && !e.spared && this.isMine(e, sim)) {
                        watch.count = (watch.count ?? 0) + 1;
                    }
                }
                const count = watch.count ?? 0;
                if (count >= goal.count) {
                    return true;
                }
                // Too few still out on their islands to make it up: one's gone to the boss
                const standing = sim.artefacts.filter((a) => a.state === "standing").length;
                if (count + standing < goal.count) {
                    watch.failed = true;
                    watch.reason = { kind: "artefactLost" };
                }
                return false;
            }
            case "abilityHits":
                for (const e of events) {
                    // Only the ones that landed on the boss: a Kindle whose flare caught no one,
                    // or a Shadow into the realm, names no one
                    if (
                        e.type === "ability" &&
                        e.abilityId === goal.abilityId &&
                        e.enemyId !== "" &&
                        (e.opened || !goal.opened)
                    ) {
                        watch.count = (watch.count ?? 0) + 1;
                    }
                }
                return (watch.count ?? 0) >= goal.count;
            case "clearPath":
                return goal.path === undefined
                    ? sim.tombsPathsDone.length > 0
                    : sim.tombsPathsDone.includes(goal.path);
            case "perfectRoom": {
                // Its room's the one there while the party's on its path. A wipe sends them back
                // to its safe corridor to start it over, so a mistake only spoils the attempt
                // it's in (one in the tick they wiped was the attempt that ended). A mistake in
                // the tick it's beaten still counts.
                if (sim.tombsPath !== goal.path) {
                    return false;
                }
                const room = sim.tombsRoom;
                if (!room?.started) {
                    watch.reason = undefined;
                    return false;
                }
                if (events.some((e) => e.type === "tombsMistake" && e.path === goal.path)) {
                    watch.reason = { kind: "puzzleMistake" };
                }
                return watch.reason === undefined && room.doneTick !== undefined;
            }
            case "cleanPuzzle": {
                // Its room's own while it's there; the room's played once a run
                const puzzle = sim.raidPuzzle;
                if (puzzle?.kind !== goal.puzzle) {
                    return false;
                }
                if (
                    events.some((e) => e.type === "raidPuzzleMistake" && e.puzzle === goal.puzzle)
                ) {
                    watch.reason = { kind: "puzzleMistake" };
                }
                return watch.reason === undefined && puzzle.done;
            }
            case "allOf": {
                const parts = watch.parts!;
                for (const part of parts) {
                    if (!part.done && !part.failed && this.check(part, sim, events)) {
                        part.done = true;
                        part.reason = undefined;
                    }
                }
                // One of them out of reach puts the whole out of reach, as long as it is
                const spoilt = parts.find((p) => !p.done && (p.failed || p.reason !== undefined));
                if (spoilt) {
                    watch.failed = spoilt.failed;
                    watch.reason = { kind: "part", taskId: spoilt.task.id, reason: spoilt.reason! };
                    return false;
                }
                watch.reason = undefined;
                return parts.every((p) => p.done) && (!goal.win || sim.state === "victory");
            }
        }
    }

    // What's broken a win's rules, hitpoints or time so far, if anything
    private whatBroke(
        goal: Extract<CombatGoal, { kind: "win" }>,
        sim: Sim,
        events: readonly SimEvent[],
    ): CombatReason | undefined {
        const hero = sim.heroes[sim.focus];
        const rules = goal.rules ?? {};
        // The lowest they've gone, as the sim caught it hit by hit: a heal or a revive in the same
        // tick doesn't hide a dip
        if (
            goal.hpAbove !== undefined &&
            Math.min(hero.lowestHpShare, hero.player.hp / hero.player.maxHp) < goal.hpAbove
        ) {
            return { kind: "hpBelow", percent: Math.round(goal.hpAbove * 100) };
        }
        if (rules.noGear && events.some((e) => e.type === "equip" && this.isMine(e, sim))) {
            return { kind: "gear" };
        }
        if (
            rules.noSleepwalkers &&
            events.some((e) => e.type === "bossAbsorbBlast" && e.absorbed > 0)
        ) {
            return { kind: "sleepwalker" };
        }
        if (goal.within !== undefined && sim.seconds >= goal.within) {
            return { kind: "over", seconds: goal.within };
        }
        if (goal.damage !== undefined && countedDamage(hero, goal.except) > goal.damage) {
            return goal.damage === 0
                ? (lastHit(events, sim) ?? { kind: "tookDamage" })
                : { kind: "tookOver", damage: goal.damage };
        }
        if (rules.oneWeapon && hero.weapons.length > 1) {
            return { kind: "secondWeapon" };
        }
        if (rules.noPassives && hero.passives.length > 0) {
            return { kind: "passive" };
        }
        if (
            rules.noTakeBacks &&
            (hero.rerollsLeft < hero.rerollsAtStart ||
                hero.skips > 0 ||
                hero.banished.size + hero.banishedItems.size + hero.banishedSets.size > 0)
        ) {
            return { kind: "takeBacks" };
        }
        if (rules.noTeleports && sim.raidTeleportsLeft !== this.teleportsAtStart) {
            return { kind: "teleporter" };
        }
        // The Theatre's supply chest takes raid points. The Tombs' points aren't counted as earned
        // (raidPointsEarned is the Theatre's), and its supplies are the Spirit's, used from the
        // inventory (below).
        if (rules.noSupplies && sim.map.raid && hero.raidPoints !== hero.raidPointsEarned) {
            return { kind: "supplies" };
        }
        if (
            rules.noSupplies &&
            events.some((e) => e.type === "itemUsed" && this.isMine(e, sim) && isSupply(e.itemId))
        ) {
            return { kind: "usedSupply" };
        }
        // The Tombs count their wipes; elsewhere (the Chambers) a revive is the death
        const died = sim.map.tombs ? sim.tombsDeaths > 0 : events.some((e) => e.type === "revive");
        if (rules.noDeaths && died) {
            return { kind: "died" };
        }
        if (
            rules.noFreezing &&
            events.some((e) => e.type === "frozenSolid" && this.isMine(e, sim))
        ) {
            return { kind: "frozen" };
        }
        if (rules.noneDown) {
            const downed = whoWentDown(sim, events);
            if (downed) {
                return { kind: "wentDown", name: downed.name };
            }
        }
        return undefined;
    }

    // Co-op's kill of a boss by the whole party (teamKill): each boss watched from its arrival to
    // the last of its copies going down, and spoilt by anyone in the party going down, a player's
    // light share of its damage, or time. A boss that goes without being killed (the Highwayman
    // off with his coins) is let go.
    private checkTeamKill(
        watch: Watch,
        goal: Extract<CombatGoal, { kind: "teamKill" }>,
        sim: Sim,
        events: readonly SimEvent[],
    ): boolean {
        const teams = (watch.teams ??= new Map());
        const spoil = (why: CombatReason) => {
            teams.clear();
            watch.reason = why;
        };
        for (const e of events) {
            if (e.type === "bossSpawned") {
                openTeamWindow(watch, sim, e.enemyId);
                continue;
            }
            if (teams.size === 0) {
                continue;
            }
            if (goal.noneDown && e.type === "heroDown") {
                spoil({ kind: "wentDown", name: sim.heroes[e.hero ?? sim.focus].name });
                continue;
            }
            if (e.type !== "kill" || !e.boss) {
                continue;
            }
            for (const [key, team] of teams) {
                // Down once every copy of it is (co-op's bosses come in copies)
                if (!team.ids.includes(e.enemyId) || isUp(sim, team.ids)) {
                    continue;
                }
                teams.delete(key);
                const why = lightShare(team, goal, sim) ?? this.teamLateness(team, goal, sim);
                if (!why) {
                    return true;
                }
                watch.reason = why;
            }
        }
        for (const [key, team] of teams) {
            // (one down since it came: one already down as it came isn't the fight's)
            const downed = goal.noneDown
                ? sim.heroes.find((hero) => hero.down && hero.outTick >= team.openTick)
                : undefined;
            if (downed) {
                spoil({ kind: "wentDown", name: downed.name });
                break;
            }
            const late = this.teamLateness(team, goal, sim);
            if (late) {
                teams.delete(key);
                watch.reason = late;
            } else if (!isUp(sim, team.ids)) {
                teams.delete(key);
            }
        }
        return false;
    }

    private teamLateness(
        team: TeamWindow,
        goal: Extract<CombatGoal, { kind: "teamKill" }>,
        sim: Sim,
    ): CombatReason | undefined {
        return goal.within !== undefined &&
            sim.tick - team.openTick > goal.within * TICKS_PER_SECOND
            ? { kind: "notWithin", seconds: goal.within }
            : undefined;
    }

    private checkKill(
        watch: Watch,
        goal: Extract<CombatGoal, { kind: "kill" }>,
        sim: Sim,
        events: readonly SimEvent[],
    ): boolean {
        const hero = sim.heroes[sim.focus];
        for (const e of events) {
            if (!watch.open) {
                const opens =
                    goal.from === "finale"
                        ? e.type === "bossStage" &&
                          e.stage === "finale" &&
                          goal.bossIds.includes(e.enemyId)
                        : e.type === "bossSpawned" && goal.bossIds.includes(e.enemyId);
                if (opens) {
                    this.openWindow(watch, sim);
                    watch.killed = undefined;
                }
                continue;
            }
            if (!this.isMine(e, sim)) {
                continue;
            }
            const broke = whatSpoils(e, goal);
            if (broke) {
                watch.open = false;
                watch.reason = broke;
                continue;
            }
            if (e.type === "kill" && goal.bossIds.includes(e.enemyId)) {
                // Every one of them (the Vanguards), and none left up: Challenge Mode's third shaman
                // is the first's id again
                if (goal.all) {
                    const killed = (watch.killed ??= new Set());
                    killed.add(e.enemyId);
                    const left = sim.enemies.some(
                        (enemy) => enemy.boss && !enemy.dead && goal.bossIds.includes(enemy.def.id),
                    );
                    if (killed.size < goal.bossIds.length || left) {
                        continue;
                    }
                }
                watch.open = false;
                const why =
                    this.whatSpoilt(watch, goal, hero, sim, events) ??
                    this.lateness(watch, goal, sim);
                if (!why) {
                    return true;
                }
                watch.reason = why;
            }
        }
        // What's polled rather than evented: anything that ends it early (it opens again when the
        // boss next arrives, in an endless run's next round)
        if (watch.open) {
            const why =
                this.whatSpoilt(watch, goal, hero, sim, events) ?? this.lateness(watch, goal, sim);
            if (why) {
                watch.open = false;
                watch.reason = why;
            }
        }
        return false;
    }

    // What's spoilt the window by what it's taken so far, if anything
    private whatSpoilt(
        watch: Watch,
        goal: Extract<CombatGoal, { kind: "kill" }>,
        hero: Hero,
        sim: Sim,
        events: readonly SimEvent[],
    ): CombatReason | undefined {
        const counted = countedDamage(hero, goal.except);
        for (const avoid of goal.without ?? []) {
            if (avoid === "damage" && counted > watch.damageAtOpen) {
                return lastHit(events, sim) ?? { kind: "tookDamage" };
            }
            // Polled: whatever hurt them between one look and the next while the curse was on
            if (avoid === "hurtCursed") {
                if (!hero.curse) {
                    watch.curseBase = undefined;
                } else if (watch.curseBase === undefined) {
                    watch.curseBase = counted;
                } else if (counted > watch.curseBase) {
                    return { kind: "hurtCursed" };
                }
            }
            if (
                typeof avoid === "object" &&
                sumAttacks(hero.damageByAttack, avoid.attacks) > watch.attacksAtOpen
            ) {
                // Its hit's in these events: only a boss's attacks are counted by name, and
                // they're evented as they land
                return (
                    lastHit(events, sim, avoid.attacks) ?? {
                        kind: "hitByOneOf",
                        attacks: avoid.attacks,
                    }
                );
            }
        }
        return undefined;
    }

    private lateness(
        watch: Watch,
        goal: Extract<CombatGoal, { kind: "kill" }>,
        sim: Sim,
    ): CombatReason | undefined {
        return goal.within !== undefined &&
            sim.tick - watch.openTick > goal.within * TICKS_PER_SECOND
            ? { kind: "notWithin", seconds: goal.within }
            : undefined;
    }

    private checkReach(
        watch: Watch,
        goal: Extract<CombatGoal, { kind: "stayInReach" }>,
        sim: Sim,
        events: readonly SimEvent[],
    ): boolean {
        for (const e of events) {
            if (e.type === "bossSpawned" && e.enemyId === goal.bossId && !watch.open) {
                this.openWindow(watch, sim);
            } else if (e.type === "kill" && e.enemyId === goal.bossId && watch.open) {
                watch.open = false;
                return true;
            }
        }
        const boss = watch.boss;
        if (!watch.open || !boss) {
            return false;
        }
        const state = boss.bossState;
        const phase = state?.phase;
        // His descent, a kneel at a phase's threshold, a leap, or the gaze he leaps to the middle
        // for: out of reach then is his doing
        const excused =
            sim.intro !== undefined ||
            phase?.pauseEnd !== undefined ||
            state?.leap !== undefined ||
            state?.windup?.attack.toMiddle === true;
        const player = sim.heroes[sim.focus].player;
        const reach = sim.map.fight!.strikeReach!;
        if (excused || fm.hypot(boss.x - player.x, boss.y - player.y) <= reach) {
            watch.outSince = -1;
        } else if (watch.outSince < 0) {
            watch.outSince = sim.tick;
        } else if (sim.tick - watch.outSince >= goal.seconds * TICKS_PER_SECOND) {
            watch.failed = true;
            watch.reason = { kind: "outOfReach", seconds: goal.seconds };
        }
        return false;
    }

    private openWindow(watch: Watch, sim: Sim, boss?: Enemy): void {
        const hero = sim.heroes[sim.focus];
        const goal = watch.task.goal;
        watch.open = true;
        watch.openTick = sim.tick;
        watch.reason = undefined;
        watch.damageAtOpen = countedDamage(hero, goal.kind === "kill" ? goal.except : undefined);
        watch.outSince = -1;
        watch.curseBase = undefined;
        if (goal.kind === "kill") {
            const attacks = goal.without?.flatMap((a) => (typeof a === "object" ? a.attacks : []));
            watch.attacksAtOpen = sumAttacks(hero.damageByAttack, attacks ?? []);
        }
        if (goal.kind === "stayInReach") {
            watch.boss =
                boss ?? sim.enemies.find((e) => e.boss && !e.dead && e.def.id === goal.bossId);
        }
    }

    // How far a task's got, for one that counts its way there
    private progressOf(watch: Watch, sim: Sim): QuestProgress | undefined {
        const goal = watch.task.goal;
        const hero = sim.heroes[sim.focus];
        const upTo = (done: number, of: number) => ({ done: Math.min(done, of), of });
        switch (goal.kind) {
            case "killCount":
                return getCombatProgress(this.save, watch.task, sim.enemyKills);
            case "beatMap":
                return goal.all ? getCombatProgress(this.save, watch.task) : undefined;
            case "beatWithEach": {
                const id = watch.task.id;
                const won = goal.styles.filter(
                    (style) =>
                        this.save.combatProgress[`${id}:${style}`] ||
                        this.earnedKeys.includes(`${id}:${style}`),
                );
                return upTo(won.length, goal.styles.length);
            }
            case "endlessRound":
                return upTo(sim.round, goal.round);
            case "evolve":
                return upTo(hero.evolutionsMade.length, goal.count);
            case "revive":
                return upTo(watch.count ?? 0, goal.count);
            case "killEachWithin":
                return upTo(watch.inTime?.size ?? 0, goal.bossIds.length);
            case "guardDown":
            case "abilityHits":
            case "artefacts":
                return upTo(watch.count ?? 0, goal.count);
            case "allOf":
                return upTo(watch.parts!.filter((p) => p.done).length, watch.parts!.length);
            default:
                return undefined;
        }
    }

    // A personal event that's this player's (all of them, on your own)
    private isMine(event: SimEvent, sim: Sim): boolean {
        return event.hero === undefined || event.hero === sim.focus;
    }
}

function startWatch(task: CombatTaskDef): Watch {
    const goal = task.goal;
    return {
        task,
        done: false,
        failed: false,
        open: false,
        openTick: 0,
        damageAtOpen: 0,
        attacksAtOpen: 0,
        outSince: -1,
        ...(goal.kind === "allOf" && {
            parts: goal.taskIds.map((id) => startWatch(COMBAT_TASK_BY_ID.get(id)!)),
        }),
    };
}

// A teamKill's window for a boss that's come, if it's one the goal wants (its first form; any
// boss, for a goal that names none) and there isn't one already. It clears the last one's reason:
// this one can still be done.
function openTeamWindow(watch: Watch, sim: Sim, bossId: string): void {
    const goal = watch.task.goal as Extract<CombatGoal, { kind: "teamKill" }>;
    const teams = (watch.teams ??= new Map());
    if ((goal.bossIds && goal.bossIds[0] !== bossId) || teams.has(bossId)) {
        return;
    }
    const ids = goal.bossIds ?? [bossId];
    teams.set(bossId, {
        openTick: sim.tick,
        ids,
        dealtAtOpen: sim.heroes.map((hero) => dealtTo(hero, ids)),
    });
    watch.reason = undefined;
}

// Whether any of these bosses (any copy) is still up
function isUp(sim: Sim, ids: readonly string[]): boolean {
    return sim.enemies.some((enemy) => enemy.boss && !enemy.dead && ids.includes(enemy.def.id));
}

// What a hero's dealt these bosses (each of their copies) over the run
function dealtTo(hero: Hero, bossIds: readonly string[]): number {
    return sumAttacks(hero.bossDamage, bossIds);
}

// The player in the party (any who haven't left) furthest short of their share of a teamKill's
// boss's damage, if any is
function lightShare(
    team: TeamWindow,
    goal: Extract<CombatGoal, { kind: "teamKill" }>,
    sim: Sim,
): CombatReason | undefined {
    if (goal.share === undefined) {
        return undefined;
    }
    const dealt = sim.heroes.map(
        (hero) => dealtTo(hero, team.ids) - (team.dealtAtOpen[hero.index] ?? 0),
    );
    const total = dealt.reduce((sum, each) => sum + each, 0);
    const present = sim.heroes.filter((hero) => !hero.left);
    if (present.length === 0) {
        return undefined;
    }
    const least = present.reduce((a, b) => (dealt[b.index] < dealt[a.index] ? b : a));
    // None of it the party's (another faction's kill) is no one's share
    return total <= 0 || dealt[least.index] < (goal.share * total) / present.length
        ? {
              kind: "lightShare",
              name: least.name,
              percent: total > 0 ? Math.floor((100 * dealt[least.index]) / total) : 0,
          }
        : undefined;
}

// Co-op: the hero who went down in these events, or one who's down now
function whoWentDown(sim: Sim, events: readonly SimEvent[]): Hero | undefined {
    const e = events.find((event) => event.type === "heroDown");
    return e ? sim.heroes[e.hero ?? sim.focus] : sim.heroes.find((hero) => hero.down);
}

// How many combat styles there are among the party's adventurers
function partyStyles(sim: Sim): number {
    return new Set(sim.heroes.map((hero) => getCharacter(hero.characterId).style)).size;
}

// What an event spoils a kill's window with, if anything: a hit from the boss, a sleepwalker
// reaching it, a healer healing it
function whatSpoils(
    e: SimEvent,
    goal: Extract<CombatGoal, { kind: "kill" }>,
): CombatReason | undefined {
    const without = goal.without ?? [];
    if (
        e.type === "playerHit" &&
        !e.missed &&
        without.includes("hits") &&
        goal.bossIds.includes(e.enemyId)
    ) {
        return { kind: "hitBy", attack: e.attack, enemyId: e.enemyId };
    }
    if (e.type === "bossAbsorbBlast" && e.absorbed > 0 && without.includes("sleepwalkers")) {
        return { kind: "sleepwalker" };
    }
    if (
        e.type === "enemyHealed" &&
        without.includes("heals") &&
        goal.bossIds.includes(e.enemyId) &&
        (!goal.healers || goal.healers.includes(e.healerId))
    ) {
        return { kind: "healed", enemyId: e.enemyId };
    }
    if (e.type === "bossesDrifted" && without.includes("drifted")) {
        return { kind: "drifted" };
    }
    // Vespula down, her portal's open (BossDef.lands)
    if (e.type === "bossLanded" && without.includes("landed")) {
        return { kind: "landed", enemyId: e.enemyId };
    }
    return undefined;
}

// The last hit on this player in these events (only from these attacks, if given), as "hit by"
// its attack or whoever landed it. Not one that missed (Trickster's, a pet's bubble), or a
// Harvest's cost (the Soulreaper axe's, which names the weapon).
function lastHit(
    events: readonly SimEvent[],
    sim: Sim,
    attacks?: readonly string[],
): CombatReason | undefined {
    for (let i = events.length - 1; i >= 0; i--) {
        const e = events[i];
        if (
            e.type === "playerHit" &&
            !e.missed &&
            ENEMY_BY_ID.has(e.enemyId) &&
            (e.hero === undefined || e.hero === sim.focus) &&
            (!attacks || (e.attack !== undefined && attacks.includes(e.attack)))
        ) {
            return { kind: "hitBy", attack: e.attack, enemyId: e.enemyId };
        }
    }
    return undefined;
}

// A raid's supply (the Tombs of Amascut's, the Helpful Spirit's), as an item in the inventory
function isSupply(itemId: string): boolean {
    const item = ITEM_BY_ID.get(itemId);
    return item?.kind === "utility" && item.use.kind === "supply";
}

// What they've taken, less what these attacks did: what a damage goal counts
function countedDamage(hero: Hero, except: readonly string[] = []): number {
    return hero.damageTaken - sumAttacks(hero.damageByAttack, except);
}

function sumAttacks(damage: Record<string, number>, attacks: readonly string[]): number {
    let sum = 0;
    for (const name of attacks) {
        sum += damage[name] ?? 0;
    }
    return sum;
}

// The map's bosses in the order they're due, the final one last
const bossOrders = new WeakMap<object, string[]>();
function getBossOrder(sim: Sim): string[] {
    let order = bossOrders.get(sim.map);
    if (!order) {
        order = sim.map.events
            .filter((e) => e.kind === "boss" || e.kind === "finalBoss")
            .map((e) => e.enemyId);
        bossOrders.set(sim.map, order);
    }
    return order;
}
