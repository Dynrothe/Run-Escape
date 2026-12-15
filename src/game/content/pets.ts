import { TROPHY_BY_ID, TrophyDef } from "./trophies";

// Pets: a trophy that follows its finder around once it's taken along (SaveData.pet), drawn by
// the game (client/PetFollowers.ts). Most are looks only. Act II's Awakened fights' pets fight
// (PetDef.power): the sim plays that for the hero who took it, on its own ticks, in co-op too,
// and never in a boss fight. The Olmlet's forms each have a passive in a raid (PetDef.raid). A
// run with a looks-only pet, or none, plays exactly as without.
export type PetDef = {
    // Its trophy's id: finding the trophy is what earns it
    id: string;
    // The follower NPC, and its animations (scripts/cache/find-npcs.ts). A pet has two NPCs in
    // the cache: the follower is the one marked "follower", with the Metamorphosis option.
    npcId: number;
    idleSeq: number;
    walkSeq: number;
    // What it does in a run (act-2-fallen-empire.md, 8.4). leap: every `every` seconds, when an
    // enemy's within reach tiles of its hero, it leaps on the nearest and hits everything within
    // cleave tiles of where it lands for damage, scaled as power-ups' damage is. call: every
    // `every` seconds it calls the bones and coins within reach tiles to its hero (as a magnet
    // does), and every soul seconds, once its hero's hurt, sends them a soul that heals heal of
    // their hitpoints as it reaches them, travel seconds later
    power?: PetPowerDef;
    // Another pet's look, found with a trophy of its own (the Olmlet's, all five with the
    // Metamorphic dust): its name and icon, as it has no trophy of its own
    look?: { trophy: string; name: string; objId: number };
    // Its passive for its hero in a raid (the Theatre, the Tombs, the Chambers), and nowhere else
    raid?: PetRaidDef;
};

// A pet's passive in a raid (Sim's Hero.raidPet), amount a share. bossDamage: the raid's bosses
// take that much more from its hero; bossGuard: its hero takes that much less from them; regen:
// that much of its hero's hitpoints back every `every` seconds; bossLifesteal: that much of what
// its hero does to the bosses back as hitpoints; speed: that much faster; points: that many
// more raid points
export type PetRaidDef = {
    kind: "bossDamage" | "bossGuard" | "regen" | "bossLifesteal" | "speed" | "points";
    amount: number;
    every?: number;
};

export type PetPowerDef =
    | { kind: "leap"; every: number; reach: number; cleave: number; damage: number }
    | { kind: "call"; every: number; reach: number; soul: number; heal: number; travel: number }
    // gas: asleep till crowd enemies are within reach tiles of its hero, then it spits a cloud
    // size tiles across round them for seconds: what's in it is slow slower and poisoned, poison
    // a second (scaled as power-ups' damage is) for poisonSeconds; then asleep every seconds
    | {
          kind: "gas";
          every: number;
          crowd: number;
          reach: number;
          size: number;
          seconds: number;
          slow: number;
          poison: number;
          poisonSeconds: number;
      }
    // bubble: every `every` seconds it blows a bubble round its hero that takes the next enemy's
    // hit, up to share of their most hitpoints, and pops, knocking back what's within push tiles
    // (knockback as a weapon's)
    | { kind: "bubble"; every: number; share: number; push: number; knockback: number }
    // crystals: once crowd enemies are within reach tiles of its hero, count crystals (spotAnim)
    // fall from fall tiles up over fallSeconds onto the thickest of them, one on it and the rest
    // spread tiles round it, each hitting what's within radius for damage (scaled as power-ups'
    // damage is); then every seconds before the next
    | {
          kind: "crystals";
          every: number;
          crowd: number;
          reach: number;
          count: number;
          spread: number;
          radius: number;
          damage: number;
          spotAnim: number;
          fall: number;
          fallSeconds: number;
      };

export const PETS: PetDef[] = [
    { id: "little_nightmare", npcId: 9399, idleSeq: 8593, walkSeq: 8634 },
    { id: "lil_zik", npcId: 8337, idleSeq: 13135, walkSeq: 8122 },
    { id: "lil_maiden", npcId: 10870, idleSeq: 14520, walkSeq: 14520 },
    { id: "lil_bloat", npcId: 10871, idleSeq: 8080, walkSeq: 9031 },
    { id: "lil_nylo", npcId: 10872, idleSeq: 8002, walkSeq: 8003 },
    { id: "lil_sot", npcId: 10873, idleSeq: 8137, walkSeq: 9032 },
    { id: "lil_xarp", npcId: 10874, idleSeq: 9033, walkSeq: 9033 },
    { id: "dark_squirrel", npcId: 9637, idleSeq: 7309, walkSeq: 7310 },
    // Ocellus's: Orion, the Blade in his root arm (the follower 16631; 16632 is his robed look)
    { id: "orion", npcId: 16631, idleSeq: 14882, walkSeq: 14883 },
    { id: "tumekens_guardian", npcId: 11812, idleSeq: 9655, walkSeq: 9651 },
    // Awakened Vardorvis's: his own model, small, and he leaps in with an axe
    {
        id: "butch",
        npcId: 12158,
        idleSeq: 10337,
        walkSeq: 10339,
        power: { kind: "leap", every: 6, reach: 5, cleave: 1.5, damage: 20 },
    },
    // The Awakened Whisperer's: her own model, small. It calls your drops to you, and now and then
    // a lost soul that heals
    {
        id: "wisp",
        npcId: 12157,
        idleSeq: 10230,
        walkSeq: 10233,
        power: { kind: "call", every: 10, reach: 8, soul: 60, heal: 0.05, travel: 1 },
    },
    // The Awakened Duke's: his own model, small. He naps till a crowd's round you, then spits
    // his gas at them
    {
        id: "baron",
        npcId: 12159,
        idleSeq: 10217,
        walkSeq: 10218,
        power: {
            kind: "gas",
            every: 15,
            crowd: 6,
            reach: 3,
            size: 3,
            seconds: 4,
            slow: 0.45,
            poison: 3,
            poisonSeconds: 4,
        },
    },
    // The Awakened Leviathan's: its own model, small. It keeps a bubble round you that takes a hit
    {
        id: "lilviathan",
        npcId: 12160,
        idleSeq: 10277,
        walkSeq: 10292,
        power: { kind: "bubble", every: 20, share: 0.25, push: 2.5, knockback: 3 },
    },
    { id: "chompy_chick", npcId: 4002, idleSeq: 6764, walkSeq: 6765 },
    // Christmas Eve's, for Cold War: a penguin of the quest's, as none follows anyone in OSRS
    { id: "pet_penguin", npcId: 830, idleSeq: 5668, walkSeq: 5666 },
    // The Chambers of Xeric's: a little Olm, who brings the Olm's crystals down on a crowd (his
    // own, not Baron's gas). He and his other forms each have a passive in a raid, so the form's
    // a choice
    {
        id: "olmlet",
        npcId: 7520,
        idleSeq: 7396,
        walkSeq: 7395,
        power: {
            kind: "crystals",
            every: 8,
            crowd: 5,
            reach: 6,
            count: 3,
            spread: 1.5,
            radius: 1.5,
            damage: 15,
            // The Olm's falling crystal
            spotAnim: 1340,
            fall: 8,
            fallSeconds: 0.6,
        },
        raid: { kind: "bossDamage", amount: 0.05 },
    },
    // The Olmlet's other forms, the Metamorphic dust's (the followers, 8201-8205): a passive in a
    // raid each, and no power
    ...(
        [
            [
                "puppadile",
                "Puppadile",
                22376,
                8201,
                7417,
                7982,
                { kind: "regen", amount: 0.01, every: 5 },
            ],
            ["tektiny", "Tektiny", 22378, 8202, 7476, 7983, { kind: "bossGuard", amount: 0.08 }],
            ["vanguard", "Vanguard", 22380, 8203, 7430, 7984, { kind: "points", amount: 0.15 }],
            [
                "vasa_minirio",
                "Vasa Minirio",
                22382,
                8204,
                7416,
                7985,
                { kind: "bossLifesteal", amount: 0.005 },
            ],
            ["vespina", "Vespina", 22384, 8205, 7449, 7986, { kind: "speed", amount: 0.08 }],
        ] as const
    ).map(([id, name, objId, npcId, idleSeq, walkSeq, raid]) => ({
        id,
        npcId,
        idleSeq,
        walkSeq,
        look: { trophy: "metamorphic_dust", name, objId },
        raid,
    })),
];

export const PET_BY_ID: Map<string, PetDef> = new Map(PETS.map((p) => [p.id, p]));

// Its name and icon are its trophy's, or a look's own over the trophy that brings it
export function getPetTrophy(pet: PetDef): TrophyDef {
    if (pet.look) {
        const { trophy, name, objId } = pet.look;
        return { ...TROPHY_BY_ID.get(trophy)!, id: pet.id, name, objId };
    }
    return TROPHY_BY_ID.get(pet.id)!;
}

// Whether this is a pet, and its trophy's been found: what it takes to be taken along
export function isPetFound(trophies: readonly string[], id: string): boolean {
    const pet = PET_BY_ID.get(id);
    return pet !== undefined && trophies.includes(pet.look?.trophy ?? id);
}

// The pets a save has found, in PETS' order
export function getFoundPets(trophies: readonly string[]): PetDef[] {
    return PETS.filter((pet) => isPetFound(trophies, pet.id));
}

// The key a pet's model is baked under
export function getPetModelKey(id: string): string {
    return "pet:" + id;
}
