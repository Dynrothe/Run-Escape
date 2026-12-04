import {
    ARCHIVE_CHARS,
    ARCHIVE_HEART,
    ArchiveCorner,
    ArchiveSeam,
} from "../scaperune/maps/archiveHeart";
import { ARCHIVE_STRAIGHT_BANDS } from "../scaperune/maps/archiveSlices";
import {
    ARCHIVE_BRAZIER,
    ARCHIVE_BRAZIER_FLAME,
    ARCHIVE_RIDERS,
    ARCHIVE_ROOM_CHARS,
    RIFT_CHAR,
} from "../scaperune/maps/ocellusArchive";
import { layRift } from "../scaperune/maps/ocellusRift";
import { FLOOR_SKINS } from "./floorSkins";
import {
    ANCHOR_ICON,
    ANCHOR_LOC,
    ANCHOR_SEQ,
    ARTEFACT_ICONS,
    ARTEFACT_LOCS,
    COLLAPSE_IDS,
    FAIRY_MUSHROOM,
    GUARDIAN_MUSHROOM,
    GUARDIAN_NPC,
    GUARDIAN_SEQS,
    GUARDIAN_SOUNDS,
    GUARDIAN_SPOTS,
    OCELLUS_ID,
    OCELLUS_NPCS,
    OCELLUS_RUBBLE,
    OCELLUS_SEQS,
    OCELLUS_SOUNDS,
    OCELLUS_SPOTS,
} from "./ocellus";
import type {
    ArenaArtefactDef,
    ArenaFeatures,
    ArenaPlaceDef,
    BossArrivalDef,
    BossAttackDef,
    BossChaseDef,
    BossCollapseDef,
    BossHazardActorDef,
    EnemyDef,
    FightAbilityDef,
    FloorActionDef,
    FloorCarveDef,
    FloorDef,
    FloorPieceDef,
    FloorPieceLocDef,
    FloorRubbleDef,
    FloorSkinDef,
    FloorTileRuleDef,
    LightingDef,
    MapPropDef,
} from "./types";
import { createWardensFloor } from "./wardensFloor";

// The Archive's Heart as the game plays it (scaperune/maps/archiveHeart.ts is how it's built):
// its floor and the lower Archive under it, its lights, what the fight reads off it (the gates and
// the islands' artefacts), Ocellus's four phases, hard mode's Augmenter, and the Anchor. The design
// and how each step was built: docs/design/ocellus.md.
//
// Kept apart from content/ocellus.ts, which is ids alone and is read by weapons.ts and
// characters.ts: this reads the map, and the map reads the content.

const CORNERS: ArchiveCorner[] = ["ne", "nw", "se", "sw"];
const SEAMS: ArchiveSeam[] = ["n", "e", "s", "w"];

// World tiles, from arena tiles
const world = (tile: { x: number; y: number }) => ({
    x: ARCHIVE_HEART.origin.x + tile.x,
    y: ARCHIVE_HEART.origin.y + tile.y,
});
const worldMiddle = (tile: { x: number; y: number }) => {
    const w = world(tile);
    return { x: w.x + 0.5, y: w.y + 0.5 };
};

// The fight begins in the Archive (the map's ocellusArchive.ts), at its bridge's south end, and
// moves to the Vault (the Heart's arena) as phase 3 begins (docs/design/ocellus.md, 16)
const ROOM = ARCHIVE_HEART.archive;
export const ARCHIVE_HEART_SPAWN = worldMiddle(ROOM.start);
// The Blade's void (H6, Dynny: "use the void effect from Ocellus's final phase"): the real fight's
// void pool (TFA_OCELLUS_VOID_DEGEN_BOMB, "Void", 180 triangles, a black hole in the floor rimmed
// in his purple), laid over what each of his Blade's swings will hit as it winds up, and up
// through the Vault's floor (and the Rift's) wherever it's about to go (FloorDef.voids)
const VOID_POOL = COLLAPSE_IDS.voidPool;

// The Vault's Heart, and the Archive's centre (where the Guardian is)
export const ARCHIVE_HEART_MIDDLE = worldMiddle(ARCHIVE_HEART.middle);
export const ARCHIVE_ROOM_MIDDLE = worldMiddle(ROOM.middle);
// Tiles south of him the player stands as his intro ends: in the Archive, two in from its south
// rim, so the bridge can fall behind them
export const OCELLUS_START_DISTANCE = ROOM.middle.y - ROOM.platform.y0 - 2;

// The map's three places (ArenaFeatures.places), far apart: the Archive (phases 1 and 2), the
// Rift (the chase's way between, OCELLUS_CHASE) and the Vault (phases 3 and 4), each its floor's
// group of the same name
const square = (r: { x0: number; y0: number; x1: number; y1: number }) => ({
    baseX: ARCHIVE_HEART.origin.x + r.x0,
    baseY: ARCHIVE_HEART.origin.y + r.y0,
    size: r.x1 - r.x0 + 1,
});
export const OCELLUS_PLACES: ArenaPlaceDef[] = [
    {
        id: "archive",
        name: "the Archive",
        rise: ARCHIVE_ROOM_MIDDLE,
        bossArena: square(ROOM.platform),
        arrive: ARCHIVE_HEART_SPAWN,
        group: "archive",
    },
    // He stands at the first of his perches as you come out of his portal on the first island
    {
        id: "rift",
        name: "the Rift",
        rise: worldMiddle(ARCHIVE_HEART.rift.end),
        bossArena: {
            ...square(ARCHIVE_HEART.rift.box),
            size:
                Math.max(
                    ARCHIVE_HEART.rift.box.x1 - ARCHIVE_HEART.rift.box.x0,
                    ARCHIVE_HEART.rift.box.y1 - ARCHIVE_HEART.rift.box.y0,
                ) + 1,
        },
        arrive: worldMiddle(ARCHIVE_HEART.rift.start),
        // (at his first perch as the chase begins: the run's own, OCELLUS_RIFT_CARVE)
        boss: worldMiddle(ARCHIVE_HEART.rift.end),
        group: "rift",
    },
    {
        id: "vault",
        name: "the Vault",
        rise: ARCHIVE_HEART_MIDDLE,
        bossArena: square(ARCHIVE_HEART.platform),
        arrive: worldMiddle(ARCHIVE_HEART.vaultArrive),
        group: "vault",
    },
];

// The gates, a pair on each diagonal (rim and island), each its loc's tile and its mouth, the
// tile walked into, in world tiles. Dormant: what they do is the portals' step (design 11.1).
export const ARCHIVE_GATES = ARCHIVE_HEART.gates.map((pair) => ({
    corner: pair.corner,
    rim: { ...world(pair.rim), mouth: world(pair.rim.mouth) },
    island: { ...world(pair.island), mouth: world(pair.island.mouth) },
}));

// Each diagonal's signs, east and north
const CORNER_SIGNS: Record<ArchiveCorner, [number, number]> = {
    ne: [1, 1],
    nw: [-1, 1],
    se: [1, -1],
    sw: [-1, -1],
};
// A gate's mouth reaches this far either way along its face
const GATE_HALF = 0.75;

// Each pair of gates as portals (ArenaFeatures.gates): the rim's mouth where its tile meets the
// gate, facing back over the platform, and the island's where its tile meets its gate, facing
// into the island. Open from phase 2; shut while the island's floor is gone.
export const ARCHIVE_PORTALS: NonNullable<ArenaFeatures["gates"]> = ARCHIVE_GATES.map((gate) => {
    const [sx, sy] = CORNER_SIGNS[gate.corner];
    const d = Math.SQRT1_2;
    return {
        a: {
            x: gate.rim.mouth.x + 0.5 + sx * 0.5,
            y: gate.rim.mouth.y + 0.5 + sy * 0.5,
            nx: -sx * d,
            ny: -sy * d,
            half: GATE_HALF,
        },
        b: {
            x: gate.island.mouth.x + 0.5 - sx * 0.5,
            y: gate.island.mouth.y + 0.5 - sy * 0.5,
            nx: sx * d,
            ny: sy * d,
            half: GATE_HALF,
        },
        island: `island_${gate.corner}`,
        spotAnim: OCELLUS_SPOTS.rift,
        passSpotAnim: OCELLUS_SPOTS.riftOpen,
    };
});

// The islands' artefacts (the design's 8), one on each island's middle tile, its stand turned
// to face the island's gate: walked onto, its boon is yours for the rest of the fight; an island
// he takes first takes its artefact with it, healing him 3% (never past his phase's top)
const ARTEFACT_REACH = 0.9;
const artefactAt = (corner: ArchiveCorner) => {
    const island = ARCHIVE_HEART.islands[corner];
    return worldMiddle({ x: (island.x0 + island.x1) >> 1, y: (island.y0 + island.y1) >> 1 });
};
export const OCELLUS_ARTEFACTS: ArenaArtefactDef[] = [
    {
        id: "lantern",
        name: "Lantern",
        description:
            "Its light on the void: every warning of his lasts a quarter of a second longer.",
        locId: ARTEFACT_LOCS.lantern,
        iconObjId: ARTEFACT_ICONS.lantern,
        ...artefactAt("se"),
        group: "island_se",
        reach: ARTEFACT_REACH,
        rotation: 1,
        boon: { kind: "warn", seconds: 0.25 },
    },
    {
        id: "mask",
        name: "Mask",
        description: "The next hit that would kill you leaves you at 1 hitpoint, once.",
        locId: ARTEFACT_LOCS.mask,
        iconObjId: ARTEFACT_ICONS.mask,
        ...artefactAt("sw"),
        group: "island_sw",
        reach: ARTEFACT_REACH,
        rotation: 3,
        boon: { kind: "spare" },
    },
    {
        id: "fresnel_casing",
        name: "Fresnel casing",
        description: "Your next ten bolts hit three times as hard.",
        locId: ARTEFACT_LOCS.fresnelCasing,
        iconObjId: ARTEFACT_ICONS.fresnelCasing,
        ...artefactAt("nw"),
        group: "island_nw",
        reach: ARTEFACT_REACH,
        rotation: 3,
        boon: { kind: "shots", count: 10, times: 3 },
    },
    {
        id: "chainlinks",
        name: "Chainlinks",
        description: "The Anchor's chain reaches 2 tiles further, and binds him a second longer.",
        locId: ARTEFACT_LOCS.chainlinks,
        iconObjId: ARTEFACT_ICONS.chainlinks,
        ...artefactAt("ne"),
        group: "island_ne",
        reach: ARTEFACT_REACH,
        rotation: 1,
        boon: { kind: "chain", reach: 2, stun: 1 },
    },
];

// What the fight reads off it (BossIntroDef.atMiddle rises at the Heart, and the Blade stands
// there in phase 2), the gates, and the islands' artefacts (none on hard mode: he's read the
// islands before you came)
export const ARCHIVE_HEART_FEATURES: ArenaFeatures = {
    rise: ARCHIVE_ROOM_MIDDLE,
    places: OCELLUS_PLACES,
    gates: ARCHIVE_PORTALS,
    artefacts: {
        list: OCELLUS_ARTEFACTS,
        heal: 0.03,
        shout: "The Archive is mine to read.",
        // The soul fragment's going back into you: Guthix's green, taken in
        takenSpotAnim: OCELLUS_SPOTS.soulRegain,
    },
};

// The Archive Guardian (content/ocellus.ts), over the Archive's centre through phases 1 and 2: a
// prop that acts (MapPropDef poses), not a target. H1 has it fly there, posed by a dev; H2 gives
// it its havoc (docs/design/ocellus.md, 16.2), pinned to the ground by the Blade
export const OCELLUS_GUARDIAN_PROP: MapPropDef = {
    id: "guardian",
    npcId: GUARDIAN_NPC,
    seq: GUARDIAN_SEQS.fly,
    ...ARCHIVE_ROOM_MIDDLE,
    place: "archive",
    poses: {
        fly: { seq: GUARDIAN_SEQS.fly },
        land: { seq: GUARDIAN_SEQS.land, then: "ground" },
        ground: { seq: GUARDIAN_SEQS.ground },
        takeOff: { seq: GUARDIAN_SEQS.takeOff, then: "fly" },
        special: { seq: GUARDIAN_SEQS.special, then: "fly" },
        enraged: { seq: GUARDIAN_SEQS.enraged, then: "fly" },
        spawn: { seq: GUARDIAN_SEQS.spawn, then: "fly" },
        death: { seq: GUARDIAN_SEQS.death, then: "dead" },
        dead: { seq: GUARDIAN_SEQS.dead },
    },
};

// The Guardian and the Blade as they fall into the Vault after the chase (VAULT_ARRIVAL), on the
// Heart: unseen till then, the Guardian gone once it's blown apart, the Blade standing in the wreck
// till he has it (MapPropDef unseen, Sim.dropProp, hideProp)
export const VAULT_GUARDIAN_PROP: MapPropDef = {
    ...OCELLUS_GUARDIAN_PROP,
    id: "vault_guardian",
    ...ARCHIVE_HEART_MIDDLE,
    place: "vault",
    unseen: true,
};
// The Blade (16683) as it stood in phase 2: unanimated (its npc's idle is its fall at his death),
// at its scale
export const VAULT_BLADE_PROP: MapPropDef = {
    id: "vault_blade",
    npcId: OCELLUS_NPCS.blade,
    seq: -1,
    ...ARCHIVE_HEART_MIDDLE,
    scale: 2.3,
    place: "vault",
    unseen: true,
    poses: { stood: { seq: -1 } },
};

// Seconds a tile his earth lands on shakes before it falls
const EARTH_FALL = 3;
// Seconds a stepping stone his Cleave shatters is gone
const STONES_BACK = 8;

// The Archive's Guthixian floor tile (TFA_FLOORKIT_GUTHIXIAN01_TILE01, FLOOR_SKINS.archiveTile),
// grey-green stone, and its colours, from dark to light (the cache's HSL: hue 16, saturation 1)
const TILE_COLOURS = [16536, 16540, 16545, 16549];
// The same, in the rose's purple (hue 50, saturation 2), a shade lighter
const ROSE_COLOURS = [51484, 51488, 51493, 51497];
// A shade darker, for a floor that isn't all one stone
const DARK_COLOURS = [16532, 16536, 16540, 16545];
const recolour = (to: number[]): [number, number][] => TILE_COLOURS.map((c, i) => [c, to[i]]);

// The ruins' pillar (TFA_PILLAR01)
const RUIN_PILLAR = 63200;

const SKIN = {
    tile: 0,
    dark: 1,
    rose: 2,
    heart: 3,
    stone: 4,
    bridge: 5,
    plain: 6,
    ruin: 7,
};
const SKINS: FloorSkinDef[] = [
    FLOOR_SKINS.archiveTile,
    { ...FLOOR_SKINS.archiveTile, recolor: recolour(DARK_COLOURS) },
    { ...FLOOR_SKINS.archiveTile, recolor: recolour(ROSE_COLOURS) },
    // The real room's centre piece (TFA_WALLKIT_ARCHIVE03_CENTER01): the Heart, its octagon's
    // corners filled by a tile stretched under it
    { ...FLOOR_SKINS.archiveDais, under: SKIN.dark },
    // The jump platforms (TFA_OCELLUS_PLATFORM_JUMP_MIDDLE), a rock a tile: the stepping stones,
    // on the straight while it's there (no tile under them: the straight's the floor)
    FLOOR_SKINS.archiveRock,
    // The lighter inset (TFA_FLOORKIT_GUTHIXIAN01_TILE02): the bridge
    FLOOR_SKINS.archiveInsetTile,
    // The Archive's plainer tile (63224, 22 triangles), here and there among the others, as the
    // real floor has both
    { loc: COLLAPSE_IDS.tiles[1] },
    // A ruin: the Archive's pillar (TFA_PILLAR, 63200, 752 triangles), four tiles up and six down
    // into the void, standing on a quadrant's slices (no tile under it: the slice is the floor)
    { loc: RUIN_PILLAR },
];

const chars = (...list: string[]) => ({ kind: "chars" as const, chars: list.join("") });
// A box of arena tiles as the floor's own (FloorShapeDef rect)
const floorRect = (r: { x0: number; y0: number; x1: number; y1: number }) => ({
    kind: "rect" as const,
    x0: r.x0 - ARCHIVE_HEART.box.x0,
    y0: r.y0 - ARCHIVE_HEART.box.y0,
    x1: r.x1 - ARCHIVE_HEART.box.x0,
    y1: r.y1 - ARCHIVE_HEART.box.y0,
});

// The Archive's own (the map's ocellusArchive.ts), its groups a_ the Vault's names: the centre
// (the Guardian's, never to fall), the ring of our tiles round it, and each quadrant (its slices
// and its aprons) and straight, a piece each that can fall on its own (phase 2's collapse). No
// pillars (design 16.10). The Rift's islands, each its own group, in the order they're crossed.
const R = ARCHIVE_ROOM_CHARS;
const ARCHIVE_ROOM_TILES: FloorTileRuleDef[] = [
    {
        where: chars(R.centre),
        skin: SKIN.heart,
        slab: [5, 5],
        turn: 0,
        type: "solid",
        group: "a_centre",
    },
    { where: chars(R.core), group: "a_core" },
    ...CORNERS.flatMap((c): FloorTileRuleDef[] => [
        { where: chars(R.quadrant[c], R.slice[c]), group: `a_quadrant_${c}` },
        { where: chars(R.slice[c]), group: `a_slice_${c}`, type: "reinforced" },
        ...[...R.slice[c]].map(
            (ch, part): FloorTileRuleDef => ({ where: chars(ch), group: `a_slice_${c}_${part}` }),
        ),
    ]),
    ...SEAMS.flatMap((s): FloorTileRuleDef[] => [
        { where: chars(R.straight[s]), group: `a_straight_${s}`, type: "reinforced" },
        ...[...R.straight[s]].map(
            (ch, band): FloorTileRuleDef => ({
                where: chars(ch),
                group: `a_straight_${s}_${band}`,
            }),
        ),
    ]),
    // The Rift: the whole of its box the map's floor, the Archive's stone; each run keeps its own
    // way of it (OCELLUS_RIFT_CARVE), each tile's skin as it's laid
    { where: chars(RIFT_CHAR), skin: SKIN.tile },
];

// Ocellus's Rift, laid afresh each run (scaperune/maps/ocellusRift.ts, FloorDef.carve): its way's
// tiles kept, the trunk's and the long ways' islands the Archive's stone, lighter and darker by
// turns, a short way's the rose's purple (more debris falls there), the necks between them the
// gap's rocks; each tagged with its way (RIFT_TAGS), and his perches the points
export const RIFT_TAGS = { trunk: 1, long: 2, short: 3 } as const;
const OCELLUS_RIFT_CARVE: FloorCarveDef = {
    group: "rift",
    lay: (random) => {
        const lay = layRift(random);
        return {
            tiles: lay.tiles.map((t) => ({
                ...world(t),
                skin: t.neck
                    ? SKIN.stone
                    : t.way === "short"
                      ? SKIN.rose
                      : t.island % 2
                        ? SKIN.dark
                        : SKIN.tile,
                tag: RIFT_TAGS[t.way],
                junction: t.junction,
            })),
            points: lay.perches.map(worldMiddle),
        };
    },
};

// Every tile, then what's special, then the groups the fight acts on (FloorActionDef): the Heart,
// each quadrant (its slices and its tiles of our own), seam (its straight and its tiles of our
// own) and its stones, each island, and the bridge. The slices and straights are the real
// Archive's pieces (FloorDef.pieces): they never fall in pieces of their own (reinforced: his earth
// and his spokes crack and drop only our tiles), only whole, to an Unleash, the Sundering or
// Obliteration
const TILES: FloorTileRuleDef[] = [
    { skin: SKIN.tile, turn: "random" },
    { share: 0.3, skin: SKIN.dark },
    { share: 0.15, skin: SKIN.plain },
    // The rose's spokes: the seams and the diagonals
    {
        where: chars(
            ...SEAMS.map((s) => ARCHIVE_CHARS.seam[s]),
            ...CORNERS.map((c) => ARCHIVE_CHARS.spoke[c]),
        ),
        skin: SKIN.rose,
    },
    // The Heart's one piece, never to fall until the very end
    {
        where: chars(ARCHIVE_CHARS.heart),
        skin: SKIN.heart,
        slab: [5, 5],
        turn: 0,
        type: "solid",
        group: "heart",
    },
    ...SEAMS.flatMap((s): FloorTileRuleDef[] => [
        {
            where: chars(ARCHIVE_CHARS.seam[s], ARCHIVE_CHARS.straight[s]),
            group: `seam_${s}`,
        },
        { where: chars(ARCHIVE_CHARS.seam[s], ARCHIVE_CHARS.straight[s]), group: "seams" },
        // its tiles of our own, from the Heart's stairs to the straight
        { where: chars(ARCHIVE_CHARS.seam[s]), group: "seams_ours" },
        // the straight, a piece, and its bands from the centre out
        {
            where: chars(ARCHIVE_CHARS.straight[s]),
            group: `straight_${s}`,
            type: "reinforced",
        },
        ...[...ARCHIVE_CHARS.straight[s]].map(
            (ch, band): FloorTileRuleDef => ({ where: chars(ch), group: `straight_${s}_${band}` }),
        ),
        // Shattered by his Cleave, a stone's back 8 s later (the floor's 10)
        {
            where: chars(ARCHIVE_CHARS.stone[s]),
            skin: SKIN.stone,
            group: `stones_${s}`,
            rebuild: STONES_BACK,
        },
        { where: chars(ARCHIVE_CHARS.stone[s]), group: "stones" },
    ]),
    ...CORNERS.flatMap((c): FloorTileRuleDef[] => [
        {
            where: chars(ARCHIVE_CHARS.quadrant[c], ARCHIVE_CHARS.spoke[c], ARCHIVE_CHARS.slice[c]),
            group: `quadrant_${c}`,
        },
        // its slices, a piece, under its inner collapse piece and its two outer ones
        { where: chars(ARCHIVE_CHARS.slice[c]), group: `slice_${c}`, type: "reinforced" },
        ...[...ARCHIVE_CHARS.slice[c]].map(
            (ch, part): FloorTileRuleDef => ({ where: chars(ch), group: `slice_${c}_${part}` }),
        ),
        {
            where: chars(ARCHIVE_CHARS.island[c], ARCHIVE_CHARS.scenery[c]),
            group: `island_${c}`,
        },
        { where: chars(ARCHIVE_CHARS.island[c], ARCHIVE_CHARS.scenery[c]), group: "islands" },
        // The shelves and brazier stand here: nobody walks through, and shots stop
        { where: chars(ARCHIVE_CHARS.scenery[c]), type: "pillar" },
        // and a ruin, a pillar on the quadrant: it stops shots, his water and his rifts' bolts
        // and the Blade's hand (whoever's behind it is in its shadow), and it stands when the
        // floor round it goes
        { where: chars(ARCHIVE_CHARS.ruin[c]), skin: SKIN.ruin, type: "pillar", turn: 0 },
    ]),
    // The way in, which falls behind you as his intro ends, for good (the Archive's, and the
    // Vault's, which nobody walks now)
    { where: chars(ARCHIVE_CHARS.bridge), skin: SKIN.bridge, group: "bridge", rebuild: 0 },
    ...ARCHIVE_ROOM_TILES,
    // The places, each a group of all its tiles (OCELLUS_PLACES)
    { where: floorRect(ARCHIVE_HEART.vaultBox), group: "vault" },
    { where: floorRect(ROOM.box), group: "archive" },
    { where: floorRect(ARCHIVE_HEART.rift.box), group: "rift" },
];

// The lower Archive (FloorDef.below): the roots of Guthix (ROOT_GUTHIXIAN01_LARGE01, 02, 300
// triangles each) and the fallen shelves (SHELF_ARCHIVE01_FALLEN01, 778): the shelves stood up
// are 1.9k, too many to scatter on a phone
const LOWER_ARCHIVE = { root: [62769, 62770], fallen: 62781 };

// The void's purple, from under the floor (the light in its seams as a tile's warned, far below)
const VOID_LIGHT = 0x8a4dff;

// The slices' and straights' faces more than this many tiles under the floor left out (their rock
// hangs 12 down): from the game's cameras they read the same, thick slabs over the void, for 16k
// fewer triangles (plans' proto-findings.md)
const PIECES_CUT = 2;
// Seconds a falling piece is still drawn after its tiles go: it's well under the floor by then,
// and four of them on their way down at once were over a phone's budget (0.6 till H5: the
// Sundering's straights were the fight's heaviest moment on a phone)
const PIECES_FALL = 0.25;
// The map's pieces (ARCHIVE_HEART.pieces), in world tiles
const ARCHIVE_PIECES: FloorPieceDef[] = ARCHIVE_HEART.pieces.map((piece) => {
    const at = <T extends FloorPieceLocDef>(loc: T): T => ({ ...loc, ...world(loc) });
    return {
        ...piece,
        whole: piece.whole.map(at),
        parts: piece.parts.map((part) => ({
            group: part.group,
            warn: part.warn && at(part.warn),
            fall: at(part.fall),
        })),
    };
});

// The Guardian's wreckage (FloorDef.rubble, design 16.14): heaps of its green stone thrown out as
// it blows apart on the Heart, landing on the Heart's four corners and lying there through phase
// 3. On each corner a 3 by 3 heap over the purple landing between the stairs, the plateau's corner
// and the slice's, and a 2 by 2 further out along the diagonal, two tiles clear of it (H8), so
// each quadrant's split in two halves near him: the way round a corner is over the Heart's edge,
// by him, through the gap between the heaps, or out round the far heap's end, 10 tiles out. A
// quadrant's still reached by both its
// stairs and its halves by the lanes either side of the heaps (no tile's cut off). They were the
// raised landings' work till H6, unseen; now they're seen. Each blocks exactly its footprint; it
// falls with the first of its tiles to go (an Unleash's quadrant, Obliteration's rim: each has a
// tile past the disc) and is back with them. Bolts and his void pass over it.
// Each corner's heaps, as the north-east's: its south-west tile (tiles east and north of the
// Heart's middle one) and its size, mirrored onto the others
// (H8, Dynny: the 2 by 2 was corner to corner with the 3 by 3, 6 to 7 out, and the two read as
// one heap: now 8 to 9, two tiles clear of it either way, a gap you walk through)
const RUBBLE_HEAPS: { x: number; y: number; w: number; h: number }[] = [
    { x: 3, y: 3, w: 3, h: 3 },
    { x: 8, y: 8, w: 2, h: 2 },
];
// The way between a corner's two heaps, tiles (RUBBLE_HEAPS: 6 and 7 out)
export const RUBBLE_GAP = 2;
// Thrown from the Guardian's middle, over half a second, a little apart
const RUBBLE_FROM_HEIGHT = 2;
const RUBBLE_PEAK = 2.5;
const RUBBLE_FLIGHT = 0.55;
const RUBBLE_APART = 0.03;
// The tiles under a heap, dark (its scorch), so its edge reads
const RUBBLE_SCORCH = 0x9c8c78;
// and drawn this much taller than the cache has it (they're low heaps: from the game's camera a
// third of a tile of rubble didn't read as in the way)
const RUBBLE_TALL = 1.8;
const ARCHIVE_HEART_RUBBLE: FloorRubbleDef = {
    from: { ...ARCHIVE_HEART_MIDDLE, height: RUBBLE_FROM_HEIGHT },
    peak: RUBBLE_PEAK,
    flight: RUBBLE_FLIGHT,
    scorch: RUBBLE_SCORCH,
    tall: RUBBLE_TALL,
    pieces: CORNERS.flatMap((c, k) => {
        const sx = c.endsWith("e") ? 1 : -1;
        const sy = c.startsWith("n") ? 1 : -1;
        // Its south-west tile mirrored: the far edge's tile, west or south of the middle
        const from = (s: number, at: number, size: number) => (s > 0 ? at : -at - size + 1);
        return RUBBLE_HEAPS.map((heap, n) => {
            const at = world({
                x: ARCHIVE_HEART.middle.x + from(sx, heap.x, heap.w),
                y: ARCHIVE_HEART.middle.y + from(sy, heap.y, heap.h),
            });
            // the cache's 2 by 2 heaps, the two lightest (252 and 270 triangles: the 3 by 3 heap
            // and the 375 were most of the wreckage's cost on a phone), a different one each
            // corner, stretched to the footprint
            const sized = OCELLUS_RUBBLE.filter((r) => r.size === 2 && r.loc !== 62829);
            const model = sized[(k + n) % sized.length];
            return {
                loc: model.loc,
                extent: model.extent,
                x0: at.x,
                y0: at.y,
                x1: at.x + heap.w,
                y1: at.y + heap.h,
                turn: (k + n) & 3,
                delay: (k + n * CORNERS.length) * RUBBLE_APART,
            };
        });
    }),
};

export const ARCHIVE_HEART_FLOOR: FloorDef = (() => {
    const rect = {
        x0: ARCHIVE_HEART.origin.x + ARCHIVE_HEART.box.x0,
        y0: ARCHIVE_HEART.origin.y + ARCHIVE_HEART.box.y0,
        x1: ARCHIVE_HEART.origin.x + ARCHIVE_HEART.box.x1,
        y1: ARCHIVE_HEART.origin.y + ARCHIVE_HEART.box.y1,
    };
    const wardens = createWardensFloor(rect);
    return {
        ...wardens,
        ascii: ARCHIVE_HEART.ascii,
        // Its slabs' heights and the ramps between (scaperune/maps/archiveHeart.ts)
        levels: ARCHIVE_HEART.levels,
        step: 0.2,
        pillarsStopBullets: true,
        skins: SKINS,
        tiles: TILES,
        // The real Archive's slices and straights over their tiles, breaking on their own
        // animations as they go (drawn only), and each going as one
        pieces: ARCHIVE_PIECES,
        piecesCut: PIECES_CUT,
        piecesFall: PIECES_FALL,
        // A hole's edge three slabs deep, not four: the last, near black, was lost against the
        // void, and the Vault's a phone's heaviest (H8)
        edgeLayers: 3,
        units: ARCHIVE_HEART.units,
        seed: 6120,
        glow: VOID_LIGHT,
        // The lower Archive far down through the holes (the design's 11.12): the roots of Guthix
        // and fallen shelves, dim in the void's purple, one to every 7 by 7 of floor and only
        // near a hole, so whole the floor costs nothing (no pillars or wall: under is the
        // Wardens')
        under: undefined,
        below: {
            locs: [LOWER_ARCHIVE.root[0], LOWER_ARCHIVE.root[1], LOWER_ARCHIVE.fallen],
            // one to every 7 by 7 (5 by 5 before the real slices: their straights' and
            // quadrants' holes are big, and it was 15k on a phone through them; 9 by 9 saved
            // nothing in phase 3, H5 and H7 alike)
            every: 7,
            depth: [3, 6],
            tint: 0x7a5aa8,
            // seen past the rim from the start, not only through holes
            round: 3,
        },
        // Rubble adrift in the void round it: the gap's rocks (62686 to 62690, 107 to 129
        // triangles), 2.5 to 8 tiles down, dim, one to every 6 by 6 (5 till H7)
        drift: {
            locs: COLLAPSE_IDS.jumpPlatforms,
            every: 6,
            reach: 6,
            depth: [2.5, 8],
            scale: [0.7, 1.6],
            tint: 0x6e6690,
        },
        // The void up through the Vault's floor as it's about to go (the Sundering's seams, an
        // Unleash's quadrant, Obliteration, the rings) and the Rift's (the wave): a pool on every
        // other tile warned, the four nearest you (H6: a dozen took an Unleash past a phone's
        // budget; six till H7, the Guardian's wreckage wanting room)
        voids: { locId: VOID_POOL, every: 2, fit: 2.4, most: 4, groups: ["vault", "rift"] },
        carve: OCELLUS_RIFT_CARVE,
        // The Archive's braziers and the Rift's, beside the floor's edge: they go with the tile in
        // from them (the slice's, the island's corner), not left standing over the void
        riders: ARCHIVE_RIDERS.map((rider) => ({
            locs: [{ loc: ARCHIVE_BRAZIER }, { loc: ARCHIVE_BRAZIER_FLAME, animated: true }],
            ...worldMiddle(rider),
            turn: rider.turn,
            on: worldMiddle(rider.on),
        })),
        // The Guardian's wreckage, thrown out as it blows apart in the Vault (VAULT_ARRIVAL)
        rubble: ARCHIVE_HEART_RUBBLE,
        // A tile his earth cracks shakes 3 s before it goes (a cracked one, half that), and falls
        // back into place 10 s after
        drop: { ...wardens.drop, warn: EARTH_FALL, sound: OCELLUS_SOUNDS.rockFall, soundGap: 0.5 },
        rebuild: { after: 10 },
        // It breaks up as the real Archive's does (docs/design/ocellus.md, 5; the pieces looked
        // at in the game: plans' collapse-findings.md): blocks of 5 by 5 from the Heart's corner,
        // each crack across it as it shakes, the void's purple cracks bursting over it (TFA_OCELLUS_
        // ARENA_COLLAPSE, its longer rays when much goes at once), the rubble kicking up and the
        // debris falling as it goes. One block at a time near you (two till H7: the Guardian's
        // wreckage wanted the room on a phone at an Unleash), the light chunk as the rubble (824
        // triangles, not the heavy one's 2.6k): the Sundering was over a phone's budget
        collapse: {
            size: 5,
            origin: world({ x: ARCHIVE_HEART.heart.x0, y: ARCHIVE_HEART.heart.y0 }),
            least: 6,
            cracks: COLLAPSE_IDS.cracks,
            bursts: [COLLAPSE_IDS.chunks[0]],
            bigBursts: [COLLAPSE_IDS.chunks[1], COLLAPSE_IDS.chunks[2]],
            big: 60,
            rubble: COLLAPSE_IDS.chunks[0],
            debris: [COLLAPSE_IDS.debris[1]],
            near: 12,
            most: 1,
        },
        // Nothing moves it but Ocellus
        script: [],
        loopSeconds: 60,
    };
})();

// Dim, the void's black round a lit platform: each island's brazier, the Heart's Guthixian green,
// and the void's purple in the gaps between the platform and its islands
const BRAZIER_LIGHT = { radius: 5, color: 0xff9a4a, intensity: 0.9, flicker: 0.2 };
export const ARCHIVE_HEART_LIGHTING: LightingDef = {
    ambient: 0.72,
    ambientColor: 0xd6d0ff,
    lights: [
        ...CORNERS.map((c) => {
            const island = ARCHIVE_HEART.islands[c];
            const x = c.endsWith("e") ? island.x1 : island.x0;
            const y = c.startsWith("n") ? island.y1 : island.y0;
            return { ...worldMiddle({ x, y }), ...BRAZIER_LIGHT };
        }),
        {
            ...ARCHIVE_HEART_MIDDLE,
            radius: 4,
            color: 0x9cf08a,
            intensity: 0.8,
            pulse: { amount: 0.25, seconds: 3 },
        },
        ...ARCHIVE_GATES.map((gate) => ({
            x: (gate.rim.x + gate.island.x) / 2 + 0.5,
            y: (gate.rim.y + gate.island.y) / 2 + 0.5,
            radius: 3.5,
            color: VOID_LIGHT,
            intensity: 0.7,
            pulse: { amount: 0.3, seconds: 4 },
        })),
        // The Archive's four braziers and the Rift's off its bends, each out once it's fallen
        // with its floor; the void's purple at the Rift's portal out, and the Guthixian green
        // over the Archive's centre
        ...ARCHIVE_RIDERS.map((b) => ({
            ...worldMiddle(b),
            ...BRAZIER_LIGHT,
            radius: 6,
            rides: worldMiddle(b.on),
        })),
        {
            ...world(ARCHIVE_HEART.rift.portal),
            radius: 4,
            color: VOID_LIGHT,
            intensity: 0.9,
            pulse: { amount: 0.3, seconds: 2 },
        },
        {
            ...ARCHIVE_ROOM_MIDDLE,
            radius: 5,
            color: 0x9cf08a,
            intensity: 0.7,
            pulse: { amount: 0.25, seconds: 3 },
        },
    ],
    player: { radius: 3, color: 0xfff0d8, intensity: 0.5 },
};

// ---- Ocellus, phase 1: the Keeper (the design's 7.1) ----
//
// He keeps the Archive from the rim, off the Guardian's centre: earth thrown at the tile you stood
// on, which cracks and falls; water fast and straight at you, which pushes; a step round the rim;
// and the Rending Charge from where he stands, spokes out across the room, which cracks the tiles
// on them and drops the ones it's cracked before. A charge that catches no one leaves him spent, his
// guard down: the Anchor's moment. Every warning leaves a person's reaction (a quarter of a
// second) over the step it asks for (the design's 7.5, Ocellus.test.ts).

// His hitpoints, phase by phase (the design's 9 and 16.12): set by the GOD=1 bot's whole fight,
// the chase and the arrival in it, to 4:30 to 6:00. Phases 2 and 3 are where the deaths are, and
// stay as step 11 set them (7,750 and 11,160); phases 1 and 4, where hardly anyone dies, are 30%
// and 20% shorter (H5: the chase and the arrival made the fight 5:47). Phase 3 a tenth longer
// (12,276) from H8: the gap between the heaps (Dynny) took the careful bot from 27% to 41%; and
// to keep the fight inside 6:00 with it, phase 1 a tenth shorter again (4,883) and phase 4 15%
// (2,951); phase 4 given some back in H9 (3,400), as he drifts, strikes back and the chains lead
// you. Each phase's end (its until), and a turn within one (an attack's whileHp), as a share
// of them all: what's left once the phase is done of the way through
export const OCELLUS_PHASE_HITPOINTS = [4883, 7750, 12276, 3400];
function hpLeft(phase: number, done: number): number {
    const all = OCELLUS_PHASE_HITPOINTS.reduce((a, b) => a + b, 0);
    const gone = OCELLUS_PHASE_HITPOINTS.slice(0, phase).reduce((a, b) => a + b, 0);
    return Math.round(((all - gone - done * OCELLUS_PHASE_HITPOINTS[phase]) / all) * 10000) / 10000;
}

// The Archivist's 50 hitpoints are the design's scale (OCELLUS_HITS): its damage numbers as they are
const EARTH_DAMAGE = 5;
const WATER_DAMAGE = 4;
const CHARGE_DAMAGE = 9;
// His guard down after a charge that caught no one, and how much more he takes meanwhile
const EXPENDED = 2;
const GUARD_DAMAGE = 2;
// A spoke's half width (1.6 across), and how far out it could run (the floor's edge stops it):
// from him, wherever he stands, across the Archive
const SPOKE_HALF = 0.8;
const ARCHIVE_SPAN = 2 * ARCHIVE_HEART.reach + 4;
// Tiles from the Archive's middle he steps to, round it (off the Guardian's centre; at the rim,
// 12, half the ring the bot and a person keep round him was over the void, and his earth and
// water took twice what they did: design 16.10)
const RIM = 9;

// Earth: his orange bolt thrown at where you stood, seen in flight the whole of its warning, and
// the tile it lands on cracks and falls 3 s later (EARTH_FALL), back 10 s after. 1.3 round the
// spot: 1.65 to be clear of it from its middle, 0.41 s at the Archivist's 4 tiles a second.
const EARTH: BossAttackDef = {
    name: "Earth",
    sound: OCELLUS_SOUNDS.exhume,
    windupSound: OCELLUS_SOUNDS.magicLaunch,
    kind: "blast",
    damage: EARTH_DAMAGE,
    windup: 0.9,
    cooldown: 0,
    range: 999,
    weight: 4,
    phases: [1, 2],
    seq: OCELLUS_SEQS.projectile,
    windupSpotAnim: OCELLUS_SPOTS.earthCast,
    spotAnim: OCELLUS_SPOTS.earth,
    flight: 0.9,
    impactSpotAnim: OCELLUS_SPOTS.earthImpact,
    radius: 1.3,
    floor: { kind: "dropUnder" },
    floorAt: "landing",
    impact: { shake: 0.15 },
};

// Water: his blue bolt, fast and straight along where you stood as he began (a wave's line,
// shown), through to the rim. 0.4 round it: a sidestep of 0.75, 0.19 s. Whoever it hits is
// pushed a tile and a half on, off a cracked tile or onto one.
const WATER: BossAttackDef = {
    name: "Water",
    sound: OCELLUS_SOUNDS.rangedProjectile,
    windupSound: OCELLUS_SOUNDS.rangedLaunch,
    kind: "projectile",
    damage: WATER_DAMAGE,
    windup: 0.7,
    cooldown: 1.5,
    range: 999,
    weight: 3,
    seq: OCELLUS_SEQS.projectile,
    windupSpotAnim: OCELLUS_SPOTS.waterCast,
    spotAnim: OCELLUS_SPOTS.water,
    // Three times its size: twice was still a speck from the game's camera
    projectileScale: 3,
    impactSpotAnim: OCELLUS_SPOTS.waterImpact,
    speed: 16,
    radius: 0.4,
    phases: [1],
    wave: { reach: 30 },
    push: { distance: 1.5, seconds: 0.25 },
};

// Keeper's Step: gone in a flash and back on the rim, as far round from where he was as he can
// be while 6 to 13 tiles from you (the rim's far side from you would be off the screen), turned to
// you. Nothing to dodge; somewhere to look.
const KEEPERS_STEP: BossAttackDef = {
    name: "Keeper's Step",
    sound: OCELLUS_SOUNDS.teleportIn,
    kind: "teleport",
    damage: 0,
    windup: 0.8,
    cooldown: 6,
    range: 999,
    weight: 1.5,
    phases: [1, 2],
    seq: OCELLUS_SEQS.teleportOut,
    windupSound: OCELLUS_SOUNDS.teleport,
    castSpotAnim: OCELLUS_SPOTS.teleportOut,
    impactSpotAnim: OCELLUS_SPOTS.teleportIn,
    rim: { distance: RIM, near: 6, far: 13, arriveSeq: OCELLUS_SEQS.teleportIn },
};

// The pair of charges from 60% of the way into phase 1 (88% of him)
const PAIR_FROM = hpLeft(0, 0.6);

// The Rending Charge: cast from where he stands (the Archive's centre is the Guardian's: design
// 16.10), the charge gathering on him, and four spokes lit out from him across the room to the
// floor's edge, straight or diagonal, 1.6 wide. From a spoke's middle it's 0.8 and the
// Archivist's 0.35 to be off it, 0.29 s, against 1.3 s. Their tiles crack as it lands; ones it's
// cracked before fall. Caught by none, he's spent: his guard down, twice the damage.
const SPOKES = { radius: SPOKE_HALF, spotAnim: OCELLUS_SPOTS.crack, rends: true };
const RENDING_CHARGE: BossAttackDef = {
    name: "Rending Charge",
    kind: "ground",
    damage: CHARGE_DAMAGE,
    windup: 1.3,
    cooldown: 7,
    range: 999,
    weight: 1,
    phases: [1],
    whileHp: { above: PAIR_FROM },
    seq: OCELLUS_SEQS.charge,
    windupSpotAnim: OCELLUS_SPOTS.charge,
    windupSound: OCELLUS_SOUNDS.charge,
    sound: OCELLUS_SOUNDS.chargeLands,
    message: "Stand between the spokes, three tiles or more from him!",
    ground: {
        ...SPOKES,
        spots: [{ shape: "spokes", count: 4, offset: 0, length: ARCHIVE_SPAN }],
    },
    opens: EXPENDED,
    missSeq: OCELLUS_SEQS.expend,
    impact: { shake: 0.35 },
};
const RENDING_CHARGE_DIAGONAL: BossAttackDef = {
    ...RENDING_CHARGE,
    name: "Rending Charge (diagonal)",
    sound: OCELLUS_SOUNDS.chargeLands,
    windupSound: OCELLUS_SOUNDS.charge,
    message: undefined,
    // The straight crack, turned down each spoke (the cache's diagonal one, 4248, is the same
    // crack turned a further eighth, so it'd lie across them)
    ground: {
        ...SPOKES,
        spots: [{ shape: "spokes", count: 4, offset: 45, length: ARCHIVE_SPAN }],
    },
};
// From 60% into phase 1 (PAIR_FROM), a pair: straight, then the diagonals 0.6 s later, both
// shown from the start. The pockets between are narrow near him (wide enough from 3 tiles out)
const RENDING_CHARGES: BossAttackDef = {
    ...RENDING_CHARGE,
    name: "Rending Charges",
    sound: OCELLUS_SOUNDS.chargeLands,
    windupSound: OCELLUS_SOUNDS.charge,
    weight: 2,
    whileHp: { below: PAIR_FROM },
    message: "Two charges: straight, then diagonal!",
    ground: {
        ...SPOKES,
        spots: [
            { shape: "spokes", count: 4, offset: 0, length: ARCHIVE_SPAN },
            { shape: "spokes", count: 4, offset: 45, length: ARCHIVE_SPAN, then: 0.6 },
        ],
    },
};

// The seal: as his intro ends, the bridge in falls away behind you (his opener, the floor's alone)
const SEAL: BossAttackDef = {
    name: "The seal",
    sound: OCELLUS_SOUNDS.rockFall,
    kind: "ground",
    damage: 0,
    windup: 0.2,
    cooldown: 0,
    range: 999,
    weight: 0,
    phases: [],
    floor: { kind: "drop", group: "bridge" },
    ground: { spots: [], radius: 0 },
};

// ---- Phase 2: the Blade (the design's 7.2) ----
//
// He's reached into the Heart and the Blade's come up out of it, but he can't lift it. It stands
// there with its hand turning about it, cutting the platform in a line he needn't aim; he goes on
// round the rim (Keeper's Step), opening rifts behind you that his bolts come out of, and the Blade
// discharges a ring out across the floor. His volleys and your bolts charge the Blade, and full,
// it throws him off. The gates to the islands are open: across the gap, out of the hand's reach,
// but he devours an island you stay on.

const HAND_DAMAGE = 7;
const RIFT_DAMAGE = 6;
const DISCHARGE_DAMAGE = 6;
// The Heart's half width: the hand and the ring start at its edge, off the Blade
const HEART_EDGE = 2.5;
// Where the hand reaches: past the straights' ends (15.5 out), so the rim's no hiding place
const HAND_REACH = ARCHIVE_HEART.reach + 1;
// Phase 2's tempo (its phase's): a pattern's windup is times it, and the rift's is to be 1.2 s
const BLADE_TEMPO = 0.9;

// The second hand, opposite, from 68% of the way into phase 2 (62% of him)
const SECOND_HAND_FROM = hpLeft(1, 0.68);

// The Hand: a line from the Heart's edge to the rim, turning 31 degrees a second all the time, 1.2
// across (the design's 50 was hit three to nine times a fight by the careful bot, and at 40 it was
// where the reacting bot died most). Its notch, 1.8 long, goes in and out between 5 and 10 tiles
// over 8 s: stood in it as the hand comes, it passes over you. Near the Heart its middle moves
// slower than you (7.4 tiles out, it's at your 4 tiles a second), so you can keep ahead of it
// there, or stand inside its start by the Blade; at the rim (8 a second) it can't be outrun,
// only crossed by its notch, or left by a gate.
const THE_HAND: BossAttackDef = {
    name: "The Hand",
    hitSound: OCELLUS_SOUNDS.handSpin,
    windupSound: OCELLUS_SOUNDS.handPrep,
    kind: "ground",
    damage: HAND_DAMAGE,
    windup: 0,
    cooldown: 0,
    range: 999,
    weight: 0,
    phases: [],
    ground: { spots: [], radius: 0 },
    // The Blade's void along it (H8, Dynny: its strip alone was a pink box), as wide as it hits
    voids: { locId: VOID_POOL, every: 0.9, fit: 1.2 },
    hand: {
        from: HEART_EDGE,
        reach: HAND_REACH,
        width: 1.2,
        turn: 31,
        interval: 1,
        notch: { width: 1.8, near: 5, far: 10, period: 8 },
    },
};

// Rift Volley: a rift opens behind him, turned to him, and its twin 5 to 6 tiles from you, behind
// you and off to the Blade's side (115 to 135 degrees round from him: straight behind you it'd be
// off the bottom of the screen, the camera leaning to him), turned to you; 1.2 s on, five of his
// bolts come out of the twin at you, a quarter of a second apart, each aimed afresh, 0.4 round.
// Keep moving across them (a sidestep of 0.75, 0.19 s). With the Blade at your back on that side,
// between you and the twin, they stop on it and charge it three times what a bolt of yours does.
// The rift stays 4 s after: your bolts fired into the twin from in front of it come out by him,
// behind his guard, for half as much again.
const RIFT_VOLLEY: BossAttackDef = {
    name: "Rift Volley",
    sound: OCELLUS_SOUNDS.magicProjectile,
    windupSound: OCELLUS_SOUNDS.riftOpen,
    kind: "pattern",
    damage: RIFT_DAMAGE,
    windup: 1.2 / BLADE_TEMPO,
    cooldown: 4.5,
    range: 999,
    weight: 3,
    phases: [2],
    spotAnim: OCELLUS_SPOTS.riftBolt,
    pattern: {
        shape: "spread",
        count: 1,
        volleys: 5,
        interval: 0.25,
        speed: 11,
        range: 20,
        radius: 0.4,
        track: true,
        arc: 0,
        origin: "rift",
        bright: 0.4,
    },
    rift: {
        near: 2.4,
        behind: [5, 6],
        turn: [115, 135],
        seconds: 4,
        half: 0.9,
        behindDamage: 1.5,
        spotAnim: OCELLUS_SPOTS.rift,
        openSpotAnim: OCELLUS_SPOTS.riftOpen,
        closeSpotAnim: OCELLUS_SPOTS.riftClose,
        // The gates' orange portal, his rifts' purple
        tint: 0xb468ff,
    },
    message: "Keep moving across his bolts, then shoot back into the rift behind you!",
};

// Discharge: the Blade pulses for 1 s and a ring goes out from it, 1 thick, 6 tiles a second, to
// past the rim, with four gaps 30 degrees wide: one where each hand will be as it goes and the
// rest evenly round. Its way and its gaps are shown from the start. In a gap, or on an island,
// it passes you by.
const DISCHARGE: BossAttackDef = {
    name: "Discharge",
    sound: OCELLUS_SOUNDS.bladePulse,
    windupSound: OCELLUS_SOUNDS.bladeGather,
    kind: "ground",
    damage: DISCHARGE_DAMAGE,
    windup: 1,
    cooldown: 5,
    range: 999,
    weight: 2,
    phases: [2],
    spotAnim: OCELLUS_SPOTS.discharge,
    ground: { spots: [], radius: 0 },
    discharge: { from: 1.1, to: HAND_REACH + 0.5, speed: 6, width: 1, gaps: 4, gapWidth: 30 },
    // Its ring the Blade's void going out (H8: a pink band till then), as wide as it hits
    voids: { locId: VOID_POOL, every: 0.8, fit: 1 },
    message: "The Blade's ring: get into one of its gaps!",
    impact: { shake: 0.2 },
};

// ---- Phase 3: Unbound (the design's 7.3) ----
//
// The Blade answers him at last: a root arm grows from his shoulder, he takes it, and its first
// swing drops the seams. Four quadrants on their own now, crossed by the stepping stones and the
// Heart, and two islands gone. He walks after you, slashing close and cleaving the floor further
// out; he unleashes the quadrant you're on (leave it, or anchor it); he tears half your hitpoints
// out and flings them across the gaps; and every 20 s he throws a void entity onto a quadrant
// you're not on.

const QUADRANTS = CORNERS.map((c) => `quadrant_${c}`);
const ISLANDS = CORNERS.map((c) => `island_${c}`);
const SLASH_DAMAGE = 9;
const CLEAVE_DAMAGE = 12;
// Unleash's own hit, on top of the floor's as it goes (its drop.damage, a share of 50): about the
// design's 18 in all
const UNLEASH_DAMAGE = 11;
// (6 till H7: round the wreckage there's less room to step off its line, and what's left of
// phase 3's difficulty is in it)
const VOID_BOLT_DAMAGE = 8;
const RIFT_BURST_DAMAGE = 10;
// His walk with the Blade, tiles a second (the Archivist's 4)
const UNBOUND_WALK = 3;
// Phase 3's tempo (0.85 till H7: free to circle the Heart, a careful player stepped out of all
// of it; round the wreckage it's a little quicker)
const UNBOUND_TEMPO = 0.75;

// Shadow Slash: the Blade drawn back (held on its first frame till it's due, strikeAt), a wedge
// 100 degrees across, 3.2 out from his middle. From 2 tiles out, 1.55 to be clear (0.39 s) against
// 0.8. It leaves three void cracks across the wedge, 2 a half second to whoever stands in one, 4 s.
const SHADOW_SLASH: BossAttackDef = {
    name: "Shadow Slash",
    windupSound: OCELLUS_SOUNDS.slashPrep,
    kind: "swing",
    damage: SLASH_DAMAGE,
    windup: 0.8,
    cooldown: 1.5,
    range: 4.5,
    weight: 4,
    phases: [3],
    seq: OCELLUS_SEQS.slash,
    sound: OCELLUS_SOUNDS.slash,
    strikeAt: 0.4,
    radius: 3.2,
    cone: (100 * Math.PI) / 180,
    coneAlpha: 1,
    voids: { locId: VOID_POOL, every: 1.2, fit: 1.9 },
    impactSpotAnim: OCELLUS_SPOTS.shadowSlashSmall,
    scars: {
        count: 3,
        distance: 2.2,
        radius: 0.7,
        seconds: 4,
        interval: 0.5,
        damage: 2,
        spotAnim: OCELLUS_SPOTS.slashCracks,
    },
    impact: { shake: 0.2 },
};

// Cleave: the Blade raised high, and its lightning out along the floor, a strip 2 wide and 9 long.
// From its middle, 1.35 to be off it (0.34 s) against 1.0. It shatters the stepping stones it
// crosses (back 8 s later, STONES_BACK). Missed, his guard's down 2 s.
const CLEAVE: BossAttackDef = {
    name: "Cleave",
    windupSound: OCELLUS_SOUNDS.cleave,
    kind: "swing",
    damage: CLEAVE_DAMAGE,
    windup: 1,
    cooldown: 4,
    range: 9,
    weight: 2.5,
    phases: [3],
    seq: OCELLUS_SEQS.superiorSlash,
    sound: OCELLUS_SOUNDS.cleaveWhoosh,
    strikeAt: 0.5,
    line: { width: 2, length: 9 },
    voids: { locId: VOID_POOL, every: 1.5, fit: 2 },
    shatters: "stones",
    opens: EXPENDED,
    impact: {
        trail: { spotAnim: OCELLUS_SPOTS.cleaveLightning, fit: 1.2 },
        shake: 0.3,
    },
    message: "Off his Cleave's line! Missed, his guard's down.",
};

// A void bolt: his Blade's magic, fast and straight along where you stood as he began, the line
// shown; something to step for when he can't reach (phases 3 and 4's filler). A sidestep of 0.8,
// 0.2 s, against 0.8.
const VOID_BOLT: BossAttackDef = {
    name: "Void Bolt",
    sound: OCELLUS_SOUNDS.voidBolt,
    windupSound: OCELLUS_SOUNDS.orbSpawn,
    kind: "projectile",
    damage: VOID_BOLT_DAMAGE,
    windup: 0.8,
    cooldown: 1.5,
    range: 999,
    minRange: 4,
    weight: 2,
    phases: [3, 4],
    seq: OCELLUS_SEQS.unboundProjectile,
    windupSpotAnim: OCELLUS_SPOTS.magicCast,
    spotAnim: OCELLUS_SPOTS.magicBolt,
    impactSpotAnim: OCELLUS_SPOTS.magicImpact,
    speed: 16,
    radius: 0.45,
    wave: { reach: 30 },
};

// Unleash: he rises, and the quadrant you're on lights up end to end (the floor's bold warning:
// the real room's unleash glow, 4317-4320, is its diagonal wedge, not our quadrants, and 2.8k
// triangles) and shakes for 3 s, then falls
// for the rest of the fight (with any stones it leaves cut off). At most 6 tiles to a stone, the
// Heart or its gate: 1.5 s. An anchor thrown on it meanwhile (or standing there as it began)
// holds it: it cracks and stays. Twice a phase at most, never while only two stand. Slow to come
// down after: his guard's down 2 s.
// From an eighteenth of the way into phase 3 (50% of him), so not as it begins
const UNLEASH_FROM = hpLeft(2, 1 / 18);
const UNLEASH: BossAttackDef = {
    name: "Unleash",
    kind: "ground",
    damage: UNLEASH_DAMAGE,
    windup: 3,
    cooldown: 16,
    range: 999,
    weight: 1.5,
    phases: [3],
    whileHp: { below: UNLEASH_FROM },
    seq: OCELLUS_SEQS.unleashIn,
    windupSpotAnim: OCELLUS_SPOTS.unleash,
    windupSound: OCELLUS_SOUNDS.unleash,
    sound: OCELLUS_SOUNDS.unleashLands,
    ground: { spots: [], radius: 0 },
    unleash: {
        groups: QUADRANTS,
        keep: 2,
        most: 2,
        outSeq: OCELLUS_SEQS.unleashOut,
        anchoredMessage: "The Anchor holds the quadrant!",
    },
    opens: EXPENDED,
    shout: "Nothing will remain!",
    message: "He's unleashing the quadrant you're on: leave it, or anchor it!",
    impact: { shake: 0.6 },
};

// Soul Siphon: his hand out, and half your hitpoints torn out as a fragment, flung to the far side
// of the quadrant you're on (phase 3) or of the disc (phase 4). It drifts back to him at a tile and
// a half a second: fetch it for a tenth more than it took; reaching him, he heals ten times what
// it held. It can't be dodged, and never takes the last hitpoint.
const SOUL_SIPHON: BossAttackDef = {
    name: "Soul Siphon",
    sound: OCELLUS_SOUNDS.soulTorn,
    windupSound: OCELLUS_SOUNDS.soulSpawn,
    kind: "mark",
    damage: 0,
    windup: 1,
    // (12 till H8: it's what a careful player, the longer they last, has the most of to fetch back;
    // with the heaps' gap phase 3 was easy again)
    cooldown: 9,
    range: 999,
    weight: 1.5,
    phases: [3, 4],
    seq: OCELLUS_SEQS.soulStart,
    siphon: {
        share: 0.5,
        // A tenth more than it took (half till H11, a quarter in H11 till 0.40.1: a fetch the
        // fight rewards, design 16.18)
        back: 1.1,
        groups: [...QUADRANTS, ...ISLANDS, "stones", "seams", "heart"],
        // In phase 3, on the quadrant (or island) you're on, never across the Heart; off them (the
        // Heart, a stone) or with yours shaking, the nearest standing one you walk to (H11). Phase
        // 4's disc keeps the farthest of all.
        home: { groups: [...QUADRANTS, ...ISLANDS], nearest: QUADRANTS, phases: [3] },
        flight: 1,
        drift: 1.5,
        heal: 10,
        reach: 0.8,
        spotAnim: OCELLUS_SPOTS.soulIdle,
        flightSpotAnim: OCELLUS_SPOTS.soulSpawn,
        pickupSpotAnim: OCELLUS_SPOTS.soulRegain,
        bossSpotAnim: OCELLUS_SPOTS.soulToHim,
        message: "Your soul's torn out! Fetch it back before it drifts to him.",
    },
    shout: "Your soul is mine to read.",
};

// The void entities, one every 20 s, thrown onto a quadrant you're not on: a Rift that bursts 3
// tiles round 8 s after it lands (shoot it down first), and a Siphon whose beam heals him (stand
// across it to take it yourself, or shoot it)
const VOID_ENTITY = {
    kind: "summon" as const,
    damage: 0,
    windup: 0.8,
    cooldown: 20,
    range: 999,
    weight: 3,
    phases: [3],
    seq: OCELLUS_SEQS.unboundProjectile,
    castSpotAnim: OCELLUS_SPOTS.voidDrop,
    spaced: { group: "void", seconds: 20 },
};
const VOID_RIFT: BossAttackDef = {
    ...VOID_ENTITY,
    name: "Void Rift",
    windupSound: OCELLUS_SOUNDS.flareSpawn,
    sound: OCELLUS_SOUNDS.flareExplode,
    summon: {
        enemyId: "ocellus_void_rift",
        count: 1,
        thrown: { seconds: 1, onGroups: QUADRANTS },
    },
    message: "A Void Rift: shoot it down before it bursts!",
};
const VOID_SIPHON: BossAttackDef = {
    ...VOID_ENTITY,
    name: "Void Siphon",
    windupSound: OCELLUS_SOUNDS.flareSpawn2,
    sound: OCELLUS_SOUNDS.selfHeal,
    summon: {
        enemyId: "ocellus_void_siphon",
        count: 1,
        thrown: { seconds: 1, onGroups: QUADRANTS },
    },
    message: "A Void Siphon heals him: stand in its beam, or shoot it!",
};

// Hard mode's own (the design's 9): the Void Augmenter, thrown as the others are; while it's up
// his attacks come 15% quicker. Shoot it down.
const VOID_AUGMENTER: BossAttackDef = {
    ...VOID_ENTITY,
    name: "Void Augmenter",
    windupSound: OCELLUS_SOUNDS.voidBomb,
    sound: OCELLUS_SOUNDS.flareSpawn,
    hard: true,
    summon: {
        enemyId: "ocellus_void_augmenter",
        count: 1,
        thrown: { seconds: 1, onGroups: QUADRANTS },
    },
    message: "A Void Augmenter quickens him: shoot it down!",
};

// ---- Phase 4: Ascension (the design's 7.4) ----
//
// "Run." Everything but the Heart and the rings round it falls from the rim in, and he rises
// over the Heart, out of reach but for a quarter of every hit. Every 12 s the void takes the outer
// ring of what's left; your Anchor thrown near the point under him drags him down (4 s, guard
// down) and the ring last taken comes back. When the Heart goes, he's ascended. Meanwhile his
// chains crash on your tile, and the Blade's beam runs from under him through you.

const CHAIN_DAMAGE = 8;
const BEAM_DAMAGE = 16;
// H9: every this many of a chain's crashes is led (the second, fourth, sixth)
const CHAIN_LEAD_EVERY = 2;
const SHOCKWAVE_DAMAGE = 12;

// Void Chains: a chain circles over your tile and crashes, six times, 1.2 s apart, 0.7 round the
// tile's middle. A step of a tile (1.05 from its middle, 0.26 s) against 1.2. Each crash cracks
// its tile, and a cracked one falls.
const VOID_CHAINS: BossAttackDef = {
    name: "Void Chains",
    windupSound: OCELLUS_SOUNDS.chainWarn,
    kind: "ground",
    damage: CHAIN_DAMAGE,
    windup: 1.2,
    cooldown: 6,
    range: 999,
    weight: 3,
    phases: [4],
    seq: OCELLUS_SEQS.unboundIdleHigh,
    chain: { times: 5, windup: 1.2 },
    sound: OCELLUS_SOUNDS.chain,
    // and the Beam straight after the last crash: two things to read at once
    follow: { attack: "The Beam", delay: 0.2 },
    impactSpotAnim: OCELLUS_SPOTS.chainCrash,
    ground: {
        // H9 (a playtest: "keep running in circles"): every other crash is led, on where your way
        // takes you as it lands, so a fixed loop runs into it; stop, turn or go back
        spots: [{ shape: "tile", lead: { every: CHAIN_LEAD_EVERY, most: 4.5, least: 1.5 } }],
        radius: 0.8,
        spotAnim: OCELLUS_SPOTS.chainMark,
        rends: true,
    },
    message: "His chains crash on your tile, and on where you're going: watch for them!",
};

// The Beam: he points the Blade down at you, and a strip 1.6 wide runs from under him through
// you to the edge. 1.15 to be off it (0.29 s) against 1.2.
const THE_BEAM: BossAttackDef = {
    name: "The Beam",
    windupSound: OCELLUS_SOUNDS.swordGlow,
    kind: "swing",
    damage: BEAM_DAMAGE,
    windup: 1.2,
    cooldown: 3,
    range: 999,
    weight: 2,
    phases: [4],
    seq: OCELLUS_SEQS.unboundProjectile,
    windupSpotAnim: OCELLUS_SPOTS.magicCast,
    line: { width: 2, length: 16 },
    voids: { locId: VOID_POOL, every: 1.7, fit: 2 },
    sound: OCELLUS_SOUNDS.beam,
    impact: {
        trail: { spotAnim: OCELLUS_SPOTS.magicImpact, fit: 0.8 },
        shake: 0.3,
    },
    message: "Off the Blade's beam!",
};

// Void Shockwave (H9): dragged down, he drives the Blade into the floor where he lands (his
// unleash's end, 14861) and its void goes out round him, as phase 2's Discharge: shown on the
// floor 1 s (the Blade's discharge on him, 4305), then a ring 1 thick, 6 tiles a second, to the
// disc's edge from wherever he's drifted (9 out), with three gaps 35 degrees wide, you halfway
// between two of them. The Anchor's cost: into a gap (at 3 tiles, 2.5 round, 0.62 s, against 1 s
// and the ring's way out to you).
const VOID_SHOCKWAVE: BossAttackDef = {
    name: "Void Shockwave",
    windupSound: OCELLUS_SOUNDS.deflectFall,
    sound: OCELLUS_SOUNDS.fallStab,
    kind: "ground",
    damage: SHOCKWAVE_DAMAGE,
    windup: 1,
    cooldown: 0,
    range: 999,
    weight: 0,
    phases: [],
    seq: OCELLUS_SEQS.unleashOut,
    windupSpotAnim: OCELLUS_SPOTS.discharge,
    impactSpotAnim: OCELLUS_SPOTS.voidImpact,
    ground: { spots: [], radius: 0 },
    discharge: { from: 1.5, to: 9, speed: 6, width: 1, gaps: 3, gapWidth: 35 },
    voids: { locId: VOID_POOL, every: 0.8, fit: 1 },
    message: "Dragged down, he strikes back: into a gap of his shockwave!",
};

// ---- The Archive Guardian's havoc (the design's 16.2) ----
//
// Over the Archive's centre through phases 1 and 2, not a target (a prop that acts, its attacks
// marked as his): flying, it focuses its Hyper Beam on you every 12 s, and between beams pops
// mushrooms up round you; pinned by the Blade, roots crack the floor round it and it thrashes as
// the Archive falls apart. Its clocks stand still while he kneels or is stunned.

const HYPER_BEAM_DAMAGE = 20;
const MUSHROOM_DAMAGE = 6;
const VINES_DAMAGE = 8;
const THRASH_DAMAGE = 5;
// The Guardian over the centre: its beam starts at the centre piece's edge (so never at him
// under it), and its eye is about this high
const GUARDIAN_EDGE = 2.5;
const GUARDIAN_EYE = 4;
// Ocellus is never nearer the Archive's middle than this (the centre's the Guardian's: its 5 by 5,
// corner to corner 3.5 from its middle, his 1.5 and a little): design 16.10
const GUARDIAN_KEEP_OFF = 5.5;

// Hyper Beam: "The Guardian focuses on you". A thin red line from it to you, following you 1.4 s,
// then held 0.6 s, its strip shown (1.4 across): off it, 0.7 and the Archivist's 0.35, 0.26 s at
// his pace, under the hold less a reaction. Then it fires: the cache's own beam (its enrage, 4204:
// the charge round its eye through the warning, then its beam), turned down the line, nothing
// stopping it, through Ocellus too: in it, he takes 6% of his hitpoints and his guard drops 2 s.
// What it hits is what's drawn of it over the floor (the probe in plans' h2b/beamsweep.ts, played
// at the floor as on the Guardian): out of the floor by it as it fires, then swept out along the
// floor, to 10 tiles in 0.54 s, 17 in 0.6, 24 in 0.9, its near end lifting from 0.9 s, gone at
// 1.2 s; its middle 1 to 1.4 across. 20 to whoever's in it, once. The tiles it sweeps over crack,
// fall 3 s later and are back 10 s after (the floor's, as his earth's). Its pose its enrage's.
const HYPER_BEAM_FIRE_FRAME = 291;
const HYPER_BEAM: BossAttackDef = {
    name: "Hyper Beam",
    sound: GUARDIAN_SOUNDS.beamFire,
    windupSound: GUARDIAN_SOUNDS.beamCharge,
    kind: "ground",
    damage: HYPER_BEAM_DAMAGE,
    windup: 2,
    cooldown: 0,
    range: 999,
    weight: 0,
    phases: [],
    ground: { spots: [], radius: 0.7 },
    beam: {
        lock: 1.4,
        hold: 0.6,
        from: GUARDIAN_EDGE,
        reach: ARCHIVE_SPAN,
        width: 1.4,
        boss: { share: 0.06, open: EXPENDED },
        pose: "enraged",
        spotAnim: GUARDIAN_SPOTS.enraged,
        fireFrame: HYPER_BEAM_FIRE_FRAME,
        // Its frames 291 to 351, every 3 as baked, where some of it's over the floor
        sweep: [
            { ticks: 0, tail: 0, front: 3.5 },
            { ticks: 6, tail: 0, front: 4.5 },
            { ticks: 15, tail: 0, front: 7.5 },
            { ticks: 21, tail: 0, front: 8.5 },
            { ticks: 27, tail: 0, front: 10 },
            { ticks: 30, tail: 0, front: 17 },
            { ticks: 42, tail: 0, front: 21 },
            { ticks: 45, tail: 1.5, front: 24 },
            { ticks: 51, tail: 9, front: 24 },
            { ticks: 57, tail: 16, front: 18 },
            { ticks: 60, tail: 16, front: 18 },
        ],
        message: "The Guardian focuses on you: off its line! Put him in it.",
    },
    impactSpotAnim: GUARDIAN_SPOTS.rangedHit,
    impact: { shake: 0.3 },
};

// Mushrooms: three pop up round you (TFA_GUARDIAN_MUSHROOM_SPAWN, its pop played once), 1 tile
// round each, one over where you stand, bursting 3 s later: 6, and your run slowed 2 s. Walk out.
const MUSHROOMS: BossAttackDef = {
    name: "Mushrooms",
    sound: GUARDIAN_SOUNDS.specialProjectiles,
    windupSound: GUARDIAN_SOUNDS.specialPrep,
    kind: "ground",
    damage: MUSHROOM_DAMAGE,
    windup: 3,
    cooldown: 0,
    range: 999,
    weight: 0,
    phases: [],
    ground: {
        spots: [{ shape: "ring", count: 3, distance: 1, around: "player" }],
        radius: 1,
        locId: GUARDIAN_MUSHROOM,
        once: true,
        asIs: true,
        alpha: 1,
        fit: 1.4,
        edge: true,
    },
    impactSpotAnim: GUARDIAN_SPOTS.rangedHit,
    effect: {
        kind: "drowsy",
        id: "guardian_spores",
        name: "Spores: slowed",
        iconObjId: FAIRY_MUSHROOM,
        moveSpeed: -0.35,
        bossInterval: 1,
        seconds: 2,
    },
};

// Vines: pinned, its roots crack the floor round the centre, 2 to 4 squares of 3 by 3 (one by
// you when you're near), glowing 1.2 s, then up (its spawn's vines): 8. From a square's middle,
// 1.85 to be out of it, 0.46 s, under 1.2 less a reaction. Keep off the centre, or step out.
const VINES: BossAttackDef = {
    name: "Vines",
    sound: GUARDIAN_SOUNDS.vinesImpact,
    windupSound: GUARDIAN_SOUNDS.vinesDig,
    kind: "ground",
    damage: VINES_DAMAGE,
    windup: 1.2,
    cooldown: 0,
    range: 999,
    weight: 0,
    phases: [],
    ground: {
        spots: [{ shape: "middle", count: 2, most: 4, near: 3.5, far: 7, square: 3 }],
        radius: 1.5,
        spotAnim: GUARDIAN_SPOTS.spawn,
        alpha: 1,
        edge: true,
    },
    // and as they hit, the vines standing a moment (its spawn's end)
    impactSpotAnim: GUARDIAN_SPOTS.spawnEnd,
    impact: { shake: 0.1 },
};

// Thrash: as a piece of the Archive falls, it heaves against the Blade, and a shockwave goes out
// from the centre, 1 thick, 5 tiles a second, to 9 out, with gaps (one where each hand will be,
// as the Discharge's); its way and gaps shown 1 s first. In a gap, or beyond 9, it passes you.
const THRASH: BossAttackDef = {
    name: "Thrash",
    sound: GUARDIAN_SOUNDS.slam,
    windupSound: GUARDIAN_SOUNDS.meleePrep,
    kind: "ground",
    damage: THRASH_DAMAGE,
    windup: 1,
    cooldown: 0,
    range: 999,
    weight: 0,
    phases: [],
    ground: { spots: [], radius: 0 },
    discharge: { from: GUARDIAN_EDGE, to: 9, speed: 5, width: 1, gaps: 4, gapWidth: 40 },
    // The void heaved out of the Blade (H8, as the Discharge's)
    voids: { locId: VOID_POOL, every: 0.8, fit: 1 },
    impact: { shake: 0.25 },
    message: "The Guardian thrashes: into a gap of its shockwave, or beyond it!",
};

// The Guardian (OCELLUS_GUARDIAN_PROP): flying over the centre in phase 1, pinned there by the
// Blade in phase 2, gone from phase 3 (the fight's in the Vault). As phase 2's threshold begins,
// the Blade falls out of the sky (0.8 s in, over 0.7 s, from 14 tiles up) onto it, and it's
// slammed down (14747, then 14746 held), the root fire round it (4281)
const ARCHIVE_GUARDIAN: BossHazardActorDef = {
    name: "The Archive Guardian",
    prop: OCELLUS_GUARDIAN_PROP.id!,
    eye: GUARDIAN_EYE,
    keepsOff: GUARDIAN_KEEP_OFF,
    phases: [
        {
            phase: 1,
            state: "flying",
            pose: "fly",
            attacks: [
                { attack: HYPER_BEAM.name, interval: 12, delay: 6 },
                { attack: MUSHROOMS.name, interval: 12, delay: 12, pose: "special" },
            ],
        },
        {
            phase: 2,
            state: "pinned",
            pose: "ground",
            attacks: [{ attack: VINES.name, interval: 10, delay: 4 }],
        },
    ],
    pin: {
        phase: 2,
        fall: 0.8,
        drop: 0.7,
        height: 14,
        pose: "land",
        spotAnims: [OCELLUS_SPOTS.rootFire],
        shake: 0.6,
        message: "The Blade falls from the sky and pins the Guardian!",
        sound: OCELLUS_SOUNDS.swordImpact,
    },
};

// Phase 2's collapse (BossPhasesDef collapse): the Archive trembling, and a quadrant or straight
// going every 15 s (from 8 s in), its real collapse and its warning (the floor's 3 s, a
// straight's outer bands later), sooner as his hitpoints go: four of the eight, about half, by
// the phase's end. The Guardian thrashes as each goes (its ring out as the piece falls).
const ARCHIVE_COLLAPSE: BossCollapseDef = {
    pieces: [...CORNERS.map((c) => `a_slice_${c}`), ...SEAMS.map((s) => `a_straight_${s}`)],
    first: 10,
    every: 16,
    apart: 8,
    most: 4,
    attack: THRASH.name,
    attackAt: 2,
    shake: 0.08,
    shakeEvery: 4,
    message: "The Archive's falling apart!",
};

// ---- The chase (the design's 16.3): through the Rift after him ----
//
// At phase 2's end he opens a portal and steps through, and you're taken after him into the Rift:
// a way of islands through the void, forking twice (a long way round and a short way across,
// with more debris falling on it), to the portal out to the Vault. Timed, not fought: his bar
// reads "Pursue" and holds. Each island shakes as you step on it and falls 2 s later (1.6 s on
// hard), and they fall behind you on a timer too, so there's no waiting. Debris falls ahead of
// you, its shadow growing a second, and the tile it lands on goes; he stands ahead on an island,
// moving on as you near him, and throws a volley back at you now and then. The Anchor holds an
// island 4 s. Falling is a loss; the portal, a white flash, and the Vault (phase 3).

const DEBRIS_DAMAGE = 8;
// Debris: a chunk of the Archive falling out of the void onto a tile ahead of you, its shadow
// growing 1 s (the debris's short fall, 4347, coming down into it as it lands), 8 if you're under
// it, and the tile falls 0.5 s later. From its middle, 1 tile and a little to be out (0.25 s).
const RIFT_DEBRIS: BossAttackDef = {
    name: "Rift Debris",
    sound: OCELLUS_SOUNDS.rockFall,
    kind: "ground",
    damage: DEBRIS_DAMAGE,
    windup: 1,
    cooldown: 0,
    range: 999,
    weight: 0,
    phases: [],
    ground: { spots: [], radius: 0.6, shadow: "soft" },
    impact: { shake: 0.12 },
};

// Parting Volley: from the island he's on ahead, three of his bolts back at you, 0.35 s apart,
// each aimed afresh, after 1 s (his cast), 4 each. Across them, not into them: a sidestep of 0.75
// (0.19 s). Four of his rift's 6 took the careful bot, with phase 2's wear on it, in 1 of 6 chases
const PARTING_DAMAGE = 4;
const PARTING_VOLLEY: BossAttackDef = {
    name: "Parting Volley",
    sound: OCELLUS_SOUNDS.magicProjectile,
    windupSound: OCELLUS_SOUNDS.magicLaunch,
    kind: "pattern",
    damage: PARTING_DAMAGE,
    windup: 1,
    cooldown: 0,
    range: 999,
    weight: 0,
    phases: [],
    spotAnim: OCELLUS_SPOTS.riftBolt,
    windupSpotAnim: OCELLUS_SPOTS.charge,
    pattern: {
        shape: "spread",
        count: 1,
        volleys: 3,
        interval: 0.35,
        speed: 10,
        range: 18,
        radius: 0.4,
        track: true,
        arc: 0,
        bright: 0.4,
    },
};

// The Rift's wave (H6, Dynny: "the tiles should be falling immediately as a wave instead of one
// full platform at a time"): from the start's back a second in, its front along the way as it's
// walked at 3.1 tiles a second, quicker by 0.035 each second to 3.7 (the Archivist's 4; hard mode
// 3.35 to 3.85), each tile shaking 0.6 s before it gets there, and never more than 4 tiles along
// the way behind you (H8, Dynny: at its own pace it fell out of sight behind you in a few seconds
// and was no threat; pulled up behind you, it's always on screen, and a second stood still is a
// fall). A short way's debris is twice as often; an anchor holds the way 2.5 tiles round it 4 s
const OCELLUS_CHASE: BossChaseDef = {
    place: "rift",
    status: "Pursue",
    message: "After him through the Rift! It's falling away behind you: keep ahead of it!",
    shout: "You will not follow where I go!",
    exit: {
        seconds: 2.6,
        seq: OCELLUS_SEQS.teleportOut,
        at: 0.8,
        spotAnim: OCELLUS_SPOTS.teleportOut,
        flash: "#b468ff",
    },
    wave: {
        delay: 1,
        speed: 3.1,
        accel: 0.035,
        top: 3.7,
        shake: 0.6,
        behind: 4,
        hard: { speed: 3.35, top: 3.85 },
    },
    debris: {
        attack: RIFT_DEBRIS.name,
        every: 1.5,
        most: 3,
        ahead: [2.5, 6.5],
        fall: 0.5,
        shortRubble: 2,
        spotAnim: OCELLUS_SPOTS.debrisIdle,
        spotTicks: 60,
    },
    leave: 9,
    teleport: {
        outSeq: OCELLUS_SEQS.teleportOut,
        inSeq: OCELLUS_SEQS.teleportIn,
        out: OCELLUS_SPOTS.teleportOut,
        in: OCELLUS_SPOTS.teleportIn,
        seconds: 0.8,
        sound: OCELLUS_SOUNDS.teleport,
    },
    volley: { attack: PARTING_VOLLEY.name, every: 8, first: 2.5, range: [5, 15] },
    hold: 4,
    holdRadius: 2.5,
    // Facing back up the way, north
    portal: {
        ...world(ARCHIVE_HEART.rift.portal),
        nx: 0,
        ny: 1,
        reach: 1.2,
        flash: "#ffffff",
    },
    cause: "rift",
};

const ATTACKS: BossAttackDef[] = [
    EARTH,
    WATER,
    KEEPERS_STEP,
    RENDING_CHARGE,
    RENDING_CHARGE_DIAGONAL,
    RENDING_CHARGES,
    SEAL,
    THE_HAND,
    RIFT_VOLLEY,
    DISCHARGE,
    SHADOW_SLASH,
    CLEAVE,
    VOID_BOLT,
    UNLEASH,
    SOUL_SIPHON,
    VOID_RIFT,
    VOID_SIPHON,
    VOID_AUGMENTER,
    VOID_CHAINS,
    THE_BEAM,
    VOID_SHOCKWAVE,
    HYPER_BEAM,
    MUSHROOMS,
    VINES,
    THRASH,
    RIFT_DEBRIS,
    PARTING_VOLLEY,
];

// The Anchor (MapDef.fight.ability): the Guthixian anchor thrown down where you stand, every 10 s,
// for 6. No tile within 2 of it falls while it stands (it cracks), and Ocellus within 4 of it as it
// lands (5 while his guard's down) is caught by its chain: stunned 2.5 s, his guard down, then not
// stunned again for 8 s (BossDef.guard stunGrace), only his guard dropped.
export const OCELLUS_ANCHOR: FightAbilityDef = {
    id: "anchor",
    name: "Anchor",
    damage: 0,
    reach: 4,
    openReach: 5,
    cooldown: 10,
    iconObjId: ANCHOR_ICON,
    // Bent down to set it in the floor (the bury's), with his expend's crash as it lands
    playerSeq: ANCHOR_SEQ,
    sound: OCELLUS_SOUNDS.anchor,
    guide: true,
    guideText: [
        "The Anchor holds the floor round it, and binds Ocellus if he's close.",
        "to throw it where you stand.",
    ],
    anchor: {
        locId: ANCHOR_LOC,
        seconds: 6,
        hold: 2,
        stun: 2.5,
        chainSpotAnim: OCELLUS_SPOTS.entangleLoop,
        land: { spots: [{ spotAnim: 2699, fit: 1.5 }], shake: 0.25 },
    },
};

// The arrival in the Vault, after the chase (the design's 16.4, 16.11): a cut-scene of 5.6 s, you
// held where you land and untouchable, the camera leaning to the Heart. 0.4 s in, the Guardian
// falls out of the sky with the Blade still in it, from 18 tiles up over a second, onto the Heart:
// it's slammed down (14747), the root fire round it (4281), debris thrown off (4347), the camera
// shaking, and Ascension starts with phase 3's name (the crash's line its one toast). At 2.4 s it
// goes up: its death (14749, from 3 s in: its collapse), his explosion on it and its floor's four
// bursts round it (4261, 4262 to 4265), a flash, and it bursts twice more as it goes (2.85 s and
// 3.3 s); it's gone at 3 s and the Blade stands in the wreck. He steps out of his portal (4271
// opening at 2.8 s, out at 3.2 s, his teleport in 14813 and 4267) and walks to it. Then the
// Pull, 6 s: he drags the Blade out of the wreck, his guard down (double damage), nothing of his
// own. Anchored then, he's bound 4 s more, stunned; not, his first Unleash comes quick (2.2 s,
// not its 3). Then the Sundering, as before, the Blade in his hand as his new form comes.
const VAULT_ARRIVAL: BossArrivalDef = {
    seconds: 5.6,
    pan: { scene: 0.75, pull: 0.3 },
    props: [VAULT_GUARDIAN_PROP.id!, VAULT_BLADE_PROP.id!],
    fall: { at: 0.4, seconds: 1, height: 18, pose: "ground" },
    crash: {
        pose: "land",
        spotAnims: [OCELLUS_SPOTS.rootFire],
        debris: { spotAnim: OCELLUS_SPOTS.debrisIdle, count: 4, out: 3.6 },
        shake: 0.8,
        message: "The Guardian crashes into the Vault, the Blade still in it!",
        sound: GUARDIAN_SOUNDS.deathLand,
    },
    explode: {
        at: 2.4,
        pose: "death",
        from: 3,
        spotAnims: [
            { spotAnim: OCELLUS_SPOTS.chainCrash, fit: 3.5 },
            { spotAnim: OCELLUS_SPOTS.explode, fit: 3 },
            { spotAnim: OCELLUS_SPOTS.rootFire },
            ...OCELLUS_SPOTS.explodeFloor.map((spotAnim) => ({ spotAnim })),
        ],
        shake: 1,
        flash: "#d8ffc4",
        goneAt: 3,
        sound: OCELLUS_SOUNDS.explosion,
        // its wreckage thrown out onto the Heart's corners (ARCHIVE_HEART_RUBBLE)
        rubble: true,
        // and twice more as the wreck goes, wider then smaller, so the blast holds through its
        // fall (4339's shards are 0.6 s): 2.4 to 3.9 s of it
        again: [
            {
                at: 2.85,
                spotAnims: [
                    { spotAnim: OCELLUS_SPOTS.chainCrash, fit: 4.6 },
                    { spotAnim: OCELLUS_SPOTS.rootFire },
                ],
                shake: 0.6,
                sound: OCELLUS_SOUNDS.explosion2,
            },
            {
                at: 3.3,
                spotAnims: [{ spotAnim: OCELLUS_SPOTS.chainCrash, fit: 2.8 }],
                shake: 0.3,
                sound: OCELLUS_SOUNDS.explosion3,
            },
        ],
    },
    appear: {
        open: 2.8,
        at: 3.2,
        from: 5,
        seq: OCELLUS_SEQS.teleportIn,
        spotAnim: OCELLUS_SPOTS.teleportIn,
        walk: 2.8,
        // (2.8 till H7: his side was over the south-west corner's rubble)
        beside: 2.2,
        sound: OCELLUS_SOUNDS.teleport,
    },
    pull: {
        prop: VAULT_BLADE_PROP.id!,
        seconds: 6,
        seq: OCELLUS_SEQS.reachingTransform,
        spotAnim: OCELLUS_SPOTS.rootFire,
        sound: OCELLUS_SOUNDS.pullSword,
        shout: "Come to me!",
        message: "He's dragging the Blade out of the wreck: his guard's down! Anchor him there.",
        bind: 4,
        boundMessage: "Anchored to the wreck! He's bound, and his Unleash will come slowly.",
        quick: 2.2,
    },
};

// Ocellus (16674), the Keeper, on the Heart: four phases by his hitpoints (the design's 7), a full
// bar each, a pause at each threshold (2.4 s, or the phase's own), each a little quicker. His
// hitpoints are set by the GOD=1 bot's whole fight (the design's 9): OCELLUS_PHASE_HITPOINTS.
export const OCELLUS_HITPOINTS = OCELLUS_PHASE_HITPOINTS.reduce((a, b) => a + b, 0);
export const OCELLUS_BLADE_ID = "ocellus_blade";

// The Blade's charge (EnemyDef.charge): your bolts give what they'd have hit for, his rift bolts
// that stop on it three times a bolt of yours (the crossbows' about 35 with the shop's every
// upgrade). Full, it throws him off: stunned 4 s, guard down, and 6% of his hitpoints. About two a
// phase played well.
const BLADE_FULL = 1500;
const BLADE_BULLET = 105;

// His forms (EnemyDef.looks): the Keeper, then reaching for the Blade, each with what it plays,
// every one made for that form's skeleton (OCELLUS_SKELETONS; a move of the Keeper's played on the
// reaching form disfigured him, H6). A move a form hasn't got plays its idle (GameView): on the
// reaching form, phase 2's Earth, Keeper's Step, the volleys, the lash's stun and the chase's
// teleports, as the real fight's phase 2 has him stand
const KEEPER_SEQS = [
    OCELLUS_SEQS.keeperIdle,
    OCELLUS_SEQS.keeperWalk,
    OCELLUS_SEQS.projectile,
    OCELLUS_SEQS.charge,
    OCELLUS_SEQS.expend,
    OCELLUS_SEQS.teleportOut,
    OCELLUS_SEQS.teleportIn,
    OCELLUS_SEQS.transformation,
];
const REACHING_SEQS = [
    OCELLUS_SEQS.reachingIdle,
    OCELLUS_SEQS.reachToUnbound,
    OCELLUS_SEQS.reachingTransform,
];
const UNBOUND_SEQS = [
    OCELLUS_SEQS.unboundIdle,
    OCELLUS_SEQS.unboundIdleHigh,
    OCELLUS_SEQS.unboundWalk,
    OCELLUS_SEQS.unboundTransform,
    OCELLUS_SEQS.slash,
    OCELLUS_SEQS.superiorSlash,
    OCELLUS_SEQS.unboundProjectile,
    OCELLUS_SEQS.soulStart,
    OCELLUS_SEQS.unleashIn,
    OCELLUS_SEQS.unleashOut,
    OCELLUS_SEQS.death,
];

// The floor's rings in phase 4 (BossPhasesDef rings): the disc 5.5 out from the Heart's middle,
// then a ring a tile wide at a time, every 12 s, and last the Heart. Nothing done, it's gone in
// 48 s.
const RING_RADII = [5.5, 4.5, 3.5, 0];
// H9: up, he drifts 1 tile a second towards the far side of the disc from you, 3 out from the
// Heart's middle (or 1.5), over floor that holds 2 tiles round him (as the rings go, nearer the
// Heart), a point chosen afresh every 3 s
const LIFT_DRIFT = { speed: 1, radius: 3, every: 3, margin: 2, turns: 12 };

// The Sundering: the seams shake from 1.6 s into his change and fall as he takes his form (4.6
// s), for good: our tiles of them, and each straight cracking through it and collapsing from the
// Heart out, band by band as its collapse runs (the outer bands a little later, never sooner)
const SUNDERING_AT = 1.6;
// and the four go one after another round the Heart, this long apart (four collapsing at once
// were over a phone's budget; 0.4 apart, two in view together still were, 67k: design 16.12),
// the last still gone inside his threshold (7.1 s of 7.4); later is a longer warning, never a
// shorter one
const SUNDERING_ROUND = 0.6;
const SUNDERING: FloorActionDef[] = [
    { kind: "drop", group: "seams_ours", forever: true, delay: SUNDERING_AT },
    ...SEAMS.flatMap((s, k) =>
        ARCHIVE_STRAIGHT_BANDS.map(
            (at, band): FloorActionDef => ({
                kind: "drop",
                group: `straight_${s}_${band}`,
                forever: true,
                delay:
                    Math.round(
                        (SUNDERING_AT + k * SUNDERING_ROUND + at - ARCHIVE_STRAIGHT_BANDS[0]) * 100,
                    ) / 100,
            }),
        ),
    ),
];

// An island stayed on 6 s starts to go, its shelves shedding debris, and goes 3 s later (the
// design's 8): the gates are a way across, not somewhere to hide
const ISLANDS_DEVOURED = {
    groups: CORNERS.map((c) => `island_${c}`),
    after: 6,
    warn: EARTH_FALL,
    spotAnim: OCELLUS_SPOTS.debris,
    message: "He devours an island you stay on: don't linger!",
};

export const OCELLUS_ENEMIES: EnemyDef[] = [
    {
        id: OCELLUS_ID,
        name: "Ocellus",
        npcId: OCELLUS_NPCS.keeper,
        idleSeq: OCELLUS_SEQS.keeperIdle,
        walkSeq: OCELLUS_SEQS.keeperWalk,
        attackSeq: OCELLUS_SEQS.projectile,
        deathSeq: OCELLUS_SEQS.death,
        hp: OCELLUS_HITPOINTS,
        damage: 0,
        looks: [OCELLUS_NPCS.keeper, OCELLUS_NPCS.reaching, OCELLUS_NPCS.unbound],
        lookSeqs: [KEEPER_SEQS, REACHING_SEQS, UNBOUND_SEQS],
        // He keeps to the Heart and the rim, by his steps, till he takes up the Blade (phase 3's
        // walk)
        speed: 0,
        radius: 1.5,
        xp: 0,
        knockbackResist: 1,
        solid: true,
        sounds: { attack: -1, hit: -1, death: OCELLUS_SOUNDS.death },
        spawnMessage: "Ocellus awaits.",
        boss: {
            attackInterval: 1.2,
            attacks: ATTACKS,
            enrage: { message: "" },
            // His death plays out (14872), the Blade falling into the Heart, and the floor comes
            // back from the Heart out: the Archive kept
            fallSeconds: 6,
            fallRebuild: 4.5,
            fallSpotAnims: [OCELLUS_SPOTS.death, OCELLUS_SPOTS.swordDrop],
            // Never leashed (his spells reach the whole platform), and never back to the middle:
            // his charges are cast from where he stands (design 16.10)
            leash: { distance: 999, keep: 0 },
            look: {
                title: "#9cf08a",
                subtitle: "#c9b0ff",
                edge: null,
                vignette: null,
                // Leaning further than most: he stands off, round the rim
                lean: { share: 0.45, max: 5, phone: 3.5 },
                dark: [8, 4, 18],
            },
            // The Archive Guardian's havoc in phases 1 and 2 (the design's 16.2)
            hazardActor: ARCHIVE_GUARDIAN,
            // The Hooded Figure on the Heart (16672: his own model) becomes him as you come in
            intro: {
                seconds: 5,
                riseAt: 0.2,
                seq: OCELLUS_SEQS.transformation,
                // A Hooded Figure on the Heart (16672: his own model), until he changes
                before: { title: "Hooded Figure", until: 2.4 },
                title: "Ocellus",
                subtitle: "The Archive's Heart",
                distance: OCELLUS_START_DISTANCE,
                alone: true,
                atMiddle: true,
                // Off the Guardian's centre, between it and you (design 16.10)
                offMiddle: GUARDIAN_KEEP_OFF + 0.5,
                holds: true,
                faces: true,
                // The camera on him as he changes, and back to you as the bridge goes
                pan: { from: 3.4, over: 1.4 },
            },
            guard: {
                damage: GUARD_DAMAGE,
                stun: 2.5,
                // The stars of a stunned head, over his
                stunSpotAnim: 80,
                stunHeight: 4.5,
                stunGrace: 8,
                resistShout: "You cannot hold me!",
            },
            phases: {
                phases: [
                    {
                        until: hpLeft(0, 1),
                        status: "The Keeper",
                        opener: "The seal",
                        look: {
                            variant: 0,
                            idleSeq: OCELLUS_SEQS.keeperIdle,
                            walkSeq: OCELLUS_SEQS.keeperWalk,
                        },
                    },
                    // He reaches for the Blade, and it falls out of the sky onto the Guardian,
                    // pinning it to the centre (ARCHIVE_GUARDIAN pin): he can't pull it out
                    {
                        until: hpLeft(1, 1),
                        status: "The Blade",
                        tempo: BLADE_TEMPO,
                        look: { variant: 1, idleSeq: OCELLUS_SEQS.reachingIdle },
                        threshold: {
                            seconds: 3.6,
                            seq: OCELLUS_SEQS.reachingTransform,
                            shout: "The Blade is mine to take!",
                            sound: OCELLUS_SOUNDS.reach,
                            spotAnim: OCELLUS_SPOTS.reachTransform,
                            impact: { shake: 0.4 },
                        },
                        // In the Archive, which has no islands: the gates are the Vault's, from
                        // phase 3
                        stands: OCELLUS_BLADE_ID,
                        // Off the pinned Guardian, its centre its own (design 16.10)
                        standsBeside: GUARDIAN_KEEP_OFF + 0.5,
                        collapse: ARCHIVE_COLLAPSE,
                        hands: [
                            { attack: "The Hand" },
                            { attack: "The Hand", turn: 180, below: SECOND_HAND_FROM },
                        ],
                    },
                    // The Sundering: the root arm grows, he takes up the Blade, and its first
                    // swing drops the seams (they shake from 1.6 s and fall as he changes); two
                    // islands go with them. He walks after you from now.
                    // In the Vault from here, after the chase through the Rift (OCELLUS_CHASE)
                    {
                        until: hpLeft(2, 1),
                        status: "Unbound",
                        chase: OCELLUS_CHASE,
                        place: "vault",
                        // The Guardian's fall into the Vault, and the Pull (VAULT_ARRIVAL)
                        arrival: VAULT_ARRIVAL,
                        tempo: UNBOUND_TEMPO,
                        // Ascension from here, as in OSRS: he takes up the Blade
                        music: "Ascension",
                        // The room darker as the floor goes (the void's light from the holes)
                        light: 0.62,
                        walk: UNBOUND_WALK,
                        look: {
                            variant: 2,
                            idleSeq: OCELLUS_SEQS.unboundIdle,
                            walkSeq: OCELLUS_SEQS.unboundWalk,
                        },
                        threshold: {
                            seconds: 7.4,
                            seq: OCELLUS_SEQS.reachToUnbound,
                            form: 4.6,
                            formSeq: OCELLUS_SEQS.unboundTransform,
                            shout: "At last, it answers me!",
                            sound: OCELLUS_SOUNDS.arm,
                            spotAnim: OCELLUS_SPOTS.armGlow,
                            impact: { shake: 0.5 },
                            floor: SUNDERING,
                            devour: { count: 2, delay: 1.6 },
                        },
                        gates: true,
                        devours: ISLANDS_DEVOURED,
                    },
                    // Obliteration: "Run." All but the Heart's disc falls from the rim in, and he
                    // rises over it; the void's rings from then
                    {
                        status: "Ascension",
                        tempo: 0.8,
                        light: 0.5,
                        walk: 0,
                        look: { variant: 2, idleSeq: OCELLUS_SEQS.unboundIdleHigh },
                        threshold: {
                            seconds: 4.5,
                            seq: OCELLUS_SEQS.unleashIn,
                            shout: "Run.",
                            sound: OCELLUS_SOUNDS.unleash,
                            spotAnim: OCELLUS_SPOTS.unleash,
                            impact: { shake: 0.7 },
                        },
                        rings: {
                            radii: RING_RADII,
                            every: 12,
                            warn: 3,
                            obliterate: 5,
                            keepLost: QUADRANTS,
                            cause: "ascension",
                            // A ring every 10 s on hard mode
                            hardEvery: 10,
                            spotAnim: OCELLUS_SPOTS.debris,
                            message: "The Heart's going! Drag him down!",
                        },
                        lift: {
                            height: 2.5,
                            share: 0.2,
                            reach: 5,
                            seconds: 4,
                            message: "Dragged down! The void gives back a ring.",
                            shout: "No!",
                            spotAnim: OCELLUS_SPOTS.entangle,
                            // H9: he floats round the disc, away from you, not still over the
                            // Heart: get under him to drag him down (LIFT_DRIFT); and landing,
                            // he strikes back
                            drift: LIFT_DRIFT,
                            land: VOID_SHOCKWAVE.name,
                        },
                    },
                ],
                threshold: {
                    seconds: 2.4,
                    seq: OCELLUS_SEQS.expend,
                    shout: "I will take His place!",
                },
                // The bridge and the islands are off the platform's square
                confine: false,
                barPerPhase: true,
                shieldMessage: "",
                blastMessage: "",
            },
        },
    },
    // The Blade (16683), standing in the Heart through phase 2: it can't be hurt, only charged
    {
        id: OCELLUS_BLADE_ID,
        name: "The Blade",
        npcId: OCELLUS_NPCS.blade,
        // Its npc's idle (14946) is the Blade's fall at his death: played, it lies on the floor.
        // Unanimated, it stands, drawn as big as that animation makes it
        idleSeq: -1,
        walkSeq: -1,
        scale: 2.3,
        attackSeq: -1,
        deathSeq: -1,
        hp: 1,
        damage: 0,
        speed: 0,
        radius: 0.8,
        xp: 0,
        knockbackResist: 1,
        stationary: true,
        solid: true,
        sounds: { attack: -1, hit: -1, death: -1 },
        // Up out of the Heart in its root fire
        spawnSpotAnim: OCELLUS_SPOTS.rootFire,
        charge: {
            full: BLADE_FULL,
            bullet: BLADE_BULLET,
            share: 0.06,
            stun: 4,
            shout: "It is mine!",
            // Its discharge on it, and lashed out to him wherever he stands, the root fire on him:
            // he isn't brought to it (the centre's the Guardian's, design 16.10)
            spotAnim: OCELLUS_SPOTS.discharge,
            lash: {
                spotAnim: OCELLUS_SPOTS.discharge,
                gap: 1.2,
                height: 1.2,
                fit: 1.1,
                hitSpotAnim: OCELLUS_SPOTS.rootFire,
                sound: OCELLUS_SOUNDS.crackle,
            },
            message: "He can't pull the Blade out of the Guardian! It lashes out at him.",
            seq: OCELLUS_SEQS.expend,
        },
    },
    // The void entities (16678, 16679), thrown onto a quadrant: the Rift bursts 3 round in 8 s
    // unless it's shot down; the Siphon's beam heals him unless it's stood across or shot down
    {
        id: "ocellus_void_rift",
        name: "Void Rift",
        npcId: OCELLUS_NPCS.voidRift,
        idleSeq: OCELLUS_SEQS.voidRiftIdle,
        walkSeq: OCELLUS_SEQS.voidRiftIdle,
        attackSeq: -1,
        deathSeq: -1,
        hp: 60,
        damage: 0,
        speed: 0,
        radius: 0.6,
        xp: 0,
        knockbackResist: 1,
        stationary: true,
        healthBar: true,
        sounds: { attack: -1, hit: -1, death: OCELLUS_SOUNDS.soulGone },
        spawnSpotAnim: OCELLUS_SPOTS.voidImpact,
        bursts: {
            shootable: true,
            fuse: 9,
            damage: RIFT_BURST_DAMAGE,
            radius: 3,
            sound: OCELLUS_SOUNDS.flareExplode,
        },
    },
    {
        id: "ocellus_void_siphon",
        name: "Void Siphon",
        npcId: OCELLUS_NPCS.voidSiphon,
        idleSeq: OCELLUS_SEQS.voidSiphonIdle,
        walkSeq: OCELLUS_SEQS.voidSiphonIdle,
        attackSeq: -1,
        deathSeq: -1,
        hp: 80,
        damage: 0,
        speed: 0,
        radius: 0.6,
        xp: 0,
        knockbackResist: 1,
        stationary: true,
        healthBar: true,
        sounds: { attack: -1, hit: -1, death: OCELLUS_SOUNDS.soulGone },
        spawnSpotAnim: OCELLUS_SPOTS.voidImpact,
        siphons: { heal: 20, width: 1.2, playerHeal: 1, spotAnim: OCELLUS_SPOTS.voidHeal },
        // Gone by itself 16 s after it lands (a burst of nothing)
        bursts: { shootable: true, fuse: 17, damage: 0, radius: 0 },
    },
    // Hard mode's Void Augmenter (16680): while it's up his attacks come 15% quicker; gone by
    // itself 16 s after it lands
    {
        id: "ocellus_void_augmenter",
        name: "Void Augmenter",
        npcId: OCELLUS_NPCS.voidAugmenter,
        idleSeq: OCELLUS_SEQS.voidAugmenterIdle,
        walkSeq: OCELLUS_SEQS.voidAugmenterIdle,
        attackSeq: -1,
        deathSeq: -1,
        hp: 80,
        damage: 0,
        speed: 0,
        radius: 0.6,
        xp: 0,
        knockbackResist: 1,
        stationary: true,
        healthBar: true,
        sounds: { attack: -1, hit: -1, death: OCELLUS_SOUNDS.soulGone },
        spawnSpotAnim: OCELLUS_SPOTS.voidImpact,
        quickens: 0.85,
        bursts: { shootable: true, fuse: 17, damage: 0, radius: 0 },
    },
];
