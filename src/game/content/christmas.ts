import { EquipSlot } from "../../rs/model/player/PlayerModelLoader";
import { BossAttackDef, EnemyDef, EnemyOutfit, EnemyShotDef } from "./types";

// Christmas Eve's enemies and bosses (docs/design/christmas-eve.md): what Anti-Santa sends against
// Santa's village, a day at a time. The geese, penguins, toy soldiers and the Yeti are the
// cache's own NPCs; snow imps, nutcrackers and his naughty helpers are players in the festive
// costumes (EnemyDef.outfits), as the fun maps' players are. Jack Frost comes on the fourth day,
// the Nutcracker on the eighth, and Anti-Santa himself on the twelfth.

const S = EquipSlot;

// Player animations: stand, walk, death, a punch and a spell cast
const STAND = 808;
const WALK = 819;
const DEATH = 836;
const PUNCH = 422;
const BURST_CAST = 1979;
// Throwing a snowball, with the Snowball's own flight and splash
const SNOWBALL_THROW = 5063;
const SNOWBALL_CAST = 860;
const SNOWBALL = 861;
const SNOWBALL_HIT = 862;

const HUMAN_SOUNDS = { attack: 2564, hit: 513, death: 512 };
// A chicken's: no goose or penguin has sounds of its own
const BIRD_SOUNDS = { attack: 355, hit: 357, death: 356 };
// The ice spells' (barrage and burst)
const ICE_SOUND = 168;

// Ice rush's bolt and splash, Ice burst's and Ice barrage's splashes
const ICE_BOLT = 360;
const ICE_BOLT_HIT = 361;
const ICE_BURST = 363;
const ICE_BARRAGE = 369;

// The costumes, by the item's name in the cache
const SNOW_IMP: EnemyOutfit = {
    equipment: {
        [S.HEAD]: 21847,
        [S.TORSO]: 21849,
        [S.LEGS]: 21851,
        [S.CAPE]: 21853,
        [S.HANDS]: 21855,
        [S.FEET]: 21857,
    },
};
const FESTIVE_NUTCRACKER: EnemyOutfit = {
    equipment: {
        [S.HEAD]: 27576,
        [S.TORSO]: 27572,
        [S.LEGS]: 27574,
        [S.FEET]: 27578,
        [S.WEAPON]: 27580,
    },
};
const SWEET_NUTCRACKER: EnemyOutfit = {
    equipment: {
        [S.HEAD]: 27584,
        [S.TORSO]: 27582,
        [S.LEGS]: 27583,
        [S.FEET]: 27585,
        [S.WEAPON]: 27586,
    },
};
const ANTISANTA: EnemyOutfit = {
    equipment: {
        [S.HEAD]: 12892,
        [S.TORSO]: 12893,
        [S.LEGS]: 12894,
        [S.HANDS]: 12895,
        [S.FEET]: 12896,
        // A Snowball, to throw
        [S.WEAPON]: 10501,
    },
};

// A player in a costume: player animations and sounds, a person's size
function costumed(
    def: Omit<EnemyDef, "npcId" | "idleSeq" | "walkSeq" | "deathSeq" | "sounds" | "radius"> & {
        radius?: number;
    },
): EnemyDef {
    return {
        npcId: -1,
        idleSeq: STAND,
        walkSeq: WALK,
        deathSeq: DEATH,
        sounds: HUMAN_SOUNDS,
        radius: 0.35,
        ...def,
    };
}

const SNOWBALLS: EnemyShotDef = {
    range: 7,
    interval: 4.5,
    speed: 8,
    castSpotAnim: SNOWBALL_CAST,
    spotAnim: SNOWBALL,
    impactSpotAnim: SNOWBALL_HIT,
    seq: SNOWBALL_THROW,
    sound: HUMAN_SOUNDS.attack,
};

export const CHRISTMAS_ENEMIES: EnemyDef[] = [
    // The first day's: the event's Goose, at a goose's size
    {
        id: "christmas_goose",
        name: "Christmas goose",
        tags: ["bird"],
        npcId: 12597,
        idleSeq: 4539,
        walkSeq: 6819,
        attackSeq: 6817,
        deathSeq: 3468,
        hp: 5,
        damage: 1,
        speed: 2.0,
        radius: 0.35,
        xp: 5,
        sounds: BIRD_SOUNDS,
        scale: 0.22,
    },
    // Anti-Santa's spies, waddling in from the north
    {
        id: "penguin",
        name: "Penguin",
        tags: ["bird"],
        npcId: 2063,
        idleSeq: 5668,
        walkSeq: 5666,
        attackSeq: 5669,
        deathSeq: 5671,
        hp: 5,
        damage: 1,
        speed: 1.8,
        radius: 0.3,
        xp: 5,
        sounds: BIRD_SOUNDS,
        scale: 2.2,
    },
    // Wound up and marching: it has no attack of its own, so it strikes as it walks
    {
        id: "toy_soldier",
        name: "Toy Soldier",
        npcId: 9251,
        idleSeq: 3712,
        walkSeq: 3713,
        attackSeq: 3713,
        deathSeq: 3714,
        hp: 10,
        damage: 2,
        speed: 1.9,
        radius: 0.35,
        xp: 8,
        sounds: HUMAN_SOUNDS,
        scale: 1.6,
    },
    costumed({
        id: "snow_imp",
        name: "Snow imp",
        outfits: [SNOW_IMP],
        attackSeq: PUNCH,
        hp: 17,
        damage: 3,
        speed: 2.2,
        radius: 0.3,
        xp: 11,
        scale: 0.65,
        chat: ["Presents! All ours!", "Naughty, naughty!", "Hehehe!"],
    }),
    costumed({
        id: "nutcracker",
        name: "Nutcracker",
        outfits: [FESTIVE_NUTCRACKER, SWEET_NUTCRACKER],
        attackSeq: PUNCH,
        hp: 42,
        damage: 4,
        speed: 1.6,
        radius: 0.4,
        xp: 24,
        knockbackResist: 0.3,
    }),
    // His helpers, in his own colours, pelting you with snowballs
    costumed({
        id: "naughty_helper",
        name: "Naughty helper",
        outfits: [ANTISANTA],
        attackSeq: SNOWBALL_THROW,
        hp: 50,
        damage: 4,
        speed: 1.8,
        xp: 30,
        shot: SNOWBALLS,
        chat: ["No presents for you!", "Coal for everyone!", "Snowball fight!"],
    }),
    // Down from the mountains for the seventh day
    {
        id: "yeti",
        name: "Yeti",
        npcId: 2847,
        idleSeq: 296,
        walkSeq: 293,
        attackSeq: 294,
        deathSeq: 297,
        hp: 70,
        damage: 7,
        speed: 1.6,
        radius: 0.9,
        xp: 40,
        sounds: HUMAN_SOUNDS,
        knockbackResist: 0.6,
    },
    JACK_FROST(),
    THE_NUTCRACKER(),
    ANTI_SANTA(),
];

// The fourth day's: Jack Frost, a mage of the ice spells, who calls up snow imps once he's hurt
function JACK_FROST(): EnemyDef {
    const attacks: BossAttackDef[] = [
        {
            name: "Frost Barrage",
            kind: "blast",
            damage: 4,
            windup: 1.3,
            cooldown: 5,
            range: 16,
            radius: 1.6,
            count: 2,
            spread: 3,
            weight: 4,
            impactSpotAnim: ICE_BARRAGE,
            seq: BURST_CAST,
            sound: ICE_SOUND,
            effect: { kind: "freeze", seconds: 1 },
            message: "Jack Frost's barrage freezes where it lands! Keep moving.",
        },
        {
            name: "Icicle Fan",
            kind: "projectile",
            damage: 3,
            windup: 0.6,
            cooldown: 3,
            range: 12,
            minRange: 2,
            weight: 3,
            speed: 10,
            count: 5,
            spread: 0.3,
            spotAnim: ICE_BOLT,
            impactSpotAnim: ICE_BOLT_HIT,
            seq: BURST_CAST,
            sound: ICE_SOUND,
        },
        {
            name: "Chill Touch",
            kind: "swing",
            damage: 5,
            windup: 0.8,
            cooldown: 0,
            range: 2.6,
            radius: 2.4,
            weight: 3,
            impactSpotAnim: ICE_BURST,
            seq: BURST_CAST,
            sound: ICE_SOUND,
        },
        {
            name: "Flurry",
            kind: "pattern",
            damage: 3,
            windup: 1,
            cooldown: 6,
            range: 14,
            weight: 2,
            spotAnim: ICE_BOLT,
            seq: BURST_CAST,
            sound: ICE_SOUND,
            pattern: {
                shape: "ring",
                count: 20,
                volleys: 3,
                interval: 0.7,
                speed: 6,
                range: 12,
                radius: 0.35,
                gap: 0.9,
                gapAt: "player",
            },
            shout: "Feel the frost!",
        },
        {
            name: "Frost Imps",
            kind: "summon",
            damage: 0,
            windup: 1,
            cooldown: 30,
            range: 20,
            weight: 6,
            seq: BURST_CAST,
            summon: { enemyId: "snow_imp", count: 8, scatter: true },
            shout: "Come, my imps!",
            enraged: true,
        },
    ];
    return {
        id: "jack_frost",
        name: "Jack Frost",
        npcId: 6481,
        idleSeq: STAND,
        walkSeq: WALK,
        attackSeq: BURST_CAST,
        deathSeq: DEATH,
        hp: 1500,
        damage: 0,
        // Quick on his feet between casts, or he stood back casting and the crowd took every hit
        speed: 2.1,
        radius: 0.45,
        xp: 600,
        sounds: HUMAN_SOUNDS,
        scale: 1.3,
        knockbackResist: 1,
        spawnMessage: "Jack Frost blows in on an icy wind!",
        boss: {
            attackInterval: 2.6,
            keepDistance: 4,
            enrage: {
                message: "Jack Frost's breath turns the air to ice!",
                shout: "Winter is here!",
            },
            attacks,
        },
    };
}

// The eighth day's: a giant nutcracker that marches at you down a strip, and spills toy
// soldiers from its box
function THE_NUTCRACKER(): EnemyDef {
    return costumed({
        id: "the_nutcracker",
        name: "The Nutcracker",
        outfits: [FESTIVE_NUTCRACKER],
        attackSeq: PUNCH,
        hp: 3000,
        damage: 0,
        speed: 1.3,
        radius: 1.1,
        xp: 1000,
        scale: 2.6,
        knockbackResist: 1,
        spawnMessage: "The Nutcracker marches in, jaw snapping!",
        boss: {
            attackInterval: 2.2,
            enrage: {
                message: "The Nutcracker snaps its jaw!",
                shout: "Crack!",
            },
            attacks: [
                {
                    name: "March",
                    kind: "swing",
                    damage: 8,
                    windup: 1.3,
                    cooldown: 4,
                    range: 11,
                    minRange: 3,
                    weight: 4,
                    seq: WALK,
                    line: { width: 2.4, length: 10, dash: 8 },
                    message: "The Nutcracker marches down a line! Step out of it.",
                },
                {
                    name: "Crack",
                    kind: "swing",
                    damage: 7,
                    windup: 1,
                    cooldown: 0,
                    range: 3.6,
                    radius: 3.4,
                    weight: 4,
                    seq: PUNCH,
                    sound: HUMAN_SOUNDS.attack,
                },
                {
                    name: "Toy Box",
                    kind: "summon",
                    damage: 0,
                    windup: 1.2,
                    cooldown: 18,
                    range: 20,
                    weight: 3,
                    summon: {
                        enemyId: "toy_soldier",
                        count: 6,
                        distance: 6,
                        thrown: { seconds: 1.2 },
                    },
                    shout: "Forward, march!",
                },
                {
                    name: "Nut Barrage",
                    kind: "blast",
                    damage: 5,
                    windup: 1.3,
                    cooldown: 7,
                    range: 16,
                    radius: 1.5,
                    count: 6,
                    spread: 5,
                    weight: 3,
                    impactSpotAnim: 157,
                    seq: PUNCH,
                    enraged: true,
                },
            ],
        },
    });
}

// The twelfth day's: Anti-Santa, come down the chimney for the presents. A lump of coal thrown,
// presents that go off where they land and his sack swung; from 60% he takes a run at you; from a
// quarter he's had enough and calls the blizzard in. He has no death of his own.
function ANTI_SANTA(): EnemyDef {
    return {
        id: "anti_santa",
        name: "Anti-Santa",
        npcId: 12598,
        idleSeq: 10661,
        walkSeq: 10657,
        attackSeq: 10656,
        deathSeq: -1,
        hp: 9000,
        damage: 0,
        speed: 1.6,
        radius: 0.9,
        xp: 4000,
        sounds: HUMAN_SOUNDS,
        knockbackResist: 1,
        spawnMessage: "Ho ho NO! Anti-Santa has come down the chimney!",
        boss: {
            attackInterval: 2,
            enrage: {
                at: 0.25,
                message: "Anti-Santa's had enough of being nice!",
                shout: "No presents for anyone!",
            },
            attacks: [
                {
                    name: "Lump of Coal",
                    kind: "projectile",
                    damage: 4,
                    windup: 0.6,
                    cooldown: 0,
                    range: 14,
                    minRange: 2.5,
                    weight: 4,
                    speed: 9,
                    count: 3,
                    spread: 0.3,
                    projectileObjId: 453,
                    projectileScale: 2,
                    seq: 10656,
                    sound: HUMAN_SOUNDS.attack,
                },
                {
                    name: "Anti-presents",
                    kind: "blast",
                    damage: 5,
                    windup: 1.4,
                    cooldown: 5,
                    range: 16,
                    radius: 1.5,
                    count: 5,
                    spread: 5,
                    weight: 3,
                    impactSpotAnim: 157,
                    seq: 10656,
                    shout: "Merry Christmas! Hehehe!",
                },
                {
                    name: "Sack Swipe",
                    kind: "swing",
                    damage: 7,
                    windup: 0.9,
                    cooldown: 0,
                    range: 3.4,
                    radius: 3.2,
                    cone: 1.6,
                    weight: 4,
                    seq: 10656,
                    sound: HUMAN_SOUNDS.attack,
                },
                {
                    name: "Sleigh Run",
                    kind: "swing",
                    damage: 9,
                    windup: 1.3,
                    cooldown: 5,
                    range: 13,
                    minRange: 4,
                    weight: 4,
                    seq: 10657,
                    line: { width: 2.4, length: 12, dash: 10 },
                    whileHp: { below: 0.6 },
                    shout: "Out of my way!",
                    message: "Anti-Santa takes a run at you! Step out of his path.",
                },
                {
                    name: "Blizzard",
                    kind: "summon",
                    damage: 0,
                    windup: 1.2,
                    cooldown: 25,
                    range: 20,
                    weight: 6,
                    seq: 10656,
                    summon: { enemyId: "snow_imp", count: 10, scatter: true },
                    enraged: true,
                    shout: "Imps! Take the lot!",
                },
                {
                    name: "Snowstorm",
                    kind: "pattern",
                    damage: 4,
                    windup: 1,
                    cooldown: 6,
                    range: 14,
                    weight: 3,
                    spotAnim: SNOWBALL,
                    seq: 10656,
                    pattern: {
                        shape: "ring",
                        count: 24,
                        volleys: 4,
                        interval: 0.7,
                        speed: 6,
                        range: 12,
                        radius: 0.35,
                        gap: 0.8,
                        gapAt: "player",
                    },
                    enraged: true,
                    message: "Snowballs fly all round Anti-Santa! Find the gap.",
                },
            ],
        },
    };
}
