import { ActorAnim, ActorModel, ActorRenderer } from "../../mapviewer/webgl/actor/ActorRenderer";
import { getEnemy } from "../content/enemies";
import { getBossPrayerStyles, isPrayerIgnored } from "../content/raidBosses";
import { ZEBAK } from "../content/tombs";
import { ArenaStatue, BossAttackDef, EnemyDef, VoidPoolsDef } from "../content/types";
import {
    FREEZE_SPOTANIM,
    METEOR_FIT,
    Sim,
    TICKS_PER_SECOND,
    meteorFallen,
    yawFromVector,
} from "../core/Sim";
import { SHADOW_SOFT, cycleStage, shadowOutline, statueMiddle } from "../core/arena";
import {
    BossQuarters,
    BossWindup,
    Enemy,
    GroundHazard,
    Lair,
    SimEvent,
    SurgeLane,
    WardPillars,
} from "../core/entities";
import { t, tl } from "../i18n";
import {
    GameAssets,
    HINT_ARROW_SPRITE,
    PRAYER_HEADICON_SPRITE,
    getEnemyModelKey,
    getPrayerHeadicon,
    getStatueModelKey,
} from "./GameAssets";
import { Overlay, ScreenPoint } from "./Overlay";

// What a boss with a fight of its own puts in the world (BossDef.phases,
// BossDef.intro): marks on the ground, bullets, the dark of its entrance. All of
// it is warned on the ground, so anything here that's hard to read is a bug.

const BEAM_MS = 700;
// Ocellus's: a portal's look drawn this far behind its mouth's face, turned this much more than
// the way it faces (RS yaw), how long a rift's opening and shutting play, and how strongly its
// tint glows; the Blade's hand's strip and its edge (the hand is its strip: the cache's shadow
// slashes are a dark cloud of 3,193 triangles, 4335, or don't show at its size, 4337), and a
// discharge's ring going out; arcs on the floor in steps of about this long
const PORTAL_BACK = 0.3;
const PORTAL_YAW = 0;
const PORTAL_OPEN_TICKS = 30;
// A chase's portals and the Vault's (Portal.shown), this much bigger than a rift's: the way out,
// not a side door
const SHOWN_PORTAL_SCALE = 1.9;
// A lash (EnemyDef.charge lash) along the floor: seen this long, a jagged line of so many pieces
// across this far either side, its kinks moving every few ticks
const LASH_TICKS = 70;
const LASH_KINK = 0.35;
const LASH_STEP = 0.9;
const LASH_FLICKER = 3;
const PORTAL_TINT = 0.6;
// (with its void, BossAttackDef.voids, H8: only a faint edge, the void's the strip)
const HAND_FILL = "rgba(255, 40, 120, 0.32)";
const HAND_EDGE = "rgba(255, 170, 210, 0.75)";
const VOID_FILL = "rgba(60, 10, 90, 0.12)";
const VOID_EDGE = "rgba(200, 130, 255, 0.45)";
const DISCHARGE_FILL = "rgba(255, 70, 140, 0.6)";
// A discharge's void pools are drawn this many tiles either way of the hero, no further; and the
// hand's and the ring's pools a whisker over the floor (tiles), so they're never under its top
// (out over the Archive's raised rim, past the floor, the rim still hides the hand's last tile)
const DISCHARGE_VOID_VIEW = 14;
const VOID_RISE = 0.08;
const RING_STEP = 0.8;
// A boss up in the air (BossPhasesDef lift, H9: Ocellus drifts round the disc): its shadow on the
// floor under it, discs one inside another out to this many tiles, and the drag-down's reach
// round that point, a faint violet ring, brighter while the anchor's ready and you're in it
const LIFT_SHADOW = 1.4;
const LIFT_SHADOW_RINGS = 4;
const LIFT_SHADOW_ALPHA = 0.16;
const LIFT_SHADOW_RIM = "rgba(255, 228, 170, 0.4)";
const LIFT_REACH_DIM = "rgba(200, 140, 255, 0.28)";
const LIFT_REACH_READY = "rgba(200, 140, 255, 0.6)";
const LIFT_REACH_IN = "rgba(156, 240, 138, 0.75)";
const MAX_TOTEM_BEAMS = 32;
// Tiles either way from the player that flowers and lines are drawn: enough to
// fill the screen at the widest zoom, and no more
const VIEW_REACH = 44;
// A long edge is split into pieces this long, to lie on the ground
const GROUND_STEP = 3;
const BULLET_HEIGHT = 0.9;
// Ba-Ba's boulders' rocks, drawn this much past the size they block, as their edges are rough
const ROCK_FIT = 1.25;
// Her flowers are all that says which quarter's safe, so they stand out
const FLOWER_SCALE = 1.7;
// Tiles from her that petals start gathering, and end up; radians a tick they turn
const GATHER_FAR = 7;
const GATHER_NEAR = 2;
const GATHER_SPIN = 0.05;
// A spore that's been stepped on, about to go
const FUSE_FLASH = 0.7;
// What she throws at the player, shown over them until it bursts, in tiles
const PARASITE_HEIGHT = 2;
const DARK = 0.78;
const FADE_TICKS = 40;
// Warnings on the ground (her marks, lanes, cones and aim) are drawn nearly see
// through, so what's under them shows and they're there to be read, not stared at
const WARNING_ALPHA = 0.1;
// Seconds a swing's void stays, shrinking away, after it lands (BossAttackDef.voids)
const VOID_LINGER = 0.45;

// Where a swing's void pools go (BossAttackDef.voids): across its wedge in rings out from the
// boss, or along its strip in rows, every so many tiles, each turned its own way
export function windupVoidSpots(
    x: number,
    y: number,
    windup: Pick<BossWindup, "attack" | "dirX" | "dirY">,
): { x: number; y: number; yaw: number }[] {
    const attack = windup.attack;
    const voids = attack.voids!;
    const spots: { x: number; y: number; yaw: number }[] = [];
    const base = Math.atan2(windup.dirY, windup.dirX);
    const yaw = (k: number) => (k * 733) % 2048;
    if (attack.cone !== undefined) {
        const reach = attack.radius ?? 2;
        for (let r = voids.every * 0.75; r <= reach - voids.fit * 0.35; r += voids.every) {
            const across = attack.cone * r;
            const count = Math.max(1, Math.round(across / voids.every));
            for (let k = 0; k < count; k++) {
                const angle = base - attack.cone / 2 + (attack.cone * (k + 0.5)) / count;
                spots.push({
                    x: x + Math.cos(angle) * r,
                    y: y + Math.sin(angle) * r,
                    yaw: yaw(spots.length + 1),
                });
            }
        }
        return spots;
    }
    const line = attack.line;
    if (line) {
        const rows = Math.max(1, Math.round(line.width / voids.every));
        const nx = -windup.dirY;
        const ny = windup.dirX;
        // (evenly from end to end)
        const count = Math.max(1, Math.round(line.length / voids.every));
        for (let n = 0; n < count; n++) {
            const d = (line.length * (n + 0.5)) / count;
            for (let k = 0; k < rows; k++) {
                const side = (k + 0.5 - rows / 2) * (line.width / rows);
                spots.push({
                    x: x + windup.dirX * d + nx * side,
                    y: y + windup.dirY * d + ny * side,
                    yaw: yaw(spots.length + 1),
                });
            }
        }
    }
    return spots;
}
// Where a hand's void pools go (BossAttackDef.voids on a hand, H8): along its line from from to
// to, tiles out, evenly, each pool's middle on it; the notch's left out by the caller
export function handVoidSpots(from: number, to: number, every: number): number[] {
    const length = to - from;
    if (length <= 0.05) {
        return [];
    }
    const count = Math.max(1, Math.round(length / every));
    return Array.from({ length: count }, (_, n) => from + (length * (n + 0.5)) / count);
}

// Where a ring's void pools go (a discharge's, BossAttackDef.voids, H8): round it at radius, about
// every so many tiles, none in its gaps (gapWidth degrees round each); angles in radians
export function ringVoidSpots(
    radius: number,
    gaps: number[],
    gapWidth: number,
    every: number,
): number[] {
    const half = (gapWidth * Math.PI) / 360;
    const sorted = [...gaps].sort((a, b) => a - b);
    const arcs: [number, number][] =
        sorted.length === 0
            ? [[0, Math.PI * 2]]
            : sorted.map((gap, i) => {
                  const next = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + Math.PI * 2;
                  return [gap + half, next - half];
              });
    const angles: number[] = [];
    for (const [from, to] of arcs) {
        const length = (to - from) * radius;
        if (length <= 0) {
            continue;
        }
        const count = Math.max(1, Math.round(length / every));
        for (let n = 0; n < count; n++) {
            angles.push(from + ((to - from) * (n + 0.5)) / count);
        }
    }
    return angles;
}

// The curse's pink pulses this many times a second, quicker on its last
// attack, and flashes this long from this alpha as it lifts
const CURSE_PULSE = 3;
const CURSE_ENDING_PULSE = 10;
const CURSE_FLASH_SECONDS = 0.6;
const CURSE_FLASH_ALPHA = 0.7;
// The quarters that will hurt flash red this long as the flowers appear, from this alpha
const QUARTER_FLASH_SECONDS = 1;
const QUARTER_FLASH_ALPHA = 0.35;
// A grab's hands, as the warning: plainer than the rest, as they're the mark
const GRAB_WARNING_ALPHA = 0.45;
// The tick of the hands' animation the warning holds: just up out of the ground
const GRAB_WARNING_TICK = 40;
const LANE_CHEVRON_GAP = 4;
// The line a wave or a thrown sword will take, at most this solid as it's let go
const THROW_LINE_ALPHA = 0.3;
// A meteor's shadow (BossAttackDef.meteor): tiles across it's drawn as the meteor starts and as it
// lands (the meteor's own is the sim's METEOR_FIT, as it breaks there)
const METEOR_SHADOW_FIT: [number, number] = [1.2, 4.5];
// A boss's pillars against a gaze (BossDef.gazeWard): how far under the ground they come up from
const PILLAR_SINK = 3;
// A lair's pillars (LairDef.pillars): ticks they take to sink as they crumble, or to rise again
const LAIR_PILLAR_TICKS = 40;
// A blast's fireball (BossAttackDef.spotAnim on a blast) flies this long before it lands, from
// this high, arcing this much higher on the way, and this big
const FLIGHT_SECONDS = 0.45;
const FLIGHT_FROM = 3;
const FLIGHT_ARC = 1.5;
const FLIGHT_FIT = 0.7;
// The ring of a weapon's reach (MapDef.fight.strikeReach), while the boss is out of it
const REACH_COLOUR = "rgba(255, 255, 255, 0.35)";
// A gaze's shadows: this dark, this much darker as it lands, and gone this long after it does
const SHADOW_DARK = 0.45;
const SHADOW_DEEPEN = 0.3;
const GAZE_FADE_MS = 400;
// And his light over the rest, warm, this solid at its height
const GAZE_WASH = "255, 238, 190";
const GAZE_WASH_ALPHA = 0.22;
// A charge's lane is shown this long once it's picked, at this alpha, and
// then not at all: a glimpse to read, not a line to stare at
const LANE_SHOW_SECONDS = 1;
const LANE_SHOW_ALPHA = 0.6;
// Pixels, at a scale of 1
const TOTEM_ARROW = 14;
// Tiles from the player the floor arrow sits, the way the Apmeken room's issue is (drawGroundArrow)
const GROUND_ARROW_REACH = 2.5;
// The hint arrow: how many times its 25 pixels it's drawn, how far over the
// top of what it marks in tiles, and how far it bobs in pixels
const HINT_ARROW_SCALE = 1.2;
const HINT_ARROW_GAP = 0.6;
// No spot for the hint arrow (drawHintArrows), shared rather than made every frame
const NO_SPOTS: readonly { x: number; y: number; kind: "pillar" | "vent" }[] = [];
// How far over a brazier's foot its timer sits, in tiles: above its flames (drawBrazierTimers)
const BRAZIER_TIMER_HEIGHT = 2.4;
const HINT_ARROW_BOB = 10;
// A boss's overhead prayer: drawn that much bigger, and this many tiles over its head
export const OVERHEAD_SCALE = 1.5;
export const OVERHEAD_GAP = 0.3;

// A spoke's cracks (GroundPatternDef spokes): one this many tiles along it, from this far out,
// turned this much more than its way (the crack's model lies along its own z)
const SPOKE_CRACK_GAP = 5;
const SPOKE_CRACK_FROM = 1.5;
const SPOKE_CRACK_YAW = 0;
// A thin line on the ground as the cache has it, under the top of the floor's tiles: lifted onto
// them, and drawn bigger
const SPOKE_CRACK_LIFT = 0.12;
const SPOKE_CRACK_SCALE = 1.6;
// The cracks are the floor's own stone breaking up, the colour of the Archive's tiles: lit from
// inside with the void's purple as the spoke's lit, or they'd be lost on it
const SPOKE_GLOW = 0xb070ff;
const SPOKE_GLOW_STRENGTH = 0.55;
// An anchor thrown down (FightAbilityDef.anchor): ticks it takes to come down and to sink away,
// from how high and how deep (tiles), turned this way
const ANCHOR_FALL_TICKS = 6;
const ANCHOR_FALL_HEIGHT = 3;
const ANCHOR_SINK = 1;
const ANCHOR_YAW = 0;
// The ring of floor it holds: this solid, its fill this, fading over its last seconds
const HELD_ALPHA = 0.55;
const HELD_FILL = 0.06;
const HELD_FADE_SECONDS = 1;
// Its chain: a link this many tiles apart, rising to this many tiles up at the boss
const CHAIN_GAP = 0.8;
const CHAIN_HEIGHT = 1.5;
// An artefact on its stand (ArenaFeatures.artefacts): taken, it rises and fades over so many
// ticks; lost, it falls with its island into the void
const ARTEFACT_TAKEN_TICKS = 20;
const ARTEFACT_RISE = 1.2;
const ARTEFACT_LOST_TICKS = 30;
const ARTEFACT_FALL = 8;

// A loc's rotation as the map turns it (a quarter turn west each), as an actor's yaw
export function locYaw(rotation = 0): number {
    return (rotation & 3) * 512;
}

// A fight-drawn statue, by its loc and south-west tile
function statueKey(locId: number, at: { x: number; y: number }): string {
    return `${locId}:${at.x}:${at.y}`;
}

function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

function clamp01(t: number): number {
    return Math.min(1, Math.max(0, t));
}

// Eased in and out (smoothstep), so nothing it drives steps
function smooth(t: number): number {
    const c = clamp01(t);
    return c * c * (3 - 2 * c);
}

// A circle on the ground as an outline, for a gaze's shelter and reach
function circleOutline(x: number, y: number, radius: number): { x: number; y: number }[] {
    const sides = 32;
    const corners: { x: number; y: number }[] = [];
    for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2;
        corners.push({ x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius });
    }
    return corners;
}

// A convex outline cut to a box (Sutherland-Hodgman), so a shadow stops at the arena's edge
// rather than running on behind the camera
function clipToBox(
    outline: { x: number; y: number }[],
    box: { minX: number; minY: number; maxX: number; maxY: number },
): { x: number; y: number }[] {
    const edges: [(p: { x: number; y: number }) => number][] = [
        [(p) => p.x - box.minX],
        [(p) => box.maxX - p.x],
        [(p) => p.y - box.minY],
        [(p) => box.maxY - p.y],
    ];
    let points = outline;
    for (const [inside] of edges) {
        const kept: { x: number; y: number }[] = [];
        for (let i = 0; i < points.length; i++) {
            const a = points[i];
            const b = points[(i + 1) % points.length];
            const da = inside(a);
            const db = inside(b);
            if (da >= 0) {
                kept.push(a);
            }
            if (da >= 0 !== db >= 0) {
                const t = da / (da - db);
                kept.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
            }
        }
        points = kept;
    }
    return points;
}

export class BossFightView {
    private beams: { x: number; y: number; toX: number; toY: number; start: number }[] = [];
    private readonly a: ScreenPoint = { x: 0, y: 0, visible: false };
    private readonly b: ScreenPoint = { x: 0, y: 0, visible: false };
    // Whether the curse was on last frame, and when (ms) it lifted, for its flash
    private curseOn = false;
    private curseEndedAt = -1;
    // The gaze being shown (BossAttackDef.cover): its shadows' outlines, where they're from, and
    // how strong the light was when it was last drawn and when (ms), to fade out after it lands
    private gaze?: {
        windup: BossWindup;
        // How many pieces of cover its outlines were made from
        cover: number;
        outlines: { x: number; y: number }[][];
        // How far it sees, when that's short of the whole arena (its swing's radius): the light
        // stops there, as being out of its sight is safe too
        reach?: { x: number; y: number; radius: number };
        strength: number;
        at: number;
    };
    // What each statue the fight draws is playing (Sim's statueSeq), and since
    // which tick, by loc and tile
    // The void laid over each swing as it winds up, by its windup, kept a moment after it lands
    private readonly voidLays = new Map<
        object,
        {
            spots: { x: number; y: number; yaw: number }[];
            voids: VoidPoolsDef;
            startTick: number;
            landTick: number;
            x: number;
            y: number;
        }
    >();
    // The floor's tiles a pool of its void goes on as they're warned (FloorDef.voids), once a
    // floor's layout
    private voidTiles: number[] = [];
    private voidTilesFor: object | undefined;
    private statueSeqs = new Map<string, { seq: number; tick: number }>();

    constructor(private readonly assets: GameAssets) {}

    reset(): void {
        this.beams = [];
        this.gaze = undefined;
        this.statueSeqs.clear();
        this.curseOn = false;
        this.curseEndedAt = -1;
    }

    onEvent(event: SimEvent, now: number, tick: number): void {
        if (event.type === "totemBlast") {
            const { x, y, toX, toY } = event;
            if (this.beams.length === MAX_TOTEM_BEAMS) {
                this.beams.shift();
            }
            this.beams.push({ x, y, toX, toY, start: now });
        } else if (event.type === "statueSeq") {
            this.statueSeqs.set(statueKey(event.locId, event), { seq: event.seq, tick });
        }
    }

    // On a floor's raised tiles and ramps too (FloorTileRuleDef.height, FloorDef.levels)
    private ground(sim: Sim, x: number, y: number): number {
        const lift = sim.floor?.hasLevels ? sim.floor.liftAt(x, y) : 0;
        return sim.grid.getHeight(x, y) / 128 - lift;
    }

    // ---- In the 3D view ----

    submitActors(actors: ActorRenderer, sim: Sim, alpha: number): void {
        const quarters = sim.quarters;
        if (quarters) {
            this.drawFlowers(actors, sim, quarters);
        }
        this.drawBullets(actors, sim, alpha);
        this.drawFalling(actors, sim, alpha);
        this.drawStatues(actors, sim);
        this.drawFires(actors, sim);
        this.drawGathering(actors, sim);
        this.drawMeteors(actors, sim, alpha);
        this.drawFlights(actors, sim, alpha);
        for (const pillars of sim.wardPillars) {
            this.drawWardPillars(actors, sim, pillars, alpha);
        }
        for (const lair of sim.lairs) {
            this.drawLairPillars(actors, sim, lair, alpha);
        }
        this.drawPlayerMarks(actors, sim, alpha);
        for (const hazard of sim.hazards) {
            this.drawHazard(actors, sim, hazard);
        }
        this.drawAnchors(actors, sim, alpha);
        this.drawPortals(actors, sim, alpha);
        this.drawWindupVoids(actors, sim, alpha);
        this.drawHandVoids(actors, sim, alpha);
        this.drawDischargeVoids(actors, sim, alpha);
        this.drawFloorVoids(actors, sim);
        if (sim.artefacts.length > 0) {
            this.drawArtefacts(actors, sim, alpha);
        }
    }

    // The void over a swing's wedge or strip as it winds up (BossAttackDef.voids): its pools laid
    // across what it'll hit, growing in as it comes, and shrinking away for a moment once it's
    // landed (VOID_LINGER), so what's drawn is what's hit
    private drawWindupVoids(actors: ActorRenderer, sim: Sim, alpha: number): void {
        const now = sim.tick + alpha;
        const live = new Set<object>();
        for (const enemy of sim.enemies) {
            const windup = enemy.bossState?.windup;
            const voids = windup?.attack.voids;
            if (!windup || !voids || enemy.dead) {
                continue;
            }
            live.add(windup);
            let laid = this.voidLays.get(windup);
            if (!laid) {
                laid = {
                    spots: windupVoidSpots(0, 0, windup),
                    voids,
                    startTick: windup.startTick,
                    landTick: windup.landTick,
                    x: enemy.x,
                    y: enemy.y,
                };
                this.voidLays.set(windup, laid);
            }
            // (from where he is: it's his swing's, wherever he's got to)
            laid.x = enemy.x;
            laid.y = enemy.y;
        }
        for (const [windup, laid] of this.voidLays) {
            if (!live.has(windup) && now > laid.landTick + VOID_LINGER * TICKS_PER_SECOND) {
                this.voidLays.delete(windup);
                continue;
            }
            const model = this.assets.get("loc:" + laid.voids.locId);
            if (!model) {
                continue;
            }
            const anim = model.anims[0];
            const t = clamp01((now - laid.startTick) / Math.max(1, laid.landTick - laid.startTick));
            const after = Math.max(0, now - laid.landTick) / (VOID_LINGER * TICKS_PER_SECOND);
            // From half its size to all of it as it comes; then away
            const grow = after > 0 ? Math.max(0, 1 - after) : 0.5 + 0.5 * t;
            if (grow <= 0) {
                continue;
            }
            const scale = (laid.voids.fit * grow * 128) / Math.max(1, model.radius);
            const options = { scale, alpha: Math.min(1, 0.55 + 0.45 * t) };
            const frame = anim.getFrame(Math.floor(now - laid.startTick));
            for (const spot of laid.spots) {
                const x = laid.x + spot.x;
                const y = laid.y + spot.y;
                actors.draw(model, anim, frame, x, this.ground(sim, x, y), y, spot.yaw, options);
            }
        }
    }

    // A hand's void (BossAttackDef.voids, H8: its strip alone was a pink box): pools of it laid
    // along its line as wide as it hits, its notch left out, turning with it every frame
    private drawHandVoids(actors: ActorRenderer, sim: Sim, alpha: number): void {
        for (const hand of sim.hands) {
            const voids = hand.attack.voids;
            const def = hand.attack.hand!;
            if (!voids || sim.tick < hand.startTick) {
                continue;
            }
            const model = this.assets.get("loc:" + voids.locId);
            if (!model) {
                continue;
            }
            const anim = model.anims[0];
            const angle =
                sim.handAngle(hand) + (alpha * def.turn * Math.PI) / 180 / TICKS_PER_SECOND;
            const dirX = Math.cos(angle);
            const dirY = Math.sin(angle);
            const notch = sim.handNotch(hand);
            const half = def.notch.width / 2;
            const reach = sim.handReach(hand, angle);
            const scale = (voids.fit * 128) / Math.max(1, model.radius);
            const frame = anim.getFrame(sim.tick - hand.startTick);
            const pieces: [number, number][] = [
                [def.from, Math.min(reach, Math.max(def.from, notch - half))],
                [Math.min(reach, notch + half), reach],
            ];
            let k = 0;
            for (const [from, to] of pieces) {
                for (const at of handVoidSpots(from, to, voids.every)) {
                    const x = hand.x + dirX * at;
                    const y = hand.y + dirY * at;
                    k++;
                    const height = this.ground(sim, x, y) - VOID_RISE;
                    actors.draw(model, anim, frame, x, height, y, (k * 733) % 2048, { scale });
                }
            }
        }
    }

    // A discharge's ring of void going out (BossAttackDef.voids, H8: it was a pink band): pools
    // round it as wide as it hits, none in its gaps; only those near the hero (the rest are off
    // the screen, and a whole ring at the rim is a hundred of them)
    private drawDischargeVoids(actors: ActorRenderer, sim: Sim, alpha: number): void {
        const player = sim.player;
        for (const ring of sim.discharges) {
            const def = ring.attack.discharge!;
            const voids = ring.attack.voids;
            if (!voids || sim.tick < ring.startTick) {
                continue;
            }
            const model = this.assets.get("loc:" + voids.locId);
            if (!model) {
                continue;
            }
            const anim = model.anims[0];
            const radius =
                def.from + (def.speed * (sim.tick + alpha - ring.startTick)) / TICKS_PER_SECOND;
            if (radius > def.to) {
                continue;
            }
            const scale = (voids.fit * 128) / Math.max(1, model.radius);
            const frame = anim.getFrame(sim.tick - ring.startTick);
            let k = 0;
            for (const angle of ringVoidSpots(radius, ring.gaps, def.gapWidth, voids.every)) {
                const x = ring.x + Math.cos(angle) * radius;
                const y = ring.y + Math.sin(angle) * radius;
                k++;
                if (
                    Math.abs(x - player.x) > DISCHARGE_VOID_VIEW ||
                    Math.abs(y - player.y) > DISCHARGE_VOID_VIEW
                ) {
                    continue;
                }
                const height = this.ground(sim, x, y) - VOID_RISE;
                actors.draw(model, anim, frame, x, height, y, (k * 733) % 2048, { scale });
            }
        }
    }

    // The void up through the floor's tiles as they're warned to go (FloorDef.voids): a pool on
    // every so many of them in its groups, the nearest the hero few
    private drawFloorVoids(actors: ActorRenderer, sim: Sim): void {
        const floor = sim.floor;
        const voids = floor?.def.voids;
        if (!floor || !voids) {
            return;
        }
        const model = this.assets.get("loc:" + voids.locId);
        if (!model) {
            return;
        }
        const tick = sim.tick;
        const layout = floor.layout;
        if (this.voidTilesFor !== layout) {
            const tiles: number[] = [];
            for (const group of voids.groups) {
                for (const i of layout.groups.get(group) ?? []) {
                    const { x, y } = floor.tileOf(i);
                    if (x % voids.every === 0 && y % voids.every === 0) {
                        tiles.push(i);
                    }
                }
            }
            this.voidTiles = tiles;
            this.voidTilesFor = layout;
        }
        const player = sim.player;
        const warned: { i: number; d: number }[] = [];
        for (const i of this.voidTiles) {
            const warn = floor.dropWarnAt[i];
            if (warn === -1 || tick < warn || floor.isGone(i, tick)) {
                continue;
            }
            const { x, y } = floor.tileOf(i);
            warned.push({ i, d: Math.hypot(x + 0.5 - player.x, y + 0.5 - player.y) });
        }
        if (warned.length === 0) {
            return;
        }
        warned.sort((a, b) => a.d - b.d);
        const anim = model.anims[0];
        const options = { scale: 1, alpha: 1 };
        for (const { i } of warned.slice(0, voids.most ?? 12)) {
            const warn = floor.dropWarnAt[i];
            const t = clamp01((tick - warn) / Math.max(1, floor.dropAt[i] - warn));
            const { x, y } = floor.tileOf(i);
            // Off its tile's middle and a size of its own, so they're not seen to be in rows
            const h = Math.imul(i, 2654435761) >>> 0;
            const cx = x + 0.5 + ((h & 255) / 255 - 0.5) * 0.9;
            const cy = y + 0.5 + (((h >>> 8) & 255) / 255 - 0.5) * 0.9;
            const size = 0.85 + (((h >>> 16) & 255) / 255) * 0.3;
            options.scale = (voids.fit * size * (0.4 + 0.6 * t) * 128) / Math.max(1, model.radius);
            actors.draw(
                model,
                anim,
                anim.getFrame(tick - warn),
                cx,
                this.ground(sim, cx, cy),
                cy,
                ((i * 389) % 2048) | 0,
                options,
            );
        }
    }

    // The map's artefacts on their stands (ArenaFeatures.artefacts), until they're taken (up and
    // gone) or lost (down into the void with their island)
    private drawArtefacts(actors: ActorRenderer, sim: Sim, alpha: number): void {
        const now = sim.tick + alpha;
        for (const artefact of sim.artefacts) {
            const def = artefact.def;
            const model = this.assets.get("loc:" + def.locId);
            if (!model) {
                continue;
            }
            let up = 0;
            let fade = 1;
            if (artefact.state === "taken") {
                const t = (now - artefact.tick) / ARTEFACT_TAKEN_TICKS;
                if (t >= 1) {
                    continue;
                }
                up = t * ARTEFACT_RISE;
                fade = 1 - t;
            } else if (artefact.state === "lost") {
                const t = (now - artefact.tick) / ARTEFACT_LOST_TICKS;
                if (t >= 1) {
                    continue;
                }
                up = -t * t * ARTEFACT_FALL;
                fade = 1 - t;
            }
            actors.draw(
                model,
                model.anims[0],
                0,
                def.x,
                this.ground(sim, def.x, def.y) - up,
                def.y,
                locYaw(def.rotation),
                fade < 1 ? { scale: 1, alpha: fade } : { scale: 1 },
            );
        }
    }

    // A spoke's cracks (GroundPatternDef spokes): its spot animation laid down it, end to end and
    // turned along it, as plain as the strip under it, so the rose's spoke is seen to split
    private drawSpoke(actors: ActorRenderer, sim: Sim, hazard: GroundHazard): void {
        const strip = hazard.strip!;
        const ground = hazard.attack.ground!;
        const model =
            ground.spotAnim !== undefined ? this.assets.get("spot:" + ground.spotAnim) : undefined;
        if (!model) {
            return;
        }
        const anim = model.anims[0];
        const frame = anim.getFrame(sim.tick - hazard.startTick, true);
        const yaw = yawFromVector(strip.dirX, strip.dirY) + SPOKE_CRACK_YAW;
        for (let at = SPOKE_CRACK_FROM; at < strip.length; at += SPOKE_CRACK_GAP) {
            const along = Math.min(at + SPOKE_CRACK_GAP / 2, strip.length - SPOKE_CRACK_GAP / 2);
            const x = hazard.x + strip.dirX * along;
            const y = hazard.y + strip.dirY * along;
            const up = SPOKE_CRACK_LIFT;
            actors.draw(model, anim, frame, x, this.ground(sim, x, y) - up, y, yaw, {
                scale: SPOKE_CRACK_SCALE,
                unlit: 1,
                tint: SPOKE_GLOW,
                flash: -SPOKE_GLOW_STRENGTH,
            });
        }
    }

    // Each anchor thrown down (FightAbilityDef.anchor): the loc where it landed, coming down into
    // the floor and sinking back into it as it goes, and its chain to the boss it's caught, laid
    // from one to the other while he's held
    private drawAnchors(actors: ActorRenderer, sim: Sim, alpha: number): void {
        const def = sim.ability?.anchor;
        if (!def || sim.anchors.length === 0) {
            return;
        }
        const model = this.assets.get("loc:" + def.locId);
        const chain =
            def.chainSpotAnim !== undefined
                ? this.assets.get("spot:" + def.chainSpotAnim)
                : undefined;
        const now = sim.tick + alpha;
        for (const anchor of sim.anchors) {
            if (now >= anchor.until) {
                continue;
            }
            if (model) {
                // Down out of the air over its first ticks, and back into the floor over its last
                const fall = clamp01((now - anchor.from) / ANCHOR_FALL_TICKS);
                const sink = clamp01((anchor.until - now) / ANCHOR_FALL_TICKS);
                const up = (1 - fall) * ANCHOR_FALL_HEIGHT - (1 - sink) * ANCHOR_SINK;
                actors.draw(
                    model,
                    model.anims[0],
                    0,
                    anchor.x,
                    this.ground(sim, anchor.x, anchor.y) - up,
                    anchor.y,
                    ANCHOR_YAW,
                    { scale: 1 },
                );
            }
            const bound = anchor.bound;
            const boss = bound && sim.enemies.find((e) => e.uid === bound.uid && !e.dead);
            if (!chain || !boss || now >= bound!.until) {
                continue;
            }
            const bx = lerp(boss.prevX, boss.x, alpha);
            const by = lerp(boss.prevY, boss.y, alpha);
            const length = Math.hypot(bx - anchor.x, by - anchor.y);
            if (length < 0.01) {
                continue;
            }
            const dirX = (bx - anchor.x) / length;
            const dirY = (by - anchor.y) / length;
            const yaw = yawFromVector(dirX, dirY);
            const anim = chain.anims[0];
            const frame = anim.getFrame(sim.tick - anchor.from, true);
            for (let at = CHAIN_GAP / 2; at < length - boss.radius * 0.5; at += CHAIN_GAP) {
                const x = anchor.x + dirX * at;
                const y = anchor.y + dirY * at;
                const height = CHAIN_HEIGHT * (at / length);
                actors.draw(chain, anim, frame, x, this.ground(sim, x, y) - height, y, yaw, {
                    unlit: 1,
                });
            }
        }
    }

    // ---- Ocellus's: portals, the Blade's hand, its discharge ----

    // Each portal open (Sim.portals): its look at both mouths, turned to face out of them, a little
    // past the face, on the floor in front of it: a gate's (ArenaFeatures.gates spotAnim), a rift's
    // (BossAttackDef.rift), opening as it opens
    private drawPortals(actors: ActorRenderer, sim: Sim, alpha: number): void {
        if (sim.portals.length === 0) {
            return;
        }
        const gates = sim.map.features?.gates;
        for (const portal of sim.portals) {
            if (!sim.portalUsable(portal)) {
                continue;
            }
            let spotAnim: number | undefined;
            let tint: number | undefined;
            // Played once from this tick (a rift opening or shutting), or looping
            let from: number | undefined;
            if (portal.kind === "gate") {
                spotAnim = gates?.find((g) => g.a === portal.a)?.spotAnim;
            } else {
                const boss = sim.enemies.find((e) => e.uid === portal.enemyUid);
                const rift = boss?.def.boss?.attacks.find((a) => a.rift)?.rift;
                tint = rift?.tint;
                // Opening, standing, and shutting at the end
                const opened = sim.tick - portal.openTick;
                const left = portal.closeTick - sim.tick;
                spotAnim =
                    opened < PORTAL_OPEN_TICKS && rift?.openSpotAnim !== undefined
                        ? rift.openSpotAnim
                        : left < PORTAL_OPEN_TICKS && rift?.closeSpotAnim !== undefined
                          ? rift.closeSpotAnim
                          : rift?.spotAnim;
                from =
                    spotAnim === rift?.openSpotAnim
                        ? portal.openTick
                        : spotAnim === rift?.closeSpotAnim
                          ? portal.closeTick - PORTAL_OPEN_TICKS
                          : undefined;
            }
            const model = spotAnim !== undefined ? this.assets.get("spot:" + spotAnim) : undefined;
            if (!model) {
                continue;
            }
            const anim = model.anims[0];
            const frame = !anim
                ? 0
                : from === undefined
                  ? anim.getFrame(sim.tick + portal.uid * 13, true)
                  : anim.getFrame(sim.tick - from, false);
            for (const mouth of [portal.a, portal.b]) {
                const x = mouth.x - mouth.nx * PORTAL_BACK;
                const y = mouth.y - mouth.ny * PORTAL_BACK;
                const floorX = mouth.x + mouth.nx * 0.5;
                const floorY = mouth.y + mouth.ny * 0.5;
                actors.draw(
                    model,
                    anim,
                    frame,
                    x,
                    this.ground(sim, floorX, floorY),
                    y,
                    yawFromVector(mouth.nx, mouth.ny) + PORTAL_YAW,
                    {
                        unlit: 1,
                        ...(portal.shown && { scale: SHOWN_PORTAL_SCALE }),
                        ...(tint !== undefined && { tint, flash: -PORTAL_TINT }),
                    },
                );
            }
        }
    }

    // A hand's line on the floor, as wide as it hits, with its notch left out: there all the time,
    // a warning that never goes
    private drawHandStrips(overlay: Overlay, sim: Sim, alpha: number): void {
        const ctx = overlay.ctx;
        for (const hand of sim.hands) {
            if (sim.tick < hand.startTick) {
                continue;
            }
            const def = hand.attack.hand!;
            const angle =
                sim.handAngle(hand) + (alpha * def.turn * Math.PI) / 180 / TICKS_PER_SECOND;
            const dirX = Math.cos(angle);
            const dirY = Math.sin(angle);
            const sideX = -dirY * (def.width / 2);
            const sideY = dirX * (def.width / 2);
            const notch = sim.handNotch(hand);
            const half = def.notch.width / 2;
            // Stopped by the first pillar in its way (Sim.handReach)
            const reach = sim.handReach(hand, angle);
            const pieces: [number, number][] = [
                [def.from, Math.min(reach, Math.max(def.from, notch - half))],
                [Math.min(reach, notch + half), reach],
            ];
            for (const [from, to] of pieces) {
                if (to - from < 0.05) {
                    continue;
                }
                const ax = hand.x + dirX * from;
                const ay = hand.y + dirY * from;
                const bx = hand.x + dirX * to;
                const by = hand.y + dirY * to;
                this.traceGround(overlay, sim, [
                    { x: ax + sideX, y: ay + sideY },
                    { x: bx + sideX, y: by + sideY },
                    { x: bx - sideX, y: by - sideY },
                    { x: ax - sideX, y: ay - sideY },
                ]);
                ctx.fillStyle = hand.attack.voids ? VOID_FILL : HAND_FILL;
                ctx.fill();
                ctx.strokeStyle = hand.attack.voids ? VOID_EDGE : HAND_EDGE;
                ctx.lineWidth = 1.5;
                ctx.stroke();
            }
        }
    }

    // A discharge (BossAttackDef.discharge): through its windup, the floor it'll pass over filling
    // red, its gaps left clear; once it's going, its ring, bright, with the gaps in it
    private drawDischarges(overlay: Overlay, sim: Sim, alpha: number): void {
        const ctx = overlay.ctx;
        const middle = sim.arenaMiddle;
        for (const enemy of sim.enemies) {
            const windup = enemy.bossState?.windup;
            const discharge = windup?.attack.discharge;
            if (!windup || !discharge || enemy.dead) {
                continue;
            }
            const t = clamp01(
                (sim.tick + alpha - windup.startTick) /
                    Math.max(1, windup.landTick - windup.startTick),
            );
            ctx.fillStyle = `rgba(255, 40, 70, ${(0.08 + 0.2 * t).toFixed(3)})`;
            this.fillRing(
                overlay,
                sim,
                middle,
                windup.attack,
                windup.gaps ?? [],
                discharge.from,
                discharge.to,
            );
            // Where it starts from, brighter as it comes
            ctx.fillStyle = `rgba(255, 60, 120, ${(0.25 + 0.5 * t).toFixed(3)})`;
            this.fillRing(
                overlay,
                sim,
                middle,
                windup.attack,
                windup.gaps ?? [],
                discharge.from,
                discharge.from + discharge.width,
            );
        }
        for (const ring of sim.discharges) {
            const def = ring.attack.discharge!;
            // Still to go (a hazard actor's, shown from warnTick): as a windup's is
            if (ring.warnTick !== undefined && sim.tick < ring.startTick) {
                const t = clamp01(
                    (sim.tick + alpha - ring.warnTick) /
                        Math.max(1, ring.startTick - ring.warnTick),
                );
                ctx.fillStyle = `rgba(255, 40, 70, ${(0.08 + 0.2 * t).toFixed(3)})`;
                this.fillRing(overlay, sim, ring, ring.attack, ring.gaps, def.from, def.to);
                ctx.fillStyle = `rgba(255, 60, 120, ${(0.25 + 0.5 * t).toFixed(3)})`;
                this.fillRing(
                    overlay,
                    sim,
                    ring,
                    ring.attack,
                    ring.gaps,
                    def.from,
                    def.from + def.width,
                );
                continue;
            }
            const radius =
                def.from + (def.speed * (sim.tick + alpha - ring.startTick)) / TICKS_PER_SECOND;
            ctx.fillStyle = ring.attack.voids ? VOID_FILL : DISCHARGE_FILL;
            this.fillRing(
                overlay,
                sim,
                ring,
                ring.attack,
                ring.gaps,
                Math.max(def.from, radius - def.width / 2),
                radius + def.width / 2,
            );
        }
    }

    // A hazard actor's beam (BossAttackDef.beam: the Guardian's Hyper Beam) focusing: a thin red
    // line from its eye down to where it'd end, through whoever it follows (pulsing, steady once
    // it's locked, its strip filling then: GameView). Fired, the beam's the cache's own (the
    // effect the sim plays on it), not drawn here
    private drawHazardBeam(overlay: Overlay, sim: Sim, alpha: number): void {
        const actor = sim.hazardActor!;
        const ctx = overlay.ctx;
        const now = sim.tick + alpha;
        const eye = this.ground(sim, actor.x, actor.y) - actor.def.eye;
        const line = (
            dirX: number,
            dirY: number,
            from: number,
            to: number,
            up: number,
            fromEye: boolean,
        ): boolean => {
            const sx = actor.x + dirX * from;
            const sy = actor.y + dirY * from;
            const ex = actor.x + dirX * to;
            const ey = actor.y + dirY * to;
            const a = fromEye
                ? overlay.project(actor.x, eye, actor.y, this.a)
                : overlay.project(sx, this.ground(sim, sx, sy) - up, sy, this.a);
            const b = overlay.project(ex, this.ground(sim, ex, ey) - up, ey, this.b);
            if (a.behind || b.behind) {
                return false;
            }
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            return true;
        };
        const focus = actor.focus;
        if (focus) {
            const locked = sim.tick >= focus.lockTick;
            const pulse = locked ? 1 : 0.6 + 0.4 * Math.sin((now - focus.startTick) * 0.5);
            const scale = overlay.uiScale;
            if (line(focus.dirX, focus.dirY, 0, focus.length, 0.1, true)) {
                ctx.lineCap = "round";
                ctx.strokeStyle = `rgba(255, 20, 20, ${(0.3 * pulse).toFixed(3)})`;
                ctx.lineWidth = (locked ? 9 : 7) * scale;
                ctx.stroke();
                ctx.strokeStyle = `rgba(255, 70, 50, ${(0.9 * pulse).toFixed(3)})`;
                ctx.lineWidth = (locked ? 3.5 : 2.5) * scale;
                ctx.stroke();
                ctx.lineCap = "butt";
            }
        }
    }

    // The ring between two radii round a middle, but for a discharge's gaps, filled as it's set
    private fillRing(
        overlay: Overlay,
        sim: Sim,
        middle: { x: number; y: number },
        attack: BossAttackDef,
        gaps: number[],
        inner: number,
        outer: number,
    ): void {
        const half = (attack.discharge!.gapWidth * Math.PI) / 360;
        const sorted = [...gaps].sort((a, b) => a - b);
        const pieces: [number, number][] =
            sorted.length === 0
                ? [[0, Math.PI * 2]]
                : sorted.map((gap, i) => {
                      const next = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + Math.PI * 2;
                      return [gap + half, next - half];
                  });
        const ctx = overlay.ctx;
        for (const [from, to] of pieces) {
            if (to <= from) {
                continue;
            }
            const steps = Math.max(2, Math.ceil(((to - from) * outer) / RING_STEP));
            ctx.beginPath();
            let first = true;
            const point = (angle: number, radius: number) => {
                const x = middle.x + Math.cos(angle) * radius;
                const y = middle.y + Math.sin(angle) * radius;
                const p = overlay.project(x, this.ground(sim, x, y) - 0.1, y, this.a);
                if (p.behind) {
                    return;
                }
                if (first) {
                    ctx.moveTo(p.x, p.y);
                    first = false;
                } else {
                    ctx.lineTo(p.x, p.y);
                }
            };
            for (let i = 0; i <= steps; i++) {
                point(lerp(from, to, i / steps), outer);
            }
            for (let i = steps; i >= 0; i--) {
                point(lerp(from, to, i / steps), inner);
            }
            ctx.closePath();
            ctx.fill();
        }
    }

    // Her real portals and spores, at the size of what they do: nothing else marks
    // them, and a real portal's fill is its countdown
    private drawHazard(actors: ActorRenderer, sim: Sim, hazard: GroundHazard): void {
        // A checker's second colour isn't shown till the first lands
        if (sim.tick < hazard.startTick) {
            return;
        }
        if (hazard.strip) {
            this.drawSpoke(actors, sim, hazard);
            return;
        }
        const ground = hazard.attack.ground!;
        // A mark with a grab is its hands alone: faint until it lands
        const model = ground.grab
            ? undefined
            : this.assets.get(
                  ground.locId !== undefined ? "loc:" + ground.locId : "spot:" + ground.spotAnim,
              );
        if (!model && !ground.grab) {
            return;
        }
        if (model) {
            const anim = model.anims[0];
            // Played once and held (GroundPatternDef.once: a mushroom popping up), or looped
            const frame = anim.getFrame(sim.tick - hazard.startTick, !ground.once);
            const lit = hazard.fuseTick !== -1 ? FUSE_FLASH : 0;
            const fit = ground.fit ?? 1;
            actors.draw(
                model,
                anim,
                frame,
                hazard.x,
                this.ground(sim, hazard.x, hazard.y),
                hazard.y,
                0,
                {
                    scale: ground.asIs
                        ? fit
                        : (fit * hazard.radius * 128) / Math.max(1, model.radius),
                    flash: lit,
                    // An exhumed or a safe pool is somewhere to go, not to keep off: as it is
                    alpha: ground.alpha ?? (ground.smother || ground.safe ? 1 : WARNING_ALPHA),
                },
            );
        }
        // A grab's warning stays until the hands that come up as an effect
        // have risen into sight, so there's always a mark to see
        const grab = ground.grab;
        const middle =
            grab && sim.tick >= hazard.landTick + grab.up.from * TICKS_PER_SECOND
                ? undefined
                : this.assets.get("spot:" + ground.middleSpotAnim);
        if (middle) {
            // As it is, or fitted to the spot when it's to come up there in
            // full once the mark lands (GroundPatternDef.grab)
            // A grab's warning holds a frame with the hands up, steady and
            // plain to see, as big as they'll come up, so the mark is what's hit
            const arm = middle.anims[0];
            actors.draw(
                middle,
                arm,
                grab
                    ? arm.getFrame(GRAB_WARNING_TICK, false)
                    : arm.getFrame(sim.tick - hazard.startTick, false),
                hazard.x,
                this.ground(sim, hazard.x, hazard.y),
                hazard.y,
                0,
                {
                    alpha: grab ? GRAB_WARNING_ALPHA : WARNING_ALPHA,
                    scale: grab ? (grab.fit * hazard.radius * 128) / Math.max(1, middle.radius) : 1,
                },
            );
        }
    }

    // What falls (BossAttackDef.falls): an enemy's model playing its walk, or a spot animation
    private fallingLook(
        falls: NonNullable<BossAttackDef["falls"]>,
    ): { model: ActorModel; anim: ActorAnim } | undefined {
        if (falls.look === undefined) {
            const model = this.assets.get("spot:" + falls.spotAnim);
            return model && { model, anim: model.anims[0] };
        }
        const def = getEnemy(falls.look);
        const model = this.assets.get(getEnemyModelKey(def, 0));
        return model && { model, anim: model.getAnim(def.walkSeq) };
    }

    // What a blast drops (BossAttackDef.falls), falling faster and faster into each of its
    // circles, to land as the blast does
    private drawFalling(actors: ActorRenderer, sim: Sim, alpha: number): void {
        // Into each of a ground attack's marks (Ba-Ba's rockfall)
        for (const hazard of sim.hazards) {
            const falls = hazard.attack.falls;
            if (!falls || sim.tick >= hazard.landTick) {
                continue;
            }
            const look = this.fallingLook(falls);
            if (!look) {
                continue;
            }
            const { model, anim } = look;
            const t = Math.min(
                1,
                Math.max(
                    0,
                    (sim.tick + alpha - hazard.startTick) /
                        Math.max(1, hazard.landTick - hazard.startTick),
                ),
            );
            const drop = falls.height * (1 - t * t);
            actors.draw(
                model,
                anim,
                anim.getFrame(sim.tick - hazard.startTick, true),
                hazard.x,
                this.ground(sim, hazard.x, hazard.y) - drop,
                hazard.y,
                (hazard.uid * 331) & 2047,
                { scale: falls.scale },
            );
        }
        // Ba-Ba's boulders' rocks, to take cover by, and Zebak's boulders, gone as he roars but
        // drawn on through its shockwave (GameView.drawZebakRoar)
        const roared = sim.tombsZebak?.roared;
        const shaking =
            roared && sim.tick - roared.tick < ZEBAK.roar.shockwave.seconds * TICKS_PER_SECOND;
        const cover = shaking ? [...sim.tombsCover, ...roared.rocks] : sim.tombsCover;
        cover.forEach((rock) => {
            // An enemy's model, or a loc's (Kephri's dung)
            const model = rock.look.startsWith("loc:")
                ? this.assets.get(rock.look)
                : this.assets.get(getEnemyModelKey(getEnemy(rock.look), 0));
            if (model) {
                const anim = model.anims[0];
                actors.draw(
                    model,
                    anim,
                    0,
                    rock.x,
                    this.ground(sim, rock.x, rock.y),
                    rock.y,
                    (Math.floor(rock.x * 7 + rock.y * 13) * 331) & 2047,
                    // As big as it stands in the way
                    { scale: (rock.radius * 128 * ROCK_FIT) / Math.max(1, model.radius) },
                );
            }
        });
        for (const enemy of sim.enemies) {
            const windup = enemy.bossState?.windup;
            const falls = windup?.attack.falls;
            if (!windup || !falls || enemy.dead) {
                continue;
            }
            const look = this.fallingLook(falls);
            if (!look) {
                continue;
            }
            const { model, anim } = look;
            const t = Math.min(
                1,
                Math.max(
                    0,
                    (sim.tick + alpha - windup.startTick) /
                        Math.max(1, windup.landTick - windup.startTick),
                ),
            );
            const frame = anim.getFrame(sim.tick - windup.startTick, true);
            const drop = falls.height * (1 - t * t);
            for (const { x, y } of windup.targets) {
                actors.draw(model, anim, frame, x, this.ground(sim, x, y) - drop, y, 0, {
                    scale: falls.scale,
                });
            }
        }
    }

    // Her real shots, each pointing the way it's going. Drawn at their hit size.
    private drawBullets(actors: ActorRenderer, sim: Sim, alpha: number): void {
        const bullets = sim.bullets;
        const { prevX, prevY, x, y, vx, vy, radius, source, startTick, order } = bullets;
        const tick = sim.tick;
        // Seen in the dark at full strength, as projectiles are: a hazard has to read on any floor.
        // Only a lit map's dark changes for it (ActorDrawOptions.unlit): the Tombs and its quest.
        const options = { scale: 1, flash: 0, unlit: 1 };
        for (let i = 0; i < bullets.count; i++) {
            const slot = order[i];
            // A bullet in the air keeps its source (Sim.freeBulletSources)
            const attack = sim.bulletSources[source[slot]]!.attack;
            const look = this.bulletLook(attack);
            if (!look) {
                continue;
            }
            const { model, anim, rolls } = look;
            const still = attack.pattern?.still;
            const wx = lerp(prevX[slot], x[slot], alpha);
            const wy = lerp(prevY[slot], y[slot], alpha);
            // A blast's shards (BossAttackDef.shards) are bullets with no pattern
            const pattern = attack.pattern;
            const fits = (radius[slot] * 128) / Math.max(1, model.radius);
            // Never smaller than what it hits, however it's scaled to be seen:
            // what looks like a miss has to be one. A rolling look is its own size.
            options.scale = rolls
                ? fits * (attack.shards?.scale ?? 1)
                : Math.max(pattern?.scale ?? attack.shards?.scale ?? 1, fits);
            options.flash = pattern?.bright ?? attack.shards?.bright ?? 0;
            actors.draw(
                model,
                anim,
                anim.getFrame(still ?? tick - startTick[slot], true),
                wx,
                this.ground(sim, wx, wy) - BULLET_HEIGHT,
                wy,
                yawFromVector(vx[slot], vy[slot]),
                options,
            );
        }
    }

    // What a bullet's drawn as: an enemy's model rolling (BulletPatternDef.look, or a blast's
    // shards'), an NPC playing its idle (BossAttackDef.lookId), or its spot animation (a blast's
    // shards can have one of their own)
    private bulletLook(
        attack: BossAttackDef,
    ): { model: ActorModel; anim: ActorAnim; rolls: boolean } | undefined {
        const rolling = attack.pattern?.look ?? attack.shards?.look;
        if (rolling !== undefined) {
            const def = getEnemy(rolling);
            const model = this.assets.get(getEnemyModelKey(def, 0));
            return model && { model, anim: model.getAnim(def.walkSeq), rolls: true };
        }
        if (attack.lookId !== undefined) {
            const look = getEnemy(attack.lookId);
            const model = this.assets.get(getEnemyModelKey(look, 0));
            return model && { model, anim: model.getAnim(look.idleSeq), rolls: false };
        }
        const model = this.assets.get("spot:" + (attack.shards?.spotAnim ?? attack.spotAnim));
        return model && { model, anim: model.anims[0], rolls: false };
    }

    // The bosses whose arena this is: the map's final boss from the start (its
    // statues stand before it rises), and whoever's shown
    private fightBosses(sim: Sim): EnemyDef[] {
        const defs: EnemyDef[] = [];
        const event = sim.mapEvents.find((e) => e.kind === "finalBoss");
        const final = event && getEnemy(event.enemyId);
        if (final?.boss) {
            defs.push(final);
        }
        const shown = sim.shownBoss?.def;
        if (shown?.boss && !defs.includes(shown)) {
            defs.push(shown);
        }
        return defs;
    }

    // The arena's statues its attacks animate (BossAttackDef.statues): the map
    // leaves their models out, so they're drawn here, standing still until
    // they're told to play something, then holding its last frame
    private drawStatues(actors: ActorRenderer, sim: Sim): void {
        const features = sim.map.features;
        if (!features) {
            return;
        }
        const drawn = new Set<string>();
        for (const def of this.fightBosses(sim)) {
            for (const attack of def.boss!.attacks) {
                const statues = attack.statues;
                if (!statues) {
                    continue;
                }
                const model = this.assets.get(getStatueModelKey(statues.locId));
                if (!model) {
                    continue;
                }
                const list: readonly ArenaStatue[] = statues.group
                    ? (features.statues?.[statues.group] ?? [])
                    : attack.pattern?.rows
                      ? (features.bolts ?? []).flatMap((row) => row.statues)
                      : attack.from === "knights"
                        ? (features.knights ?? [])
                        : [];
                for (const statue of list) {
                    const key = statueKey(statues.locId, statue);
                    if (drawn.has(key)) {
                        continue;
                    }
                    drawn.add(key);
                    const playing = this.statueSeqs.get(key);
                    const anim = model.getAnim(playing?.seq ?? -1);
                    const frame = playing ? anim.getFrame(sim.tick - playing.tick, false) : 0;
                    const { x, y } = statueMiddle(statue);
                    actors.draw(
                        model,
                        anim,
                        frame,
                        x,
                        this.ground(sim, x, y),
                        y,
                        locYaw(statue.rotation),
                    );
                }
            }
        }
    }

    // The arena's fire jets on their rhythm (BossAttackDef.cycle): coming out,
    // burning and going back in, each row as the sim has it; nothing while a row's
    // out of it
    private drawFires(actors: ActorRenderer, sim: Sim): void {
        const rows = sim.map.features?.fires;
        if (!rows) {
            return;
        }
        for (const enemy of sim.enemies) {
            for (const cycle of enemy.bossState?.cycles ?? []) {
                const def = cycle.attack.cycle!;
                const model = this.assets.get(getStatueModelKey(def.locId));
                if (!model || enemy.dead) {
                    continue;
                }
                rows.forEach((row, i) => {
                    const { stage, since } = cycleStage(
                        def,
                        cycle.startTick,
                        i,
                        sim.tick,
                        TICKS_PER_SECOND,
                    );
                    if (stage === "idle") {
                        return;
                    }
                    const anim = model.getAnim(def.seqs[stage]);
                    const x = (row.x0 + row.x1 + 1) / 2;
                    const y = row.y + 0.5;
                    actors.draw(
                        model,
                        anim,
                        anim.getFrame(since, stage === "burn"),
                        x,
                        this.ground(sim, x, y),
                        y,
                        locYaw(row.rotation),
                    );
                });
            }
        }
    }

    // A meteor coming down on where it's aimed, slowly and then fast (meteorFallen), and its
    // shadow on the ground under it, spreading as it comes: the sky's the warning, not the floor
    private drawMeteors(actors: ActorRenderer, sim: Sim, alpha: number): void {
        const tick = sim.tick + alpha;
        for (const enemy of sim.enemies) {
            const windup = enemy.bossState?.windup;
            const meteor = windup?.attack.meteor;
            const at = windup?.targets[0];
            if (!windup || !meteor || !at || enemy.dead) {
                continue;
            }
            const fallen = meteorFallen(windup, tick);
            const ground = this.ground(sim, at.x, at.y);
            const since = tick - windup.startTick;
            const shadow =
                meteor.shadowSpotAnim === undefined
                    ? undefined
                    : this.assets.get("spot:" + meteor.shadowSpotAnim);
            if (shadow) {
                const anim = shadow.anims[0];
                const fit = lerp(METEOR_SHADOW_FIT[0], METEOR_SHADOW_FIT[1], fallen);
                actors.draw(shadow, anim, anim.getFrame(since), at.x, ground, at.y, 0, {
                    scale: (fit * 128) / Math.max(1, shadow.radius),
                });
            }
            const model = this.assets.get("spot:" + meteor.spotAnim);
            if (model) {
                const anim = model.anims[0];
                const height = ground - meteor.height * (1 - fallen);
                // Whole all the way down: the frames before it breaks, slowed to the fall (the sim
                // plays the rest where it ends, Sim.shatterMeteor)
                const span = Math.max(1, windup.landTick - windup.startTick);
                const frame =
                    meteor.breaksAt === undefined
                        ? anim.getFrame(since)
                        : anim.getFrame(
                              (Math.min(since, span) / span) *
                                  (meteor.breaksAt * TICKS_PER_SECOND - 1),
                              false,
                          );
                actors.draw(model, anim, frame, at.x, height, at.y, 0, {
                    scale: (METEOR_FIT * 128) / Math.max(1, model.radius),
                    unlit: 1,
                });
            }
        }
    }

    // A blast's fireball (its spotAnim), out of the boss's hands and arcing down onto where it
    // lands for the last of its windup: what's coming, and from where
    private drawFlights(actors: ActorRenderer, sim: Sim, alpha: number): void {
        const tick = sim.tick + alpha;
        for (const enemy of sim.enemies) {
            const windup = enemy.bossState?.windup;
            const attack = windup?.attack;
            if (
                !windup ||
                attack?.kind !== "blast" ||
                attack.spotAnim === undefined ||
                enemy.dead
            ) {
                continue;
            }
            const model = this.assets.get("spot:" + attack.spotAnim);
            const left = windup.landTick - tick;
            // Seen flying its own seconds (BossAttackDef.flight), or a moment at the end
            const flight = (attack.flight ?? FLIGHT_SECONDS) * TICKS_PER_SECOND;
            if (!model || left > flight || left < 0) {
                continue;
            }
            const t = 1 - left / flight;
            const anim = model.anims[0];
            const options = { scale: (FLIGHT_FIT * 128) / Math.max(1, model.radius), unlit: 1 };
            for (const to of windup.targets) {
                const x = lerp(enemy.x, to.x, t);
                const y = lerp(enemy.y, to.y, t);
                const up = lerp(FLIGHT_FROM, 0, t) + FLIGHT_ARC * 4 * t * (1 - t);
                const yaw = yawFromVector(to.x - enemy.x, to.y - enemy.y);
                const frame = anim.getFrame(tick - windup.startTick);
                actors.draw(model, anim, frame, x, this.ground(sim, x, y) - up, y, yaw, options);
            }
        }
    }

    // A boss's pillars against a gaze, coming up out of the ground and going back down into it
    private drawWardPillars(
        actors: ActorRenderer,
        sim: Sim,
        pillars: WardPillars,
        alpha: number,
    ): void {
        const model = this.assets.get("loc:" + pillars.locId);
        if (!model) {
            return;
        }
        const tick = sim.tick + alpha;
        const up = Math.min(
            clamp01((tick - pillars.startTick) / pillars.riseTicks),
            1 - clamp01((tick - pillars.endTick) / pillars.riseTicks),
        );
        if (up <= 0) {
            return;
        }
        const sink = (1 - smooth(up)) * PILLAR_SINK;
        for (let k = 0; k < pillars.tiles.length; k += 2) {
            const x = pillars.tiles[k] + 0.5;
            const y = pillars.tiles[k + 1] + 0.5;
            actors.draw(model, model.anims[0], 0, x, this.ground(sim, x, y) + sink, y, 0, {
                early: true,
            });
        }
    }

    // A lair's pillars (LairDef.pillars), whole loc models on their tiles: standing, and sinking into
    // the ground as they crumble
    private drawLairPillars(actors: ActorRenderer, sim: Sim, lair: Lair, alpha: number): void {
        const def = lair.def.pillars;
        const model = def && this.assets.get("loc:" + def.locId);
        if (!def || !model) {
            return;
        }
        const tick = sim.tick + alpha;
        for (const pillar of lair.pillars) {
            const moved = clamp01((tick - pillar.changeTick) / LAIR_PILLAR_TICKS);
            const up = pillar.standing ? moved : 1 - moved;
            if (up <= 0) {
                continue;
            }
            const x = pillar.x + def.size / 2;
            const y = pillar.y + def.size / 2;
            const sink = (1 - smooth(up)) * PILLAR_SINK;
            actors.draw(model, model.anims[0], 0, x, this.ground(sim, x, y) + sink, y, 0, {
                scale: def.scale ?? 1,
                early: true,
            });
        }
    }

    // Her petals drawing in on her before a spiral or a ring
    private drawGathering(actors: ActorRenderer, sim: Sim): void {
        for (const enemy of sim.enemies) {
            const windup = enemy.bossState?.windup;
            const attack = windup?.attack;
            if (!windup || !attack?.pattern || enemy.dead || attack.pattern.shape === "spread") {
                continue;
            }
            const model = this.assets.get("spot:" + attack.spotAnim);
            if (!model) {
                continue;
            }
            const t = clamp01(
                (sim.tick - windup.startTick) / Math.max(1, windup.landTick - windup.startTick),
            );
            const anim = model.anims[0];
            const frame = anim.getFrame(sim.tick);
            const petals = attack.pattern.count * 3;
            const reach = lerp(GATHER_FAR, GATHER_NEAR, t);
            const options = { scale: (attack.pattern.radius * 128) / Math.max(1, model.radius) };
            for (let i = 0; i < petals; i++) {
                const angle = (i / petals) * Math.PI * 2 + sim.tick * GATHER_SPIN;
                const wx = enemy.x + Math.cos(angle) * reach;
                const wy = enemy.y + Math.sin(angle) * reach;
                actors.draw(
                    model,
                    anim,
                    frame,
                    wx,
                    this.ground(sim, wx, wy) - BULLET_HEIGHT,
                    wy,
                    yawFromVector(-Math.sin(angle), Math.cos(angle)),
                    options,
                );
            }
        }
    }

    // What's on the player: the ice of being held, or the parasite in them
    private drawPlayerMarks(actors: ActorRenderer, sim: Sim, alpha: number): void {
        const player = sim.player;
        const x = lerp(player.prevX, player.x, alpha);
        const y = lerp(player.prevY, player.y, alpha);
        const height = this.ground(sim, x, y);
        const mark = (key: string, up: number, loop: boolean, start: number) => {
            const model = this.assets.get(key);
            if (model) {
                const anim = model.anims[0];
                const frame = anim.getFrame(sim.tick - start, loop);
                actors.draw(model, anim, frame, x, height - up, y, 0);
            }
        };
        if (sim.hold) {
            mark("spot:" + FREEZE_SPOTANIM, 0, true, 0);
        }
        if (sim.parasite) {
            mark("spot:" + sim.parasite.attack.spotAnim, PARASITE_HEIGHT, true, 0);
        }
    }

    // Along the four lines, white on the two beside the safe quarter
    private drawFlowers(actors: ActorRenderer, sim: Sim, quarters: BossQuarters): void {
        const def = quarters.attack.quarters!;
        const safe = this.assets.get("loc:" + def.safeLocId);
        const hurt = this.assets.get("loc:" + def.hurtLocId);
        const arena = sim.bossArena;
        const { x: cx, y: cy, safe: quarter } = quarters;
        const east = (quarter & 1) === 1;
        const north = (quarter & 2) === 2;
        const line = (dx: number, dy: number, white: boolean) => {
            const model = white ? safe : hurt;
            if (!model) {
                return;
            }
            const anim = model.anims[0];
            const frame = anim.getFrame(sim.tick - quarters.startTick);
            for (let along = 0; along <= VIEW_REACH; along += def.spacing) {
                const x = cx + dx * along;
                const y = cy + dy * along;
                if (x < arena.minX || x > arena.maxX || y < arena.minY || y > arena.maxY) {
                    return;
                }
                actors.draw(model, anim, frame, x, this.ground(sim, x, y), y, 0, options);
            }
        };
        const growth = clamp01(
            (sim.tick - quarters.startTick) / Math.max(1, quarters.hurtTick - quarters.startTick),
        );
        const options = { scale: lerp(FLOWER_SCALE * 0.4, FLOWER_SCALE, growth) };
        line(1, 0, east);
        line(-1, 0, !east);
        line(0, 1, north);
        line(0, -1, !north);
    }

    // ---- On the ground ----

    drawGround(overlay: Overlay, sim: Sim, alpha: number, now: number, scale: number): void {
        this.drawSquareEdge(overlay, sim, scale);
        this.drawHeld(overlay, sim, alpha, scale);
        if (sim.artefacts.length > 0) {
            this.drawArtefactRings(overlay, sim, alpha, scale);
        }
        this.fadeGaze(overlay, sim, now);
        this.drawReach(overlay, sim, alpha, scale);
        this.drawLifted(overlay, sim, alpha, scale);
        this.flashQuarters(overlay, sim, alpha);
        this.drawHandStrips(overlay, sim, alpha);
        this.drawDischarges(overlay, sim, alpha);
        if (sim.hazardActor) {
            this.drawHazardBeam(overlay, sim, alpha);
        }
        if (sim.lashes.length > 0) {
            this.drawLashes(overlay, sim, alpha, scale);
        }
        this.drawRiftBursts(overlay, sim, alpha, scale);
        for (const enemy of sim.enemies) {
            const state = enemy.bossState;
            if (!state || enemy.dead) {
                continue;
            }
            const windup = state.windup;
            const ctx = overlay.ctx;
            ctx.globalAlpha = WARNING_ALPHA;
            if (windup) {
                const t = clamp01(
                    (sim.tick + alpha - windup.startTick) /
                        Math.max(1, windup.landTick - windup.startTick),
                );
                if (windup.lane) {
                    // A second's look at where she'll go, then it's gone
                    const since = (sim.tick + alpha - windup.startTick) / TICKS_PER_SECOND;
                    if (since < LANE_SHOW_SECONDS) {
                        ctx.globalAlpha = LANE_SHOW_ALPHA;
                        this.drawLane(overlay, sim, windup.lane, t, now, scale);
                        ctx.globalAlpha = WARNING_ALPHA;
                    }
                } else if (windup.attack.cone !== undefined) {
                    this.drawCone(overlay, sim, enemy, windup, t, scale);
                } else if (windup.attack.cover) {
                    ctx.globalAlpha = 1;
                    this.drawGaze(overlay, sim, enemy, windup, smooth(t), now);
                    ctx.globalAlpha = WARNING_ALPHA;
                } else if (windup.attack.pattern) {
                    this.drawAim(overlay, sim, enemy, windup, t, scale);
                } else if (windup.attack.wave || windup.attack.boomerang) {
                    this.drawThrowLines(overlay, sim, enemy, windup, t);
                }
            }
            ctx.globalAlpha = 1;
        }
    }

    // What's to be shot down before it bursts (EnemyDef.bursts shootable: Ocellus's Void Rift):
    // its reach outlined in red, filling as its fuse burns down
    // A lash (EnemyDef.charge lash: the pinned Blade's at him) along the floor from it to him: a
    // jagged line of its violet, white-hot at its heart, crackling as it fades, so it reads from
    // the game's camera where its discharge spots alone are small. A colour overlay: no triangles
    private drawLashes(overlay: Overlay, sim: Sim, alpha: number, scale: number): void {
        const ctx = overlay.ctx;
        const now = sim.tick + alpha;
        for (const lash of sim.lashes) {
            const age = now - lash.tick;
            if (age < 0 || age >= LASH_TICKS) {
                continue;
            }
            const fade = 1 - age / LASH_TICKS;
            const dx = lash.toX - lash.x;
            const dy = lash.toY - lash.y;
            const length = Math.hypot(dx, dy);
            if (length < 0.5) {
                continue;
            }
            const nx = -dy / length;
            const ny = dx / length;
            const pieces = Math.max(2, Math.round(length / LASH_STEP));
            // Its kinks, the same for a few ticks at a time
            const beat = Math.floor(age / LASH_FLICKER) + lash.tick;
            ctx.beginPath();
            let drawn = false;
            for (let k = 0; k <= pieces; k++) {
                const t = k / pieces;
                const noise = Math.sin((k + 1) * 12.9898 + beat * 78.233) * 43758.5453;
                const kink = k === 0 || k === pieces ? 0 : (noise - Math.floor(noise)) * 2 - 1;
                const x = lash.x + dx * t + nx * kink * LASH_KINK;
                const y = lash.y + dy * t + ny * kink * LASH_KINK;
                const p = overlay.project(x, this.ground(sim, x, y) - 0.08, y, this.a);
                if (p.behind) {
                    drawn = false;
                    break;
                }
                if (k === 0) {
                    ctx.moveTo(p.x, p.y);
                } else {
                    ctx.lineTo(p.x, p.y);
                }
                drawn = true;
            }
            if (!drawn) {
                continue;
            }
            const crackle = 0.75 + 0.25 * Math.sin(age * 1.7);
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.strokeStyle = `rgba(150, 60, 255, ${(0.35 * fade * crackle).toFixed(3)})`;
            ctx.lineWidth = 14 * scale;
            ctx.stroke();
            ctx.strokeStyle = `rgba(200, 140, 255, ${(0.8 * fade * crackle).toFixed(3)})`;
            ctx.lineWidth = 5 * scale;
            ctx.stroke();
            ctx.strokeStyle = `rgba(255, 245, 255, ${(0.95 * fade).toFixed(3)})`;
            ctx.lineWidth = 2 * scale;
            ctx.stroke();
            ctx.lineCap = "butt";
            ctx.lineJoin = "miter";
        }
    }

    private drawRiftBursts(overlay: Overlay, sim: Sim, alpha: number, scale: number): void {
        const ctx = overlay.ctx;
        for (const enemy of sim.enemies) {
            const bursts = enemy.def.bursts;
            if (
                !bursts?.shootable ||
                bursts.radius <= 0 ||
                enemy.dead ||
                enemy.flung ||
                enemy.burstTick === 0
            ) {
                continue;
            }
            const fuse = bursts.fuse * TICKS_PER_SECOND;
            const t = clamp01(1 - (enemy.burstTick - sim.tick - alpha) / Math.max(1, fuse));
            this.traceCircle(overlay, sim, enemy.x, enemy.y, bursts.radius, 32);
            ctx.lineWidth = Math.max(1.5, 2.5 * scale);
            ctx.strokeStyle = `rgba(255, 60, 80, ${0.5 + 0.4 * t})`;
            ctx.stroke();
            ctx.fillStyle = `rgba(255, 40, 60, ${0.06 + 0.22 * t * t})`;
            ctx.fill();
        }
    }

    // The floor an anchor holds (FightAbilityDef.anchor hold): a faint ring of Guthix's green round
    // it, fading as it goes, so what it shields can be read. A colour overlay: the held tiles
    // themselves look as they did.
    private drawHeld(overlay: Overlay, sim: Sim, alpha: number, scale: number): void {
        const hold = sim.ability?.anchor?.hold;
        if (hold === undefined || sim.anchors.length === 0) {
            return;
        }
        const ctx = overlay.ctx;
        const now = sim.tick + alpha;
        for (const anchor of sim.anchors) {
            const left = (anchor.until - now) / TICKS_PER_SECOND;
            if (left <= 0) {
                continue;
            }
            const fade = Math.min(1, left / HELD_FADE_SECONDS);
            this.traceCircle(overlay, sim, anchor.x, anchor.y, hold, 28);
            ctx.lineWidth = Math.max(1.5, 2.5 * scale);
            ctx.strokeStyle = `rgba(140, 240, 120, ${HELD_ALPHA * fade})`;
            ctx.stroke();
            ctx.fillStyle = `rgba(140, 240, 120, ${HELD_FILL * fade})`;
            ctx.fill();
        }
    }

    // A standing artefact's stand (ArenaFeatures.artefacts): a ring of Guthix's green round it on
    // the floor, breathing, so it's seen as something to walk onto
    private drawArtefactRings(overlay: Overlay, sim: Sim, alpha: number, scale: number): void {
        const ctx = overlay.ctx;
        const breath = 0.5 + 0.5 * Math.sin(((sim.tick + alpha) / TICKS_PER_SECOND) * Math.PI);
        for (const artefact of sim.artefacts) {
            if (artefact.state !== "standing") {
                continue;
            }
            const { x, y, reach } = artefact.def;
            this.traceCircle(overlay, sim, x, y, reach + 0.3, 24);
            ctx.lineWidth = Math.max(1.5, 2.5 * scale);
            ctx.strokeStyle = `rgba(156, 240, 138, ${0.45 + 0.35 * breath})`;
            ctx.stroke();
            ctx.fillStyle = `rgba(156, 240, 138, ${0.08 + 0.08 * breath})`;
            ctx.fill();
        }
    }

    // As the flowers first appear, the three quarters that will hurt flash red
    // for a second, fading: the sign that it's happening, and which way to run.
    // A colour overlay: the flowers themselves don't say which side is which
    // until they're hurting.
    private flashQuarters(overlay: Overlay, sim: Sim, alpha: number): void {
        const quarters = sim.quarters;
        if (!quarters) {
            return;
        }
        const since = (sim.tick + alpha - quarters.startTick) / TICKS_PER_SECOND;
        if (since < 0 || since >= QUARTER_FLASH_SECONDS) {
            return;
        }
        const ctx = overlay.ctx;
        const player = sim.player;
        const arena = sim.bossArena;
        const { x: cx, y: cy, safe } = quarters;
        // Each quarter as far as the arena, and no further than the camera sees
        const minX = Math.max(arena.minX, player.x - VIEW_REACH);
        const maxX = Math.min(arena.maxX, player.x + VIEW_REACH);
        const minY = Math.max(arena.minY, player.y - VIEW_REACH);
        const maxY = Math.min(arena.maxY, player.y + VIEW_REACH);
        ctx.fillStyle = `rgba(255, 30, 50, ${QUARTER_FLASH_ALPHA * (1 - since / QUARTER_FLASH_SECONDS)})`;
        for (let quarter = 0; quarter < 4; quarter++) {
            if (quarter === safe) {
                continue;
            }
            const east = (quarter & 1) === 1;
            const north = (quarter & 2) === 2;
            const x0 = east ? Math.max(cx, minX) : minX;
            const x1 = east ? maxX : Math.min(cx, maxX);
            const y0 = north ? Math.max(cy, minY) : minY;
            const y1 = north ? maxY : Math.min(cy, maxY);
            if (x1 <= x0 || y1 <= y0) {
                continue;
            }
            this.traceGround(overlay, sim, [
                { x: x0, y: y0 },
                { x: x1, y: y0 },
                { x: x1, y: y1 },
                { x: x0, y: y1 },
            ]);
            ctx.fill();
        }
    }

    // Traces a shape on the ground, each edge split up to follow it. Corners
    // behind the camera are left out: only a shape well off the screen has any.
    // A shape on the ground, its edges split to lie on it (GameView's strips and squares too)
    traceGround(overlay: Overlay, sim: Sim, corners: { x: number; y: number }[]): void {
        const ctx = overlay.ctx;
        ctx.beginPath();
        let first = true;
        const point = (x: number, y: number) => {
            const p = overlay.project(x, this.ground(sim, x, y) - 0.1, y, this.a);
            if (p.behind) {
                return;
            }
            if (first) {
                ctx.moveTo(p.x, p.y);
                first = false;
            } else {
                ctx.lineTo(p.x, p.y);
            }
        };
        for (let i = 0; i < corners.length; i++) {
            const from = corners[i];
            const to = corners[(i + 1) % corners.length];
            const steps = Math.max(
                1,
                Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / GROUND_STEP),
            );
            for (let step = 0; step < steps; step++) {
                point(lerp(from.x, to.x, step / steps), lerp(from.y, to.y, step / steps));
            }
        }
        ctx.closePath();
    }

    private traceCircle(
        overlay: Overlay,
        sim: Sim,
        cx: number,
        cy: number,
        radius: number,
        steps = 20,
    ): void {
        const ctx = overlay.ctx;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
            const angle = (i / steps) * Math.PI * 2;
            const x = cx + Math.cos(angle) * radius;
            const y = cy + Math.sin(angle) * radius;
            const p = overlay.project(x, this.ground(sim, x, y) - 0.1, y, this.a);
            if (i === 0) {
                ctx.moveTo(p.x, p.y);
            } else {
                ctx.lineTo(p.x, p.y);
            }
        }
    }

    // The line a wave or a thrown sword will take (BossAttackDef.wave, boomerang),
    // as wide as what it hits and as far as it goes: from the boss the way it's
    // aimed, or from each statue throwing it at where the player stood
    private drawThrowLines(
        overlay: Overlay,
        sim: Sim,
        enemy: Enemy,
        windup: BossWindup,
        t: number,
    ): void {
        const attack = windup.attack;
        const half = attack.radius ?? 0.35;
        const lines: { x: number; y: number; dirX: number; dirY: number }[] = [];
        if (windup.from) {
            const target = windup.targets[0];
            for (const statue of windup.from) {
                const { x, y } = statueMiddle(statue);
                const length = Math.max(0.001, Math.hypot(target.x - x, target.y - y));
                lines.push({ x, y, dirX: (target.x - x) / length, dirY: (target.y - y) / length });
            }
        } else {
            // A fan of them (count, spread), each its own line, as Sim.launchProjectiles throws
            // them: the Awakened Whisperer's volley
            const count = attack.count ?? 1;
            const aim = Math.atan2(windup.dirY, windup.dirX);
            for (let i = 0; i < count; i++) {
                const angle = aim + (i - (count - 1) / 2) * (attack.spread ?? 0);
                lines.push({
                    x: enemy.x,
                    y: enemy.y,
                    dirX: Math.cos(angle),
                    dirY: Math.sin(angle),
                });
            }
        }
        const ctx = overlay.ctx;
        for (const { x, y, dirX, dirY } of lines) {
            const reach = sim.throwReach(attack, x, y, dirX, dirY);
            const sideX = -dirY * half;
            const sideY = dirX * half;
            const endX = x + dirX * reach;
            const endY = y + dirY * reach;
            this.traceGround(overlay, sim, [
                { x: x + sideX, y: y + sideY },
                { x: endX + sideX, y: endY + sideY },
                { x: endX - sideX, y: endY - sideY },
                { x: x - sideX, y: y - sideY },
            ]);
            ctx.fillStyle = "rgb(255, 60, 40)";
            ctx.globalAlpha = THROW_LINE_ALPHA * (0.5 + 0.5 * t);
            ctx.fill();
        }
        ctx.globalAlpha = WARNING_ALPHA;
    }

    // A gaze (BossAttackDef.cover) as it winds up: his light warming everything (the renderer's
    // brought up too, GameClient's getGazeLight), and each pillar's shadow from where it's cast
    // (BossWindup.at) laid soft on the floor, deepening as it comes. strength: 0 to 1, eased.
    private drawGaze(
        overlay: Overlay,
        sim: Sim,
        enemy: Enemy,
        windup: BossWindup,
        strength: number,
        now: number,
    ): void {
        // Debris hides from it too (Sim.coverPillars), and can land or be smashed meanwhile
        const cover = sim.coverPillars(enemy) ?? [];
        if (this.gaze?.windup !== windup || this.gaze.cover !== cover.length) {
            const from = windup.at ?? { x: enemy.x, y: enemy.y };
            const arena = sim.bossArena;
            const far = Math.hypot(arena.maxX - arena.minX, arena.maxY - arena.minY);
            const outlines = cover.map((pillar) =>
                clipToBox(shadowOutline(pillar, from.x, from.y, far), arena),
            );
            // Out of its sight at its feet (BossAttackDef.outside): a shadow round them
            const feet = windup.attack.outside;
            if (feet !== undefined) {
                outlines.push(circleOutline(from.x, from.y, feet));
            }
            const radius = windup.attack.radius ?? far;
            this.gaze = {
                windup,
                cover: cover.length,
                outlines,
                reach: radius < far ? { x: from.x, y: from.y, radius } : undefined,
                strength,
                at: now,
            };
        }
        this.gaze.strength = strength;
        this.gaze.at = now;
        this.paintGaze(
            overlay,
            sim,
            this.gaze.outlines,
            strength,
            windup.attack.coverWash,
            this.gaze.reach,
        );
    }

    // After it lands, its light and shadows fade out rather than go at once
    private fadeGaze(overlay: Overlay, sim: Sim, now: number): void {
        const gaze = this.gaze;
        if (!gaze || sim.shownBoss?.bossState?.windup === gaze.windup) {
            return;
        }
        const fade = 1 - (now - gaze.at) / GAZE_FADE_MS;
        if (fade <= 0) {
            this.gaze = undefined;
            return;
        }
        this.paintGaze(
            overlay,
            sim,
            gaze.outlines,
            gaze.strength * fade,
            gaze.windup.attack.coverWash,
            gaze.reach,
        );
    }

    // The warm wash, and the shadows as one shape (so where two meet isn't darker), its edges
    // blurred over about SHADOW_SOFT tiles either way: drawn off the screen and only its blurred
    // canvas shadow brought on, so it's soft inside and out. A colour overlay: nothing in the
    // cache casts a shadow, and it's the one thing on the floor that must be read exactly.
    private paintGaze(
        overlay: Overlay,
        sim: Sim,
        outlines: { x: number; y: number }[][],
        strength: number,
        wash?: { rgb: string; alpha: number },
        reach?: { x: number; y: number; radius: number },
    ): void {
        const ctx = overlay.ctx;
        // Only as far as it sees: past that's as safe as a shadow
        ctx.save();
        if (reach) {
            ctx.beginPath();
            this.addGroundPath(overlay, sim, circleOutline(reach.x, reach.y, reach.radius));
            ctx.clip();
        }
        ctx.fillStyle = `rgba(${wash?.rgb ?? GAZE_WASH}, ${(wash?.alpha ?? GAZE_WASH_ALPHA) * strength})`;
        ctx.fillRect(0, 0, overlay.width, overlay.height);
        const player = sim.player;
        const ground = this.ground(sim, player.x, player.y);
        const a = overlay.project(player.x, ground, player.y, this.a);
        const b = overlay.project(player.x + 1, ground, player.y, this.b);
        const tile = Math.hypot(b.x - a.x, b.y - a.y);
        const away = overlay.width * 2 + 1000;
        ctx.save();
        ctx.translate(-away, 0);
        ctx.beginPath();
        for (const outline of outlines) {
            this.addGroundPath(overlay, sim, outline);
        }
        ctx.shadowOffsetX = away;
        ctx.shadowBlur = SHADOW_SOFT * 2 * tile;
        ctx.shadowColor = `rgba(4, 6, 18, ${(SHADOW_DARK + SHADOW_DEEPEN * strength) * strength})`;
        ctx.fillStyle = "#000";
        ctx.fill();
        ctx.restore();
        ctx.restore();
    }

    // An outline on the ground added to the path being built, each edge split to lie on it
    private addGroundPath(overlay: Overlay, sim: Sim, corners: { x: number; y: number }[]): void {
        const ctx = overlay.ctx;
        let first = true;
        for (let i = 0; i < corners.length; i++) {
            const from = corners[i];
            const to = corners[(i + 1) % corners.length];
            const steps = Math.max(
                1,
                Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / GROUND_STEP),
            );
            for (let step = 0; step < steps; step++) {
                const x = lerp(from.x, to.x, step / steps);
                const y = lerp(from.y, to.y, step / steps);
                const p = overlay.project(x, this.ground(sim, x, y) - 0.1, y, this.a);
                if (first) {
                    ctx.moveTo(p.x, p.y);
                    first = false;
                } else {
                    ctx.lineTo(p.x, p.y);
                }
            }
        }
        ctx.closePath();
    }

    // A fight whose weapon only reaches so far (MapDef.fight.strikeReach): while the
    // boss is out of it, how far it reaches, faintly round the player (the boss
    // bar says so too)
    private drawReach(overlay: Overlay, sim: Sim, alpha: number, scale: number): void {
        const reach = sim.map.fight?.strikeReach;
        const boss = sim.shownBoss;
        const player = sim.player;
        if (reach === undefined || !boss || boss.dead || sim.intro) {
            return;
        }
        // Out of reach in this world whatever the distance (EnemyDef.hurtIn): no ring
        if (boss.def.hurtIn !== undefined && boss.def.hurtIn !== sim.layer) {
            return;
        }
        if (Math.hypot(boss.x - player.x, boss.y - player.y) <= reach) {
            return;
        }
        const x = lerp(player.prevX, player.x, alpha);
        const y = lerp(player.prevY, player.y, alpha);
        this.traceCircle(overlay, sim, x, y, reach, 48);
        const ctx = overlay.ctx;
        ctx.lineWidth = Math.max(1, 2 * scale);
        ctx.strokeStyle = REACH_COLOUR;
        ctx.stroke();
    }

    // A boss up in the air (BossPhasesDef lift): its shadow under it, as dark as it's low, and,
    // while it's up, the reach an anchor drags it down from round the point under it (the
    // Anchor's green once you're in it with the Anchor ready, so it's the moment to throw it)
    private drawLifted(overlay: Overlay, sim: Sim, alpha: number, scale: number): void {
        const ctx = overlay.ctx;
        for (const boss of sim.enemies) {
            const lift = boss.bossState?.lift;
            const phase = boss.bossState?.phase;
            const def = phase ? boss.def.boss?.phases?.phases[phase.index]?.lift : undefined;
            if (!lift || !def || boss.dead) {
                continue;
            }
            const x = lerp(boss.prevX, boss.x, alpha);
            const y = lerp(boss.prevY, boss.y, alpha);
            const high = clamp01(sim.liftHeight(boss, sim.tick - 1 + alpha) / def.height);
            for (let k = 0; k < LIFT_SHADOW_RINGS; k++) {
                const share = 1 - k / LIFT_SHADOW_RINGS;
                this.traceCircle(overlay, sim, x, y, LIFT_SHADOW * share * (0.7 + 0.3 * high), 24);
                ctx.fillStyle = `rgba(6, 4, 14, ${(LIFT_SHADOW_ALPHA * (0.6 + 0.4 * high)).toFixed(3)})`;
                ctx.fill();
            }
            // A pale rim, as a falling thing's shadow has: black alone is lost on the dark floor
            this.traceCircle(overlay, sim, x, y, LIFT_SHADOW * (0.7 + 0.3 * high) * 0.75, 24);
            ctx.lineWidth = Math.max(1, 1.5 * scale);
            ctx.strokeStyle = LIFT_SHADOW_RIM;
            ctx.stroke();
            if (!sim.isLifted(boss) || sim.intro || phase?.pauseEnd !== undefined) {
                continue;
            }
            const player = sim.player;
            const ready = sim.ability?.anchor !== undefined && sim.abilitySecondsLeft() === 0;
            const inside = Math.hypot(player.x - boss.x, player.y - boss.y) <= def.reach;
            this.traceCircle(overlay, sim, x, y, def.reach, 48);
            ctx.lineWidth = Math.max(1, (ready ? 2.5 : 1.5) * scale);
            ctx.strokeStyle = ready ? (inside ? LIFT_REACH_IN : LIFT_REACH_READY) : LIFT_REACH_DIM;
            ctx.stroke();
        }
    }

    // A fight in a set square (MapDef.bossArena) can't be walked out of, and on
    // open ground nothing else says why the player has stopped
    private drawSquareEdge(overlay: Overlay, sim: Sim, scale: number): void {
        const boss = sim.shownBoss;
        const edge = boss?.def.boss?.look?.edge;
        if (!sim.map.bossArena || !boss?.def.boss?.phases || boss.dead || edge === null) {
            return;
        }
        const { minX, minY, maxX, maxY } = sim.bossArena;
        this.traceGround(overlay, sim, [
            { x: minX, y: minY },
            { x: maxX, y: minY },
            { x: maxX, y: maxY },
            { x: minX, y: maxY },
        ]);
        const ctx = overlay.ctx;
        ctx.lineWidth = Math.max(2, 4 * scale);
        ctx.strokeStyle = edge ?? "rgba(255, 110, 215, 0.8)";
        ctx.stroke();
    }

    // The whole lane, there from the start, red, with arrows running the way
    // she'll come and a bright front closing down it as the moment nears
    private drawLane(
        overlay: Overlay,
        sim: Sim,
        lane: SurgeLane,
        t: number,
        now: number,
        scale: number,
    ): void {
        const ctx = overlay.ctx;
        const player = sim.player;
        const dx = lane.toX - lane.fromX;
        const dy = lane.toY - lane.fromY;
        const length = Math.max(0.001, Math.hypot(dx, dy));
        const dirX = dx / length;
        const dirY = dy / length;
        const sideX = -dirY * lane.halfWidth;
        const sideY = dirX * lane.halfWidth;
        // What's in view of the player, so a long lane doesn't reach behind the camera
        const middle = (player.x - lane.fromX) * dirX + (player.y - lane.fromY) * dirY;
        const start = Math.max(0, middle - VIEW_REACH);
        const end = Math.min(length, middle + VIEW_REACH);
        const at = (along: number, side: number) => ({
            x: lane.fromX + dirX * along + sideX * side,
            y: lane.fromY + dirY * along + sideY * side,
        });
        const strip = (from: number, to: number) => {
            this.traceGround(overlay, sim, [at(from, -1), at(to, -1), at(to, 1), at(from, 1)]);
        };

        strip(start, end);
        ctx.fillStyle = `rgba(255, 20, 50, ${0.22 + 0.2 * t})`;
        ctx.fill();
        ctx.lineWidth = Math.max(2, 4 * scale);
        ctx.strokeStyle = `rgba(255, 90, 90, ${0.75 + 0.25 * t})`;
        ctx.stroke();

        // The time left, as how far down the lane it's filled
        const front = lerp(0, length, t);
        if (front > start) {
            strip(start, Math.min(end, front));
            ctx.fillStyle = `rgba(255, 60, 60, ${0.14 + 0.16 * t})`;
            ctx.fill();
        }

        // Which way she's coming
        const travel = ((now / 1000) * 10) % LANE_CHEVRON_GAP;
        ctx.lineWidth = Math.max(2, 3 * scale);
        ctx.strokeStyle = `rgba(255, 235, 235, ${0.55 + 0.4 * t})`;
        const first = Math.floor(start / LANE_CHEVRON_GAP) * LANE_CHEVRON_GAP + travel;
        for (let along = first; along < end; along += LANE_CHEVRON_GAP) {
            ctx.beginPath();
            for (let i = 0; i < 3; i++) {
                const spot = at(along + (i === 1 ? 1.2 : 0), (i - 1) * 0.6);
                const p = overlay.project(
                    spot.x,
                    this.ground(sim, spot.x, spot.y) - 0.1,
                    spot.y,
                    this.a,
                );
                if (i === 0) {
                    ctx.moveTo(p.x, p.y);
                } else {
                    ctx.lineTo(p.x, p.y);
                }
            }
            ctx.stroke();
        }
    }

    // In the way she's facing, and under her
    private drawCone(
        overlay: Overlay,
        sim: Sim,
        enemy: Enemy,
        windup: BossWindup,
        t: number,
        scale: number,
    ): void {
        const ctx = overlay.ctx;
        const attack = windup.attack;
        const radius = attack.radius ?? 2;
        const cone = attack.cone!;
        // Two rules, not one scale: with coneAlpha unset (Phosani's cones) the wedge and the
        // circle under her are as faint as any warning (WARNING_ALPHA, a tenth). Set at all, even
        // to 1, they're drawn at full strength, as a lunge's strip is, and coneAlpha multiplies
        // both: no multiplier alone could lift them past that tenth.
        const plain = attack.coneAlpha !== undefined;
        const solid = attack.coneAlpha ?? 1;
        if (plain) {
            ctx.globalAlpha = 1;
        }
        const base = Math.atan2(windup.dirY, windup.dirX);
        const steps = 8;
        const wedge = (reach: number) => {
            const points = [{ x: enemy.x, y: enemy.y }];
            for (let i = 0; i <= steps; i++) {
                const angle = base - cone / 2 + (cone * i) / steps;
                points.push({
                    x: enemy.x + Math.cos(angle) * reach,
                    y: enemy.y + Math.sin(angle) * reach,
                });
            }
            this.traceGround(overlay, sim, points);
        };
        // The Blade's void shows the wedge itself (BossAttackDef.voids): only a faint edge
        if (attack.voids) {
            wedge(radius);
            ctx.fillStyle = `rgba(60, 10, 90, ${0.08 + 0.08 * t})`;
            ctx.fill();
            ctx.lineWidth = Math.max(1.5, 2 * scale);
            ctx.strokeStyle = `rgba(200, 130, 255, ${0.35 + 0.35 * t})`;
            ctx.stroke();
            return;
        }
        wedge(radius);
        ctx.fillStyle = `rgba(200, 20, 20, ${Math.min(1, (0.14 + 0.14 * t) * solid)})`;
        ctx.fill();
        ctx.lineWidth = Math.max(2, 3 * scale * Math.min(solid, 2));
        ctx.strokeStyle = `rgba(255, 70, 50, ${Math.min(1, (0.6 + 0.4 * t) * solid)})`;
        ctx.stroke();
        wedge(radius * t);
        ctx.fillStyle = `rgba(255, 40, 20, ${Math.min(1, 0.28 * t * solid)})`;
        ctx.fill();
        this.traceCircle(overlay, sim, enemy.x, enemy.y, attack.underRadius ?? 0);
        ctx.fillStyle = `rgba(255, 40, 20, ${Math.min(1, (0.16 + 0.16 * t) * solid)})`;
        ctx.fill();
        ctx.stroke();
    }

    // A fan's lines, showing where it's aimed: she's turned to it, but nothing real
    // says how wide it'll go
    private drawAim(
        overlay: Overlay,
        sim: Sim,
        enemy: Enemy,
        windup: BossWindup,
        t: number,
        scale: number,
    ): void {
        const pattern = windup.attack.pattern!;
        if (pattern.shape === "wall" && windup.wallGap !== undefined) {
            this.drawWallAim(overlay, sim, enemy, windup, windup.wallGap, t, scale);
            return;
        }
        if (pattern.shape !== "spread") {
            return;
        }
        const ctx = overlay.ctx;
        // Out of a rift's twin (BulletPatternDef.origin "rift"): a line from it to whoever it's
        // aimed at, following them, as each of its bolts is aimed afresh
        const rift =
            pattern.origin === "rift"
                ? sim.portals.find((p) => p.uid === windup.rift)?.b
                : undefined;
        if (rift) {
            const target = sim.player;
            ctx.strokeStyle = "#e080ff";
            ctx.globalAlpha = (0.3 + 0.6 * t) * 0.6;
            ctx.lineWidth = Math.max(2, 3 * scale);
            const from = overlay.project(
                rift.x,
                this.ground(sim, target.x, target.y),
                rift.y,
                this.a,
            );
            const length = Math.max(0.001, Math.hypot(target.x - rift.x, target.y - rift.y));
            const x = rift.x + ((target.x - rift.x) / length) * (length + 3);
            const y = rift.y + ((target.y - rift.y) / length) * (length + 3);
            const to = overlay.project(x, this.ground(sim, x, y), y, this.b);
            ctx.beginPath();
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(to.x, to.y);
            ctx.stroke();
            ctx.globalAlpha = WARNING_ALPHA;
            return;
        }
        const base = Math.atan2(windup.dirY, windup.dirX);
        // A line where each of its bullets goes: hard mode's more of them, in a wider fan
        const shape = sim.volleyShape(pattern);
        ctx.strokeStyle = "#ffb060";
        ctx.globalAlpha = (0.3 + 0.5 * t) * WARNING_ALPHA;
        ctx.lineWidth = Math.max(2, 3 * scale);
        for (let i = 0; i < shape.count; i++) {
            const angle = sim.volleyHeading(shape, base, i);
            const from = overlay.project(
                enemy.x,
                this.ground(sim, enemy.x, enemy.y),
                enemy.y,
                this.a,
            );
            const x = enemy.x + Math.cos(angle) * 12;
            const y = enemy.y + Math.sin(angle) * 12;
            ctx.beginPath();
            ctx.moveTo(from.x, from.y);
            const to = overlay.project(x, this.ground(sim, x, y), y, this.b);
            ctx.lineTo(to.x, to.y);
            ctx.stroke();
        }
        ctx.globalAlpha = WARNING_ALPHA;
    }

    // A wall's first volley, as it winds up: a line where each of its bullets will go, and none
    // down its way through (BossWindup.wallGap), so the gap reads before it comes
    private drawWallAim(
        overlay: Overlay,
        sim: Sim,
        enemy: Enemy,
        windup: BossWindup,
        wallGap: number,
        t: number,
        scale: number,
    ): void {
        const pattern = windup.attack.pattern!;
        const ctx = overlay.ctx;
        const { count, gap, scale: closer } = sim.gapLayout(pattern);
        const spacing = (pattern.spacing ?? pattern.radius * 2.5) / closer;
        const aim = sim.patternAim(pattern, windup);
        const dirX = Math.cos(aim);
        const dirY = Math.sin(aim);
        const from = pattern.from ?? 0;
        const reach = Math.min(pattern.range, 12);
        ctx.strokeStyle = "#ffb060";
        // Brighter than a fill's warning: thin lines on a dark floor vanish at that
        ctx.globalAlpha = 0.35 + 0.45 * t;
        ctx.lineWidth = Math.max(2, 3 * scale);
        for (let i = 0; i < count; i++) {
            if ((i - wallGap + count) % count < gap) {
                continue;
            }
            const offset = (i - (count - 1) / 2) * spacing;
            const x0 = enemy.x + dirX * from - dirY * offset;
            const y0 = enemy.y + dirY * from + dirX * offset;
            const x1 = x0 + dirX * reach;
            const y1 = y0 + dirY * reach;
            const a = overlay.project(x0, this.ground(sim, x0, y0), y0, this.a);
            const b = overlay.project(x1, this.ground(sim, x1, y1), y1, this.b);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
        }
        ctx.globalAlpha = WARNING_ALPHA;
    }

    // ---- Over the whole screen ----

    // viewPose: where the hero the camera's on is drawn this frame, when something's drawn from
    // them (the Apmeken room's floor arrow)
    drawScreen(
        overlay: Overlay,
        sim: Sim,
        alpha: number,
        now: number,
        scale: number,
        viewPose?: { x: number; y: number },
    ): void {
        this.drawBeams(overlay, sim, now, scale);
        this.drawTotemArrows(overlay, sim, scale);
        this.drawOverheads(overlay, sim, alpha, scale);
        this.drawHintArrows(overlay, sim, alpha, now, scale, viewPose);
        this.drawBrazierTimers(overlay, sim, now, scale);
        const boss = sim.shownBoss;
        const width = overlay.width;
        const height = overlay.height;
        const ctx = overlay.ctx;
        // Still dim around the edges for as long as she's up
        const vignette = boss?.def.boss?.look?.vignette;
        if (boss?.def.boss?.intro && !boss.dead && !sim.intro && vignette !== null) {
            this.vignette(ctx, width, height, vignette ?? "rgba(10, 0, 20, 0.5)");
        }
        // Low on sanity in the Shadow Realm (RealmRuleDef.sanity.low): the edges close in, darker
        // the lower it is, and breathing
        const realm = sim.realm;
        if (realm?.layer === 1) {
            const low = realm.def.sanity.low;
            const sanity = realm.sanityOf(sim.focus);
            if (sanity < low) {
                const depth = 1 - sanity / low;
                const pulse = 0.5 + 0.5 * Math.sin((now / 1000) * 2.4);
                const alpha = 0.3 + 0.4 * depth + 0.1 * pulse;
                this.vignette(ctx, width, height, `rgba(20, 0, 40, ${alpha.toFixed(3)})`);
            }
        }
        const curse = sim.curse;
        if (curse) {
            // Quicker on its last attack, so the end's seen coming
            const rate = curse.attacksLeft <= 1 ? CURSE_ENDING_PULSE : CURSE_PULSE;
            const pulse = 0.5 + 0.5 * Math.sin((now / 1000) * rate);
            this.vignette(ctx, width, height, `rgba(255, 60, 190, ${0.28 + 0.2 * pulse})`);
            this.curseOn = true;
        } else if (this.curseOn) {
            // And a flash as it lifts: the feet are their own again
            this.curseOn = false;
            this.curseEndedAt = now;
        }
        const lifted = (now - this.curseEndedAt) / 1000;
        if (this.curseEndedAt >= 0 && lifted < CURSE_FLASH_SECONDS) {
            const fade = 1 - lifted / CURSE_FLASH_SECONDS;
            this.vignette(ctx, width, height, `rgba(255, 120, 220, ${CURSE_FLASH_ALPHA * fade})`);
        }
        this.drawIntro(overlay, sim, alpha, scale);
    }

    private vignette(
        ctx: CanvasRenderingContext2D,
        width: number,
        height: number,
        color: string,
    ): void {
        const reach = Math.hypot(width, height) / 2;
        const glow = ctx.createRadialGradient(
            width / 2,
            height / 2,
            reach * 0.55,
            width / 2,
            height / 2,
            reach,
        );
        glow.addColorStop(0, "rgba(0, 0, 0, 0)");
        glow.addColorStop(1, color);
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);
    }

    pruneBeams(now: number): void {
        let expired = 0;
        while (expired < this.beams.length && now - this.beams[expired].start >= BEAM_MS) {
            expired++;
        }
        if (expired > 0) {
            this.beams.splice(0, expired);
        }
    }

    // Each totem's blast, across to her
    private drawBeams(overlay: Overlay, sim: Sim, now: number, scale: number): void {
        const ctx = overlay.ctx;
        this.pruneBeams(now);
        for (const beam of this.beams) {
            const t = (now - beam.start) / BEAM_MS;
            const from = overlay.project(
                beam.x,
                this.ground(sim, beam.x, beam.y) - 2,
                beam.y,
                this.a,
            );
            const to = overlay.project(
                beam.toX,
                this.ground(sim, beam.toX, beam.toY) - 2,
                beam.toY,
                this.b,
            );
            if (from.behind || to.behind) {
                continue;
            }
            ctx.lineWidth = 8 * scale * (1 - t) + 1;
            ctx.strokeStyle = `rgba(255, 230, 150, ${1 - t})`;
            ctx.beginPath();
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(to.x, to.y);
            ctx.stroke();
        }
    }

    // Where the totems still to charge are, for those off the screen
    private drawTotemArrows(overlay: Overlay, sim: Sim, scale: number): void {
        const phase = sim.shownBoss?.bossState?.phase;
        if (!phase || phase.stage !== "totems") {
            return;
        }
        const width = overlay.width;
        const height = overlay.height;
        const margin = 40 * scale;
        const size = TOTEM_ARROW * scale;
        for (const totem of phase.totems) {
            if (totem.hp <= 0) {
                continue;
            }
            const p = overlay.project(totem.x, this.ground(sim, totem.x, totem.y), totem.y, this.a);
            if (!p.behind && p.x > 0 && p.y > 0 && p.x < width && p.y < height) {
                continue;
            }
            this.drawEdgeArrow(overlay, sim, totem.x, totem.y, size, margin);
        }
    }

    // A yellow arrow at the screen's edge, pointing the way there on the
    // ground as it's on the screen: north is up
    private drawEdgeArrow(
        overlay: Overlay,
        sim: Sim,
        x: number,
        y: number,
        size: number,
        margin: number,
    ): void {
        const ctx = overlay.ctx;
        const middleX = overlay.width / 2;
        const middleY = overlay.height / 2;
        const player = sim.player;
        const dx = x - player.x;
        const dy = -(y - player.y);
        const length = Math.max(0.001, Math.hypot(dx, dy));
        const dirX = dx / length;
        const dirY = dy / length;
        const reach = Math.min(
            (middleX - margin) / Math.max(Math.abs(dirX), 0.001),
            (middleY - margin) / Math.max(Math.abs(dirY), 0.001),
        );
        const tipX = middleX + dirX * reach;
        const tipY = middleY + dirY * reach;
        ctx.beginPath();
        ctx.moveTo(tipX + dirX * size, tipY + dirY * size);
        ctx.lineTo(tipX - dirX * size - dirY * size * 0.8, tipY - dirY * size + dirX * size * 0.8);
        ctx.lineTo(tipX - dirX * size + dirY * size * 0.8, tipY - dirY * size - dirX * size * 0.8);
        ctx.closePath();
        ctx.fillStyle = "#ffd76a";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#000000";
        ctx.stroke();
    }

    // A yellow arrow on the floor beside the player, a couple of tiles out the way something off
    // the screen is, pointing along the ground at it (the Apmeken room's pillar or vent): where the
    // player's looking, not out at the screen's edge. It nudges the way it points as it bobs (0 to
    // 1, with the hint arrows').
    private drawGroundArrow(
        overlay: Overlay,
        sim: Sim,
        x: number,
        y: number,
        size: number,
        bob: number,
        viewPose: { x: number; y: number } | undefined,
    ): void {
        // From where the hero's drawn this frame (smoothed, and predicted for a co-op guest), so
        // it moves with them rather than ticking after
        const player = viewPose ?? sim.player;
        const dx = x - player.x;
        const dy = y - player.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 0.001) {
            return;
        }
        const ux = dx / distance;
        const uy = dy / distance;
        const reach = Math.min(GROUND_ARROW_REACH, Math.max(1, distance - 1));
        const ax = player.x + ux * reach;
        const ay = player.y + uy * reach;
        const at = overlay.project(ax, this.ground(sim, ax, ay), ay, this.a);
        const ahead = overlay.project(ax + ux, this.ground(sim, ax + ux, ay + uy), ay + uy, this.b);
        if (at.behind || ahead.behind) {
            return;
        }
        const length = Math.max(0.001, Math.hypot(ahead.x - at.x, ahead.y - at.y));
        const dirX = (ahead.x - at.x) / length;
        const dirY = (ahead.y - at.y) / length;
        const nudge = bob * size * 0.5;
        const tipX = at.x + dirX * nudge;
        const tipY = at.y + dirY * nudge;
        const ctx = overlay.ctx;
        ctx.beginPath();
        ctx.moveTo(tipX + dirX * size, tipY + dirY * size);
        ctx.lineTo(tipX - dirX * size - dirY * size * 0.8, tipY - dirY * size + dirX * size * 0.8);
        ctx.lineTo(tipX - dirX * size + dirY * size * 0.8, tipY - dirY * size - dirX * size * 0.8);
        ctx.closePath();
        ctx.fillStyle = "#ffd76a";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#000000";
        ctx.stroke();
    }

    // On the screen, gap tiles over the top of an enemy's model, where it is this frame: what's
    // drawn over its head (its overhead prayer, a hint arrow) sits on this
    private overHead(overlay: Overlay, sim: Sim, enemy: Enemy, alpha: number, gap: number) {
        const x = lerp(enemy.prevX, enemy.x, alpha);
        const y = lerp(enemy.prevY, enemy.y, alpha);
        const model = this.assets.get(getEnemyModelKey(enemy.def, enemy.variant));
        const top = this.ground(sim, x, y) - ((model?.height ?? 128) * enemy.scale) / 128 - gap;
        return overlay.project(x, top, y, this.a);
    }

    // A boss's overhead prayer, OSRS's own, for the styles it holds back (getBossPrayerStyles: a
    // colour of Nylocas Vasilias, the two that aren't it): not on expert for a Nylocas whose prayer
    // does nothing there (Sim.prayedAgainst)
    private drawOverheads(overlay: Overlay, sim: Sim, alpha: number, scale: number): void {
        const ctx = overlay.ctx;
        for (const enemy of sim.enemies) {
            if (!enemy.boss || enemy.dead || enemy.flung) {
                continue;
            }
            if (isPrayerIgnored(enemy.def, sim.expert)) {
                continue;
            }
            // A colour of Nylocas Vasilias shows the two styles it holds back, not its prayer; a
            // Challenge Mode Vanguard, its spot's (Sim.protectsOf)
            const styles = enemy.def.boss?.burrows?.hardProtects
                ? (sim.protectsOf(enemy)?.styles ?? [])
                : getBossPrayerStyles(enemy.def, sim.hard);
            const frame = styles.length > 0 ? getPrayerHeadicon(styles) : undefined;
            const sprite =
                frame === undefined
                    ? undefined
                    : this.assets.getSprite(PRAYER_HEADICON_SPRITE, frame);
            if (!sprite) {
                continue;
            }
            const p = this.overHead(overlay, sim, enemy, alpha, OVERHEAD_GAP);
            if (p.behind) {
                continue;
            }
            const w = sprite.width * OVERHEAD_SCALE * scale;
            const h = sprite.height * OVERHEAD_SCALE * scale;
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(sprite, Math.round(p.x - w / 2), Math.round(p.y - h), w, h);
            ctx.imageSmoothingEnabled = true;
        }
    }

    // The Ice demon's braziers, while his storm's up: over each, the kindling in it and the seconds
    // till it's out, on a bar cut a piece per kindling, red and blinking in its last few (a
    // playtester couldn't tell which needed feeding)
    private drawBrazierTimers(overlay: Overlay, sim: Sim, now: number, scale: number): void {
        const puzzle = sim.raidPuzzle;
        if (puzzle?.kind !== "ice_demon" || puzzle.done) {
            return;
        }
        const { cold, def } = puzzle;
        const ctx = overlay.ctx;
        const burn = def.kindling.burn * TICKS_PER_SECOND;
        const most = def.kindling.most * TICKS_PER_SECOND;
        const low = def.cold.braziers.gutter * TICKS_PER_SECOND;
        const barW = 60 * scale;
        const barH = 7 * scale;
        ctx.save();
        ctx.textAlign = "center";
        ctx.font = `${16 * scale}px "OSRS Bold", sans-serif`;
        for (const brazier of cold.braziers) {
            const p = overlay.project(
                brazier.midX,
                this.ground(sim, brazier.midX, brazier.midY) - BRAZIER_TIMER_HEIGHT,
                brazier.midY,
                this.a,
            );
            if (p.behind || p.x < -barW || p.x > overlay.width + barW || p.y < 0) {
                continue;
            }
            const left = cold.isLit(brazier, sim.tick) ? brazier.litUntil - sim.tick : 0;
            const label =
                left > 0
                    ? t("canvas.brazier", {
                          kindling: Math.ceil(left / burn),
                          seconds: Math.ceil(left / TICKS_PER_SECOND),
                      })
                    : t("canvas.brazier_out");
            const dying = left > 0 && left <= low;
            ctx.fillStyle = "#000";
            ctx.fillText(label, p.x + scale, p.y - barH - 3 * scale + scale);
            ctx.fillStyle = left <= 0 ? "#ff5040" : dying ? "#ff9a1f" : "#ffff00";
            ctx.fillText(label, p.x, p.y - barH - 3 * scale);
            const x = Math.round(p.x - barW / 2);
            const y = Math.round(p.y - barH);
            ctx.fillStyle = "#000";
            ctx.fillRect(x - scale, y - scale, barW + 2 * scale, barH + 2 * scale);
            ctx.fillStyle = "#400000";
            ctx.fillRect(x, y, barW, barH);
            if (left > 0 && !(dying && Math.floor(now / 250) % 2 === 1)) {
                ctx.fillStyle = dying ? "#e01010" : "#ff9a1f";
                ctx.fillRect(x, y, (barW * Math.min(left, most)) / most, barH);
            }
            // A notch for each kindling's worth
            ctx.fillStyle = "#000";
            for (let i = 1; i < most / burn; i++) {
                ctx.fillRect(Math.round(x + (barW * i * burn) / most), y, scale, barH);
            }
        }
        ctx.restore();
    }

    // The game's hint arrow over whatever asks for one (EnemyDef.hintArrow),
    // bobbing as it does over an NPC you're pointed at, and from the screen's
    // edge when it's off it
    private drawHintArrows(
        overlay: Overlay,
        sim: Sim,
        alpha: number,
        now: number,
        scale: number,
        viewPose: { x: number; y: number } | undefined,
    ): void {
        const sprite = this.assets.getSprite(HINT_ARROW_SPRITE);
        const ctx = overlay.ctx;
        const width = overlay.width;
        const height = overlay.height;
        const bob = Math.abs(Math.sin(now / 200)) * HINT_ARROW_BOB * scale;
        // A Chambers boss's mechanic: over what to hit or stand on (Sim.bossHint)
        const bossHint = sim.bossHint;
        const arrowed = bossHint?.uids;
        for (const enemy of sim.enemies) {
            if (
                (!enemy.def.hintArrow && !arrowed?.includes(enemy.uid)) ||
                enemy.dead ||
                enemy.flung
            ) {
                continue;
            }
            const p = this.overHead(overlay, sim, enemy, alpha, HINT_ARROW_GAP);
            if (p.behind || p.x < 0 || p.y < 0 || p.x > width || p.y > height) {
                this.drawEdgeArrow(overlay, sim, enemy.x, enemy.y, TOTEM_ARROW * scale, 40 * scale);
                continue;
            }
            if (!sprite) {
                continue;
            }
            const w = sprite.width * HINT_ARROW_SCALE * scale;
            const h = sprite.height * HINT_ARROW_SCALE * scale;
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(sprite, Math.round(p.x - w / 2), Math.round(p.y - h - bob), w, h);
            ctx.imageSmoothingEnabled = true;
        }
        // The Tombs' Apmeken room: over the pillar or vent that needs fixing; a Chambers puzzle:
        // over where it wants the hero next (Sim.puzzleHint)
        const hint = sim.puzzleHint;
        const issue =
            sim.tombsIssue ??
            (hint?.x !== undefined
                ? // A brazier (over its timer: drawBrazierTimers) and the barrier are high
                  {
                      x: hint.x,
                      y: hint.y,
                      kind: hint.kind === "brazier" || hint.kind === "barrier" ? "pillar" : "vent",
                  }
                : undefined);
        const spots =
            bossHint && bossHint.spots.length > 0
                ? [
                      ...(issue ? [issue] : []),
                      ...bossHint.spots.map((spot) => ({ ...spot, kind: "vent" as const })),
                  ]
                : issue
                  ? [issue]
                  : NO_SPOTS;
        for (const issue of spots) {
            const top = this.ground(sim, issue.x, issue.y) - (issue.kind === "pillar" ? 3.2 : 1.6);
            const p = overlay.project(issue.x, top, issue.y, this.a);
            if (p.behind || p.x < 0 || p.y < 0 || p.x > width || p.y > height) {
                this.drawGroundArrow(
                    overlay,
                    sim,
                    issue.x,
                    issue.y,
                    TOTEM_ARROW * scale,
                    bob / (HINT_ARROW_BOB * scale),
                    viewPose,
                );
            } else if (sprite) {
                const w = sprite.width * HINT_ARROW_SCALE * scale;
                const h = sprite.height * HINT_ARROW_SCALE * scale;
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(sprite, Math.round(p.x - w / 2), Math.round(p.y - h - bob), w, h);
                ctx.imageSmoothingEnabled = true;
            }
        }
    }

    // The dark coming down, a light left on her as she rises, and her name
    private drawIntro(overlay: Overlay, sim: Sim, alpha: number, scale: number): void {
        const intro = sim.intro;
        if (!intro) {
            return;
        }
        const ctx = overlay.ctx;
        const width = overlay.width;
        const height = overlay.height;
        const tick = sim.tick + alpha;
        const fade = clamp01(
            Math.min((tick - intro.startTick) / FADE_TICKS, (intro.endTick - tick) / FADE_TICKS),
        );
        const spot = intro.boss ?? sim.player;
        const p = overlay.project(spot.x, this.ground(sim, spot.x, spot.y) - 2, spot.y, this.a);
        const cx = p.behind ? width / 2 : p.x;
        const cy = p.behind ? height / 2 : p.y;
        const reach = Math.hypot(width, height);
        const look = intro.def.boss!.look;
        const [r, g, b] = look?.dark ?? [8, 0, 18];
        // A wide light, as she's a big thing, and it reaches the player beside her
        const dark = ctx.createRadialGradient(cx, cy, height * 0.2, cx, cy, reach * 0.62);
        dark.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.12 * fade})`);
        dark.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${0.5 * fade})`);
        dark.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${DARK * fade})`);
        ctx.fillStyle = dark;
        ctx.fillRect(0, 0, width, height);

        const def = intro.def.boss!.intro!;
        // What it seems first (BossIntroDef.before), fading out as its own name comes
        const before = def.before;
        const swap = before ? intro.riseTick + before.until * TICKS_PER_SECOND : intro.riseTick;
        const title = clamp01((tick - Math.max(intro.riseTick, swap)) / FADE_TICKS);
        const titleFade = Math.min(title, clamp01((intro.endTick - tick) / FADE_TICKS));
        if (before && tick < swap + FADE_TICKS) {
            const seemsFade = Math.min(
                clamp01((tick - intro.riseTick) / FADE_TICKS),
                clamp01((swap - tick) / FADE_TICKS),
            );
            if (seemsFade > 0) {
                const pixel = Math.max(1, Math.round(scale * 2));
                ctx.textAlign = "center";
                ctx.textBaseline = "alphabetic";
                ctx.globalAlpha = seemsFade;
                ctx.font = `${20 * pixel}px "OSRS Bold", sans-serif`;
                const y = height * 0.72;
                ctx.fillStyle = "#000000";
                ctx.fillText(tl(before.title), width / 2 + pixel, y + pixel);
                ctx.fillStyle = look?.subtitle ?? "#e8d0ff";
                ctx.fillText(tl(before.title), width / 2, y);
                ctx.globalAlpha = 1;
            }
        }
        if (titleFade <= 0) {
            return;
        }
        const pixel = Math.max(1, Math.round(scale * 2));
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.globalAlpha = titleFade;
        ctx.font = `${24 * pixel}px "OSRS Bold", sans-serif`;
        // The lower third: the bar and what's under it are above, and on a phone
        // anything nearer the middle is on top of the player
        const y = height * 0.72;
        ctx.fillStyle = "#000000";
        ctx.fillText(tl(def.title), width / 2 + pixel, y + pixel);
        ctx.fillStyle = look?.title ?? "#ff9ae6";
        ctx.fillText(tl(def.title), width / 2, y);
        if (def.subtitle) {
            ctx.font = `${12 * pixel}px "OSRS Bold", sans-serif`;
            ctx.fillStyle = "#000000";
            ctx.fillText(tl(def.subtitle), width / 2 + pixel, y + 18 * pixel + pixel);
            ctx.fillStyle = look?.subtitle ?? "#e8d0ff";
            ctx.fillText(tl(def.subtitle), width / 2, y + 18 * pixel);
        }
        ctx.globalAlpha = 1;
    }
}
