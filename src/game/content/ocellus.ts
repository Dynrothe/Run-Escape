// Ocellus, the Archive's Heart: the final boss of The Fractured Archive, a Guardian of Guthix who'd
// take Guthix's place, fought on his own on a map of ours (scaperune/maps/archiveHeart.ts) as the
// Archivist, with the Ascension crossbows. The design and its numbers: docs/design/ocellus.md.
//
// Every id the fight uses is here, by what it is, from the cache (osrs-242_2026-11-03) with
// RuneLite's names; content/archiveHeart.ts is the fight itself.

export const OCELLUS_ID = "ocellus";

// The Archivist (characters.ts), made for the fight: Guthix's vestments and the crossbows
export const ARCHIVIST_ID = "archivist";
export const ARCHIVIST_EQUIPMENT = {
    mitre: 10454,
    robeTop: 10462,
    robeLegs: 10466,
    cloak: 10448,
    stole: 10472,
};

// The Ascension crossbows (34681), two-handed, the raid's own weapon (weapons.ts). Fired left and
// right in turn (TFA_HUMAN_ASCENSION_CROSSBOW_FIRE_LEFT and _RIGHT): each is 1.2 s, the upper body
// only, the crossbow in that hand raised and loosed by frame 7. Held, they stand and run as
// their own (stances.ts). In flight, the Ascension bolts' item (34684) drawn as every crossbow's
// bolt is (PROJECTILE_ITEM_LOOKS): their flight graphic, ASCENSION_CROSSBOWBOLT_TRAVEL (4437), is
// the plain bolt model every crossbow's flight graphic is (3135), recoloured the bolts' pale teal
// (34132), and a few pixels long from the game's camera.
export const ASCENSION_CROSSBOWS = {
    objId: 34681,
    ready: 15110,
    walk: 15111,
    run: 15112,
    fireLeft: 15113,
    fireRight: 15115,
    bolt: 4437,
    boltItem: 34684,
};
export const ASCENSION_CROSSBOWS_ID = "ascension_crossbows";

// The fight's hits: through armour, which would stop most of each with the shop's every upgrade,
// as the Awakened fights' are (AWAKENED_HITS). The design's numbers take 50 hitpoints as a full
// save's (section 6); its scale is the tuning's, by the bots (section 9).
export const OCELLUS_HITS = { scale: 1, throughArmor: true };

// Ocellus's three forms and what's his (NpcID): the intro's Hooded Figure, phase 1's Keeper, the
// rooted arm reaching for the Blade, and the Blade in a root arm; the Blade itself; the void
// entities. Each form is size 3, scale 83.
export const OCELLUS_NPCS = {
    hoodedFigure: 16672,
    keeper: 16674,
    reaching: 16675,
    unbound: 16677,
    blade: 16683,
    bladeHitbox: 16676,
    voidRift: 16678,
    voidSiphon: 16679,
    voidAugmenter: 16680,
    orion: 16631,
};

// His animations (AnimationID, TFA_OCELLUS_*), by form. All on his own skeleton: phase 1's
// projectile start and end, the charge and its expend (spent, slumped), teleport out and in, and the
// transformation the Hooded Figure (16672, the same model) becomes him by
export const OCELLUS_SEQS = {
    keeperIdle: 14804,
    keeperWalk: 14805,
    projectile: 14806,
    projectileEnd: 14807,
    charge: 14809,
    expend: 14810,
    explode: 14811,
    teleportOut: 14812,
    teleportIn: 14813,
    transformation: 14814,
    reachingTransform: 14837,
    reachingIdle: 14839,
    // Phase 3's and 4's, on the Blade in his root arm (16677): the reach becoming it (14878 on the
    // reaching form, 14881 on the new one), idle, idle high (lifted), walk, the slash and the
    // superior slash (Cleave), the basic projectile's start (the Beam, a void bolt), the soul
    // fragment's start and end, unleash in, loop and out, and his death
    unboundIdle: 14840,
    unboundIdleHigh: 14841,
    unboundWalk: 14849,
    reachToUnbound: 14878,
    unboundTransform: 14881,
    slash: 14846,
    superiorSlash: 14848,
    unboundProjectile: 14850,
    soulStart: 14855,
    soulEnd: 14856,
    unleashIn: 14857,
    unleashLoop: 14858,
    unleashOut: 14861,
    death: 14872,
    // The Blade's death animation (FX_OCELLUS_DEATH_SWORD): it falls over and lies there, so it
    // isn't the Blade's stood idle
    bladeFall: 14946,
    // The void entities' own idles (Rift, Siphon)
    voidRiftIdle: 14895,
    voidSiphonIdle: 14899,
    voidAugmenterIdle: 14903,
};

// Each form's skeleton (its models' bones; a skeletal seq is made for one), and the skeleton each
// of his seqs above is made for, from the cache (scripts/cache/ocellus-skeletons.ts checks it): a
// seq played on a form of another skeleton moves the wrong bones and disfigures him. The Keeper's
// (and the Hooded Figure's, the same models) is 2742, the reaching form's 2743, the Blade in his
// root arm's 2744. His reaching form has only its idle and its two reaches: the real fight's
// phase 2 has him stand over the Blade, so nothing else of his plays on it
export const OCELLUS_SKELETONS: Record<number, number> = {
    [OCELLUS_NPCS.hoodedFigure]: 2742,
    [OCELLUS_NPCS.keeper]: 2742,
    [OCELLUS_NPCS.reaching]: 2743,
    [OCELLUS_NPCS.unbound]: 2744,
};
const S = OCELLUS_SEQS;
export const OCELLUS_SEQ_SKELETONS: Record<number, number> = Object.fromEntries(
    (
        [
            [2742, [S.keeperIdle, S.keeperWalk, S.projectile, S.projectileEnd, S.charge, S.expend]],
            [2742, [S.explode, S.teleportOut, S.teleportIn, S.transformation]],
            [2743, [S.reachingTransform, S.reachingIdle, S.reachToUnbound]],
            [2744, [S.unboundIdle, S.unboundIdleHigh, S.unboundWalk, S.unboundTransform, S.slash]],
            [2744, [S.superiorSlash, S.unboundProjectile, S.soulStart, S.soulEnd, S.unleashIn]],
            [2744, [S.unleashLoop, S.unleashOut, S.death]],
            [2756, [S.bladeFall]],
        ] as [number, number[]][]
    ).flatMap(([skeleton, seqs]) => seqs.map((seq) => [seq, skeleton])),
);

// His spot animations (SpotanimID, VFX_OCELLUS_*): phase 1's orange attack (FIRE_ATTACK01, the
// design's Earth) as he casts it, in flight and landing; the blue (WATER_ATTACK01, Water) the same;
// the Rending Charge's gathering on him and the floor's cracks down a spoke (straight and
// diagonal, each a loop, and its burst: one model, turned by the spot animation); teleport out
// and in; and the Anchor's chain (ENTANGLE)
export const OCELLUS_SPOTS = {
    earthCast: 4231,
    earth: 4232,
    earthImpact: 4233,
    waterCast: 4228,
    water: 4229,
    waterImpact: 4230,
    charge: 4260,
    crack: 4236,
    crackWarn: 4240,
    crackBurst: 4241,
    crackDiagonal: 4248,
    // His explosion (P1_EXPLODE_NPC) and its floor's bursts (P1_EXPLODE_FLOOR, a quarter turn
    // each), played as the Guardian goes up in the Vault
    explode: 4261,
    explodeFloor: [4262, 4263, 4264, 4265],
    teleportOut: 4266,
    teleportIn: 4267,
    entangle: 4290,
    entangleLoop: 4291,
    entangleEnd: 4292,
    // Phase 2's: his reach into the Heart (P1_TO_P2), the Blade coming up (SWORD_DROP, the Blade
    // loc's model) and the root fire round it, the rift's bolt (PORTAL_PROJECTILE) and the rift
    // opening, standing and shutting (SAFE_PORTAL_SPAWN, _IDLE, _DESPAWN), the Blade's discharge
    // (P2_SWORD_DISCHARGE), its shadow slash (the big one and the small), and the debris falling
    // off an island he devours
    reachTransform: 4268,
    riftBolt: 4269,
    riftOpen: 4271,
    rift: 4272,
    riftClose: 4273,
    bladeRise: 4280,
    rootFire: 4281,
    bladeRepair: 4304,
    discharge: 4305,
    shadowSlash: 4335,
    shadowSlashSmall: 4337,
    debris: 4346,
    // Phases 3 and 4: the root arm growing (P2_TO_P3_ARM, its glow), the slash's void cracks
    // (SHADOW_SLASH_DEGEN) and the superior slash's lightning (Cleave), his magic (the Beam: its
    // cast, bolt and impact), the soul fragment (spawn, idle, back into you, into him), unleash's
    // glow on a quadrant (one a quarter turn, UNLEASH_ARENA _90 _180 _270) and on him, the
    // void chain's telegraph and crash, the void entities' drop (QUADRANT_BOMB), the voidflare's
    // heal (his siphon's beam), falling debris, and his death (the Blade's drop into the Heart)
    arm: 4282,
    armGlow: 4283,
    slashCracks: 4323,
    cleaveLightning: 4338,
    magicImpact: 4293,
    magicCast: 4294,
    magicBolt: 4297,
    soulSpawn: 4311,
    soulIdle: 4310,
    soulRegain: 4314,
    soulToHim: 4315,
    unleashArena: [4317, 4318, 4319, 4320],
    unleash: 4321,
    chainCrash: 4339,
    chainMark: 4340,
    voidDrop: 4301,
    voidImpact: 4300,
    voidHeal: 4303,
    debrisIdle: 4347,
    death: 4274,
    deathCrack: 4276,
    swordDrop: 4280,
};

// How the real Archive's floor breaks up (all frame animations): its arena collapse, a 5 by 5
// chunk of rubble crumbling (TFA_OCELLUS_ARENA_COLLAPSE01 to 03, model 62697, 824 triangles) and
// a smaller heavier one (04, 62735, 2.6k); the falling debris (4346 to 4348, model 62687, 2k);
// the cracks across the floor (TFA_OCELLUS_CRACK01 to 03, locs of 1 by 5.5 tiles, 1.2k); the
// debris loc (62702), the void pool (62701); and the Archive's two floor tiles (63207, 63224), the void's platforms
// (62691, 62692) and the gap's jump platforms (62686 to 62690)
export const COLLAPSE_IDS = {
    chunks: [4331, 4332, 4333],
    chunkHeavy: 4334,
    debris: [4346, 4347, 4348],
    cracks: [62703, 62704, 62705],
    debrisLoc: 62702,
    // The void pool (TFA_OCELLUS_VOID_DEGEN_BOMB, the cache's "Void"): a black hole in the floor
    // rimmed in purple, 180 triangles, on its own loop (14891)
    voidPool: 62701,
    tiles: [63207, 63224],
    voidPlatforms: [62691, 62692],
    jumpPlatforms: [62686, 62687, 62688, 62689, 62690],
};

// The Archive's rubble, heaps of the Guardian's own green stone (the cache's "Rubble", 2 by 2, 252
// to 375 triangles, and 3 by 3), for its wreckage in the Vault (H7, FloorDef.rubble), each with its model's
// extent as the game bakes it, unturned: model tiles east (x) and north (z) of its origin
// (scripts/cache/ocellus-rubble.ts checks them against the cache)
export const OCELLUS_RUBBLE = [
    { loc: 62826, size: 2, extent: { x0: -0.992, z0: -0.969, x1: 0.953, z1: 0.883 } },
    { loc: 62828, size: 2, extent: { x0: -0.961, z0: -1.063, x1: 1.016, z1: 0.953 } },
    { loc: 62829, size: 2, extent: { x0: -0.992, z0: -0.906, x1: 0.961, z1: 0.883 } },
    // 3 by 3, 514 triangles
    { loc: 62830, size: 3, extent: { x0: -1.297, z0: -1.469, x1: 1.258, z1: 1.258 } },
];

// The Guthixian anchor from the real room's hall (TFA_ARTEFACT_ANCHOR), the fight's button
// thrown down (FightAbilityDef.anchor), and the Anchor item's icon for its button (none of the
// hall's artefacts is an item)
export const ANCHOR_LOC = 62968;
export const ANCHOR_ICON = 32232;
// The player bending to set it down (the bury's)
export const ANCHOR_SEQ = 827;

// His sounds, from the frames of his own animations (scripts/cache/sounds.ts seqs): the game
// plays a boss's attack sounds by id, never an animation's own. The charge's gathering and its
// burst, a teleport, the reach into the Heart, the root arm, unleash going up and coming down, the
// slash and the superior slash, his death; the Anchor's crash is his expend's
// H8 (Dynny: "no sound effects on any of the attacks"): most of his attacks, the Guardian's and
// the floor's had none; now each has its tell and its hit from the real fight's own sounds, by
// their names (RuneLite's SoundEffectID, TFA_OCELLUS_*, TFA_AG_* and TFA_ARCHIVE_GUARDIAN_*)
export const OCELLUS_SOUNDS = {
    charge: 12501,
    chargeLands: 12549,
    teleport: 12523,
    reach: 12575,
    arm: 12534,
    unleash: 12613,
    unleashLands: 12635,
    slash: 12600,
    cleave: 12603,
    chainCrash: 12535,
    beam: 12631,
    death: 12580,
    anchor: 12505,
    // P1_MAGIC_PROJECTILE_LAUNCH_01, _02: his cast and his bolt
    magicLaunch: 12518,
    magicProjectile: 12517,
    // P1_RANGED_PROJECTILE_LAUNCH_01 and its projectile
    rangedLaunch: 12520,
    rangedProjectile: 12519,
    // P1_EXHUME_GREEN_SQUARE_IMPACT_01: his earth landing
    exhume: 12503,
    // P1_TELE_IN_WHOOSH_01
    teleportIn: 12522,
    // P3_BLACK_HOLE_SPAWN_01: a rift opening
    riftOpen: 12536,
    // P2_SWIRLY_PINK_ORBS_01 and P3_UNLEASH_PULSE_01: the Blade gathering and its ring going out
    bladeGather: 12531,
    bladePulse: 12547,
    // VOID_SPIN_PREP_01 and P3_VOID_SPIN_CIRCLE_01: the hand coming, and its touch
    handPrep: 12639,
    handSpin: 12573,
    // PHASE3_MELEE_SLASH_PREP_01, the superior slash's whoosh
    slashPrep: 12597,
    cleaveWhoosh: 12599,
    // P3_BLACK_ORB_SPAWN_01 and UNLEASH_PHASE3_BLACK_PROJECTILE_01: a void bolt
    orbSpawn: 12537,
    voidBolt: 12633,
    // SOUL_FRAGMENT_SPAWN_01, _ENLARGE_P1_01, _DESPAWN_01
    soulSpawn: 12624,
    soulTorn: 12621,
    soulGone: 12620,
    // VOIDFLARE_SPAWN_01, _02, _DETONATE_EXPLODE_01; P3_SELF_HEAL_OCELLUS_01; P3_BLACK_VOID_BOMB_SPAWN_01
    flareSpawn: 12643,
    flareSpawn2: 12644,
    flareExplode: 12642,
    selfHeal: 12543,
    voidBomb: 12538,
    // VOID_CHAIN_WARN_01 and VOID_CHAIN_01
    chainWarn: 12638,
    chain: 12637,
    // PHASE3_SWORD_GLOW_01: the Beam's glow as it winds up
    swordGlow: 12610,
    // ROCK_FALL_01: the floor going
    rockFall: 12618,
    // P3_SWORD_HITS_GROUND_IMPACT_01: the Blade landing on the Guardian
    swordImpact: 12544,
    // P3_VFX_MELEE_HYBRID_MAGIC_CRACKLE_01: the lash
    crackle: 12552,
    // PHASE3_SYNTH_EXPLOSION_01 and PHASE3_EXPLOSION_SWEETNER_01, _02: the Guardian blowing apart
    // in the Vault, and its bursts after (PHASE3_EXPLOSION_01 on, 12827 to 12830, aren't in the
    // game's cache)
    explosion: 12612,
    explosion2: 12588,
    explosion3: 12589,
    // P2_TO_P3_REMOVE_SWORD_FROM_GROUND_01: the Pull
    pullSword: 12535,
    // PHASE3_DEFLECT_FALL_01 and PHASE3_DEFLECT_FALL_SWORD_STAB_01: dragged down out of the air,
    // and the Blade driven into the floor as he lands, its shockwave going out (H9)
    deflectFall: 12584,
    fallStab: 12587,
};

// The Archive Guardian's (TFA_AG_*, TFA_ARCHIVE_GUARDIAN_*)
export const GUARDIAN_SOUNDS = {
    beamCharge: 12164,
    beamFire: 12165,
    specialPrep: 12205,
    specialProjectiles: 12207,
    mushroomDie: 12175,
    vinesDig: 12177,
    vinesImpact: 12178,
    meleePrep: 12174,
    slam: 12171,
    scream: 12181,
    deathLand: 12220,
};

// The hall's other artefacts, each on its own stand (TFA_ARTEFACT_*, 2 by 1): four are the
// islands' boons; the Fragment's in the Blade, the story goes, and the Anchor's the button. None
// is an item, so the HUD shows one that looks the part: a lit bullseye lantern, a tribal mask, the
// observatory's lens and a chain
export const ARTEFACT_LOCS = {
    fresnelCasing: 62964,
    chainlinks: 62965,
    fragment: 62966,
    mask: 62967,
    anchor: 62968,
    lantern: 62969,
};
export const ARTEFACT_ICONS = {
    lantern: 4550,
    mask: 6335,
    fresnelCasing: 603,
    chainlinks: 22414,
};

// The Archive Guardian (NpcID ARCHIVE_GUARDIAN, the raid's first boss), at the Archive's centre
// through phases 1 and 2 (docs/design/ocellus.md, 16): size 5, scale 156, every animation of its
// skeletal (AnimationID TFA_GUARDIAN_*): flying idle, idle on the ground, coming down and going
// back up, its death and the pose it's left in, its special and its enrage (the Hyper Beam)
export const GUARDIAN_NPC = 16660;
export const GUARDIAN_SEQS = {
    fly: 14745,
    ground: 14746,
    land: 14747,
    takeOff: 14748,
    death: 14749,
    swoosh: 14750,
    range: 14751,
    melee: 14752,
    special: 14753,
    enraged: 14754,
    spawn: 14755,
    dead: 14758,
};
// Its spot animations (SpotanimID VFX_ARCHIVE_GUARDIAN_*, all on skeletal animations too): its
// ranged attack's spot, hit and projectile, the dust as it lands and takes off, its enrage (the
// Hyper Beam's charge), its special, its spawn's two, and the tentacles' intro
export const GUARDIAN_SPOTS = {
    rangedSpot: 4199,
    rangedHit: 4200,
    rangedProjectile: 4201,
    land: 4202,
    takeOff: 4203,
    enraged: 4204,
    special: 4205,
    spawn: 4206,
    spawnEnd: 4207,
    tentacles: 4208,
};
// Its mushrooms (TFA_GUARDIAN_MUSHROOM_SPAWN: the mushroom popping up, 14756), and the fairy
// mushroom's icon for the slow their spores leave
export const GUARDIAN_MUSHROOM = 62578;
export const FAIRY_MUSHROOM = 25102;
