import {
    ActorAnim,
    ActorDrawOptions,
    ActorModel,
    ActorRenderer,
    NO_TINT,
} from "../../mapviewer/webgl/actor/ActorRenderer";
import type {
    FloorCollapseDef,
    FloorCue,
    FloorDef,
    FloorMaterialFxDef,
    FloorPieceDef,
    FloorPieceLocDef,
    FloorRiderDef,
    FloorRubbleDef,
    FloorSkinDef,
} from "../content/types";
import {
    ArenaFloor,
    FLOOR_EAST,
    FLOOR_NORTH,
    FLOOR_SOUTH,
    FLOOR_WEST,
    FRAGILE_HITS,
} from "../core/ArenaFloor";
import { Sim, TICKS_PER_SECOND } from "../core/Sim";
import { RAMP_NONE, TYPE_FRAGILE, TYPE_PILLAR } from "../core/floorLayout";
import {
    DEFAULT_FLOOR_SKIN,
    GameAssets,
    getFloorCrackKey,
    getFloorLidKey,
    getFloorPieceKey,
    getFloorPieceLocKey,
    getFloorRiderKey,
    getFloorSkinKey,
} from "./GameAssets";
import { rubblePlacement } from "./rubble";

// The floor a map draws itself (MapDef.floor, core/ArenaFloor.ts): every tile is the rising slab's
// model at rest, so each can move on its own, and the map leaves the floor under it hidden (a
// bridge over an empty pit, scaperune/maps/wardensFloor.ts), so a tile that's fallen opens onto
// what's drawn here under the floor. The warnings are the tiles' own movement and the floor's
// light: from the moment a pattern starts, every tile it'll raise or drop has a low light along
// its edges, so its whole shape shows at once, and the tiles left out of it are the safe ones;
// then a tile about to rise trembles, harder as it comes, rattling up off its bed and twisting as
// the slab does when it goes (the cache has the slab's rise, seqs 9697 to 9700, but no tremor of
// its own), and the floor's gold light under it shows through the seams that opens, brighter and
// wider as the moment nears; one about to fall trembles the same way and sags, darkening as it
// sinks, grit crumbling off it. A rising tile is the slab's own animation, tipped the way its wave
// travels, over its light at full, throwing up dust; a falling one tumbles away with chips of
// rock and a puff of dust. Under the floor is one structure on a grid (FloorDef.under): pillars,
// beams, the wall down the edge and a dim glow far below, so every hole looks into the same place;
// and wherever a tile's beside a hole, its thickness shows.
//
// The effects (FloorDef.effects) are worked out from the floor's arrays and the clock alone, so
// there's nothing to keep, and they're spread over a share of the tiles so a whole row coming up
// costs a phone a few thousand triangles, not tens of thousands.

// A slab rising is back at rest this many ticks in (seq 9697 is 30 long, but its last baked
// frames draw nothing, so the slab at rest takes over from here)
const RISE_TICKS = 18;
// The rising slab, unturned, tips its west edge up first; this turns that to the way a wave
// travels (ArenaFloor's FLOOR_NORTH and on), so the leading edge comes up first
const TIP_YAW = [1536, 1024, 512, 0];
// The tremor before a rise: how far it rattles up off its bed and how far it twists at its
// hardest (tiles, RS angle units), how fast (times a second), how hard it starts (of its
// hardest), and how far it's lifted, on average, by the time it goes, so its sides show
const TREMOR_HEIGHT = 0.14;
const TREMOR_TURN = 64;
const TREMOR_RATE = 13;
const TREMOR_START = 0.4;
const TREMOR_LIFT = 0.08;
// Before a fall, it trembles this hard (of the above), sinks this far by the time it goes, and
// darkens to this
const SAG_TREMOR = 0.75;
const SAG_DEPTH = 0.14;
const SAG_TINT = 0x8a8a8a;
// How far a falling tile drops, in tiles, in its fall, and from what part of it it fades
const FALL_DEPTH = 6;
const FADE_FROM = 0.45;
// Coming back up, from this far down
const RESTORE_DEPTH = 2;
// Rebuilding by itself (FloorDef.rebuild): through its warning it comes up out of the dark from
// FALL_DEPTH to REBUILD_WAIT tiles down, lit from under, turning back over as it fell; then up
// into place
const REBUILD_WAIT = 1.2;
// A pressure plate (FloorDef.triggers): pressed, it sinks this far; ready, its light's this
// colour unless its skin has one, this strong; resting or disarmed, this strong
const PLATE_SINK = 0.035;
const PLATE_LIGHT = 0xffd070;
const PLATE_READY = 0.6;
const PLATE_RESTING = 0.12;
// A fragile tile that's risen (FloorSkinDef.stages when it has none): darker each time, by
// this, sunk this far and askew this much more (RS angle units)
const CRACK_DARKEN = 0.2;
const CRACK_SINK = 0.02;
const CRACK_TILT = 22;
// A cracked tile (ArenaFloor.cracked) looks like a fragile one that's risen this many times
const CRACKED_HITS = 2;
// A raised tile's sides (FloorTileRuleDef.height): the tile again under itself down to the floor,
// a slab's thickness at a time, from this shade to this
const PLINTH_TOP = 0xd8d8d8;
const PLINTH_BOTTOM = 0x8c8c8c;
// A glowing skin's pulse (FloorSkinDef.pulse), times a second; and an idle effect's share of its
// tiles (FloorSkinDef.idle)
const PULSE_RATE = 0.35;
const IDLE_SHARE = 4;
// A sunken tile's darker, this much a tile down, and at most this much
const SUNKEN_SHADE = 0.7;
const SUNKEN_MOST = 0.45;
// Above this, a raised tile hides what's behind it as the world does (ActorDrawOptions.early)
const RAISED_HIDES = 0.2;
// Dust as a slab comes up: on one tile in DUST_SHARE, played once, this big
const DUST_SHARE = 4;
const DUST_SCALE = 1.6;
// Grit off a tile about to fall: on one tile in GRIT_SHARE, one chip at a time, each dropping
// GRIT_DEPTH tiles over GRIT_SECONDS from its edge, once the warning's GRIT_FROM through, this big
const GRIT_SHARE = 2;
const GRIT_SECONDS = 0.7;
const GRIT_DEPTH = 3;
const GRIT_FROM = 0.25;
const GRIT_SCALE = 0.6;
// Chips falling with a tile, spreading out as they go, this big; and its puff of dust on one tile
// in FALL_DUST_SHARE
const CHIPS = 3;
const CHIP_SPREAD = 0.9;
const CHIP_SCALE = 0.45;
const FALL_DUST_SHARE = 2;
// Of tiles going for good, which go in hundreds at once, one in so many throws up chips, dust and
// grit (a phone's budget)
const MANY_SHARE = 4;
// A tile beside a hole has its thickness drawn: the slab again under it, each one a slab's
// thickness lower and darker, down into the dark
const SLAB_THICKNESS = 0.13;
const EDGE_TINTS = [0xffffff, 0xb0b0b0, 0x686868, 0x303030];
const NEIGHBOURS: [dx: number, dy: number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
];

// The light under a tile that's about to rise or fall (FloorDef.glow): the slab again just under
// it, glowing in the floor's light, so it shows only through the seams the tremor opens. It's
// faint as the warning starts and full when the tile goes, and a little wider than the tile, so
// it shows round all four sides and no further. A rising slab has it full under it while it's up:
// the moment it hurts.
const GLOW_DEPTH = 0.05;
const GLOW_FROM = 0.35;
const GLOW_SPREAD = 0.14;
// The same light on the tiles themselves, along their edges (ActorDrawOptions.edge), as if it
// caught their sides: every tile a pattern will raise or drop has it from the moment the pattern
// starts (ArenaFloor.cueAt), so its whole shape, and the safe tiles left out of it, show at once,
// however far off its last rows are. It's low until the tile's own warning, and the tile's a
// shade darker; through the warning it builds to full, as the light under it does. A tile no
// pattern will touch has none and doesn't move. How much of it there is is the pattern's cue
// (FloorCue, ArenaFloor.cueBold):
// - early, earlyWidth: the low light, how strong and how far in (of the way to the middle), as
//   the tile's own warning starts
// - horizon: if set, the low light builds over this many seconds before the tile's own warning
//   (easing in, the square of how near it is), from faint, and its tremor with it from
//   faintTremor; so a wave's tiles fade from its front, where they're about to go, out to the
//   last to go, and a ripple's out from its middle. If not, it's early all along.
// - breath: how much it breathes, slowly, the whole floor together
// - tint: how dark a marked tile is, by its warning
// - tremor: how hard a marked tile trembles by its own warning (of the warning's hardest)
// - full, fullWidth: the light as the tile goes, and while its slab's up
type CueStyle = {
    early: number;
    earlyWidth: number;
    horizon: number;
    faint: number;
    faintTremor: number;
    breath: number;
    tint: number;
    tremor: number;
    full: number;
    fullWidth: number;
};
const CUE_STYLES: Record<FloorCue, CueStyle> = {
    // The floor still reads as stone, straining where it's about to go: a thin warm line in a
    // marked tile's seams and a slight rattle, faint far off and stronger as its moment nears, and
    // in its last second the seams light up, as the light under it shows through them
    subtle: {
        early: 0.4,
        earlyWidth: 0.1,
        horizon: 2,
        faint: 0.08,
        faintTremor: 0.06,
        breath: 0,
        tint: 0xd8d8d8,
        tremor: 0.3,
        full: 0.9,
        fullWidth: 0.24,
    },
    // The whole shape lit gold, bleeding in over the tiles and breathing, then wide and bright
    bold: {
        early: 0.5,
        earlyWidth: 0.3,
        horizon: 0,
        faint: 0.5,
        faintTremor: 0,
        breath: 0.2,
        tint: 0xc0c0c0,
        tremor: 0,
        full: 1,
        fullWidth: 0.6,
    },
};
// The low light comes up over CUE_FADE seconds as the pattern starts, and breathes CUE_RATE times
// a second
const CUE_FADE = 0.2;
const CUE_RATE = 1.5;
// Dev only: ?floorcue=bold or ?floorcue=subtle shows every pattern that way, to compare
const CUE_OVERRIDE = cueOverride();
// Dev only: window.floorWholeTiles = true draws every tile whole, to measure what drawing tiles at
// rest as their tops saves
function wholeTiles(): boolean {
    return (
        !!import.meta.env?.DEV &&
        typeof window !== "undefined" &&
        (window as { floorWholeTiles?: boolean }).floorWholeTiles === true
    );
}

function cueOverride(): FloorCue | undefined {
    if (!import.meta.env?.DEV || typeof window === "undefined") {
        return undefined;
    }
    const cue = new URLSearchParams(window.location.search).get("floorcue");
    return cue === "bold" || cue === "subtle" ? cue : undefined;
}
// What's under the floor (FloorDef.under), on a grid symmetric about the floor's middle: pillars
// every PILLAR_EVERY tiles both ways, with beams between them along those rows and columns, and
// the wall going down all round. Only what could show through a hole is drawn: what's within
// UNDER_REACH tiles of one.
const PILLAR_EVERY = 6;
const UNDER_REACH = 2;
// How much of each level down is lit, as it falls away into the dark: the beams and the wall's
// top, the pillars and the wall's next piece down, and the glow at the bottom
const UNDER_TINTS = [0x9a9a9a, 0x5c5c5c];
const PILLAR_TINT = 0x7a7a7a;
// The glow far below: slabs SKY_SCALE tiles a side, only ever under the floor, this far down, in
// this dim amber (the floor's light, deep down), this strongly
const SKY_SCALE = 2;
const SKY_DEPTH = 7;
const SKY_TINT = 0x5a3810;
const SKY_LIGHT = 0.3;

// A collapsing floor's blocks (FloorDef.collapse): tiles going within this many ticks of each
// other go together; the rubble and debris play this long after; a crack laid this far over the
// tiles' tops
const COLLAPSE_BUCKET = 25;
const COLLAPSE_AFTER = 120;
const COLLAPSE_LIFT = 0.02;
// What floats in the void (FloorDef.drift): how far it bobs, in tiles, and how slowly
// A big piece of floor (FloorDef.pieces) through its warning before it breaks: how far it rattles
// (tiles), at its start and by its end, and how far it sags; and the void's light pulsing through
// it, stronger and quicker as it comes (towards the floor's glow, at most this much: the real
// slices barely move of their own, so this and the floor's cracks and bursts are its warning)
const PIECE_RATTLE = [0.02, 0.09];
const PIECE_SAG = 0.12;
const PIECE_GLOW = [0.12, 0.45];
const PIECE_PULSE = [3, 11];

// A colour k of the way from one to another (0xRRGGBB)
function mixTint(from: number, to: number, k: number): number {
    let out = 0;
    for (const shift of [16, 8, 0]) {
        const a = (from >> shift) & 0xff;
        const b = (to >> shift) & 0xff;
        out |= Math.round(a + (b - a) * k) << shift;
    }
    return out;
}

// Dev only: the pieces' parts drawn over them, tinted, to see how they line up
const PIECE_TINTS = [0xff7070, 0x70ff70, 0x7090ff];
function piecesLift(): number | undefined {
    if (!import.meta.env?.DEV || typeof window === "undefined") {
        return undefined;
    }
    const lift = (window as unknown as { __piecesLift?: number }).__piecesLift;
    return typeof lift === "number" ? lift : undefined;
}

// What stands on the floor (FloorDef.riders) falls this much slower than a tile and further, as
// something taller tips over and drops away, turning over this much (RS angle units) as it goes
const RIDER_FALL = 1.4;
const RIDER_DEPTH = 1.5;
const RIDER_TURN = 520;
const RIDER_VIEW = 24;
// A floor's rubble (FloorDef.rubble) in flight: turning over this much (RS angle units) on its
// way, from this share of its size; its tiles' scorch darkening in over this long once it's down
// (ticks), and its plate over a big piece's tile (one the piece draws) this far up (tiles)
const RUBBLE_SPIN = 1400;
const RUBBLE_FROM_SIZE = 0.55;
const RUBBLE_SCORCH_IN = 12;
const RUBBLE_PLATE = 0.02;
const DRIFT_BOB = 0.18;
const DRIFT_RATE = 0.12;

// What's drawn far round the floor only for what the camera can see (tiles off the player:
// east or west, and north or south, the camera looking north)
const inView = (dx: number, dy: number) => Math.abs(dx) <= 15 && dy <= 12 && dy >= -8;

const STILL = { lift: 0, turn: 0 };
const NO_CUE: NonNullable<FloorSkinDef["cue"]> = {};

// A floor with no skins of its own: the slam's slab, rising with its own animation and tumbling
// away as the drop's
const DEFAULT_SKIN: FloorSkinDef = { rise: "anim", fall: "tumble" };
// A tile coming up in code (FloorSkinDef.rise "code"): up RISE_LIFT tiles over the first RISE_UP
// of its rise, held to RISE_HOLD, and settled back; its leading edge tipped up RISE_TIP (RS angle
// units) at the top
const RISE_LIFT = 0.45;
const RISE_UP = 0.15;
const RISE_HOLD = 0.7;
const RISE_TIP = 110;
// A tile falling in code turns over this far (RS angle units) as it goes
const FALL_TURN = 700;
// A decal's lifted this far (tiles) over the skin under it (FloorSkinDef.under)
const DECAL_LIFT = 0.012;
// A glyph's steady light at rest (FloorSkinDef.light): how strong, and how far in
const GLYPH_LIGHT = 0.55;
const GLYPH_WIDTH = 0.35;
// The way each of ArenaFloor's FLOOR_NORTH and on goes, along x and z
const DIRECTIONS: [number, number][] = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
];

// Two tints together
// A tint t of the way from none (white) to this one
function towardsTint(tint: number, t: number): number {
    const c = (shift: number) => Math.round(255 + (((tint >> shift) & 0xff) - 255) * t) << shift;
    return c(16) | c(8) | c(0);
}

// The floor's tiles (indices) under a piece of rubble (FloorDef.rubble)
function rubbleTiles(
    floor: ArenaFloor,
    box: { x0: number; y0: number; x1: number; y1: number },
): number[] {
    const tiles: number[] = [];
    for (let y = Math.floor(box.y0); y < Math.ceil(box.y1); y++) {
        for (let x = Math.floor(box.x0); x < Math.ceil(box.x1); x++) {
            const i = floor.index(x, y);
            if (i >= 0) {
                tiles.push(i);
            }
        }
    }
    return tiles;
}

function mulTint(a: number, b: number): number {
    if (b === NO_TINT) {
        return a;
    }
    const c = (shift: number) =>
        Math.round((((a >> shift) & 0xff) * ((b >> shift) & 0xff)) / 255) << shift;
    return c(16) | c(8) | c(0);
}

function smooth(t: number): number {
    const c = Math.min(1, Math.max(0, t));
    return c * c * (3 - 2 * c);
}

// The fraction of a number
function frac(v: number): number {
    return v - Math.floor(v);
}

type Effect = { model: ActorModel; anim: ActorAnim };

const RAMP_DIRECTIONS = [FLOOR_NORTH, FLOOR_EAST, FLOOR_SOUTH, FLOOR_WEST];

export class FloorView {
    private readonly options: ActorDrawOptions = {
        alpha: 1,
        tint: NO_TINT,
        scale: 1,
        flash: 0,
        edge: 0,
        edgeWidth: 0,
        edgeColor: NO_TINT,
        stretchX: 1,
        stretchZ: 1,
        pitch: 0,
        roll: 0,
        early: false,
    };
    // The tile, or slab, being drawn: its size, tint, model at rest and turn
    private tile!: {
        w: number;
        h: number;
        tint: number;
        model: ActorModel;
        anim: ActorAnim;
        turn: number;
        // A skin drawn under it (FloorSkinDef.under), and how far it's stretched; and the height
        // the skin over it was lowered or raised by (FloorSkinDef.height), which isn't the under's
        // (the Archive's Heart, a column sunk to its top, on a tile)
        under?: ActorModel;
        underW: number;
        underH: number;
        underRaise: number;
        // A glow all over it (FloorSkinDef.glow), how it's tipped at rest (a ramp, a cracked tile),
        // and whether it hides what's behind it (a pillar, a raised tile)
        glow: number;
        pitch: number;
        roll: number;
        early: boolean;
        // Its index in the floor's arrays
        index: number;
        // Its top alone, to draw whenever it isn't coming up, on a floor laid over the ground
        // (FloorDef.onGround)
        lid?: ActorModel;
    };
    // The floor being drawn
    private drawing!: ArenaFloor;
    // Whether it's laid over the ground (FloorDef.onGround): no light under its tiles
    private onGround = false;
    // Where the camera is this frame (world tiles, x and y), or undefined: a hole's edge on a
    // tile's side facing away from it is never seen, so its thickness isn't drawn (H8, a phone's
    // budget)
    viewFrom?: { x: number; y: number };
    // How the cues look on the skin being drawn (FloorSkinDef.cue)
    private tileCue: NonNullable<FloorSkinDef["cue"]> = {};
    private goneMask?: Uint8Array;
    private nearMask?: Uint8Array;
    // The void within FloorDef.below's round of the floor, and what floats in it (drift), worked
    // out once a floor
    private roundFor?: object;
    // The tiles of the floor's void's groups (FloorDef.voids), by the layout they're of
    private voidMask = new Uint8Array(0);
    private voidMaskFor?: object;
    private roundMask?: Uint8Array;
    private drifts: {
        locId: number;
        x: number;
        y: number;
        depth: number;
        scale: number;
        yaw: number;
        phase: number;
    }[] = [];

    // The tiles the floor's big pieces cover (FloorDef.pieces), not drawn as tiles; worked out
    // once a floor
    // The tiles riders stand on (FloorDef.riders), and when the big piece over each is seen to
    // fall (drawPieces), so a rider goes as its piece does, not as its tile does
    private ridden?: Map<number, number>;
    private piecesFor?: FloorDef;
    private pieceMask?: Uint8Array;

    constructor(private readonly assets: GameAssets) {}

    private effect(spotAnim: number | undefined): Effect | undefined {
        const model = spotAnim !== undefined ? this.assets.get("spot:" + spotAnim) : undefined;
        return model && { model, anim: model.anims[0] };
    }

    submitActors(actors: ActorRenderer, sim: Sim, alpha: number): void {
        const floor = sim.floor;
        if (!floor) {
            return;
        }
        const def = floor.def;
        const slab = this.assets.get("spot:" + def.slam.spotAnim);
        const tumble = this.assets.get("spot:" + def.drop.spotAnim);
        if (!slab || !tumble) {
            return;
        }
        const dust = this.effect(def.effects?.dust);
        const fallDust = this.effect(def.effects?.fallDust);
        const rock = this.effect(def.effects?.rock);
        const rising = slab.anims[0];
        const falling = tumble.anims[0];
        const tick = sim.tick;
        // In ticks, between this one and the next, so what moves on its own moves smoothly
        const now = tick + alpha;
        const seconds = now / TICKS_PER_SECOND;
        const fallTicks = def.drop.fall * TICKS_PER_SECOND;
        const rebuildWarn = floor.rebuildWarnTicks;
        const options = this.options;
        const glow = def.glow;
        // The low light's slow breath, the whole floor's together
        const breath = Math.sin(seconds * CUE_RATE * Math.PI * 2);
        const layout = floor.layout;
        // Each skin's model (FloorDef.skins), or the slam's own slab; and its top alone, for a
        // tile at rest among others
        const skinDefs = def.skins ?? [DEFAULT_SKIN];
        const models = def.skins
            ? def.skins.map((skin) => this.assets.get(getFloorSkinKey(skin)) ?? slab)
            : [slab];
        const lids = (def.skins ?? [DEFAULT_FLOOR_SKIN(def)]).map((skin) =>
            this.assets.get(getFloorLidKey(skin)),
        );
        const fragileHits = def.drop.fragile?.hits ?? FRAGILE_HITS;
        this.drawing = floor;
        const whole = wholeTiles();
        // Over the ground, not a pit: nothing under its tiles shows, and their sides are a
        // whisker, so a phone draws a moving floor of paving as tops (FloorDef.onGround)
        const onGround = def.onGround === true;
        this.onGround = onGround;
        const covered = this.covered(floor);
        // The tiles under rubble lying there (FloorDef.rubble), scorched dark, by how far
        const scorched = def.rubble && sim.rubble ? this.scorched(sim, floor, now) : undefined;
        for (let i = 0; i < floor.riseAt.length; i++) {
            // What isn't floor is the pit's; a slab's drawn from its south-west tile, as one; and a
            // tile under a big piece is the piece's to draw
            if (!layout.mask[i] || layout.anchor[i] !== i || covered?.[i]) {
                continue;
            }
            const col = i % floor.sizeX;
            const row = Math.floor(i / floor.sizeX);
            const w = layout.slabX[i];
            const h = layout.slabY[i];
            const x = floor.x0 + col + w / 2;
            const y = floor.y0 + row + h / 2;
            // A fragile tile that's risen shows it (FloorSkinDef.stages), if it has stages
            // and one that's cracked (a hold kept it, or a boss's blow: ArenaFloor.cracked) as one
            // that's risen nearly to giving way
            const hits = Math.max(
                layout.type[i] === TYPE_FRAGILE ? Math.min(floor.hits[i], fragileHits) : 0,
                floor.cracked[i] * CRACKED_HITS,
            );
            let skinIndex = layout.skin[i];
            const stages = skinDefs[skinIndex]?.stages;
            if (hits > 0 && stages && stages.length > 0) {
                skinIndex = stages[Math.min(hits, stages.length) - 1];
            }
            const skin = skinDefs[skinIndex] ?? DEFAULT_SKIN;
            const model = models[skinIndex] ?? slab;
            const rest = model.anims[0];
            const ramp = layout.ramp[i];
            const turn = ramp === RAMP_NONE ? layout.turn[i] * 512 : 0;
            // Raised, sunken, or partway up a ramp (FloorTileRuleDef.height, ramp)
            const lift = floor.liftAt(x, y);
            const base = sim.grid.getHeight(x, y) / 128;
            const ground = base - (skin.height ?? 0) - lift;
            const phase = this.phase(i);
            // Which share of the tiles this one's in, for effects only some of them have
            const share = col + 2 * row;
            const style = this.style(floor, i);
            // Its own rise, or one in code (FloorSkinDef.rise); the slam's tumble as it falls, or
            // one in code
            const animated =
                (skin.rise ?? (skin.spotAnim !== undefined ? "anim" : "code")) === "anim";
            const tumbles =
                w === 1 && h === 1 && (skin.fall ?? (def.skins ? "code" : "tumble")) === "tumble";
            const under = skin.under !== undefined ? models[skin.under] : undefined;
            const underSize = (skin.under !== undefined && skinDefs[skin.under]?.size) || 1;
            // Stretched over its slab, from the tiles across it's made
            const across = skin.size ?? 1;
            // Tipped up its slope, and stretched along it, on a ramp; askew as it cracks
            let pitch = 0;
            let roll = 0;
            let stretch = 1;
            if (ramp !== RAMP_NONE) {
                const rise = floor.edgeHeight(i, ramp) - floor.edgeHeight(i, (ramp + 2) & 3);
                const angle = Math.atan(rise);
                stretch = 1 / Math.cos(angle);
                const tip = (angle / (Math.PI * 2)) * 2048;
                const [mx, mz] = DIRECTIONS[RAMP_DIRECTIONS[ramp]];
                pitch = tip * mz;
                roll = -tip * mx;
            }
            let tint = skin.tint ?? NO_TINT;
            if (hits > 0 && !stages) {
                tint = mulTint(this.shade(0, CRACK_DARKEN * hits), tint);
                pitch += CRACK_TILT * hits * Math.cos(phase * Math.PI * 2);
                roll += CRACK_TILT * hits * Math.sin(phase * Math.PI * 2);
            }
            const scorch = scorched?.get(i);
            if (scorch !== undefined) {
                tint = mulTint(towardsTint(def.rubble!.scorch, scorch), tint);
            }
            const sink = hits > 0 && !stages ? CRACK_SINK * hits : 0;
            // Sunken, in the shade of what's round it
            if (lift < 0) {
                tint = mulTint(this.shade(0, Math.min(SUNKEN_MOST, -lift * SUNKEN_SHADE)), tint);
            }
            const along = ramp === FLOOR_NORTH || ramp === FLOOR_SOUTH;
            this.tile = {
                w: (w / across) * (ramp !== RAMP_NONE && !along ? stretch : 1),
                h: (h / across) * (along ? stretch : 1),
                tint,
                model,
                anim: rest,
                turn,
                under,
                underW: w / underSize,
                underH: h / underSize,
                underRaise: under ? (skin.height ?? 0) - (skinDefs[skin.under!]?.height ?? 0) : 0,
                // A slow pulse over its glow, each tile on its own beat
                glow:
                    (skin.glow ?? 0) +
                    (skin.pulse ?? 0) *
                        (0.5 + 0.5 * Math.sin((seconds * PULSE_RATE + phase) * Math.PI * 2)),
                pitch,
                roll,
                early: layout.type[i] === TYPE_PILLAR || lift > RAISED_HIDES,
                index: i,
                lid:
                    onGround &&
                    !whole &&
                    !under &&
                    skin.light === undefined &&
                    layout.trigger[i] < 0 &&
                    sink === 0 &&
                    ramp === RAMP_NONE &&
                    w === 1 &&
                    h === 1
                        ? lids[skinIndex]
                        : undefined,
            };
            this.tileCue = skin.cue ?? NO_CUE;
            const material = skin.material;
            // The light on this skin, if it has its own (FloorSkinDef.cue)
            const light = skin.cue?.color ?? glow;
            this.resetTile();
            const dropAt = floor.dropAt[i];
            const restoreAt = floor.restoreAt[i];
            // Rebuilding by itself: up out of the dark, lit from under, and into place
            if (floor.rebuilt[i] && tick >= restoreAt - rebuildWarn) {
                this.drawRebuild(
                    actors,
                    slab,
                    rising,
                    x,
                    ground,
                    y,
                    now,
                    restoreAt,
                    floor.restoredAt[i],
                    rebuildWarn,
                    phase,
                    light,
                );
                continue;
            }
            // Coming back up out of the dark
            if (restoreAt !== -1 && tick >= restoreAt) {
                const t = smooth((now - restoreAt) / Math.max(1, floor.restoredAt[i] - restoreAt));
                options.alpha = Math.min(1, t * 2);
                actors.draw(model, rest, 0, x, ground + (1 - t) * RESTORE_DEPTH, y, turn, options);
                continue;
            }
            // What's going for good (ArenaFloor.lost) goes in hundreds at once (the void's rings,
            // an unleash): its chips, dust and grit on only a share of them
            const many = floor.lost[i] ? MANY_SHARE : 1;
            // Gone: tumbling down into the dark with its chips
            if (dropAt !== -1 && tick >= dropAt) {
                const since = now - dropAt;
                if (since < fallTicks) {
                    const t = since / fallTicks;
                    const fade = t < FADE_FROM ? 1 : 1 - (t - FADE_FROM) / (1 - FADE_FROM);
                    options.alpha = fade;
                    const depth = t * t * FALL_DEPTH;
                    if (tumbles) {
                        const frame = falling.getFrame(tick - dropAt, false);
                        actors.draw(tumble, falling, frame, x, ground + depth, y, 0, options);
                    } else {
                        // Turning over as it drops, a way of its own
                        const over = t * FALL_TURN;
                        options.pitch = pitch + over * Math.cos(phase * Math.PI * 2);
                        options.roll = roll + over * Math.sin(phase * Math.PI * 2);
                        actors.draw(model, rest, 0, x, ground + depth, y, turn, options);
                    }
                    if (rock && share % many === 0) {
                        this.drawChips(actors, rock, x, y, ground, t, fade, phase, tick - dropAt);
                    }
                    // Its material's dust (FloorSkinDef.material), or the floor's
                    const fallFx = this.materialFx(material?.fall);
                    if (fallFx && share % (FALL_DUST_SHARE * many) === 0) {
                        this.reset();
                        this.drawOnce(
                            actors,
                            fallFx.effect,
                            x,
                            ground,
                            y,
                            tick - dropAt,
                            phase,
                            fallFx.scale * w,
                        );
                    } else if (!fallFx && fallDust && share % (FALL_DUST_SHARE * many) === 0) {
                        this.reset();
                        this.drawOnce(actors, fallDust, x, ground, y, tick - dropAt, phase, 1);
                    }
                }
                continue;
            }
            const edged = !onGround && this.besideHole(floor, col, row, w, h, tick, this.viewFrom);
            // About to fall: trembling and sagging, darker as it sinks, and grit crumbling off it
            const dropWarnAt = floor.dropWarnAt[i];
            if (dropWarnAt !== -1 && tick >= dropWarnAt) {
                const t = Math.min(1, (now - dropWarnAt) / Math.max(1, dropAt - dropWarnAt));
                const tremor = this.tremor(seconds, phase, SAG_TREMOR * (0.4 + 0.6 * t), 0);
                const sag = t * t * SAG_DEPTH;
                options.tint = mulTint(this.darken(style, t), this.tile.tint);
                this.edgeLight(light, style, t);
                this.drawTile(actors, x, ground + sag + tremor.lift, y, tremor.turn, edged, lift);
                this.drawGlow(actors, slab, rising, x, ground + sag, y, t, light);
                if (rock && t > GRIT_FROM && share % (GRIT_SHARE * many) === 0) {
                    this.drawGrit(actors, rock, x, y, ground + sag, seconds, phase);
                }
                continue;
            }
            // To fall later in its pattern (a later row): marked, and still
            const cueAt = floor.cueAt[i];
            if (dropWarnAt !== -1) {
                const lift2 = this.cue(
                    light,
                    style,
                    now,
                    cueAt,
                    dropWarnAt,
                    breath,
                    seconds,
                    phase,
                );
                this.drawTile(actors, x, ground + lift2.lift, y, lift2.turn, edged, lift);
                continue;
            }
            // Coming up: the slab's own animation, tipped the way it's travelling, or lifted and
            // tipped in code; and dust
            const roseAt = floor.roseAt[i];
            if (roseAt !== -1 && tick - roseAt < RISE_TICKS) {
                // Its light full while it's up and hurting, fading as it settles
                const up = (tick - roseAt) / RISE_TICKS;
                const lit = Math.min(1, 4 * (1 - up));
                this.edgeLight(light, style, lit);
                const dir = floor.riseDir[i];
                if (animated) {
                    const frame = rest.getFrame(tick - roseAt, false);
                    actors.draw(model, rest, frame, x, ground, y, TIP_YAW[dir], options);
                } else {
                    const up2 = this.codeRise((now - roseAt) / RISE_TICKS, dir, turn);
                    options.pitch = (options.pitch ?? 0) + pitch;
                    options.roll = (options.roll ?? 0) + roll;
                    actors.draw(model, rest, 0, x, ground - up2, y, turn, options);
                }
                this.resetTile();
                if (edged) {
                    this.drawThickness(actors, x, ground, y, turn);
                }
                this.drawPlinth(actors, floor, i, x, ground, y, turn, lift);
                this.drawGlow(actors, slab, rising, x, ground, y, lit, light);
            }
            if (roseAt !== -1) {
                // Its material's dust (FloorSkinDef.material), or the floor's on a share of them;
                // and a fragile tile's crack as it comes up nearer giving way
                const riseFx = this.materialFx(material?.rise);
                if (riseFx && share % DUST_SHARE === 0) {
                    this.reset();
                    this.drawOnce(
                        actors,
                        riseFx.effect,
                        x,
                        ground,
                        y,
                        tick - roseAt,
                        phase,
                        riseFx.scale * w,
                    );
                } else if (!riseFx && dust && share % DUST_SHARE === 0) {
                    this.reset();
                    this.drawOnce(actors, dust, x, ground, y, tick - roseAt, phase, DUST_SCALE * w);
                }
                const crackFx =
                    layout.type[i] === TYPE_FRAGILE ? this.materialFx(material?.crack) : undefined;
                if (crackFx) {
                    this.reset();
                    this.drawOnce(
                        actors,
                        crackFx.effect,
                        x,
                        ground,
                        y,
                        tick - roseAt,
                        phase,
                        crackFx.scale * w,
                    );
                }
            }
            if (roseAt !== -1 && tick - roseAt < RISE_TICKS) {
                continue;
            }
            // About to come up: trembling, harder as it comes
            const warnAt = floor.warnAt[i];
            this.resetTile();
            if (warnAt !== -1 && tick >= warnAt) {
                const t = Math.min(1, (now - warnAt) / Math.max(1, floor.riseAt[i] - warnAt));
                const strength = TREMOR_START + (1 - TREMOR_START) * t * t;
                const tremor = this.tremor(seconds, phase, strength, t * TREMOR_LIFT);
                options.tint = mulTint(style.tint, this.tile.tint);
                this.edgeLight(light, style, t);
                this.drawTile(actors, x, ground + tremor.lift, y, tremor.turn, edged, lift);
                this.drawGlow(actors, slab, rising, x, ground, y, t, light);
                continue;
            }
            // To rise later in its pattern: marked
            if (warnAt !== -1) {
                const lift2 = this.cue(light, style, now, cueAt, warnAt, breath, seconds, phase);
                this.drawTile(actors, x, ground + lift2.lift, y, lift2.turn, edged, lift);
                continue;
            }
            // At rest, a glyph's steady light in its seams (FloorSkinDef.light)
            if (skin.light !== undefined) {
                options.edge = GLYPH_LIGHT;
                options.edgeWidth = GLYPH_WIDTH;
                options.edgeColor = skin.light;
            }
            // A pressure plate: lit while it's ready, and down while it's stood on
            const trigger = layout.trigger[i];
            let pressed = 0;
            if (trigger >= 0) {
                const ready = floor.armed[trigger] === 1 && tick >= floor.readyAt[trigger];
                options.edge = ready ? PLATE_READY : PLATE_RESTING;
                options.edgeWidth = GLYPH_WIDTH;
                options.edgeColor = skin.light ?? PLATE_LIGHT;
                pressed = floor.pressed[trigger] ? PLATE_SINK : 0;
            }
            // Among others at rest, none of its sides show: its top alone; nor under rubble lying
            // there (FloorDef.rubble), whatever's beside it but a hole
            const lid = lids[skinIndex];
            if (
                lid &&
                !whole &&
                !edged &&
                trigger < 0 &&
                skin.light === undefined &&
                !under &&
                sink === 0 &&
                ramp === RAMP_NONE &&
                w === 1 &&
                h === 1 &&
                (scorch === 1 || this.amongStill(floor, col, row, tick, lift))
            ) {
                actors.draw(lid, lid.anims[0], 0, x, ground, y, turn, options);
            } else {
                this.drawTile(actors, x, ground + pressed + sink, y, 0, edged, lift);
            }
            // Now and then, on some of them, its idle effect (lava's embers)
            const idle = skin.idle;
            const idleFx =
                idle && share % (idle.share ?? IDLE_SHARE) === 0 && this.effect(idle.spotAnim);
            if (idle && idleFx) {
                const every = Math.max(1, Math.round(idle.every * TICKS_PER_SECOND));
                this.reset();
                const since = Math.floor(now + phase * every) % every;
                this.drawOnce(actors, idleFx, x, ground, y, since, phase, idle.scale ?? 1);
            }
        }
        this.drawUnder(actors, sim, floor, slab, rising, tick);
        if (def.riders) {
            this.ridden ??= new Map();
            for (const rider of def.riders) {
                const on = rider.on ?? rider;
                this.ridden.set(floor.index(Math.floor(on.x), Math.floor(on.y)), -1);
            }
        }
        if (def.pieces) {
            this.drawPieces(actors, sim, floor, def.pieces, now);
        }
        if (def.collapse) {
            this.drawCollapse(actors, sim, floor, def.collapse, now);
        }
        if (def.drift) {
            this.drawDrift(actors, sim, floor, def.drift, seconds);
        }
        if (def.riders) {
            this.drawRiders(actors, sim, floor, def.riders, now, fallTicks);
        }
        if (def.rubble && sim.rubble) {
            this.drawRubble(actors, sim, floor, def.rubble, now, fallTicks, covered, scorched);
        }
    }

    // The tiles under each piece of rubble lying there (FloorDef.rubble, Sim.rubble), and how far
    // they're scorched (darkening in as it lands)
    private scorched(sim: Sim, floor: ArenaFloor, now: number): Map<number, number> {
        const out = new Map<number, number>();
        const rubble = sim.rubble!;
        floor.def.rubble!.pieces.forEach((piece, k) => {
            if (!rubble.there[k]) {
                return;
            }
            const t = Math.min(1, Math.max(0, (now - rubble.landTicks[k]) / RUBBLE_SCORCH_IN));
            for (const i of rubbleTiles(floor, piece)) {
                out.set(i, Math.max(out.get(i) ?? 0, t));
            }
        });
        return out;
    }

    // A floor's rubble (FloorDef.rubble): each piece thrown out on its arc, turning over and
    // growing to its size; then lying over its footprint, its model fitted to it (rubblePlacement)
    // and the tiles under it scorched (a big piece's own drawn over with a plate); going with the
    // first of its tiles to go as a rider does (rattling, tipping over and falling away), and up
    // again with the last of them back
    private drawRubble(
        actors: ActorRenderer,
        sim: Sim,
        floor: ArenaFloor,
        def: FloorRubbleDef,
        now: number,
        fallTicks: number,
        covered: Uint8Array | undefined,
        scorched: Map<number, number> | undefined,
    ): void {
        const rubble = sim.rubble!;
        const options = this.options;
        const tick = Math.floor(now);
        const seconds = now / TICKS_PER_SECOND;
        const player = sim.player;
        const { dropWarnAt, dropAt, restoreAt, restoredAt } = floor;
        const lids = (floor.def.skins ?? [DEFAULT_FLOOR_SKIN(floor.def)]).map((skin) =>
            this.assets.get(getFloorLidKey(skin)),
        );
        def.pieces.forEach((piece, k) => {
            const cx = (piece.x0 + piece.x1) / 2;
            const cy = (piece.y0 + piece.y1) / 2;
            if (
                tick < rubble.thrownTicks[k] ||
                Math.abs(cx - player.x) > RIDER_VIEW ||
                Math.abs(cy - player.y) > RIDER_VIEW
            ) {
                return;
            }
            const model = this.assets.get(getFloorRiderKey(piece.loc));
            if (!model) {
                return;
            }
            const at = rubblePlacement(piece);
            // On the floor's top (its tiles' heights: FloorDef.levels), the mean of those under it
            const tiles = rubbleTiles(floor, piece);
            let lift = 0;
            for (const i of tiles) {
                const tile = floor.tileOf(i);
                lift += floor.liftAt(tile.x + 0.5, tile.y + 0.5) / tiles.length;
            }
            const ground = sim.grid.getHeight(cx, cy) / 128 - lift;
            // Taller (FloorRubbleDef.tall): scaled up all over, and stretched back to its footprint
            const tall = def.tall ?? 1;
            const fit = () => {
                options.scale = tall;
                options.stretchX = at.stretchX / tall;
                options.stretchZ = at.stretchZ / tall;
            };
            this.reset();
            fit();
            const landTick = rubble.landTicks[k];
            if (now < landTick) {
                // In flight: out from the blast on its arc, turning over, growing to its size
                const t =
                    (now - rubble.thrownTicks[k]) / Math.max(1, landTick - rubble.thrownTicks[k]);
                const from = def.from;
                const fromGround =
                    sim.grid.getHeight(from.x, from.y) / 128 -
                    floor.liftAt(from.x, from.y) -
                    from.height;
                const height = fromGround + (ground - fromGround) * t - 4 * def.peak * t * (1 - t);
                const spin = (1 - t) * RUBBLE_SPIN;
                const phase = this.phase(k);
                options.pitch = spin * Math.cos(phase * Math.PI * 2);
                options.roll = spin * Math.sin(phase * Math.PI * 2);
                options.scale = tall * (RUBBLE_FROM_SIZE + (1 - RUBBLE_FROM_SIZE) * t);
                actors.draw(
                    model,
                    model.anims[0],
                    0,
                    from.x + (at.x - from.x) * t,
                    height,
                    from.y + (at.y - from.y) * t,
                    at.yaw + spin,
                    options,
                );
                this.reset();
                return;
            }
            // Down: the first of its tiles to go, and whether they're all coming back
            let first = -1;
            let rising = -1;
            let back = true;
            for (const i of tiles) {
                if (dropWarnAt[i] !== -1 && (first < 0 || dropAt[i] < dropAt[first])) {
                    first = i;
                }
                if (floor.isGone(i, tick)) {
                    if (restoreAt[i] === -1 || tick < restoreAt[i]) {
                        back = false;
                    } else if (rising < 0 || restoredAt[i] > restoredAt[rising]) {
                        rising = i;
                    }
                }
            }
            let down = 0;
            let turn = 0;
            if (first >= 0 && tick >= dropAt[first]) {
                if (back && rising >= 0) {
                    // Up out of the dark with the last of its tiles
                    const t = smooth(
                        (now - restoreAt[rising]) /
                            Math.max(1, restoredAt[rising] - restoreAt[rising]),
                    );
                    options.alpha = Math.min(1, t * 2);
                    down = (1 - t) * RESTORE_DEPTH;
                } else {
                    // Tipping over and falling away with the first of its tiles
                    const t = (now - dropAt[first]) / (fallTicks * RIDER_FALL);
                    if (t >= 1) {
                        this.reset();
                        return;
                    }
                    const phase = this.phase(first);
                    options.alpha = t < FADE_FROM ? 1 : 1 - (t - FADE_FROM) / (1 - FADE_FROM);
                    down = t * t * FALL_DEPTH * RIDER_DEPTH;
                    const over = smooth(Math.min(1, t * 1.6)) * RIDER_TURN;
                    options.pitch = over * Math.cos(phase * Math.PI * 2);
                    options.roll = over * Math.sin(phase * Math.PI * 2);
                }
            } else if (!rubble.there[k]) {
                // Back, but waiting for whoever's in its way
                this.reset();
                return;
            } else if (first >= 0 && tick >= dropWarnAt[first]) {
                // Rattling and sagging with it
                const t = Math.min(
                    1,
                    (now - dropWarnAt[first]) / Math.max(1, dropAt[first] - dropWarnAt[first]),
                );
                const tremor = this.tremor(
                    seconds,
                    this.phase(first),
                    SAG_TREMOR * (0.4 + 0.6 * t),
                    0,
                );
                down = t * t * SAG_DEPTH + tremor.lift;
                turn = tremor.turn;
            }
            actors.draw(
                model,
                model.anims[0],
                0,
                at.x,
                ground + down,
                at.y,
                at.yaw + turn,
                options,
            );
            this.reset();
            // A big piece's tiles under it (ones it draws, not tiles of their own) scorched with a
            // plate of the floor's tile, dark: one stretched over them all where they're a block at
            // one height (a slice's corner), else one each
            const plated = tiles.filter((i) => covered?.[i] && scorched?.get(i) !== undefined);
            const lid = plated.length > 0 ? lids[floor.layout.skin[plated[0]]] : undefined;
            if (lid) {
                const at = plated.map((i) => floor.tileOf(i));
                const heights = at.map((t) => floor.liftAt(t.x + 0.5, t.y + 0.5));
                const x0 = Math.min(...at.map((t) => t.x));
                const y0 = Math.min(...at.map((t) => t.y));
                const w = Math.max(...at.map((t) => t.x)) - x0 + 1;
                const h = Math.max(...at.map((t) => t.y)) - y0 + 1;
                const block = w * h === at.length && heights.every((v) => v === heights[0]);
                const plates = block
                    ? [{ x: x0, y: y0, w, h }]
                    : at.map((t) => ({ ...t, w: 1, h: 1 }));
                options.tint = towardsTint(def.scorch, scorched!.get(plated[0])!);
                for (const plate of plates) {
                    const x = plate.x + plate.w / 2;
                    const y = plate.y + plate.h / 2;
                    options.stretchX = plate.w;
                    options.stretchZ = plate.h;
                    actors.draw(
                        lid,
                        lid.anims[0],
                        0,
                        x,
                        sim.grid.getHeight(x, y) / 128 - floor.liftAt(x, y) - RUBBLE_PLATE,
                        y,
                        0,
                        options,
                    );
                }
            }
            this.reset();
        });
    }

    // When the big piece over a rider's tile is seen to fall (drawPieces), or never
    private pieceStart(i: number): number {
        const start = this.ridden?.get(i) ?? -1;
        return start === -1 ? Infinity : start;
    }

    // What stands on the floor (FloorDef.riders), going with the tile it's on: rattling and sagging
    // through its warning, tipping over and falling away as it goes, fading into the dark, and back
    // up out of it with the tile
    private drawRiders(
        actors: ActorRenderer,
        sim: Sim,
        floor: ArenaFloor,
        riders: FloorRiderDef[],
        now: number,
        fallTicks: number,
    ): void {
        const options = this.options;
        const tick = Math.floor(now);
        const seconds = now / TICKS_PER_SECOND;
        const player = sim.player;
        for (const rider of riders) {
            // A few of them: drawn as far as the camera sees past the floor's own reach
            const dx = rider.x - player.x;
            const dy = rider.y - player.y;
            if (Math.abs(dx) > RIDER_VIEW || dy > RIDER_VIEW || dy < -RIDER_VIEW) {
                continue;
            }
            const on = rider.on ?? rider;
            const i = floor.index(Math.floor(on.x), Math.floor(on.y));
            if (i < 0) {
                continue;
            }
            const phase = this.phase(i);
            const ground = sim.grid.getHeight(rider.x, rider.y) / 128;
            let down = 0;
            let turn = 0;
            this.reset();
            const dropAt = floor.dropAt[i];
            const restoreAt = floor.restoreAt[i];
            const dropWarnAt = floor.dropWarnAt[i];
            if (restoreAt !== -1 && tick >= restoreAt) {
                // Back up out of the dark with its tile
                const t = smooth((now - restoreAt) / Math.max(1, floor.restoredAt[i] - restoreAt));
                options.alpha = Math.min(1, t * 2);
                down = (1 - t) * RESTORE_DEPTH;
            } else if (dropAt !== -1 && tick >= Math.min(dropAt, this.pieceStart(i))) {
                // Tipping over and falling away, slower than its tile (it's taller), then gone:
                // as its tile goes, or as the big piece it's on is seen to
                const from = Math.min(dropAt, this.pieceStart(i));
                const t = (now - from) / (fallTicks * RIDER_FALL);
                if (t >= 1) {
                    continue;
                }
                options.alpha = t < FADE_FROM ? 1 : 1 - (t - FADE_FROM) / (1 - FADE_FROM);
                down = t * t * FALL_DEPTH * RIDER_DEPTH;
                const over = smooth(Math.min(1, t * 1.6)) * RIDER_TURN;
                options.pitch = over * Math.cos(phase * Math.PI * 2);
                options.roll = over * Math.sin(phase * Math.PI * 2);
            } else if (dropWarnAt !== -1 && tick >= dropWarnAt) {
                // Rattling and sagging with its tile
                const t = Math.min(1, (now - dropWarnAt) / Math.max(1, dropAt - dropWarnAt));
                const tremor = this.tremor(seconds, phase, SAG_TREMOR * (0.4 + 0.6 * t), 0);
                down = t * t * SAG_DEPTH + tremor.lift;
                turn = tremor.turn;
            }
            for (const part of rider.locs) {
                const model = this.assets.get(getFloorRiderKey(part.loc, part.animated));
                if (!model) {
                    continue;
                }
                const anim = model.anims[0];
                const frame = part.animated && anim ? anim.getFrame(tick, true) : 0;
                actors.draw(
                    model,
                    anim,
                    frame,
                    rider.x,
                    ground + down,
                    rider.y,
                    ((rider.turn ?? 0) & 3) * 512 + turn,
                    options,
                );
            }
        }
        this.reset();
    }

    // A collapsing floor's blocks going (FloorCollapseDef): each block's tiles going together, by
    // when, the nearest the player first; its crack through the warning, its burst growing to
    // full as it goes, then the rubble kicking up and the debris falling with it
    private drawCollapse(
        actors: ActorRenderer,
        sim: Sim,
        floor: ArenaFloor,
        def: FloorCollapseDef,
        now: number,
    ): void {
        const { sizeX, layout } = floor;
        const size = def.size;
        const ox = def.origin.x - floor.x0;
        const oy = def.origin.y - floor.y0;
        const groups = new Map<
            number,
            {
                n: number;
                x: number;
                y: number;
                lift: number;
                warn: number;
                drop: number;
                block: number;
            }
        >();
        // How many go in each bucket of time, for the big bursts
        const going = new Map<number, number>();
        const tick = Math.floor(now);
        for (let i = 0; i < layout.mask.length; i++) {
            const warn = floor.dropWarnAt[i];
            if (warn === -1 || !layout.mask[i] || layout.type[i] === TYPE_PILLAR || tick < warn) {
                continue;
            }
            const drop = floor.dropAt[i];
            if (tick > drop + COLLAPSE_AFTER) {
                continue;
            }
            const col = i % sizeX;
            const row = Math.floor(i / sizeX);
            const bx = Math.floor((col - ox) / size);
            const by = Math.floor((row - oy) / size);
            const bucket = Math.floor(drop / COLLAPSE_BUCKET);
            const block = (bx + 64) * 256 + (by + 64);
            const key = block * 65536 + (bucket & 0xffff);
            let group = groups.get(key);
            if (!group) {
                group = { n: 0, x: 0, y: 0, lift: 0, warn, drop, block };
                groups.set(key, group);
            }
            group.n++;
            group.x += floor.x0 + col + 0.5;
            group.y += floor.y0 + row + 0.5;
            group.lift += layout.height[i];
            group.warn = Math.min(group.warn, warn);
            group.drop = Math.min(group.drop, drop);
            going.set(bucket, (going.get(bucket) ?? 0) + 1);
        }
        if (groups.size === 0) {
            return;
        }
        const player = sim.player;
        const near = def.near * def.near;
        const list = [...groups.values()]
            .filter((g) => g.n >= def.least)
            .map((g) => {
                g.x /= g.n;
                g.y /= g.n;
                g.lift /= g.n;
                return g;
            })
            .filter((g) => (g.x - player.x) ** 2 + (g.y - player.y) ** 2 <= near)
            .sort(
                (a, b) =>
                    (a.x - player.x) ** 2 +
                    (a.y - player.y) ** 2 -
                    ((b.x - player.x) ** 2 + (b.y - player.y) ** 2),
            )
            .slice(0, def.most);
        const options = this.options;
        // The rubble and the debris, heavier, for the nearest block going alone
        let rubbled = false;
        for (const group of list) {
            const scale = Math.max(0.5, Math.min(1, Math.sqrt(group.n / (size * size))));
            const ground = sim.grid.getHeight(group.x, group.y) / 128 - group.lift;
            const pick = Math.imul(group.block + 1, 0x9e3779b1) >>> 0;
            if (now < group.drop) {
                // Its crack, opening through the warning (where the void's coming up through the
                // floor instead, FloorDef.voids, it's that: the two together were over a phone's
                // budget as an Unleash's quadrant went, H6)
                const cracks = this.voidsOver(floor, group.x, group.y) ? [] : (def.cracks ?? []);
                const crack =
                    cracks.length > 0
                        ? this.assets.get(getFloorCrackKey(cracks[pick % cracks.length]))
                        : undefined;
                if (crack) {
                    this.reset();
                    options.scale = scale * 1.6;
                    const anim = crack.anims[0];
                    actors.draw(
                        crack,
                        anim,
                        anim ? anim.getFrame(tick - group.warn, false) : 0,
                        group.x,
                        ground - COLLAPSE_LIFT,
                        group.y,
                        (pick >>> 8) & 2047,
                        options,
                    );
                }
                // Its burst, full as it goes
                const many =
                    (going.get(Math.floor(group.drop / COLLAPSE_BUCKET)) ?? 0) >=
                    (def.big ?? Infinity);
                const bursts = many && def.bigBursts?.length ? def.bigBursts : def.bursts;
                const burst = this.assets.get("spot:" + bursts[(pick >>> 4) % bursts.length]);
                const anim = burst?.anims[0];
                if (burst && anim) {
                    const from = Math.max(group.warn, group.drop - anim.totalTicks);
                    if (now >= from) {
                        this.reset();
                        options.scale = scale;
                        actors.draw(
                            burst,
                            anim,
                            anim.getFrame(tick - from, false),
                            group.x,
                            ground - COLLAPSE_LIFT,
                            group.y,
                            (pick >>> 12) & 2047,
                            options,
                        );
                    }
                }
                continue;
            }
            if (rubbled) {
                continue;
            }
            rubbled = true;
            // Gone: the rubble kicking up where it was, and debris falling with it
            const since = tick - group.drop;
            for (const spotAnim of [
                def.rubble,
                ...(def.debris ?? []).slice(
                    pick % Math.max(1, def.debris?.length ?? 1),
                    (pick % Math.max(1, def.debris?.length ?? 1)) + 1,
                ),
            ]) {
                const model =
                    spotAnim !== undefined ? this.assets.get("spot:" + spotAnim) : undefined;
                const anim = model?.anims[0];
                if (!model || !anim || since >= anim.totalTicks) {
                    continue;
                }
                this.reset();
                options.scale = scale;
                actors.draw(
                    model,
                    anim,
                    anim.getFrame(since, false),
                    group.x,
                    ground,
                    group.y,
                    (pick >>> 3) & 2047,
                    options,
                );
            }
        }
        this.reset();
    }

    // Whether a point (world tiles) is on the floor's void's groups (FloorDef.voids), by a mask
    // made once a layout
    private voidsOver(floor: ArenaFloor, x: number, y: number): boolean {
        const voids = floor.def.voids;
        if (!voids) {
            return false;
        }
        if (this.voidMaskFor !== floor.layout) {
            const mask = new Uint8Array(floor.layout.mask.length);
            for (const group of voids.groups) {
                for (const i of floor.layout.groups.get(group) ?? []) {
                    mask[i] = 1;
                }
            }
            this.voidMask = mask;
            this.voidMaskFor = floor.layout;
        }
        const i = floor.index(Math.floor(x), Math.floor(y));
        return i >= 0 && this.voidMask[i] === 1;
    }

    // The tiles under the floor's big pieces (FloorDef.pieces), once a floor
    private covered(floor: ArenaFloor): Uint8Array | undefined {
        const def = floor.def;
        if (!def.pieces) {
            return undefined;
        }
        if (this.piecesFor !== def || !this.pieceMask) {
            const mask = new Uint8Array(floor.layout.mask.length);
            for (const piece of def.pieces) {
                for (const i of floor.layout.groups.get(piece.group) ?? []) {
                    mask[i] = 1;
                }
            }
            this.piecesFor = def;
            this.pieceMask = mask;
        }
        return this.pieceMask;
    }

    // The floor's big pieces (FloorPieceDef): whole while none of their tiles is going; then each
    // part over its own tiles, whole, trembling or on its warning, and breaking away on its fall
    // as its tiles go
    private drawPieces(
        actors: ActorRenderer,
        sim: Sim,
        floor: ArenaFloor,
        pieces: FloorPieceDef[],
        now: number,
    ): void {
        const { layout, dropWarnAt, dropAt, restoreAt, restoredAt } = floor;
        const tick = Math.floor(now);
        const options = this.options;
        const glow = floor.def.glow ?? NO_TINT;
        // Whether a tile's warned or gone, and not back
        const going = (i: number) => dropWarnAt[i] !== -1 && dropWarnAt[i] <= tick;
        for (const piece of pieces) {
            const tiles = layout.groups.get(piece.group) ?? [];
            const ground =
                sim.grid.getHeight(floor.x0 + 0.5, floor.y0 + 0.5) / 128 - (piece.height ?? 0);
            if (!tiles.some(going)) {
                this.reset();
                for (const at of piece.whole) {
                    this.drawPieceLoc(actors, at, undefined, 0, ground);
                }
                // Dev only: each part lifted this many tiles over the whole, tinted, to see how
                // they line up (window.__piecesLift)
                const lift = piecesLift();
                if (lift !== undefined) {
                    piece.parts.forEach((part, n) => {
                        options.tint = PIECE_TINTS[n % PIECE_TINTS.length];
                        const at = part.warn ?? part.fall;
                        this.drawPieceLoc(actors, at, at.seq, 0, ground - lift);
                    });
                    this.reset();
                }
                continue;
            }
            for (const part of piece.parts) {
                let warn = Infinity;
                let drop = Infinity;
                let last = -1;
                let back = -1;
                for (const i of layout.groups.get(part.group) ?? []) {
                    if (going(i)) {
                        warn = Math.min(warn, dropWarnAt[i]);
                        drop = Math.min(drop, dropAt[i]);
                        last = Math.max(last, dropAt[i]);
                    }
                    if (restoreAt[i] !== -1) {
                        back = Math.max(back, restoredAt[i]);
                    }
                }
                const fall = part.fall;
                this.reset();
                if (warn === Infinity) {
                    this.drawPieceLoc(actors, fall, fall.seq, 0, ground);
                    continue;
                }
                // Coming back (his death's rebuild): its fall played backwards, up out of the void
                // and together again as its last tile's back
                // (from just under the floor: as long as it's seen falling)
                const after = (floor.def.piecesFall ?? Infinity) * TICKS_PER_SECOND;
                if (back !== -1) {
                    if (back - now <= fall.at * TICKS_PER_SECOND + after) {
                        this.drawPieceLoc(actors, fall, fall.seq, back - now, ground, true);
                    }
                    continue;
                }
                const start = drop - fall.at * TICKS_PER_SECOND;
                // What stands on it goes as it's seen to (drawRiders)
                if (this.ridden) {
                    for (const i of layout.groups.get(part.group) ?? []) {
                        if (this.ridden.has(i)) {
                            this.ridden.set(i, start);
                        }
                    }
                }
                if (now >= start) {
                    // Seen falling a while after its last tile's gone, then left to the void
                    if (now <= last + after) {
                        this.drawPieceLoc(actors, fall, fall.seq, now - start, ground, true);
                    }
                    continue;
                }
                // Its warning: its own (a straight's cracking), timed to end as it falls, or
                // trembling and darkening
                const t = Math.max(0, Math.min(1, (now - warn) / Math.max(1, start - warn)));
                if (part.warn?.seq !== undefined) {
                    const model = this.assets.get(
                        getFloorPieceLocKey(part.warn.loc, part.warn.seq),
                    );
                    const anim = model?.getAnim(part.warn.seq);
                    const from = Math.max(warn, start - (anim?.totalTicks ?? 0));
                    this.drawPieceLoc(actors, part.warn, part.warn.seq, now - from, ground);
                    continue;
                }
                const seconds = now / TICKS_PER_SECOND;
                const rattle =
                    Math.abs(Math.sin(now * 0.55 + part.fall.x)) *
                    (PIECE_RATTLE[0] + (PIECE_RATTLE[1] - PIECE_RATTLE[0]) * t);
                const pulse =
                    0.5 +
                    0.5 *
                        Math.sin(
                            seconds * (PIECE_PULSE[0] + (PIECE_PULSE[1] - PIECE_PULSE[0]) * t) +
                                part.fall.y,
                        );
                options.tint = mixTint(NO_TINT, glow, 0.3 + 0.5 * t);
                options.flash = -(PIECE_GLOW[0] + (PIECE_GLOW[1] - PIECE_GLOW[0]) * t) * pulse;
                this.drawPieceLoc(actors, fall, fall.seq, 0, ground - rattle + t * t * PIECE_SAG);
            }
        }
        this.reset();
    }

    // A big piece's loc, at its footprint's middle, on its seq this many ticks in (held at its
    // last frame, or not drawn once it's played if once)
    private drawPieceLoc(
        actors: ActorRenderer,
        at: FloorPieceLocDef,
        seq: number | undefined,
        ticks: number,
        ground: number,
        once = false,
    ): void {
        const model = this.assets.get(getFloorPieceLocKey(at.loc, seq));
        if (!model) {
            return;
        }
        const anim = seq !== undefined ? model.getAnim(seq) : model.anims[0];
        if (once && ticks >= anim.totalTicks) {
            return;
        }
        const turn = (at.turn ?? 0) & 3;
        const w = at.size[turn & 1];
        const h = at.size[(turn + 1) & 1];
        actors.draw(
            model,
            anim,
            anim.getFrame(ticks, false),
            at.x + w / 2,
            ground,
            at.y + h / 2,
            turn * 512,
            this.options,
        );
    }

    // What floats in the void round the floor (FloorDef.drift), each piece bobbing on its own beat
    private drawDrift(
        actors: ActorRenderer,
        sim: Sim,
        floor: ArenaFloor,
        drift: NonNullable<FloorDef["drift"]>,
        seconds: number,
    ): void {
        this.layVoid(floor);
        const options = this.options;
        this.reset();
        if (drift.tint !== undefined) {
            options.tint = drift.tint;
        }
        const ground = sim.grid.getHeight(floor.x0 + 0.5, floor.y0 + 0.5) / 128;
        const player = sim.player;
        for (const piece of this.drifts) {
            if (!inView(piece.x - player.x, piece.y - player.y)) {
                continue;
            }
            const model = this.assets.get(getFloorPieceKey(piece.locId));
            if (!model) {
                continue;
            }
            options.scale = piece.scale;
            const bob = DRIFT_BOB * Math.sin((seconds * DRIFT_RATE + piece.phase) * Math.PI * 2);
            actors.draw(
                model,
                model.anims[0],
                0,
                piece.x,
                ground + piece.depth + bob,
                piece.y,
                piece.yaw + (Math.floor(seconds * 6 + piece.phase * 2048) % 2048),
                options,
            );
        }
        this.reset();
    }

    // The void round a floor (FloorDef.below's round) and what floats in it (drift), once a floor
    private layVoid(floor: ArenaFloor): void {
        const def = floor.def;
        // (by the run's layout: a carved floor's differs from run to run, FloorDef.carve)
        if (this.roundFor === floor.layout) {
            return;
        }
        this.roundFor = floor.layout;
        const { sizeX, sizeY, layout } = floor;
        const reach = Math.max(def.below?.round ?? 0, def.drift?.reach ?? 0);
        // How far each tile of the box is from the floor (Chebyshev), up to reach
        const away = new Uint8Array(sizeX * sizeY).fill(255);
        for (let i = 0; i < away.length; i++) {
            if (!layout.mask[i]) {
                continue;
            }
            const col = i % sizeX;
            const row = Math.floor(i / sizeX);
            for (let y = Math.max(0, row - reach); y <= Math.min(sizeY - 1, row + reach); y++) {
                for (let x = Math.max(0, col - reach); x <= Math.min(sizeX - 1, col + reach); x++) {
                    const d = Math.max(Math.abs(x - col), Math.abs(y - row));
                    away[x + y * sizeX] = Math.min(away[x + y * sizeX], d);
                }
            }
        }
        const round = def.below?.round ?? 0;
        this.roundMask = new Uint8Array(sizeX * sizeY);
        for (let i = 0; i < away.length; i++) {
            this.roundMask[i] = !layout.mask[i] && away[i] <= round ? 1 : 0;
        }
        this.drifts = [];
        const drift = def.drift;
        if (!drift) {
            return;
        }
        const seed = (def.seed ?? 0) ^ 0x5bd1e995;
        for (let cy = 0; cy < sizeY; cy += drift.every) {
            for (let cx = 0; cx < sizeX; cx += drift.every) {
                let h = Math.imul((cx * 73856093) ^ (cy * 19349663) ^ seed, 2654435761) >>> 0;
                const next = () => {
                    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
                    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
                    return ((h ^= h >>> 16) >>> 0) / 4294967296;
                };
                const col = Math.min(sizeX - 1, cx + Math.floor(next() * drift.every));
                const row = Math.min(sizeY - 1, cy + Math.floor(next() * drift.every));
                const i = col + row * sizeX;
                if (layout.mask[i] || away[i] > drift.reach || away[i] < 1) {
                    continue;
                }
                this.drifts.push({
                    locId: drift.locs[Math.floor(next() * drift.locs.length)],
                    x: floor.x0 + col + next(),
                    y: floor.y0 + row + next(),
                    depth: drift.depth[0] + next() * (drift.depth[1] - drift.depth[0]),
                    scale: drift.scale[0] + next() * (drift.scale[1] - drift.scale[0]),
                    yaw: Math.floor(next() * 2048),
                    phase: next(),
                });
            }
        }
    }

    // A material's effect (FloorMaterialDef), if it has one that's loaded
    private materialFx(
        fx: FloorMaterialFxDef | undefined,
    ): { effect: Effect; scale: number } | undefined {
        const effect = this.effect(fx?.spotAnim);
        return effect && { effect, scale: fx?.scale ?? 1 };
    }

    // Whether a tile's four neighbours are floor at rest at its height: nothing round it will show
    // its sides
    private amongStill(
        floor: ArenaFloor,
        col: number,
        row: number,
        tick: number,
        lift: number,
    ): boolean {
        const { layout } = floor;
        for (const [dx, dy] of NEIGHBOURS) {
            const j = floor.index(floor.x0 + col + dx, floor.y0 + row + dy);
            if (
                j < 0 ||
                !layout.mask[j] ||
                floor.warnAt[j] !== -1 ||
                floor.dropWarnAt[j] !== -1 ||
                floor.cueAt[j] !== -1 ||
                floor.restoreAt[j] !== -1 ||
                (floor.roseAt[j] !== -1 && tick - floor.roseAt[j] < RISE_TICKS) ||
                layout.trigger[j] >= 0 ||
                layout.ramp[j] !== RAMP_NONE ||
                layout.type[j] === TYPE_PILLAR ||
                Math.abs(layout.height[j] - lift) > 0.01 ||
                (layout.type[j] === TYPE_FRAGILE && floor.hits[j] > 0) ||
                floor.cracked[j] === 1
            ) {
                return false;
            }
        }
        return true;
    }

    // A tile rebuilding by itself (FloorDef.rebuild): through its warning, coming up out of the
    // dark, turning back over the way it fell, lit from under; then up into place
    private drawRebuild(
        actors: ActorRenderer,
        slab: ActorModel,
        anim: ActorAnim,
        x: number,
        ground: number,
        y: number,
        now: number,
        restoreAt: number,
        restoredAt: number,
        warnTicks: number,
        phase: number,
        light: number | undefined,
    ): void {
        const { model, turn } = this.tile;
        const options = this.options;
        let depth: number;
        let over: number;
        if (now < restoreAt) {
            const t = smooth(1 - (restoreAt - now) / Math.max(1, warnTicks));
            depth = FALL_DEPTH + (REBUILD_WAIT - FALL_DEPTH) * t;
            over = FALL_TURN * (1 - t * 0.6);
            options.alpha = Math.min(1, t * 1.5);
        } else {
            const t = smooth((now - restoreAt) / Math.max(1, restoredAt - restoreAt));
            depth = REBUILD_WAIT * (1 - t);
            over = FALL_TURN * 0.4 * (1 - t);
        }
        options.pitch = this.tile.pitch + over * Math.cos(phase * Math.PI * 2);
        options.roll = this.tile.roll + over * Math.sin(phase * Math.PI * 2);
        actors.draw(model, model.anims[0], 0, x, ground + depth, y, turn, options);
        // The light it comes up on, brighter as it nears
        const t = Math.min(
            1,
            Math.max(0, 1 - (restoredAt - now) / (warnTicks + restoredAt - restoreAt)),
        );
        this.resetTile();
        this.drawGlow(actors, slab, anim, x, ground + depth, y, t, light);
    }

    // A tile's sides, down to the lowest of the floor beside it, where that's lower (a raised
    // tile's, or one beside a sunken one: FloorTileRuleDef.height)
    private drawPlinth(
        actors: ActorRenderer,
        floor: ArenaFloor,
        i: number,
        x: number,
        top: number,
        y: number,
        yaw: number,
        lift: number,
    ): void {
        const { layout } = floor;
        if (layout.ramp[i] !== RAMP_NONE || !floor.hasLevels) {
            return;
        }
        const col = i % floor.sizeX;
        const row = Math.floor(i / floor.sizeX);
        let lowest = lift;
        for (const [dx, dy] of NEIGHBOURS) {
            // The camera looks north: a tile's north side never shows
            if (dy > 0) {
                continue;
            }
            const j = floor.index(floor.x0 + col + dx, floor.y0 + row + dy);
            // (beside the void its cut edge is drawn instead: drawThickness)
            if (j >= 0 && layout.mask[j]) {
                lowest = Math.min(lowest, layout.height[j]);
            }
        }
        const depth = lift - lowest;
        if (depth <= 0.01) {
            return;
        }
        const model = this.tile.under ?? this.tile.model;
        const anim = model.anims[0];
        const { tint, edge } = this.options;
        this.options.edge = 0;
        const steps = Math.ceil(depth / SLAB_THICKNESS);
        for (let k = 1; k <= steps; k++) {
            const t = k / steps;
            const c = Math.round(
                (PLINTH_TOP & 0xff) + ((PLINTH_BOTTOM & 0xff) - (PLINTH_TOP & 0xff)) * t,
            );
            this.options.tint = mulTint((c << 16) | (c << 8) | c, this.tile.tint);
            actors.draw(
                model,
                anim,
                0,
                x,
                top + Math.min(depth, SLAB_THICKNESS * k),
                y,
                yaw,
                this.options,
            );
        }
        this.options.tint = tint;
        this.options.edge = edge;
    }

    // How a tile's marked: its pattern's cue, unless the dev override says otherwise
    private style(floor: ArenaFloor, i: number): CueStyle {
        return CUE_STYLES[CUE_OVERRIDE ?? (floor.cueBold[i] ? "bold" : "subtle")];
    }

    // The low light on a tile marked by a pattern that's started, before its own warning (from
    // warnAt), and how it trembles (breath from -1 to 1)
    private cue(
        glow: number | undefined,
        style: CueStyle,
        now: number,
        cueAt: number,
        warnAt: number,
        breath: number,
        seconds: number,
        phase: number,
    ): { lift: number; turn: number } {
        if (glow === undefined || cueAt === -1) {
            return STILL;
        }
        const k = smooth((now - cueAt) / (CUE_FADE * TICKS_PER_SECOND));
        // How near its warning is, eased in, over the style's horizon
        let near = 1;
        if (style.horizon > 0) {
            const ahead = Math.min(
                1,
                Math.max(0, (warnAt - now) / (style.horizon * TICKS_PER_SECOND)),
            );
            near = (1 - ahead) * (1 - ahead);
        }
        const options = this.options;
        const edge = style.faint + (style.early - style.faint) * near;
        const { strength = 1, width = 1, tremor: shake = 1 } = this.tileCue;
        options.edge = Math.min(1, edge * k * (1 + style.breath * breath) * strength);
        options.edgeWidth = style.earlyWidth * width;
        options.edgeColor = glow;
        options.tint = mulTint(
            this.shade(style.tint, k * (style.horizon > 0 ? 0.35 + 0.65 * near : 1)),
            this.tile.tint,
        );
        const tremor = (style.faintTremor + (style.tremor - style.faintTremor) * near) * shake;
        return tremor > 0 ? this.tremor(seconds, phase, tremor * k, 0) : STILL;
    }

    // The light on a tile's edges through its warning (t from 0 to 1 as it goes), or while it's up
    private edgeLight(glow: number | undefined, style: CueStyle, t: number): void {
        if (glow === undefined) {
            return;
        }
        const options = this.options;
        const k = t * t;
        const { strength = 1, width = 1 } = this.tileCue;
        options.edge = Math.min(1, (style.early + (style.full - style.early) * k) * strength);
        options.edgeWidth = (style.earlyWidth + (style.fullWidth - style.earlyWidth) * k) * width;
        options.edgeColor = glow;
    }

    // The light under a tile about to go, t from 0 as the warning starts to 1 as it goes
    private drawGlow(
        actors: ActorRenderer,
        slab: ActorModel,
        anim: ActorAnim,
        x: number,
        height: number,
        y: number,
        t: number,
        glow: number | undefined,
    ): void {
        // Over the ground, it would be under it (FloorDef.onGround)
        if (glow === undefined || t <= 0 || this.onGround) {
            return;
        }
        const options = this.options;
        const { tint, scale, edge } = options;
        options.edge = 0;
        options.tint = glow;
        options.flash = -(GLOW_FROM + (1 - GLOW_FROM) * t);
        options.scale = 1 + GLOW_SPREAD * t;
        actors.draw(slab, anim, 0, x, height + GLOW_DEPTH, y, 0, options);
        options.tint = tint;
        options.scale = scale;
        options.flash = 0;
        options.edge = edge;
    }

    // What's under the floor, where a hole could show it: the same grid of pillars and beams
    // everywhere, the wall going down round the edge, and the glow far below, so every hole,
    // whatever its size, looks into the same place
    private drawUnder(
        actors: ActorRenderer,
        sim: Sim,
        floor: ArenaFloor,
        slab: ActorModel,
        slabAnim: ActorAnim,
        tick: number,
    ): void {
        const under = floor.def.under;
        const { sizeX, sizeY } = floor;
        const near = this.near(floor, tick);
        if (floor.def.below && (near || floor.def.below.round)) {
            this.drawBelow(actors, sim, floor, floor.def.below, near);
        }
        if (!near) {
            return;
        }
        const pillar = under && this.assets.get(getFloorPieceKey(under.pillar));
        const beam = under && this.assets.get(getFloorPieceKey(under.beam));
        const wall = under && this.assets.get(getFloorPieceKey(under.wall));
        const options = this.options;
        // The grid's lines, symmetric about the middle
        const midX = Math.floor(sizeX / 2);
        const midY = Math.floor(sizeY / 2);
        const onLine = (v: number, mid: number) =>
            (((v - mid) % PILLAR_EVERY) + PILLAR_EVERY) % PILLAR_EVERY === PILLAR_EVERY / 2;
        for (let i = 0; i < near.length; i++) {
            if (!near[i]) {
                continue;
            }
            const col = i % sizeX;
            const row = Math.floor(i / sizeX);
            const x = floor.x0 + col + 0.5;
            const y = floor.y0 + row + 0.5;
            const top = sim.grid.getHeight(x, y) / 128 + SLAB_THICKNESS;
            const lineX = onLine(col, midX);
            const lineY = onLine(row, midY);
            this.reset();
            if (beam) {
                const anim = beam.anims[0];
                const height = beam.height / 128;
                options.tint = UNDER_TINTS[0];
                // A wall sits on its tile's edge: these put it through the tile's middle
                if (lineX) {
                    actors.draw(beam, anim, 0, x + 0.5, top + height, y, 1024, options);
                }
                if (lineY) {
                    actors.draw(beam, anim, 0, x, top + height, y - 0.5, 1536, options);
                }
            }
            if (pillar && lineX && lineY) {
                options.tint = PILLAR_TINT;
                actors.draw(
                    pillar,
                    pillar.anims[0],
                    0,
                    x,
                    top + pillar.height / 128,
                    y,
                    0,
                    options,
                );
            }
            // The wall down the floor's edge, two pieces deep, on the sides the camera sees
            if (wall) {
                const anim = wall.anims[0];
                const height = wall.height / 128;
                for (const [rotation, edge] of [
                    [0, col === 0],
                    [1, row === sizeY - 1],
                    [2, col === sizeX - 1],
                ] as const) {
                    if (!edge) {
                        continue;
                    }
                    UNDER_TINTS.forEach((tint, k) => {
                        options.tint = tint;
                        const yaw = ((rotation + 2) & 3) * 512;
                        actors.draw(wall, anim, 0, x, top + height * (k + 1), y, yaw, options);
                    });
                }
            }
        }
        // The glow far below, in pieces, wherever there's a hole near, and never past the floor's
        // edge: an odd row or column's last piece overlaps the one before, in the same plane and
        // colour. Not under a shaped floor: seen past its edge, it's a flat plane in the pit.
        if (!floor.layout.mask.every((m) => m === 1)) {
            this.reset();
            return;
        }
        this.reset();
        options.tint = SKY_TINT;
        options.flash = -SKY_LIGHT;
        options.scale = SKY_SCALE;
        const half = SKY_SCALE / 2;
        const ground = sim.grid.getHeight(floor.x0 + 0.5, floor.y0 + 0.5) / 128;
        for (let sy = 0; sy < sizeY; sy += SKY_SCALE) {
            for (let sx = 0; sx < sizeX; sx += SKY_SCALE) {
                const cx = Math.min(sx + half, sizeX - half);
                const cy = Math.min(sy + half, sizeY - half);
                if (!this.nearArea(near, sizeX, sizeY, cx, cy, half)) {
                    continue;
                }
                actors.draw(
                    slab,
                    slabAnim,
                    0,
                    floor.x0 + cx,
                    ground + SKY_DEPTH,
                    floor.y0 + cy,
                    0,
                    options,
                );
            }
        }
        options.flash = 0;
        this.reset();
    }

    // What's far down (FloorDef.below), a piece in each cell that has a hole near its spot: which,
    // where in the cell, how deep and turned which way all from a hash of the cell and the floor's
    // seed, so the same cell always shows the same
    private drawBelow(
        actors: ActorRenderer,
        sim: Sim,
        floor: ArenaFloor,
        below: NonNullable<FloorDef["below"]>,
        near: Uint8Array | undefined,
    ): void {
        const { sizeX, sizeY } = floor;
        this.layVoid(floor);
        const round = below.round ? this.roundMask : undefined;
        const options = this.options;
        this.reset();
        options.tint = below.tint;
        const ground = sim.grid.getHeight(floor.x0 + 0.5, floor.y0 + 0.5) / 128;
        const seed = floor.def.seed ?? 0;
        for (let cy = 0; cy < sizeY; cy += below.every) {
            for (let cx = 0; cx < sizeX; cx += below.every) {
                let h = Math.imul((cx * 73856093) ^ (cy * 19349663) ^ seed, 2654435761) >>> 0;
                const next = () => {
                    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
                    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
                    return ((h ^= h >>> 16) >>> 0) / 4294967296;
                };
                const col = Math.min(sizeX - 1, cx + Math.floor(next() * below.every));
                const row = Math.min(sizeY - 1, cy + Math.floor(next() * below.every));
                const locId = below.locs[Math.floor(next() * below.locs.length)];
                const depth = below.depth[0] + next() * (below.depth[1] - below.depth[0]);
                const yaw = Math.floor(next() * 2048);
                const at = col + row * sizeX;
                if (
                    !near?.[at] &&
                    !(
                        round?.[at] &&
                        inView(floor.x0 + col - sim.player.x, floor.y0 + row - sim.player.y)
                    )
                ) {
                    continue;
                }
                const model = this.assets.get(getFloorPieceKey(locId));
                if (!model) {
                    continue;
                }
                actors.draw(
                    model,
                    model.anims[0],
                    0,
                    floor.x0 + col + 0.5,
                    ground + depth,
                    floor.y0 + row + 0.5,
                    yaw,
                    options,
                );
            }
        }
        this.reset();
    }

    // Tiles within UNDER_REACH of a hole, or nothing if there's no hole
    private near(floor: ArenaFloor, tick: number): Uint8Array | undefined {
        const { sizeX, sizeY } = floor;
        let any = false;
        const gone = (this.goneMask ??= new Uint8Array(sizeX * sizeY));
        for (let i = 0; i < gone.length; i++) {
            // A hole, not where there was never floor: the structure shows through holes only
            gone[i] = floor.layout.mask[i] && floor.isGone(i, tick) ? 1 : 0;
            any ||= gone[i] === 1;
        }
        if (!any) {
            return undefined;
        }
        const near = (this.nearMask ??= new Uint8Array(sizeX * sizeY));
        near.fill(0);
        for (let i = 0; i < gone.length; i++) {
            if (!gone[i]) {
                continue;
            }
            const col = i % sizeX;
            const row = Math.floor(i / sizeX);
            for (
                let y = Math.max(0, row - UNDER_REACH);
                y <= Math.min(sizeY - 1, row + UNDER_REACH);
                y++
            ) {
                for (
                    let x = Math.max(0, col - UNDER_REACH);
                    x <= Math.min(sizeX - 1, col + UNDER_REACH);
                    x++
                ) {
                    // Only well under the floor: where there's never been any is a clean pit,
                    // and nothing's seen from it
                    near[x + y * sizeX] = this.inland(floor, x, y) ? 1 : 0;
                }
            }
        }
        return near;
    }

    // Whether a tile and all eight round it are floor (the box's edge counts as floor)
    private inland(floor: ArenaFloor, x: number, y: number): boolean {
        const { sizeX, sizeY, layout } = floor;
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const tx = x + dx;
                const ty = y + dy;
                if (
                    tx >= 0 &&
                    ty >= 0 &&
                    tx < sizeX &&
                    ty < sizeY &&
                    !layout.mask[tx + ty * sizeX]
                ) {
                    return false;
                }
            }
        }
        return true;
    }

    // Whether any tile within reach of a point (floor tiles) is near a hole
    private nearArea(
        near: Uint8Array,
        sizeX: number,
        sizeY: number,
        cx: number,
        cy: number,
        reach: number,
    ): boolean {
        for (
            let y = Math.max(0, Math.floor(cy - reach));
            y <= Math.min(sizeY - 1, cy + reach);
            y++
        ) {
            for (
                let x = Math.max(0, Math.floor(cx - reach));
                x <= Math.min(sizeX - 1, cx + reach);
                x++
            ) {
                if (near[x + y * sizeX]) {
                    return true;
                }
            }
        }
        return false;
    }

    private reset(stretchX = 1, stretchZ = 1): void {
        this.options.alpha = 1;
        this.options.tint = NO_TINT;
        this.options.scale = 1;
        this.options.flash = 0;
        this.options.edge = 0;
        this.options.stretchX = stretchX;
        this.options.stretchZ = stretchZ;
        this.options.pitch = 0;
        this.options.roll = 0;
        this.options.early = false;
    }

    // As reset, for the tile or slab being drawn: its size and tint
    private resetTile(): void {
        this.reset(this.tile.w, this.tile.h);
        this.options.tint = this.tile.tint;
        this.options.flash = -this.tile.glow;
        this.options.pitch = this.tile.pitch;
        this.options.roll = this.tile.roll;
        this.options.early = this.tile.early;
    }

    // A tile coming up in code (FloorSkinDef.rise "code"), u from 0 to 1 as it does: how far
    // it's up, in tiles, with it tipped the way the wave's going (dir, ArenaFloor's FLOOR_NORTH
    // and on) however it's turned
    private codeRise(u: number, dir: number, turn: number): number {
        const up =
            u < RISE_UP ? smooth(u / RISE_UP) : 1 - smooth((u - RISE_HOLD) / (1 - RISE_HOLD));
        const lift = RISE_LIFT * Math.max(0, Math.min(1, up));
        // The way it's going, in the world, then in the model before it's turned
        const [wx, wz] = DIRECTIONS[dir];
        const a = (turn / 2048) * Math.PI * 2;
        const mx = wx * Math.cos(a) - wz * Math.sin(a);
        const mz = wx * Math.sin(a) + wz * Math.cos(a);
        const tip = (RISE_TIP * lift) / RISE_LIFT;
        this.options.pitch = tip * mz;
        this.options.roll = -tip * mx;
        return lift;
    }

    // How far up (negative) and round a trembling tile is now: a rattle up off its bed, never
    // into it, and a twist, each tile on its own beat
    private tremor(
        seconds: number,
        phase: number,
        strength: number,
        lifted: number,
    ): { lift: number; turn: number } {
        const rattle = Math.abs(Math.sin((seconds * TREMOR_RATE + phase) * Math.PI * 2));
        const twist = Math.sin((seconds * TREMOR_RATE * 0.8 + phase * 2) * Math.PI * 2);
        return {
            lift: -(rattle * TREMOR_HEIGHT * strength + lifted),
            turn: twist * TREMOR_TURN * strength,
        };
    }

    // The tile or slab being drawn, at rest or moving (yaw on top of its turn), with its thickness
    // under it if it's beside a hole
    private drawTile(
        actors: ActorRenderer,
        x: number,
        height: number,
        y: number,
        yaw: number,
        edged: boolean,
        lift = 0,
    ): void {
        const { model, anim, turn, under } = this.tile;
        // A decal over its skin is lifted off it, so they don't fight
        if (under) {
            const options = this.options;
            const { stretchX, stretchZ } = options;
            options.stretchX = this.tile.underW;
            options.stretchZ = this.tile.underH;
            const underHeight = height + this.tile.underRaise;
            actors.draw(under, under.anims[0], 0, x, underHeight, y, turn + yaw, options);
            options.stretchX = stretchX;
            options.stretchZ = stretchZ;
        }
        const decal = under ? DECAL_LIFT : 0;
        const lid = this.tile.lid;
        if (lid) {
            actors.draw(lid, lid.anims[0], 0, x, height, y, turn + yaw, this.options);
        } else {
            actors.draw(model, anim, 0, x, height - decal, y, turn + yaw, this.options);
        }
        if (edged) {
            this.drawThickness(actors, x, height, y, turn + yaw);
        }
        this.drawPlinth(actors, this.drawing, this.tile.index, x, height, y, turn + yaw, lift);
    }

    // The tile again under itself, a slab's thickness at a time, darker each, so a hole's edge
    // shows the floor's cut edge going down into the dark
    private drawThickness(
        actors: ActorRenderer,
        x: number,
        height: number,
        y: number,
        yaw: number,
    ): void {
        const model = this.tile.under ?? this.tile.model;
        const anim = model.anims[0];
        const { tint, edge } = this.options;
        this.options.edge = 0;
        const layers = this.drawing.def.edgeLayers ?? EDGE_TINTS.length;
        EDGE_TINTS.slice(0, layers).forEach((edgeTint, k) => {
            this.options.tint = mulTint(edgeTint, this.tile.tint);
            actors.draw(model, anim, 0, x, height + SLAB_THICKNESS * (k + 1), y, yaw, this.options);
        });
        this.options.tint = tint;
        this.options.edge = edge;
    }

    // Whether a tile or slab's beside one that's fallen (and not back), or no floor, along a side;
    // but a side facing away from where the camera is (from: its edge there is behind it, never
    // seen; H8: the north edges, looking north, were a quarter of phase 3's triangles on a phone)
    private besideHole(
        floor: ArenaFloor,
        col: number,
        row: number,
        w: number,
        h: number,
        tick: number,
        from?: { x: number; y: number },
    ): boolean {
        const x0 = floor.x0 + col;
        const y0 = floor.y0 + row;
        for (let dy = -1; dy <= h; dy++) {
            for (let dx = -1; dx <= w; dx++) {
                const side = (dx === -1 || dx === w) !== (dy === -1 || dy === h);
                if (!side) {
                    continue;
                }
                if (
                    from &&
                    ((dx === w && from.x <= x0 + w) ||
                        (dx === -1 && from.x >= x0) ||
                        (dy === h && from.y <= y0 + h) ||
                        (dy === -1 && from.y >= y0))
                ) {
                    continue;
                }
                const beside = floor.index(floor.x0 + col + dx, floor.y0 + row + dy);
                if (beside >= 0 && floor.isGone(beside, tick)) {
                    return true;
                }
            }
        }
        return false;
    }

    // An effect played through once from a tick, turned a tile's own way, and then gone
    private drawOnce(
        actors: ActorRenderer,
        effect: Effect,
        x: number,
        height: number,
        y: number,
        since: number,
        phase: number,
        scale: number,
    ): void {
        if (since < 0 || since >= effect.anim.totalTicks) {
            return;
        }
        this.options.scale = scale;
        const frame = effect.anim.getFrame(since, false);
        actors.draw(effect.model, effect.anim, frame, x, height, y, phase * 2048, this.options);
    }

    // A chip of rock falling from a tile's edge as it shakes, one after another
    private drawGrit(
        actors: ActorRenderer,
        rock: Effect,
        x: number,
        y: number,
        height: number,
        seconds: number,
        phase: number,
    ): void {
        const options = this.options;
        this.reset();
        options.scale = GRIT_SCALE;
        const t = frac(seconds / GRIT_SECONDS + phase);
        // Round the tile's edge, a new place each time it falls
        const at = frac(phase * 7 + Math.floor(seconds / GRIT_SECONDS + phase) * 0.61);
        const side = Math.floor(at * 4);
        const along = frac(at * 4) - 0.5;
        const dx = side === 0 ? along : side === 1 ? 0.5 : side === 2 ? -along : -0.5;
        const dy = side === 0 ? 0.5 : side === 1 ? along : side === 2 ? -0.5 : -along;
        options.alpha = 1 - t;
        const frame = rock.anim.getFrame(Math.floor(t * rock.anim.totalTicks));
        actors.draw(
            rock.model,
            rock.anim,
            frame,
            x + dx,
            height + t * t * GRIT_DEPTH,
            y + dy,
            at * 2048,
            options,
        );
    }

    // Chips breaking off a falling tile, spreading out and dropping faster than it
    private drawChips(
        actors: ActorRenderer,
        rock: Effect,
        x: number,
        y: number,
        height: number,
        t: number,
        fade: number,
        phase: number,
        since: number,
    ): void {
        const options = this.options;
        this.reset();
        options.scale = CHIP_SCALE;
        options.alpha = fade;
        for (let n = 0; n < CHIPS; n++) {
            const angle = (phase + n / CHIPS) * Math.PI * 2;
            const out = t * CHIP_SPREAD;
            actors.draw(
                rock.model,
                rock.anim,
                rock.anim.getFrame(since + n * 7),
                x + Math.cos(angle) * out,
                height + t * t * FALL_DEPTH * 1.2 + 0.1,
                y + Math.sin(angle) * out,
                angle * 326,
                options,
            );
        }
    }

    // Each tile's own beat in the tremor, so neighbours don't move as one
    private phase(i: number): number {
        const h = Math.imul(i + 1, 0x9e3779b1) >>> 0;
        return (h % 1000) / 1000;
    }

    // From a marked tile's shade to a sinking one's
    private darken(style: CueStyle, t: number): number {
        return this.shade(SAG_TINT, t, style.tint);
    }

    // A grey (by its blue) t of the way to another, from white
    private shade(grey: number, t: number, from = NO_TINT): number {
        const a = (from & 0xff) / 255;
        const k = a + t * ((grey & 0xff) / 255 - a);
        const c = Math.round(255 * k);
        return (c << 16) | (c << 8) | c;
    }
}
