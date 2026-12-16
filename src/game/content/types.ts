import { Rarity } from "./rarity";

// Content is plain data: what an enemy, weapon or passive is, with cache ids
// for how it looks. The simulation reads the numbers; the client reads the ids.

// Every multiplier and bonus a run's stats are made of (VS "power ups")
export type StatKey =
    | "might" // damage multiplier bonus (0.1 = +10%)
    | "armor" // flat damage taken reduction
    | "maxHp" // max hitpoints multiplier bonus
    | "regen" // hitpoints a minute
    | "cooldown" // weapon cooldown reduction (0.1 = 10% faster)
    | "area" // weapon area multiplier bonus
    | "speed" // projectile speed multiplier bonus
    | "duration" // effect duration multiplier bonus
    | "amount" // extra projectiles
    | "moveSpeed" // movement speed multiplier bonus
    | "magnet" // pickup range multiplier bonus
    | "luck" // luck bonus (more choices, better drops)
    | "growth" // xp multiplier bonus
    | "greed" // coin multiplier bonus
    | "revival" // extra lives
    | "reroll" // extra rerolls of a level up's rewards or a casket's item
    | "banish" // weapons, passives or items that can be kept out of the run
    | "thorns" // damage dealt back to whatever hits you
    | "healChance" // chance a hit heals the player (blood fury)
    // Damage multiplier bonuses for one combat style's weapons only (see
    // WeaponDef.damageStyle), on top of might
    | "meleeMight"
    | "rangedMight"
    | "magicMight"
    | "auraArea" // auras' radius multiplier bonus, on top of area
    // Damage multiplier bonus against bosses only, on top of might
    | "bossMight"
    // Damage multiplier bonus for each level gained in the run (so it grows
    // as the run goes on), on top of might
    | "levelMight"
    // Melee weapons' knockback multiplier bonus
    | "meleeKnockback"
    // Melee weapons' attack speed bonus (0.1 = 10% faster), on top of cooldown and capped with it
    | "meleeSpeed"
    // Slots on top of the usual ones, bought in the shop
    | "weaponSlots"
    | "passiveSlots"
    // How much more often power-ups drop
    | "powerUpRate";

export type Stats = Record<StatKey, number>;

export function emptyStats(): Stats {
    return {
        might: 0,
        armor: 0,
        maxHp: 0,
        regen: 0,
        cooldown: 0,
        area: 0,
        speed: 0,
        duration: 0,
        amount: 0,
        moveSpeed: 0,
        magnet: 0,
        luck: 0,
        growth: 0,
        greed: 0,
        revival: 0,
        reroll: 0,
        banish: 0,
        thorns: 0,
        healChance: 0,
        meleeMight: 0,
        rangedMight: 0,
        magicMight: 0,
        auraArea: 0,
        bossMight: 0,
        levelMight: 0,
        meleeKnockback: 0,
        meleeSpeed: 0,
        weaponSlots: 0,
        passiveSlots: 0,
        powerUpRate: 0,
    };
}

// What some weapons hit harder (the Ivandis flail and undead, vampyres)
// kalphite: the kalphites and the scarabs (Kephri too), for the keris partisans
// bird: chickens and Chompy birds, for the Avian Assaulter (CharacterDef.damageAgainst)
export type EnemyTag = "undead" | "vampyre" | "kalphite" | "bird";

export type EnemyDef = {
    id: string;
    name: string;
    npcId: number;
    idleSeq: number;
    walkSeq: number;
    // -1 when the NPC has none we know of
    attackSeq: number;
    // -1: sink into the ground instead
    deathSeq: number;
    // Played jumping a ditch (MapDef.ditch); without one it just goes over
    jumpSeq?: number;
    hp: number;
    // Damage per hit when touching the player
    damage: number;
    // Tiles per second
    speed: number;
    // Collision radius in tiles (kept under half a tile so everything fits
    // through doors)
    radius: number;
    // XP of the remains it drops
    xp: number;
    // Drops ashes instead of bones (imps and demons), for the same XP. They're picked up as
    // bones are, but gather into piles of their own
    ashes?: boolean;
    // 0 = full knockback, 1 = immune
    knockbackResist?: number;
    // Render scale on top of the NPC's own
    scale?: number;
    // Walks through walls and water (though it turns up where the rest do)
    ghost?: boolean;
    // Flies over fences, buildings' walls, trees and water, as the walkers can't,
    // and has to go round terrain walls as they do (FlightGrid)
    flies?: boolean;
    // Cache sound effect ids
    sounds: { attack: number; hit: number; death: number };
    // Bosses: the toast when they turn up, and a spot animation and sound
    // where they do (the Wise Old Man teleports in)
    spawnMessage?: string;
    spawnSpotAnim?: number;
    spawnSound?: number;
    // Bosses that fight with attacks of their own (instead of hitting
    // whatever they touch)
    boss?: BossDef;
    // Fights with its boss attacks even as an ordinary enemy (a summoned
    // minion): no boss bar, drops or boss rules, and its enrage never comes
    // (set enrage.at to 0)
    minionAttacks?: boolean;
    // Drawn as a player in one of these outfits (picked at random as each one
    // turns up) instead of as the NPC: the fun maps' scammers, pkers and
    // noobs. npcId is unused then.
    outfits?: EnemyOutfit[];
    // Shoots at the player from a distance as well as hitting what it touches
    // (the fun maps' rangers and mages): a weak shot, for the enemy's own
    // damage, that only hits when a crowd's hit could
    shot?: EnemyShotDef;
    // Copies a boss's lunges (the Menaphite Akh's shadow, NEW-7): as boss starts one of these
    // attacks (by name, each a swing with a line), every living enemy with this winds up its own
    // from where it stands, at the nearest hero, with the boss's windup and seq, and lands it
    // down its own strip. Gate it to a phase by naming only that phase's attacks. A boss can
    // echo its partner (the elder Scarab Mage's half of the Crossfire): only while it's free,
    // not winding up, channelling, kneeling or in the air.
    echoes?: EchoDef;
    // Lines it says now and then, over its head (the fun maps' chat)
    chat?: string[];
    // Never moves, and can't be knocked back or left behind (Pest Control's
    // portals, Zulrah); the player can't walk through it either
    stationary?: boolean;
    // Prays against these styles: weapons' hits of them do this share of their
    // damage (the Theatre of Blood's bosses, in a raid that's melee's)
    protects?: { styles: CombatStyle[]; damage: number };
    // Hard mode's prayer in its place (the Chambers' Challenge Mode, where each boss resists what
    // it does in OSRS, so one style alone crawls): getProtects
    hardProtects?: { styles: CombatStyle[]; damage: number };
    // These weapons' hits do this many times their damage (the Ice demon's fire spells)
    weakTo?: { weapons: string[]; damage: number };
    // On a raid's expert mode, only this style's weapons hurt it (the Nylocas:
    // grey melee, green ranged, blue magic). Everything else still does.
    onlyStyle?: CombatStyle;
    // And there its own style does this many times the damage: with the other two
    // doing nothing, a wave's Nylocas go down quickly to the right one (not a boss)
    expertOwnStyle?: number;
    // On a raid's expert mode, it turns up as this enemy instead (the Maiden's
    // Nylocas Matomenos, as ones that heal her)
    expertAs?: string;
    // Turns up at one of these spots (world tiles, picked at random) rather
    // than somewhere near the player (the portals stand where they do in the
    // game)
    spawnAt?: { x: number; y: number }[];
    // Calls in enemies around itself now and then (a portal's pests)
    spawns?: EnemySpawnsDef;
    // Takes no damage for a while after it turns up (a portal's shield): hits
    // show as blocked, it's tinted, and the spot animation loops on it.
    // message: the notice when it drops. look: an NPC it's drawn as while
    // shielded instead, as the game has a shielded version of it (Pest
    // Control's portals).
    // Drawn by its fight, not as its NPC (the Great Olm's head and claws, which are locs in the wall:
    // the NPC's only what's hit)
    unseen?: boolean;
    // Only hurt up close: a hit from a hero further than reach tiles from its edge does share of
    // its damage (the Guardians: OSRS's pickaxes, as a reach rule)
    upClose?: { reach: number; share: number };
    // Challenge Mode: once killed, it grows back where it stood this many seconds later, once
    // (the Muttadiles' meat tree)
    regrows?: number;
    // Drawn as this loc's model instead of its NPC's, or this spot animation's, scaled (Vasa's
    // Glowing crystal: the NPC's model is an invisible hitbox, and OSRS shows the crystal as
    // scenery; Vespula's portal, whose model draws nothing here)
    locLook?: { locId?: number; spotAnim?: number; scale?: number };
    shield?: {
        seconds: number;
        spotAnim?: number;
        message?: string;
        look?: { npcId: number; idleSeq: number };
    };
    // Heals hurt bosses or other enemies near it (Pest Control's spinners heal
    // the portals, Jad's healers heal Jad)
    heals?: EnemyHealsDef;
    // Brings a dead enemy back where it fell now and then (the Inferno's
    // Jal-Zek)
    revives?: EnemyRevivesDef;
    // Splits into smaller enemies when it dies (the Inferno's Jal-Ak)
    splits?: { into: string; count: number; spotAnim?: number };
    // Blows up when it dies, hurting the player if they're close (Pest
    // Control's splatters). damage is like EnemyDef.damage (the map's
    // difficulty and the run's time scale it the same way).
    // pack: what it does to the other enemies in reach too (the Tombs' volatile baboons, which take
    // their own pack with them), before the hit's scaling
    explodes?: {
        damage: number;
        radius: number;
        spotAnim?: number;
        sound?: number;
        pack?: number;
    };
    // What its hit does to the player besides its damage (the Tombs' cursed baboons weaken them)
    touches?: PlayerEffectDef;
    // Drawn as this item's model, never animated, instead of as the NPC
    // (Phosani's eggs are the Parasitic egg): npcId goes unused
    objId?: number;
    // Drawn as one of these NPCs instead of npcId, picked as each turns up: looks of the same
    // creature that share its animations (the Strangled's)
    looks?: number[];
    // Lays the map's rule's stuff (roots, MapDef.rule) this many tiles round it as it goes: a
    // Strangled Bear's trail. Under the cold (ColdRuleDef), it snuffs braziers that near instead
    // (Ketla's)
    plants?: number;
    // Under the cold (ColdRuleDef): a fire elite, whose death leaves embers and relights the
    // braziers near it; and a hit of its takes chills more off a player's warmth (an icefiend's)
    embers?: boolean;
    chills?: number;
    // Rushes the last range tiles to the player at speed times its pace (a Strangled Lynx's
    // pounce)
    pounce?: { range: number; speed: number };
    // Still alive this many seconds after it turns up, it's gone, and count of
    // into come out where it stood, dropping nothing (Phosani's eggs hatch
    // parasites unless they're broken first)
    hatches?: { seconds: number; into: string; count: number; spotAnim?: number; sound?: number };
    // Bursts fuse seconds after it turns up, or as it touches someone once it's been about arm
    // seconds (it's forming), for damage to whoever's within radius tiles of it (damage is like
    // explodes'), and starts floor where it burst (a plus of the map's floor rising). Nothing
    // hurts it: frozenBy (a hero's button, by HeroAbilityDef.id) holds it still for frozen
    // seconds, its fuse with it, and shatteredBy landing on it while it's held breaks it, leaving
    // heal hitpoints to pick up (the game's food). Yama's Voidflares.
    bursts?: {
        // Hurt as anything else is, and gone without bursting at none (Ocellus's Void Rift, to be
        // shot down), rather than only shattered
        shootable?: boolean;
        fuse: number;
        arm?: number;
        damage: number;
        radius: number;
        // Its hit's name, as a boss attack's, for Combat Achievements (a Lizardman shaman's spawn)
        name?: string;
        floor?: FloorActionDef;
        sound?: number;
        shatter?: {
            frozenBy: string;
            frozen: number;
            shatteredBy: string;
            heal: number;
            frozenSpotAnim?: number;
            sound?: number;
        };
    };
    // Its health bar's over it for as long as it's alive, full or not, so what
    // it's got left can be read at a glance (Phosani's eggs, against their time)
    healthBar?: boolean;
    // The player can't push it: walking into it, they're the one that gives,
    // as with what can't move (Phosani's Nightmare and everything of hers)
    solid?: boolean;
    // Weapons pass it by: it's there to be walked into, not hit (Zebak's jugs,
    // which would otherwise break the moment they're down)
    unhittable?: boolean;
    // The game's hint arrow bobs over it while it's alive, and points the way
    // from the screen's edge when it's off it (Phosani's eggs, to be found)
    hintArrow?: boolean;
    // Now and then digs in or blinks and comes up right by the player
    // (Jal-ImKot burrows, Pest Control's shifters teleport)
    blinks?: EnemyBlinksDef;
    // Enemies of different factions hurt each other when they touch (the God
    // Wars Dungeon's armies), while still coming for the player; each
    // faction's come from their own side, so the armies meet
    faction?: string;
    // A light it carries (the Scar's light leeches, a fire elite), and one it leaves where it dies
    // for seconds. A sim light: on a map with lighting.litTargetsOnly, weapons can aim by it. Off a
    // map with lighting it does nothing.
    // phases: a boss's, only in these of its phases (BossDef.phases, counting from 1): the Awakened
    // Leviathan's glow, put out in the dark.
    light?: LightLook & { left?: LightLook & { seconds: number }; phases?: number[] };
    // Goes round the final boss radius tiles out from its middle, speed tiles a second, never
    // stopping (the Abyssal pathfinder round the Leviathan's pool). Stationary otherwise.
    circles?: { radius: number; speed: number };
    // While it's up, its own light (light) is the only one: the players', the map's and what's
    // been left go dark. A player's hits from inside it do inside times their damage, and a
    // boss's hits on someone out of it outside times theirs (the Leviathan's enrage).
    onlyLight?: { inside: number; outside: number };
    // What it is, for the weapons that hit some things harder
    tags?: EnemyTag[];
    // Runs from the player when they're within range tiles instead of coming
    // at them, and doesn't come closer than twice that (Castle Wars' flag
    // carrier, off home with the flag)
    flees?: { range: number };
    // Holds the player where they stand for this many seconds once it reaches
    // them, or until it's dead (Phosani's husks): the boss holds off meanwhile,
    // as it does for a summon that holds
    holds?: number;
    // Bosses: turns up as a reward casket of this tier instead, lying near the
    // player with its beam like any other (the Mimic). Walking onto it, or
    // leaving it for seconds, sets it shaking, and shake seconds later it opens
    // and the boss comes out, playing seq. warning: spot animations spinning in
    // a ring ringRadius tiles round it while it shakes, for stepping back from
    // (the Mimic's sweets).
    disguise?: {
        casket: CasketTier;
        seconds: number;
        shake: number;
        seq?: number;
        warning?: { spotAnims: number[]; count: number; ringRadius: number };
    };
    // Bosses: the caskets it drops, in place of the usual one (elite, now and
    // then master). The flag carrier's flag is worth a second; a Pest Control
    // portal's is smaller, as there are four of them.
    caskets?: CasketTier[];
    // On a map of two worlds (RealmRuleDef): both, it goes between them with the party (a boss of
    // both); drags, it pulls the party into the realm as it comes, and stays there
    realm?: "both" | "drags";
    // Caught by walking into it, not killed (a lost soul, RealmRuleDef.souls)
    caught?: boolean;
    // On a map of two worlds, caught only in this one (0 the city, 1 the realm): the Awakened
    // Whisperer's siphoned souls, which go with the party but can be caught only in the realm
    caughtIn?: 0 | 1;
    // On a map of two worlds, hurt only in this one: the Awakened Whisperer, out of reach in the
    // realm
    hurtIn?: 0 | 1;
    // Can't be hurt, only charged (Ocellus's Blade, stood by its boss's phase, BossPhasesDef
    // stands): its boss's bullets that reach it (and stop there) give it bullet, a hero's hits
    // what they'd have done. Aimed at last of all. Full, its boss (the enemy that stood it there)
    // is thrown fling tiles off it, stunned stun seconds with its guard down (BossDef.guard), and
    // hit for share of its hitpoints, saying shout, spotAnim on it; then it starts again.
    // With lash, its boss isn't put beside it or thrown: it lashes out to him wherever he stands
    // (Ocellus's Blade, pinned in the Guardian): spotAnim laid every gap tiles from it to him,
    // height tiles up, and hitSpotAnim on him.
    charge?: {
        full: number;
        bullet: number;
        share: number;
        stun: number;
        fling?: number;
        shout?: string;
        spotAnim?: number;
        message?: string;
        // Its boss's animation as it's thrown off
        seq?: number;
        // lash: its spot animation laid every gap tiles from it to him, height up, scaled to fit
        // tiles round if fit; what hits him on him; and a line along the floor between (drawn)
        lash?: {
            spotAnim: number;
            gap: number;
            height: number;
            fit?: number;
            hitSpotAnim?: number;
            // Heard as it strikes
            sound?: number;
        };
    };
    // With looks: the seqs baked on each look, by index (all of them on each when unset), for a
    // boss whose forms each play their own (Ocellus's)
    lookSeqs?: number[][];
    // A beam from it to the boss that called it in (its summoner), width tiles across, healing
    // the boss heal hitpoints a second while it's up, unless a hero stands across it: then it's
    // that hero it gives playerHeal a second to, and the boss nothing (Ocellus's Void Siphon,
    // shot down or stood in). Drawn as spotAnim laid along it.
    siphons?: { heal: number; width: number; playerHeal: number; spotAnim?: number };
    // While it's up, a boss on its map attacks this much quicker: its time between attacks
    // multiplied by this (Ocellus's Void Augmenter, on hard mode)
    quickens?: number;
};

export type EnemySpawnsDef = {
    // What comes, picked by weight like a wave's enemies
    enemies: { id: string; weight: number }[];
    // Seconds between calls (the first a call's time after it turns up), and
    // how many come each time
    interval: number;
    count: number;
    // No more than this many of its own alive at once (8 when unset)
    max?: number;
    // Tiles from it they turn up (2 when unset), and a spot animation where
    // each one does
    radius?: number;
    spotAnim?: number;
    // What it calls in drops its bones and nothing else (no caskets, coins,
    // food or power-ups), so a portal left standing isn't a casket farm
    bonesOnly?: boolean;
};

export type EnemyHealsDef = {
    // Heals this fraction of a target's hitpoints every interval seconds, the
    // most hurt one within range tiles
    fraction: number;
    interval: number;
    range: number;
    // Enemy ids it heals; any boss when unset
    targets?: string[];
    // Walks over to a hurt target this many tiles away or closer (12 when
    // unset), instead of coming for the player. Keep it under the distance at
    // which enemies left behind are brought back to the player (34 tiles).
    seek?: number;
    // Shown on what it heals
    spotAnim?: number;
    // Heals once and is gone into what it heals (the Whisperer's siphoned souls)
    once?: boolean;
};

export type EnemyRevivesDef = {
    // Every interval seconds, the last enemy to die within range tiles of it
    // (not a boss or an elite, and not one that's been brought back already)
    // gets back up where it fell, with this fraction of its hitpoints (all
    // when unset). Brought back, it drops nothing the second time.
    interval: number;
    range: number;
    hp?: number;
    // Shown where it gets up, and the reviver's animation (its attackSeq when
    // unset)
    spotAnim?: number;
    seq?: number;
};

export type EnemyBlinksDef = {
    // Every interval seconds, when it's further than minRange tiles from the
    // player, it stands still for windup seconds (playing seq, with
    // castSpotAnim where it is) and comes up distance tiles from the player
    // (with impactSpotAnim there)
    interval: number;
    minRange: number;
    distance: number;
    windup?: number;
    seq?: number;
    castSpotAnim?: number;
    impactSpotAnim?: number;
    sound?: number;
    // Comes up slowly, playing seq for seconds (and sound again, for the warning):
    // it can be hit, but doesn't move or hit anything until it's up
    surface?: { seq: number; seconds: number };
    // Seconds before another of its kind can go after one does, so a crowd left
    // behind don't all land on the player at once
    gap?: number;
};

// A player look for an enemy: worn items by equipment slot, and optionally
// body colours (hair, torso, legs, feet, skin) and the female body
export type EnemyOutfit = {
    equipment: Partial<Record<number, number>>;
    colors?: number[];
    female?: boolean;
};

export type EnemyShotDef = {
    // Shoots when the player is this many tiles away or closer, and stops
    // walking up at about three quarters of it
    range: number;
    // On a raid's expert mode it stops this many tiles off instead: the blue
    // Nylocas, which only magic hurts there, come in where a magic aura reaches
    expertKeep?: number;
    // Seconds between shots
    interval: number;
    // Tiles per second
    speed: number;
    // In flight, on the shooter as it fires, and where it hits
    spotAnim: number;
    castSpotAnim?: number;
    impactSpotAnim?: number;
    // The shooter's animation as it fires (its attackSeq when unset)
    seq?: number;
    // Cache sound effects when it fires and when it hits
    sound?: number;
    hitSound?: number;
};

// Something a boss attack does to the player besides its damage
export type PlayerEffectDef =
    // Can't move for a moment (the King Black Dragon's ice breath)
    | { kind: "freeze"; seconds: number }
    // Their light (LightingDef.player) smaller for a while, shown with the debuffs: tiles off it a
    // dose, stacking up to stacks, each dose starting the clock again (an Abyssal leech's); or
    // to: no more than that many tiles (a Scarred black demon's roar). Nothing on a map without
    // lights round players.
    | {
          kind: "dim";
          id: string;
          name: string;
          iconObjId: number;
          seconds: number;
          tiles?: number;
          stacks?: number;
          to?: number;
      }
    // Damage every second for a while (poison breath)
    | { kind: "poison"; damage: number; seconds: number }
    // Stats lowered for a while (Karil's tainted shot, Ahrim's curses).
    // stacks: another dose adds to it, up to this many at once, and starts the
    // clock again (Slash Bash's disease); it replaces it when unset
    | {
          kind: "debuff";
          id: string;
          name: string;
          iconObjId: number;
          stats: Partial<Stats>;
          seconds: number;
          stacks?: number;
          // Burns: this much damage a dose every second it lasts, through armour (Xarth's burn)
          burn?: number;
      }
    // Takes this fraction of the run's coins (the Wise Old Man's Telekinetic
    // Grab); they come back when the boss dies
    | { kind: "steal"; fraction: number }
    // Shuffles which way the player's controls go until the boss has made this
    // many more attacks (The Nightmare's Curse, with no prayers here to swap)
    | { kind: "curse"; attacks: number }
    // Slows the player, and has the boss attacking faster, for a while
    // (The Nightmare's spores)
    | {
          kind: "drowsy";
          id: string;
          name: string;
          iconObjId: number;
          moveSpeed: number;
          bossInterval: number;
          seconds: number;
      };

// What a boss's "pattern" attack fires, as a bullet hell does
export type BulletPatternDef = {
    // ring: evenly spaced all round; spiral: a ring that turns between volleys;
    // spread: a fan aimed at the player; wall: a line across, coming at the
    // player, with a gap somewhere new each volley (Sotetseg's maze); closing: a
    // ring round the player, distance tiles out, closing in, with a gap
    // rows: down the map's bolt rows (ArenaFeatures.bolts), see rows
    shape: "ring" | "spiral" | "spread" | "wall" | "closing" | "rows";
    // Bullets a volley, how many volleys, and seconds between them
    count: number;
    volleys: number;
    interval: number;
    // Tiles per second, and how far they go
    speed: number;
    range: number;
    // Tiles
    radius: number;
    // Radians a volley turns by (a spiral's arms)
    turn?: number;
    // Radians from one side of a spread to the other
    arc?: number;
    // Spreads: the widest hard mode's extra bullets fan it out to (Sim.volleyShape), so there's
    // still a way round its end; past it they close up instead, an odd count kept odd so one
    // still goes down the aim
    maxArc?: number;
    // Radians a second each bullet curves by as it flies
    curve?: number;
    // Rings and spirals: radians left empty in each volley, from the ring's own
    // angle, so there's a way through that moves round with turn. A wall or a
    // closing ring: its bullets left out, side by side, for the way through
    gap?: number;
    // Rings and spirals: the gap's put on the side of the player it's aimed at
    // ("player") or the far side of the boss from them ("away", so the way
    // out is round behind her), instead of at random
    gapAt?: "player" | "away";
    // Spreads: aimed afresh at the nearest player with every volley, as a
    // stream that follows them (keep stepping across it)
    track?: boolean;
    // Each volley's fired twice, the second mirrored about the aim, so the
    // two turn opposite ways: a sweep's arms open like scissors, a spiral
    // winds against itself
    mirror?: boolean;
    // Tiles a second added to each volley's speed after the first, so later
    // volleys catch the earlier ones up and the lattice closes as it arrives
    speedUp?: number;
    // Rings and spirals: fired from a circle this many tiles round the nearest
    // player, flying inwards, rather than out from the boss (the ring closes
    // in on them, and the gap's the way out)
    around?: number;
    // A wall's tiles between bullets; a closing ring's tiles out
    spacing?: number;
    distance?: number;
    // Closing rings only (a test checks): seconds it stands where it formed before it closes in,
    // to find the way out. Its interval must leave time for it to close in (a test checks), and
    // the boss picks no other ring that holds until the last is in (BossState.ringsUntil).
    hold?: number;
    // Rings and spirals: out from where the nearest player stood as it began (a thrown boulder
    // bursting where it lands), rather than from the boss. rift: out of the far mouth of the rift
    // its attack opened (BossAttackDef.rift), a tracking spread aimed from there (Ocellus's Rift
    // Volley, from behind you)
    origin?: "target" | "rift";
    // Walls: straight down the arena (south), whoever's where (Ba-Ba's boulders, from her altar)
    heading?: "south";
    // Walls: count lanes side by side, the gap's lane (ends included) moving at most this many from
    // the last volley's, so the next way through can always be reached (Ba-Ba's boulders: five
    // and a gap, as in OSRS). The lanes stay as they are on hard.
    gapStep?: number;
    // Walls with gapStep: the way through is this enemy instead, rolling with the rest (Ba-Ba's
    // cracked boulder), to be broken to get through. It hurts and knocks back as they do.
    cracked?: string;
    // Drawn as this enemy's model, playing its walk (Ba-Ba's boulders, rolling as they go), at
    // the size it hits, rather than as the attack's spot animation
    look?: string;
    // Tiles a hit knocks the player on, the way the bullet's going
    knockback?: number;
    // Tiles out from the boss's middle a ring, spiral or spread starts, and a wall in front of it:
    // a pocket by the boss the volley never crosses, for whoever fights up close
    from?: number;
    // Model scale, when its hit size would leave it too thin to dodge, and how
    // much it's lit up against dark ground (0 to 1)
    scale?: number;
    bright?: number;
    // A glow on the floor under each bullet while it flies, so a dark one reads on dark ground.
    // Only drawn, on a map with lighting.
    glow?: LightLook;
    // Held at this tick of its spot animation, not played: for one that bursts as it plays (Akkha's
    // darkness orb throws shards five times its size), so each bullet looks the size of what it hits
    still?: number;
    // Seconds the boss stands still firing before it can begin its next attack,
    // instead of until the last volley's out: a slow ring keeps coming while
    // she aims the next thing through it (Phosani's)
    channel?: number;
    // Fired in bursts: count volleys at interval, then pause seconds before
    // the next burst, so a sweep's arm has holes along it to run through
    burst?: { count: number; pause: number };
    // Rows: each time the attack's used, the next of these sets of the map's bolt
    // rows (by index, in turn), every volley a bolt down each row of the set from
    // its fromX to its toX (count's not used)
    rows?: { sets: number[][] };
    // Stopped by the map's pillars (ArenaFeatures.pillars): a bolt's flight is cut
    // short at the first one in its way, worked out as it's fired, so it costs
    // nothing in the air. Straight bullets only (no curve).
    pillars?: boolean;
    // Seconds from its beginning to its first volley: the warning of one that's
    // an ambient, with no windup of its own (the statues drawing)
    delay?: number;
};

// Where a boss's "ground" attack marks the ground, each spot radius tiles
// across. Everything's on the ground for the attack's windup before it lands.
export type GroundPatternDef = {
    // A glow on each mark while it's on the ground. Only drawn, on a map with lighting.
    light?: LightLook;
    // under: on the boss; player: on the player; ring: around the boss (or
    // the player, with around), distance tiles out; grid: a lattice around
    // the player, spacing tiles apart; scatter: at random within spread tiles
    // of the player, none on another
    spots: (
        | { shape: "under" | "player" }
        | { shape: "ring"; count: number; distance: number; around?: "player" }
        | { shape: "grid"; size: number; spacing: number }
        // awayFrom: no closer to the boss than this, and on ground the player can get to
        | { shape: "scatter"; count: number; spread: number; awayFrom?: number }
        // rule: on count of what the map's rule has laid within within tiles of the player (roots
        // erupting), as many as there are; nothing on a map without a rule
        | { shape: "rule"; count: number; within: number }
        // A plus of spots a tile apart on the player's tile, reach tiles each way (Ba-Ba's
        // rockfall)
        | { shape: "cross"; reach: number }
        // checker: every cell of one colour of the map's checker (ArenaFeatures.checker),
        // at random, square; then the other colour's cells, shown from when the first
        // land and landing then seconds after. With cross, only the cells within cross
        // cells of the player's, along its row and column.
        | { shape: "checker"; then: number; cross?: number }
        // trail: on where the player stood each of these many seconds ago (at most
        // TRAIL_SECONDS), so the path they've just walked bursts (the Champion of Scabaras)
        | { shape: "trail"; ago: number[] }
        // spokes: count strips out from the boss, evenly round, the first offset degrees round
        // from east (0: east, north, west and south; 45: the diagonals), radius tiles either side
        // of each, out to length tiles or the floor's edge (MapDef.floor), whichever's nearer;
        // landing then seconds after the attack's windup (with the rest, unset). Shown from the
        // start. Ocellus's Rending Charge, down the rose's spokes.
        | { shape: "spokes"; count: number; offset: number; length: number; then?: number }
        // tile: on the middle of the tile the player's on (Ocellus's void chains). With lead, every
        // every-th mark of a chain (its links counted from 0, every - 1 the first) is led: while the
        // player's moving at least least tiles a second, it's on the tile their way takes them to as
        // it lands (their pace and their turning kept up over its windup), no more than most tiles
        // from them, on floor that's standing and staying, or the nearest such tile back along it;
        // on their own tile if there's none, or they're still (H9: a fixed loop walks into them)
        | { shape: "tile"; lead?: { every: number; most: number; least: number } }
        // middle: count to most marks round the place's middle (the arena's), near to far tiles
        // out, each on a tile's middle and on floor that's standing, clear of each other; one
        // beside the nearest player when they're that close (the pinned Guardian's vines). With
        // square, each that many tiles across, a square (hazard half)
        | {
              shape: "middle";
              count: number;
              most: number;
              near: number;
              far: number;
              square?: number;
          }
    )[];
    // Its spokes rend the floor's tiles along them as they land (ArenaFloor.rend): whole, a
    // tile cracks, and cracked already, it falls. A round mark rends the tile under its middle.
    rends?: boolean;
    // Marked by a shadow on the floor, darkening as what falls comes down (BossAttackDef.falls),
    // rather than by its spot animation: a dark disc with a pale rim where it'll reach, or "soft",
    // a shadow's soft-edged dark growing and deepening, its reach a faint rim (the Rift's debris)
    shadow?: boolean | "soft";
    radius: number;
    // Set: it stays armed this many seconds after the windup, going off under
    // whoever comes within radius rather than landing all at once (spores)
    armed?: number;
    // Marks somewhere safe rather than somewhere to keep off: it does no damage, and
    // its attack's projectile does nothing to whoever's standing in it (Verzik's
    // green ball, on expert). The attack lays it as it's cast.
    safe?: boolean;
    // It stays on the ground this many seconds once it's landed, hurting whoever
    // stands in it every interval seconds for this share of its damage (the
    // Maiden's blood, Xarpus's acid)
    lingers?: { seconds: number; interval: number; damage: number };
    // What's drawn at each spot, scaled to radius: scenery, or a spot animation.
    // It's all that marks the spot, so it has to be there from the start. fit: how
    // much bigger than that, for a model with more around it than it looks.
    locId?: number;
    spotAnim?: number;
    fit?: number;
    // Its look (locId's animation, or spotAnim's) played once and held on its last frame, rather
    // than looped (a mushroom popping up); and asIs, drawn at its own size rather than fitted to
    // radius (one whose first frame, what its size is taken from, is under the floor)
    once?: boolean;
    asIs?: boolean;
    // Its reach outlined in red too, filling as it comes, as a swing's circle is: for a look that
    // doesn't show how far it hits (Ba-Ba's shockwave, a puff of dust at her feet that hit up to
    // five tiles out with Shaking Things Up, so players took it as damage from nowhere). Drawn as a
    // circle at its radius: not for a square (a checker's cell) or a fitted mark. Try fit first: a
    // look that can be fitted to its reach needs no overlay.
    edge?: boolean;
    // A square spot (a checker's cell) hurts only within the circle drawn on it (its radius
    // times fit), not to its corners: what's seen is what's hit
    round?: boolean;
    // How solid that's drawn (0.1, faint, when unset): a mark that's the only warning of a big
    // hit over the whole floor wants to be plainer (the checker's glowing cells)
    alpha?: number;
    // Drawn in the middle of the spot, faintly, as the warning; and with grab
    // set, played out there in full as the spot lands, for seconds, scaled so
    // it fits the spot's radius times fit (Grasping Claws' hands coming up
    // out of the ground). up is when in that animation, in seconds from
    // landing, what comes up is in sight: the warning (a frame from then,
    // held) stays until up.from, and the spot only hurts from up.from to
    // up.to, so nothing's hit by what can't be seen. Without grab it's drawn
    // as it is, for what can't be scaled up.
    middleSpotAnim?: number;
    grab?: { seconds: number; fit: number; up: { from: number; to: number } };
    // An exhumed (BossDef.exhumes): standing in it for seconds smothers it, and one still there
    // when it lingers no longer heals the boss heal of its hitpoints, healSpotAnim flying to it.
    smother?: { seconds: number; heal: number; healSpotAnim?: number; smotheredSpotAnim?: number };
};

// The Great Olm (the Chambers of Xeric): a head in one wall that can't be hurt while either of
// its claws stands, `left` and `right` (enemy ids), risen at the first of `sides` (world tiles of
// each) and swapped to the other each time both fall, `handPhases` times (`hardHandPhases` on hard
// mode, Challenge Mode's fourth); then the head alone.
// Each of those phases has one of `powers` (its attacks with BossAttackDef.power), the last of
// them all. While it sinks and swaps (`sink`), it does only `sink.attack`, every `sink.every`
// seconds. Every `specialEvery` seconds it does the next of `specials`, in order, unless its left
// claw's clenched: taking `clench.share` of its hitpoints within `clench.window` seconds, it
// can't be hurt for `clench.seconds`.
export type OlmDef = {
    left: string;
    right: string;
    sides: {
        head: { x: number; y: number };
        left: { x: number; y: number };
        right: { x: number; y: number };
    }[];
    handPhases: number;
    hardHandPhases?: number;
    powers: string[];
    sink: { seconds: number; attack: string; every: number; message: string };
    specials: string[];
    specialEvery: number;
    hardSpecialEvery?: number;
    clench: { share: number; window: number; seconds: number; message: string };
    // Its frames in the wall as the game draws them (GameView.drawOlm, OLM_WALL), a side each: their
    // middles in world tiles, turned yaw
    frames?: {
        yaw: number;
        head: { x: number; y: number };
        left: { x: number; y: number };
        right: { x: number; y: number };
    }[];
    // On screen as each phase begins, with its power's name in place of {power}, and the last's
    riseMessage: string;
    headMessage: string;
};

// One of Akkha's four quadrants' elements: what it does to whoever's hit in it (on top of the
// damage), its spot animation, the trailing orb dropped in it (an enemy, only drawn), its symbol,
// and its colour: its symbol's and the funnel of light round it as it lights up for Memory Blast,
// and the orbs a blast throws up
export type AkkhaElementDef = {
    name: string;
    effect: PlayerEffectDef;
    spotAnim: number;
    orb: string;
    symbolLoc: number;
    glow: number;
};

// Zebak's fight (BossDef.zebak; Sim.stepZebak), as content/tombs.ts's ZEBAK says
export type ZebakDef = {
    specials: number[];
    acid: {
        count: number;
        half: number;
        upsetHalf: number;
        damage: number;
        ramp: number;
        poison: PlayerEffectDef;
        loc: number;
    };
    jugs: {
        enemyId: string;
        count: number;
        speed: number;
        reach: number;
        water: number;
        upsetWater: number;
        breakSpotAnim: number;
        splashSpotAnim: number;
    };
    roar: {
        boulders: number;
        seconds: number;
        hits: number;
        share: number;
        knock: number;
        shelter: number;
        look: string;
        radius: number;
        spotAnim: number;
        seq: number;
        message: string;
        roarMessage: string;
        // Drawn only: the roar's shockwave, spotAnim rolling out from him reach tiles
        // over seconds, and the camera's shake (0 to 1) as it goes
        shockwave: {
            spotAnim: number;
            seconds: number;
            reach: number;
            scale: number;
            shake: number;
        };
    };
    waves: {
        count: number;
        gap: number;
        leastGap: number;
        speed: number;
        delay: number;
        damage: number;
        shove: number;
        look: string;
        seq: number;
        message: string;
    };
    clouds: {
        enemyId: string;
        every: number;
        drain: number;
        heal: number;
        arterial: number;
        message: string;
    };
};

// Kephri's fight (BossDef.kephri; Sim.stepKephri), as content/tombs.ts's KEPHRI says
export type KephriDef = {
    // soldierFeed: of a shield, what each of the Soldier Scarab's heals puts on it
    shields: { count: number; share: number; overcharge: number; soldierFeed: number };
    intermissions: {
        swarms: number[];
        overlords: string[][];
        moreOverlords: string[][];
        message: string;
        endMessage: string;
    };
    swarm: {
        enemyId: string;
        shield: number;
        heal: number;
        reach: number;
        cadence: number[];
        trios: number;
        medic: number;
    };
    dung: {
        // Seconds between, on her last (every's for the shields), and the least either comes to
        // with the path level
        every: number;
        finalEvery?: number;
        least: number;
        warn: number;
        knock: number;
        stun: number;
        damage: number;
        gap: number;
        radius: number;
        seconds: number;
        spotAnim: number;
        dropSpotAnim: number;
        pileLoc: number;
        message: string;
        thrownMessage: string;
    };
    eggs: { explodeId: string; fuse: number; radius: number; damage: number; spotAnim: number };
    arcane: {
        enemyId: string;
        charge: number;
        disperse: number;
        spotAnim: number;
        spots: [number, number][];
        message: string;
    };
    overlordAt: Record<string, [number, number]>;
    finalMessage: string;
};

// Akkha (the Tombs of Amascut). He fights in one style at a time, praying against it (his forms,
// each an enemy of its own), and every specialEvery attacks does a special instead and changes to
// another style. The floor's four quadrants (TombsPathDef boss.quadrants) each have an element.
export type AkkhaDef = {
    forms: string[];
    // How bright his room is for his fight (drawn only), in place of the Tombs' dimmer ambient
    ambient: number;
    // Attacks between his specials. After Memory Blast, his next also waits till he's been back on
    // the floor as long as it took (Sim.startAkkhaSpecial), however many attacks he's made
    specialEvery: number;
    elements: AkkhaElementDef[];
    // Memory Blast, Simon says: he vanishes, the symbols light up one after another, each beside the
    // last (never across), flash seconds each and gap between; then, burst seconds apart (quick
    // with Feeling Special), every quadrant but the next in the order is blasted, for damage (a
    // share of your hitpoints, through armour) and its element. steps long, one more every
    // perLevels path levels, up to most.
    memory: {
        steps: number;
        perLevels: number;
        most: number;
        flash: number;
        gap: number;
        burst: number;
        quick: number;
        damage: number;
        message: string;
    };
    // Detonate, in a party only: everyone's marked, and seconds later each goes off in a plus round
    // their tile (an X instead, half the time, with Feeling Special), for damage (a share of the
    // hitpoints of whoever else is on those tiles, through armour) and spotAnim on each. Whoever's on
    // the same tile as them is spared, so a party all on one tile takes nothing.
    detonate: { seconds: number; damage: number; spotAnim: number; message: string };
    // Trailing orbs: for seconds, an orb on every tile anyone leaves, armed after arm seconds, that
    // goes off (damage, its quadrant's element) under whoever comes within radius; gone linger
    // seconds after. Feeling Special drops one ahead of you too.
    orbs: {
        seconds: number;
        arm: number;
        radius: number;
        damage: number;
        linger: number;
        message: string;
    };
    // While his orbs are out he uses only these of his attacks (by name, whichever form he's in):
    // shapes a single deliberate step answers, so standing still is a choice that can be made
    orbAttacks?: string[];
    // His shadows: at each of these shares of his hitpoints, enemyId comes in each quadrant's
    // corner (corner tiles out from the middle each way), and he can't be hurt but in a quadrant
    // whose shadow is dead (his middle inside tiles clear of the lines between them). Only one's
    // to be dispelled: once one's struck the rest are shielded (struckMessage) till they're
    // restored at the next share. One timer runs for them all: every flood seconds
    // (warned warn seconds ahead) each quadrant whose shadow's still up floods, for damage (a
    // share of your hitpoints) and its element.
    shadows: {
        at: number[];
        enemyId: string;
        inside: number;
        hpShare: number;
        corner: number;
        flood: number;
        warn: number;
        damage: number;
        message: string;
        warnMessage: string;
        floodMessage: string;
        endMessage: string;
        struckMessage: string;
    };
    // His final stand (the form he rises as, BossDef.rises): in a corner, out of reach, he sends
    // Unstable Orbs straight across the floor every `every` seconds (quicker with the path level),
    // and goes to another corner once he's lost moveAfter of his hitpoints there (more for a party)
    // or after moveSeconds
    unstable?: {
        every: number;
        least: number;
        speed: number;
        moveAfter: number;
        moveSeconds: number;
    };
};

// A while a boss can't be hurt and does only some of its attacks (BossDef.shadowRealm, exhumes,
// yellows). It picks among them at random, whatever their range, cooldown or enraged, so an
// attack named here is used as it is (Sotetseg's faster maze, before he's enraged). It lasts
// seconds at the most.
export type BossOrdealDef = {
    at: number[];
    seconds: number;
    attacks: string[];
    interval: number;
    // Used once as it begins, before any of attacks: an exhumes' marks laid all at once (the
    // Champion of Scabaras's nests), rather than coming among them
    opener?: string;
    message: string;
    endMessage: string;
    // A hit stops at its next share till that one's begun, so no build skips it (the Chambers')
    held?: boolean;
};

// A boss's corpse flowers: lines cross near the player, and the quarters but
// one hurt them every interval seconds for seconds, healing the boss
export type QuartersDef = {
    seconds: number;
    interval: number;
    // While the flowers stand the boss stays put and uses only these of its
    // attacks (by name, cooldowns or not), one every interval seconds
    during?: { attacks: string[]; interval: number };
    // How much of its shield the boss gets back for each hit
    heal: number;
    // Tiles from the player the lines cross at most, and how far apart the
    // flowers along them stand
    offset: number;
    spacing: number;
    // Scenery for the flowers: on the lines of the safe quarter, and elsewhere
    safeLocId: number;
    hurtLocId: number;
};

export type BossAttackDef = {
    name: string;
    // Akkha's: its hit brings the element of the quadrant it lands in (AkkhaDef.elements)
    elemental?: boolean;
    // A glow under it as it winds up, on each spot it'll land (on the boss when it has none),
    // growing as the hit comes. Only drawn, on a map with lighting.
    light?: LightLook;
    // Only on a raid's expert mode
    expert?: boolean;
    // Only on hard mode (a fight map's own: Ocellus's Void Augmenter)
    hard?: boolean;
    // swing: hits around the boss once the windup is done (step away to dodge);
    // projectile: fired where the player stands, so moving dodges it;
    // blast: lands on the spot the player stood on when it was cast;
    // teleport: the boss blinks away to somewhere else near the player;
    // summon: calls in enemies around the boss;
    // pattern: fires BulletPatternDef's volleys;
    // ground: marks the ground, GroundPatternDef;
    // quarters: QuartersDef's flowers split the arena;
    // surge: goes to the arena's edge in line with the player, then charges
    // right across it, hitting what's in its lane;
    // mark: lands effect or parasite on the player, however far they run;
    // tether: a beam to its partner for a while (tether)
    kind:
        | "swing"
        | "projectile"
        | "blast"
        | "teleport"
        | "summon"
        | "pattern"
        | "ground"
        | "quarters"
        | "surge"
        | "mark"
        | "tether";
    // Out of the player's 25 base hitpoints; the biggest hits take about half
    damage: number;
    // Seconds the boss stands winding up (and animating) before it lands
    windup: number;
    // What it does to the map's floor (MapDef.floor) as it starts, aimed at the player it's after
    // (Sim.floorAct): drop the tile under them, start a pattern, change phase. floorAt "boss":
    // aimed at the boss instead (a ripple out from its stomp); "landing": a blast's, done as it
    // lands, at each spot it lands on (Ocellus's earth cracking the tile it hits)
    floor?: FloorActionDef;
    floorAt?: "boss" | "landing";
    // What it does with the map's rule (MapDef.rule), as it lands: heart, a root heart where the
    // boss lands, the first time it's used; lane, roots laid along the way a surge or lunge went,
    // radius tiles either side of it; vent, under the cold (ColdRuleDef), the gas vent nearest
    // the spot it's aimed at puffs as it lands; snuff, under the cold, a swing that's hidden from
    // behind a pillar (cover) puts out every lit brazier it can see; chills, under the cold, a hit
    // adds this much cold. Nothing on a map without a rule.
    rule?: { heart?: boolean; lane?: number; vent?: boolean; snuff?: boolean; chills?: number };
    // Ground attacks: each spot leaves a piece of debris, locId, standing seconds, most at once
    // (the oldest goes first): cover the boss's projectiles break on. Not in anyone's way.
    debris?: { locId: number; seconds: number; most: number };
    // A swing hidden from (cover): the wash over the arena as it winds up, its colour (r, g, b)
    // and how strong at its height, in place of a gaze's warm one (BossFightView.paintGaze): in
    // the dark, a pale one the shadows show against
    coverWash?: { rgb: string; alpha: number };
    // A swing hidden from (cover): each piece of debris (not the wreck, ArenaFeatures.wreckage)
    // that hid someone from it is smashed as it lands, with impact on it (the Awakened Leviathan's
    // torrent: cover's used up)
    smashes?: { impact?: ImpactDef };
    // Seconds before this attack can be used again, on top of the boss's
    // attack interval
    cooldown: number;
    // Used when the player is between minRange and range tiles away
    range: number;
    minRange?: number;
    // Relative chance of picking this attack among the ones in range
    weight: number;
    // Swings and blasts: tiles around the boss (or the spot) they hit.
    // Teleports: how far from the player the boss lands.
    // Surges: tiles either side of the lane's middle.
    // Projectiles: each one's hit radius (0.35 tiles unless set).
    radius?: number;
    // Surges: total length of the lane; otherwise it runs across the arena.
    surgeLength?: number;
    // The Great Olm's: used only in phases with this power (OlmDef.powers)
    power?: string;
    // Swings: hits only a wedge this many radians across, in the way the boss
    // faced as it began, and under the boss (around it, underRadius tiles).
    // coneAlpha: how much more solid its wedge and the circle under the boss are drawn: a big
    // one over bright ground, or in a dark room, wants to be plainer. Set at all (even to 1),
    // both are drawn at full strength as a lunge's strip is, not as faint as other warnings,
    // and then multiplied by it; unset, they're as faint as the rest (BossFightView.drawCone)
    cone?: number;
    coneAlpha?: number;
    underRadius?: number;
    // The void over what it'll hit (a swing's wedge or strip, as it winds up), in place of most of
    // its red: a loc laid every so many tiles across it, each fitted to fit tiles' radius, growing
    // in as it comes and gone a moment after it lands; the red's then a faint outline only
    // (BossFightView.drawWindupVoids: Ocellus's Blade, the real fight's void pools)
    voids?: VoidPoolsDef;
    // Projectiles: tiles per second, how many (fanned out by spread radians),
    // and how fast they turn towards the player (radians per second).
    // Blasts: how many land (the first on the player, the rest scattered up
    // to spread tiles around them).
    speed?: number;
    count?: number;
    spread?: number;
    homing?: number;
    // Shown on the boss as it's used (where it leaves, for a teleport), in
    // flight, and where it hits (where it arrives)
    castSpotAnim?: number;
    spotAnim?: number;
    impactSpotAnim?: number;
    // Projectiles: an item drawn in flight instead of spotAnim (Oddenstein's potions), this
    // many times its usual size (a wave's spotAnim too: Ocellus's water)
    projectileObjId?: number;
    projectileScale?: number;
    // Summons: what comes, and how many.
    // beside: they turn up by the player rather than the boss.
    // holds: the player can't move until they're dead or this many seconds
    // have gone, and the boss holds off whatever they couldn't step out of.
    // walkTo: they turn up around the boss, distance tiles out, and walk to
    // it. Those that get there are absorbed: when the last is dead or
    // absorbed, a blast no one can dodge hits for damage, plus perAbsorbed
    // for each one. (The Nightmare's Sleepwalkers.)
    // scatter: they turn up at random, as far off as a wave's enemies do, and
    // come for the player (Phosani's husks, which hold once they arrive).
    // distance: tiles from the boss (or the player, with beside) they turn up,
    // in a ring, instead of right by them (Phosani's rooted husks).
    // thrown: they fly out of the boss to spots about distance tiles off in
    // random directions, over seconds, and can't be hit until they land; what
    // hatches counts its time from landing (Phosani's eggs, to be chased down).
    summon?: {
        enemyId: string;
        count: number;
        // Comes with them, one of it (a Husk of each kind)
        alsoId?: string;
        beside?: boolean;
        scatter?: boolean;
        distance?: number;
        // onGroups: thrown onto the middle of one of these floor groups that's standing and no hero's
        // on, at random (Ocellus's void entities, onto a quadrant you're not on)
        thrown?: { seconds: number; onGroups?: string[] };
        holds?: number;
        // heals: each that gets there heals the boss this share of its hitpoints (Xarth's corpses)
        walkTo?: { distance: number; perAbsorbed: number; heals?: number };
        // They turn up on the boss's side towards whoever it's after, distance tiles out, as if
        // out of its hands (Yama's Voidflares)
        toward?: boolean;
        // Each makes for the nearest closed sarcophagus of the Tombs boss's arena, and opens it
        // if it gets there (Ba-Ba's baboons: Sim.stepSeeker)
        sarcophagi?: boolean;
    };
    // A mark on the player, bursting after seconds for damage (and the attack's
    // hit damage does nothing), leaving enemyId behind. An antidote keeping
    // poison off halves the hit, and leaves weakEnemyId instead. (The
    // Nightmare's parasites.)
    parasite?: { seconds: number; enemyId: string; weakEnemyId: string };
    pattern?: BulletPatternDef;
    ground?: GroundPatternDef;
    quarters?: QuartersDef;
    // Boss animation while winding it up (the boss's attackSeq when unset)
    seq?: number;
    // Seconds into seq that its blow falls: seq's timed to land as the attack does, held on its
    // first frame (the blow drawn back) until then, so what it's seen to do is what hits (his
    // lunge's slash, his slam)
    strikeAt?: number;
    // Cache sound effects as it starts winding up, when it's used and when it
    // hits
    windupSound?: number;
    sound?: number;
    hitSound?: number;
    effect?: PlayerEffectDef;
    // Armour doesn't soak any of it (Verac's flail hits through defences)
    ignoreArmor?: boolean;
    // Blasts: the boss jumps onto the spot the player stood on, landing as it
    // hits (one of several, the first)
    leap?: boolean;
    // Faded into the dark for its windup: out of reach (Enemy.shieldEnd) and drawn dark till it
    // lands (a teleport's: the Skeletal mystics, borrowed from Ocellus)
    fades?: boolean;
    // Used again this many more times straight after, each wound up for
    // windup seconds, before the boss's usual interval: dashes back to back,
    // claws again and again. A surge's lane and a ground attack's spots are
    // picked afresh each time.
    chain?: { times: number; windup: number };
    // Another of the boss's attacks, by name, begins delay seconds after this
    // one's fired, before anything else and whatever's still in the air: slow
    // rings and then an aimed barrage, a fan that parts round the player and
    // then a claw where they stand
    follow?: { attack: string; delay: number };
    // The boss leaps to the middle of the arena as it begins (castSpotAnim
    // where it left), and a quarters attack's lines cross there
    toMiddle?: boolean;
    // Only used once the boss is enraged
    enraged?: boolean;
    // Only used in its boss's shadow realm, exhumes or yellows (BossDef), never picked otherwise
    ordeal?: boolean;
    // The Tombs of Amascut: with this invocation on, the attack's that much bigger, quicker or
    // harder (Boulderdash's boulders twice as fast, Shaking Things Up's wider shockwave)
    // (count: a summon's more of them; speed: a pattern's bullets, or a surge's charge; times:
    // that many more links of its chain, Acceleration's second charge)
    invoked?: {
        id: string;
        speed?: number;
        radius?: number;
        damage?: number;
        count?: number;
        times?: number;
    };
    // The Wardens: not used while the obelisk's special strikes, nor within this many seconds of
    // one landing (Entomb's hold under its beam was a hit nobody could help)
    clearOfObelisk?: number;
    // Blasts: each one breaks up where it lands into count shards flying out all round (drawn as
    // the attack's spotAnim), each doing damage (Ba-Ba's rockfall)
    // (scale: drawn that much bigger than they hit, to be seen)
    shards?: {
        count: number;
        speed: number;
        range: number;
        radius: number;
        damage: number;
        scale?: number;
        // Drawn as this spot animation rather than the attack's own (the rock that falls is too
        // small and dark to dodge the pieces of), and lit up this much against dark ground (0 to 1)
        spotAnim?: number;
        bright?: number;
        // Drawn as this enemy's model, playing its walk, as BulletPatternDef.look
        look?: string;
    };
    // Blasts: what lands, drawn falling into each circle from height tiles up over the windup,
    // as this enemy's model playing its walk (Ba-Ba's boulder, spinning), or this spot animation
    // (the Olm's crystals), scale times its size
    falls?: { height: number; scale: number } & (
        | { look: string }
        | { spotAnim: number; look?: never }
    );
    // Blasts: marked by a shadow on the floor rather than a red circle, with this spot animation
    // played at each spot over the windup (the debris coming down ahead of Ba-Ba's boulder)
    shadow?: { debrisSpotAnim?: number };
    // Blasts: landing this many tiles from the player, never on them, on ground they can get to
    beside?: { min: number; max: number };
    // Blasts: each leaves a rock where it landed, radius tiles across and solid, for seconds,
    // drawn as one of these enemies' models (Ba-Ba's boulder: what to take cover by)
    leavesCover?: { seconds: number; radius: number; looks: string[] };
    // Lands on everyone not within reach of a rock left by leavesCover, for this share of their
    // most hitpoints, armour or not (Ba-Ba's avalanche, after her boulder)
    takeCover?: { reach: number; share: number };
    // Only used in these of the boss's phases (BossDef.phases), counting from 1
    phases?: number[];
    // Only used while its hitpoints are below (or at) this share of its most, or above it: a turn
    // within a phase (Ocellus's Rending Charge, a pair from 85%)
    whileHp?: { below?: number; above?: number };
    // Blasts: seconds its spotAnim's seen flying from the boss before it lands
    // (BossFightView's FLIGHT_SECONDS when unset): a bolt thrown the whole of its warning
    flight?: number;
    // Teleports: to a spot distance tiles from the arena's middle (ArenaFeatures.rise, or the
    // bossArena's), near to far tiles from the player, as far round from where it stood as it can
    // be (give or take), rather than near them; playing arriveSeq as it's there (Ocellus's Keeper's
    // Step round the rim, kept on the screen)
    rim?: { distance: number; near?: number; far?: number; arriveSeq?: number };
    // Its animation as it misses and its guard drops (opens): Ocellus spent by a charge that
    // caught no one
    missSeq?: number;
    // Shown on the boss from its windup's start till it lands (where it's going, with toMiddle):
    // what it gathers to let go (Ocellus's charge)
    windupSpotAnim?: number;
    // The Tombs: only used with this invocation on (Feeling Special's tracked lunge)
    onlyWith?: string;
    // Said over the boss's head when it's used, like OSRS overhead chat
    shout?: string;
    // A message on screen when it's used, for attacks the player has to do
    // something about: an instruction, shown the first time it's used in a run, one after
    // another with a quieter boss's (GameClient.showInstruction), so it's for what to do, not a
    // warning each cast (the attack's own telegraph is that)
    message?: string;
    // Blasts: each one leaves a pool that lasts seconds, hurting a player
    // standing in it every interval seconds, with effect if it's set (Slash
    // Bash's bile). radius is the pool's; damage is like the attack's.
    pool?: {
        seconds: number;
        radius: number;
        damage: number;
        interval: number;
        effect?: PlayerEffectDef;
        // Scenery it's drawn as, spread to its radius
        locId: number;
        // Every so many seconds each one lights another beside it, up to most of them at once
        // (Xarth's fire taking the Exchange); a new one lasts seconds from then
        spreads?: { every: number; most: number };
        // A hero's own button (HeroAbilityDef, by id) that puts it out where it lands (Ice barrage)
        dousedBy?: string;
    };
    // Blasts: the last of the spots each bring one of these enemies, unless
    // the boss still has that kind up; they drop nothing (the Mimic's red,
    // green and blue candies bring its Third Age minions)
    candies?: string[];
    // Blasts: the spot animation of each spot in turn in place of
    // impactSpotAnim (each candy's colour)
    impactSpotAnims?: number[];
    // Stopped by the boss's glyph (BossDef.glyph): a swing or blast lands
    // on the player only if the glyph isn't between them and the boss, and
    // projectiles break on it, so the player can hide behind it.
    blockable?: boolean;
    // Swings: a straight strip from the boss, width tiles across and length long,
    // the way it faced as it began, rather than round it (a lunge)
    // dash: the boss goes that far along it as it lands, stopping short at anything in its
    // way, and stunned if that's one of the map's pillars (BossDef.guard); a rock left by
    // leavesCover only stops it short (a surge's stopped and stunned by such a rock), unless
    // rocks: then it's stunned by one as by a pillar (the Guardians' charge into their rockfall)
    // track: for this many seconds of its windup the strip turns after the nearest player (no
    // quicker than LINE_TRACK_TURN), then it's locked: a step taken too soon is followed
    line?: { width: number; length: number; dash?: number; track?: number; rocks?: boolean };
    // A miss (no one's hit) leaves its guard down for this many seconds (BossDef.guard): a swing
    // or blast, a wave or boomerang that reached no one, a surge that crossed without hitting
    // anyone, a ground mark that landed on no one
    opens?: number;
    // On a map of two worlds, begun only while the party's in this one, and landing only on whoever's
    // in it there: gone into the other, it misses (and with opens, the guard's down). The Awakened
    // Whisperer's screech, which the realm's out of.
    world?: 0 | 1;
    // A spell it channels (BossDef.guard): its guard's down from the moment it begins until it's
    // cast (a summon's walkTo: until its walkers are all in or dead), and the fight's button
    // landing on it meanwhile breaks it: nothing's cast (walkers scatter, no blast), and its
    // guard stays down stagger seconds more, with broken on screen (the Scarab Mages')
    channel?: { stagger: number; broken?: string };
    // Swings: hits only beyond this many tiles from the boss, so the shelter's at its feet (the
    // elder's sandstorm over the whole room)
    outside?: number;
    // Its arena's attack that hurts the boss too, if it's caught in it: a bolt that
    // reaches it (and stops there), a cell struck under its middle, a thrown sword through
    // it (once each way), for damage, stunning it (BossDef.guard) with stun
    turns?: { damage: number; stun?: boolean };
    // What it throws up as it lands (ImpactDef): round the boss, or a lunge's at the end of
    // its strip, with its trail along it; a ground attack's at each mark, a blast's on each spot
    impact?: ImpactDef;
    // Blasts: a square this many tiles across on each spot (on the middle of its
    // tile for an odd size), rather than radius round it; impactSpotAnim on every
    // tile of it
    square?: number;
    // Projectiles: a wave along the ground rather than a shot: it goes on through
    // whoever it hits (each once) for reach tiles, along where they were as it
    // began (as a boomerang does), not where they are as it's fired
    wave?: { reach: number };
    // Projectiles: out reach tiles the way they're thrown, then back the way they
    // came to where they were thrown from, hitting each player once each way; at
    // the end catchSeq on the statue that threw it (statues) and catchSound
    // toEdge: out to where its line leaves the bossArena instead (a knight's sword thrown right
    // across the court, to its far side), never less than reach
    boomerang?: { reach: number; toEdge?: boolean; catchSeq?: number; catchSound?: number };
    // Its spotAnim turned this much more (RS yaw units) than the way it's going: a model that
    // faces back along its way (his shock wave's)
    spotYaw?: number;
    // Swings: something falling out of the sky onto where the player stood as it began, over its
    // windup, from height tiles up, with shadowSpotAnim growing under it (Yama's meteor). It's
    // drawn, not a mark on the ground: the swing's radius is what it hits. dark: the scene's
    // light while it falls, on a map with lighting. breaksAt: the seconds into spotAnim's own
    // animation where it starts to break up; it falls on the frames before, slowed to its windup,
    // and plays the rest where it ends, landed or stopped in the sky. Without it, its animation
    // plays on as it falls.
    meteor?: {
        spotAnim: number;
        shadowSpotAnim?: number;
        height: number;
        dark?: number;
        breaksAt?: number;
    };
    // Stopped by a hero's own button (HeroAbilityDef, by id) landing on the boss while it winds
    // this up (the Owl's gaze stopping Yama's meteor): it's lost, broken shows where it would have
    // landed (where it is, if it isn't a meteor), and the boss is stunned for stun seconds and
    // its guard's down for open (BossDef.guard), saying shout
    interruptedBy?: {
        ability: string;
        open: number;
        stun: number;
        broken?: ImpactDef;
        shout?: string;
    };
    // Projectiles: thrown from count of the map's knight statues (ArenaFeatures.knights),
    // picked at random as it begins, at where the player was then, not from the boss
    from?: "knights";
    // Projectiles and bullets: drawn as this enemy (its NPC, playing its idleSeq),
    // never spawned, rather than as spotAnim (the knights' spinning sword)
    lookId?: string;
    // Whoever it hits: dragged to pull tiles from the boss (just clear of it at the
    // nearest) over pullSeconds (0.25
    // when unset), held there for bind seconds, and the boss straight on with
    // attack (by name) on them, whatever it was winding up (a shock wave that binds,
    // then a flurry)
    onHit?: { pull?: number; pullSeconds?: number; bind?: number; attack?: string };
    // Whoever it hits: knocked distance tiles straight away from it (as far as open ground goes)
    // over seconds, and out of whatever of their own they were casting (Yama's swat at a gaze
    // cast too close for his pillars, BossDef.gazeWard.tooClose)
    push?: { distance: number; seconds: number };
    // Swings: whoever's out of its sight behind a pillar of the map's (ArenaFeatures.pillars), or
    // of its lair's (LairDef.pillars), is spared (inShadow in core/arena.ts). While it winds up,
    // the arena's lit and the pillars' shadows are drawn on the floor, soft-edged
    // (BossFightView.drawGazeShadows). crumbles: a lair's pillar that spared anyone crumbles.
    cover?: boolean;
    crumbles?: boolean;
    // Only used while its lair's boss is empowered (LairDef.empowered): the fallen one's
    empowered?: boolean;
    // Stopped by being hit for share of the boss's hitpoints while it winds this up (K'ril's
    // ritual): it's lost, broken shows on the boss, and the boss is stunned for stun seconds and
    // its guard's down for open (BossDef.guard), saying shout
    breakable?: { share: number; open: number; stun: number; broken?: ImpactDef; shout?: string };
    // Landed, the boss heals this share of its hitpoints (a ritual finished)
    heal?: number;
    // The map's statues it's done with, drawn by the fight (the map leaves their
    // model out): its own (a row attack's rows', the knights that throw) or all
    // of ArenaFeatures.statues' group. windupSeq plays from its beginning till it's
    // fired (a pattern's delay too), then seq.
    statues?: { locId: number; group?: string; windupSeq?: number; seq?: number };
    // An ambient that's a rhythm, not attacks (BossPhasesDef ambients): every row
    // of the map's fires (ArenaFeatures.fires), each stagger seconds behind the
    // last, warns for warn seconds, burns for burn (hurting whoever's on it,
    // once every interval) and goes out for out, every period seconds, from the
    // first phase it's in until the fight's over or a phase leaves it out. Drawn
    // as locId playing seqs at each row; sound as each starts to burn.
    // A beam from the boss to the nearest living partner (by enemy id) for seconds, swinging as
    // they move: after warn seconds it hurts whoever's within width / 2 of it for the attack's
    // damage, each of them once every interval (the Scarab Mages' sand). Drawn as spotAnim laid
    // along it. Used as it lands, or as an ambient (BossPhasesDef ambients).
    tether?: { partner: string; width: number; seconds: number; interval: number; warn: number };
    // A rift (a pair of portals, ArenaFeatures.gates' kind) opened as it begins: one mouth near
    // tiles behind the boss, turned to it, its twin behind tiles from the player, turn degrees
    // round from the way to the boss (to the side what stands for the boss is on, BossPhasesDef
    // stands, else either), turned to them, on floor if it can be. half: each mouth's half width.
    // It closes
    // seconds after it lands. A pattern with origin "rift" comes out of the twin; the boss's own
    // bullets never go back through it, and a hero's bolts fired into the twin come out by the
    // boss, behind its guard, for behind times their damage (Ocellus's Rift Volley). Drawn as
    // spotAnim, openSpotAnim as it opens and closeSpotAnim as it shuts.
    rift?: {
        near: number;
        behind: [number, number];
        turn: [number, number];
        seconds: number;
        half: number;
        behindDamage: number;
        spotAnim: number;
        openSpotAnim?: number;
        closeSpotAnim?: number;
        // Drawn glowing in this colour (0xRRGGBB): the gates' orange portal made a rift's purple
        tint?: number;
    };
    // A hand that turns about the arena's middle (ArenaFeatures.rise) all the time, a phase's
    // (BossPhasesDef hands): a line width tiles across from from tiles out to reach, turning turn
    // degrees a second, hurting whoever's across it for the attack's damage, each of them once
    // every interval seconds. A notch notch.width long in it, its middle going in and out between
    // notch.near and notch.far tiles over notch.period seconds, is the way through. Drawn as a
    // strip on the floor, its notch left out (Ocellus's Blade's hand).
    hand?: {
        from: number;
        reach: number;
        width: number;
        turn: number;
        interval: number;
        notch: { width: number; near: number; far: number; period: number };
    };
    // A beam from its hazard actor (BossHazardActorDef: the Guardian's Hyper Beam): a thin line
    // from it to the nearest player, following them lock seconds, then held still hold seconds (its
    // strip shown, width across, from tiles out from it to reach or the floor's edge), then it
    // fires: the cache's own beam, spotAnim, played on the actor and turned down the line (its
    // frame fireFrame as it fires, from lock + hold before), nothing stopping it. What it covers is
    // what's drawn of it over the floor: sweep, by ticks after it fires, the stretch of the line
    // [tail, front] tiles out from the actor (between two, as between), till the last. Whoever's in
    // that stretch (width across) is hit once; its boss in it takes boss.share of its hitpoints
    // and its guard drops boss.open seconds. The floor's tiles it sweeps over crack and fall (the
    // floor's drop warning, and back as it rebuilds); pose: its actor's (MapPropDef) while it
    // focuses; impactSpotAnim where it reaches.
    beam?: {
        lock: number;
        hold: number;
        from: number;
        reach: number;
        width: number;
        boss?: { share: number; open: number };
        pose?: string;
        spotAnim: number;
        fireFrame: number;
        sweep: { ticks: number; tail: number; front: number }[];
        message?: string;
    };
    // A ring that goes out from the arena's middle as it lands, from tiles out to to, speed tiles
    // a second, width tiles thick, hurting whoever it passes over once: but for gaps of gapWidth
    // degrees, one where each of the phase's hands is as it goes and the rest evenly round, gaps
    // in all. Its way, and its gaps, are shown on the floor through its windup (Ocellus's
    // Discharge).
    discharge?: {
        from: number;
        to: number;
        speed: number;
        width: number;
        gaps: number;
        gapWidth: number;
    };
    // He destroys a floor group (one of groups) the player he's after stands on as it begins (or,
    // on none of them, the nearest still standing): it shakes from the start, spotAnims on it (a
    // quarter turn each, by the group's corner: ne, nw, se, sw), and as it lands whoever's on it
    // is hit and it falls for the rest of the fight, with whatever floor of the platform that
    // leaves cut off from the arena's middle. Unless an anchor stands on it (FightAbilityDef
    // anchor): then it cracks and stays. Never begun while only keep of them stand, nor once most
    // have fallen to it this phase (Ocellus's Unleash). outSeq: played as it lands; opens: the
    // guard drop after it (BossAttackDef.opens).
    unleash?: {
        groups: string[];
        keep: number;
        most: number;
        spotAnims?: number[];
        outSeq?: number;
        anchoredMessage?: string;
    };
    // Tears share of the current hitpoints of the player it's after (never the last) into a
    // fragment, flung over flight seconds to the farthest point of these groups' floor from them
    // that's standing, not shaking, and can be walked to from where they are (onto an island
    // through its open gate). It drifts back to the boss at drift tiles a second over floor that
    // stands (an island's through its gate), flung on to the nearest such floor if its own shakes
    // or goes, so it can always be walked to: walked into, it heals them what it held; reaching
    // the boss, it heals the boss heal times that. Drawn as spotAnim, flightSpotAnim flying, and
    // pickupSpotAnim / bossSpotAnim where it's caught (Ocellus's Soul Siphon). It can't be dodged.
    // back: the share of what it held that walking into it gives back (all of it when unset; more
    // than 1 gives back more than it took, never past their hitpoints). home: in these phases
    // (1-based, as phases) it's flung to the group of groups they're on (the farthest of it from
    // them they can walk to without leaving it), or, on none of them or nowhere of theirs it can
    // go (shaking), to the nearest by walking of nearest that has somewhere (the farthest of it
    // from them); nowhere at all, it's not torn out (Ocellus's quadrants and islands in phase 3)
    siphon?: {
        share: number;
        back?: number;
        groups: string[];
        home?: { groups: string[]; nearest: string[]; phases: number[] };
        flight: number;
        drift: number;
        heal: number;
        reach: number;
        spotAnim?: number;
        flightSpotAnim?: number;
        pickupSpotAnim?: number;
        bossSpotAnim?: number;
        message?: string;
    };
    // Swings with a line: the tiles of this floor group its strip crosses shatter as it lands,
    // falling at once, back with their rebuild (Ocellus's Cleave and the stepping stones)
    shatters?: string;
    // Swings with a cone: count void cracks left across its wedge, distance tiles out, each a
    // circle radius round, hurting whoever's in one damage every interval seconds for seconds,
    // drawn as spotAnim (Ocellus's Shadow Slash)
    scars?: {
        count: number;
        distance: number;
        radius: number;
        seconds: number;
        interval: number;
        damage: number;
        spotAnim?: number;
    };
    // At most one of the attacks in this group every seconds (whichever it was): void entities
    // that come every 20 s, a Rift or a Siphon
    // shared: kept by every boss with the group, so several fought together take turns (the
    // Lizardman shamans' jumps)
    spaced?: { group: string; seconds: number; shared?: boolean };
    cycle?: {
        period: number;
        stagger: number;
        warn: number;
        burn: number;
        out: number;
        interval: number;
        locId: number;
        seqs: { warn: number; burn: number; out: number };
    };
};

// A fight's own button (MapDef.fight.ability): Space, a pad's bottom face button or the
// touch screen's, once every cooldown seconds. It hits the boss for damage, with impact on it,
// as long as the boss's middle is within reach tiles of the player's; out of reach it does
// nothing and costs nothing. With two final bosses up (the Scarab Mages) it hits either, one
// with its guard down first, then the nearer, and breaks a spell it's channelling
// (BossAttackDef.channel). The player plays playerSeq (one of their weapons' own, so it's
// baked) as it goes, with sound; iconObjId is its button. The Tombs of Amascut carry one too
// (TombsDef.ability), played with your own character.
export type FightAbilityDef = {
    id: string;
    name: string;
    damage: number;
    // Hits for this share of the boss's max hitpoints instead of damage, with none of the hero's
    // bonuses to damage (so it scales with the raid level and the party, as the boss does)
    damageShare?: number;
    reach: number;
    // Its reach while the boss's guard is down (BossDef.guard), when it's worth most
    openReach?: number;
    cooldown: number;
    iconObjId: number;
    impact?: ImpactDef;
    sound?: number;
    playerSeq?: number;
    // Coaches the player (AbilityButton): early in a fight, until it's used, a hint says what it's
    // for, and while the guard's down it pulses with a tag saying so. The Tombs' and their quest's.
    guide?: boolean; // Clears the map's rule (its roots) within this many tiles of the player as it goes, and so goes
    // off with the boss out of reach too, hitting whatever else is in reach (Awakened Vardorvis's
    // Chop: his captors and his head)
    cut?: number;
    // Turns the party between the worlds of a map of two (RealmRuleDef), whether the boss is there
    // or not: coming out into the city within reach of it, it hits it for damage (the Awakened
    // Whisperer's Blackstone)
    turn?: boolean;
    // Lights the brazier within reach tiles of the player at once, for its full burn, under the
    // cold (ColdRuleDef), whether the boss is near or not; and one that was out or dying, lit
    // within flare tiles of the boss, flares into it for damage (the Awakened Duke's Kindle).
    // Taken only beside a brazier.
    kindle?: { reach: number; flare: number };
    // Stuns the boss it lands on for this many seconds (BossDef.guard: its guard down, whatever it
    // was winding up lost), as an attack of its arena's does (the Awakened Leviathan's Shadow)
    stun?: number;
    // Thrown down where the hero stands, whether the boss is near or not (Ocellus's Anchor):
    // locId stands there for seconds, with the floor within hold tiles of it held
    // (ArenaFloor.hold: what would fall cracks instead), and the boss within reach of it as it
    // lands (openReach while its guard's down) is caught by its chain, drawn as chainSpotAnim
    // laid from it to the boss: stunned stun seconds, its guard down (BossDef.guard; within its
    // stunGrace, only its guard drops). land is what's thrown up where it lands.
    anchor?: {
        locId: number;
        seconds: number;
        hold: number;
        stun: number;
        chainSpotAnim?: number;
        land?: ImpactDef;
    };
    // The coaching hint's own words (guide), round the button's name for the input in use, in
    // place of the guard-down one's: before it, and after
    guideText?: [string, string];
};

// A spot animation an impact shows, scaled so its model's radius is fit tiles when that's set
// height: tiles up off the ground (a meteor broken in the sky)
export type ImpactSpotDef = { spotAnim: number; fit?: number; height?: number };

// What a hit throws up, for show: spots where it lands (each played out once), trail laid
// along the way it went every TRAIL_GAP tiles and turned along it (a lunge's strip), and the
// camera's shake, from 0 to 1 (a player who's asked for less motion gets none). flash: the
// screen flashes this colour, faintly.
export type ImpactDef = {
    spots?: ImpactSpotDef[];
    trail?: ImpactSpotDef;
    shake?: number;
    flash?: string;
};

// An enemy that copies a boss's lunges (EnemyDef.echoes)
export type EchoDef = {
    // The boss it copies (an enemy id), and which of its line swings, by name
    boss: string;
    attacks: string[];
    // What its copy's called (what hit, in the sims and the run's report), and its damage in
    // place of the boss's
    name: string;
    damage: number;
    // Its own animation as it winds up (baked with its model), timed so its blow falls as it
    // lands (strikeAt, as BossAttackDef's)
    seq: number;
    strikeAt?: number;
    // Seconds more windup than the boss's own, so the two strips land a beat apart
    later?: number;
    // What its copy throws up in place of the boss attack's impact: a trail down its strip,
    // spots where it stops
    impact?: ImpactDef;
    // Only so many copy each attack, the nearest the hero first (all of them when unset)
    most?: number;
    // Its strip this long, in place of the boss's (a crocodile's snap is shorter than his jaws)
    length?: number;
    // It stays where it stands, not dashing down its strip as the boss's lunge does (Akkha's
    // shadows, which are stationary)
    noDash?: boolean;
};

// A boss whose guard drops (Justiciar Zachariah's). An attack with `opens` that misses everyone
// leaves it exposed for that many seconds: it fights on, but takes `damage` times every hit. Its
// arena's own attacks that catch it (an attack's `turns`) and a lunge that ends in a pillar
// (BossAttackDef line.dash) stun it for stun seconds: exposed, and doing nothing at all, with
// stunSpotAnim over its head (stunHeight tiles up). A strike that only reaches so far
// (MapDef.fight.strikeReach) fires at once as its guard drops, for whoever's in reach.
export type BossGuardDef = {
    damage: number;
    stun: number;
    // While it's down, its prayer (EnemyDef.protects) holds against nothing: Akkha's, so a hero
    // whose style his form prays against gets at him through a missed lunge or leap
    pierce?: boolean;
    stunSpotAnim?: number;
    stunHeight?: number;
    // Played as it's stunned, and as it's exposed
    stunSound?: number;
    exposeSound?: number;
    // A lunge stuck in a pillar: what's thrown up where it's struck
    stuck?: ImpactDef;
    // For this long after a stun's over, it can't be stunned again: what would have stunned it
    // only drops its guard, and it shrugs it off with resisted round it
    stunGrace?: number;
    resisted?: ImpactDef;
    // Said over it as it shrugs one off
    resistShout?: string;
};

// A big entrance: the player can't be hit, the screen goes dark, and everything
// else stops attacking and runs for the nearest edge of the map and is gone.
// The boss rises partway through, and the fight starts when it's over.
export type BossIntroDef = {
    // How long it all takes, and how far in the boss rises
    seconds: number;
    riseAt: number;
    // Its animation as it rises (its idle when unset), and shown where it does
    seq?: number;
    spotAnim?: number;
    sound?: number;
    // On the screen as it rises
    title: string;
    subtitle?: string;
    // On the screen first, as what it seems (Ocellus's Hooded Figure), until seconds after it
    // rises; title and subtitle after
    before?: { title: string; until: number };
    // Played as the screen goes dark
    darkSound?: number;
    // Tiles from the player it rises, towards the arena's middle
    distance: number;
    // No waves or events until it's dead: it's the two of them
    alone?: boolean;
    // It rises at the middle of the map's bossArena, with the player brought
    // to distance tiles south of it (a party side by side), rather than beside
    // wherever they are (Phosani's Nightmare, in her square)
    atMiddle?: boolean;
    // With atMiddle, it rises this many tiles south of the middle, towards the player, rather than
    // on it (Ocellus, off the Archive Guardian's centre)
    offMiddle?: number;
    // The player can't move until it's over: they stand and watch it rise, and with faces,
    // turned to it whatever they press (else they can turn)
    holds?: boolean;
    faces?: boolean;
    // The camera's on it as it rises, and from seconds into the intro takes
    // over seconds to come back to the player
    pan?: { from: number; over: number };
    // What's thrown up as it lands, landAt seconds after it rises (ImpactDef)
    land?: ImpactDef;
    landAt?: number;
};

// A pattern a boss keeps up by itself (BossPhasesDef ambient): the attack,
// by name, and seconds between one beginning and the next. A ground attack
// (its marks) or a cycle (BossAttackDef.cycle, which runs on its own rhythm and
// ignores interval) can be one too. delay: seconds into the phase it first
// begins (0 when unset).
// pose: a hazard actor's (BossHazardActorDef), its prop's (MapPropDef poses) as it begins this
export type BossAmbientDef = { attack: string; interval: number; delay?: number; pose?: string };

// A boss fought in phases: a shield to break, then totems in the arena's
// corners to charge with hits, whose blast takes away a share of its
// hitpoints, which nothing else can touch. The last blast ends it.
export type BossPhasesDef = {
    // One a phase. shield: of its hitpoints. opener: the attack (by name) it
    // begins with, before anything else. ambient: an attack of its (a
    // pattern, by name) it keeps up the whole phase on its own timer, begun
    // again every interval seconds under whatever else it's doing, through
    // holds and cooldowns: the floor the fight's dodged on. tempo multiplies
    // its interval between attacks and its patterns' windups (not the big
    // hits'), and speed its walk, so each phase is a gear up on the last.
    // Without totems there's no shield: until is the share of its hitpoints at which
    // the next phase begins (an even split when unset), and hits go to its
    // hitpoints. status: the boss bar's line through the phase (the Nightmare's own
    // when unset), and message: on screen as it begins (status when unset).
    // ambients: more of what ambient is, each on its own timer (or a cycle,
    // BossAttackDef.cycle, running the whole phase).
    phases: {
        shield?: number;
        until?: number;
        status?: string;
        message?: string;
        opener?: string;
        ambient?: BossAmbientDef;
        ambients?: BossAmbientDef[];
        tempo?: number;
        speed?: number;
        // The scene's ambient through this phase (LightingDef), faded to over a couple of seconds
        // and back as the boss falls: an enrage that darkens the arena
        light?: number;
        // Its form (EnemyDef.looks, by index) from its threshold on, standing as idleSeq and
        // walking as walkSeq (idleSeq when unset: a form that never walks) (Ocellus's: the Keeper,
        // reaching for the Blade, and the Blade in his root arm)
        look?: { variant: number; idleSeq: number; walkSeq?: number };
        // Its threshold into this phase, where it isn't the fight's (threshold): what's
        // different. form: when (seconds in) its new look comes
        threshold?: {
            seconds?: number;
            seq?: number;
            shout?: string;
            sound?: number;
            spotAnim?: number;
            impact?: ImpactDef;
            // Seconds in that its new look comes (BossPhasesDef look), playing formSeq (on its
            // new form) from then; at its start when unset
            form?: number;
            formSeq?: number;
            // What's done to the floor from its start (Sim.floorAct, each after its delay): the
            // seams falling as Ocellus first swings the Blade
            floor?: FloorActionDef[];
            // So many of the phase's devours groups he takes at once from its start, after
            // delay seconds: none a hero's on first, the farthest from them first
            devour?: { count: number; delay?: number };
        };
        // Its walk from this phase, tiles a second (it stood still before: Ocellus with the Blade)
        walk?: number;
        // The track (MapDef.music's kind of name) the run plays from this phase's threshold on,
        // crossfaded to (Ocellus's Ascension, from phase 3)
        music?: string;
        // The floor's rings (Ocellus's Ascension). As its threshold begins, all of the floor
        // farther than radii[0] from the arena's middle falls, from the edge in over obliterate
        // seconds, never to come back, and fallen tiles within it but not of keepLost (what was
        // lost before stays lost) come back up. Then every every seconds the next ring in (between
        // one radius and the next) shakes for warn seconds and falls for good; the last of radii
        // is the arena's middle itself (its slab, solid till then), and when that's due the run's
        // lost to cause (Sim.endCause). A drag-down (lift) puts the ring last taken back.
        rings?: {
            radii: number[];
            every: number;
            warn: number;
            obliterate: number;
            keepLost: string[];
            cause: string;
            spotAnim?: number;
            message?: string;
            // every on hard mode
            hardEvery?: number;
        };
        // Up in the air through this phase (BossState.lift): drawn height tiles higher, and taking
        // share of every hit. An anchor (FightAbilityDef.anchor) thrown within reach tiles of the
        // point under it drags it down for seconds: on the ground, its guard down (BossDef.guard),
        // and the floor's last ring back (rings)
        lift?: {
            height: number;
            share: number;
            reach: number;
            seconds: number;
            message?: string;
            shout?: string;
            spotAnim?: number;
            // H9: up, it drifts round the floor at speed tiles a second, not still over the arena's
            // middle: towards a point radius (or half that) from the middle, of turns evenly
            // round, the one farthest from the nearest hero that's over floor standing and staying,
            // and the floor margin out from it every way too (so it's never over the void, nor
            // drags anyone off the floor as it's brought down); chosen afresh every every seconds.
            // Not while it winds up a swing (the Beam's from under it).
            drift?: { speed: number; radius: number; every: number; margin: number; turns: number };
            // H9: dragged down, it hits back: this attack of its (by name, a discharge: a ring out
            // from where it's landed, its gaps evenly round, the nearest hero halfway between two),
            // shown on the floor its windup first
            land?: string;
        };
        // Fought in another of its map's places from this phase's threshold (ArenaFeatures.places,
        // by id): everyone's moved there as it begins (Sim.moveToPlace)
        place?: string;
        // Its map's gates (ArenaFeatures.gates) are open through this phase
        gates?: boolean;
        // An enemy that stands at the arena's middle (ArenaFeatures.rise) through this phase, rising
        // there at its threshold, gone when a phase without it begins (Ocellus's Blade)
        stands?: string;
        // Its hands (BossAttackDef.hand, by name), there from its threshold's end, each turn
        // degrees round from the first; one with below comes once its hitpoints are down to
        // that share of its most
        hands?: { attack: string; turn?: number; below?: number }[];
        // An island (a floor group of these) a hero stays on for after seconds, it devours: the
        // group shakes for warn seconds, spotAnim scattered over it, and drops; message the first
        // time (Ocellus's islands)
        devours?: {
            groups: string[];
            after: number;
            warn: number;
            spotAnim?: number;
            message?: string;
        };
        // Its boss put this far from what stands for it (stands) as it rises there, and as it's
        // thrown off it (EnemyDef.charge), rather than beside it: Ocellus kept off the pinned
        // Guardian the Blade's in
        standsBeside?: number;
        // The place falling apart through this phase (Ocellus's Archive, phase 2: BossCollapseDef)
        collapse?: BossCollapseDef;
        // Reached by a chase (BossChaseDef), between the last phase's end and this one's threshold
        chase?: BossChaseDef;
        // Its way in after the last phase (or the chase): a cut-scene in its place, then a pull,
        // before its threshold (BossArrivalDef: Ocellus's arrival in the Vault and the Pull)
        arrival?: BossArrivalDef;
    }[];
    // After the last blast (or, without totems, at no hitpoints left) it stands for seconds more
    // before it falls, using only these attacks (by name) interval seconds apart, opener first,
    // with ambient (a pattern) under them, and can't be hurt meanwhile: a last stand to live
    // through (Phosani's desperation phase, the Menaphite Akh's). Without it, it falls there.
    // shout: over it as it begins.
    finale?: {
        seconds: number;
        attacks: string[];
        interval: number;
        opener?: string;
        ambient?: BossAmbientDef;
        message: string;
        shout?: string;
    };
    // shields: a phase a shield broken (Kephri's, KephriDef), as she's back behind the next,
    // not by her hitpoints (until is ignored); the form she rises into for her last keeps the last
    by?: "shields";
    // Without them, the phases go by its hitpoints (phases' until), each change a
    // pause (threshold), and it dies at none, as anything does
    totems?: {
        // The enemies: stands idle, can be charged, and is charged
        idleId: string;
        chargingId: string;
        chargedId: string;
        // Each stands turned to the arena's middle: this is added to that yaw
        // for a model whose mark isn't on its front (The Nightmare's totems'
        // scroll hangs three-quarters of the way round)
        yawOffset?: number;
        // Charge each needs, of the boss's hitpoints
        charge: number;
        // Tiles in from the arena's corners
        margin: number;
        // Shown on the boss, and played, as they fire; played as one's charged
        blastSpotAnim?: number;
        blastSound?: number;
        chargedSound?: number;
    };
    shieldMessage: string;
    blastMessage: string;
    // Of the player's hitpoints, given back by each blast
    blastHeal?: number;
    // Without totems, at each phase's hitpoints: for seconds it can't be hurt and
    // does nothing of its own but seq (it kneels), riseSeq for its last
    // riseSeconds (it gets up), with shout over it, sound and spotAnim on it
    // impact as it goes down, riseImpact as it's up and into the next phase (ImpactDef)
    threshold?: {
        seconds: number;
        seq?: number;
        riseSeq?: number;
        riseSeconds?: number;
        shout?: string;
        sound?: number;
        spotAnim?: number;
        impact?: ImpactDef;
        riseImpact?: ImpactDef;
    };
    // Without totems: the boss bar shows each phase's share of its hitpoints as a full bar of
    // its own, filling again as the next begins, rather than one bar with the thresholds on it
    barPerPhase?: boolean;
    // The player kept in the map's bossArena while it's up (the Nightmare's
    // square); false lets them out of it, onto the rest of an arena its collision
    // keeps them in (a court with a bridge off it)
    confine?: boolean;
};

// How a boss fights, after the real fight in OSRS
// Something in a boss's fight that isn't a target and makes havoc (Ocellus's Archive Guardian):
// bolts pass through it and it has no bar; it's drawn as its map's prop (MapPropDef, by id), posed
// as it acts. Through each of its boss's phases it names (counting from 1) it's flying or pinned
// (a state for its look and what it does) and uses some of its boss's attacks (by name, each
// marked as its boss's, landing where its own says), each on its own clock (BossAmbientDef:
// interval seconds apart, its first after delay), from where it is. Its clocks stand still while
// its boss kneels (its intro, a threshold) or is stunned: nothing of its starts then. Gone once
// its boss is in none of its phases. pin: as its boss's threshold into that phase begins, the Blade
// (its stands enemy) falls out of the sky onto it, fall seconds after the threshold begins, over
// drop seconds from height tiles up, and it's slammed to the ground into pose (played from then);
// spotAnims there as it lands, shake the camera's.
export type BossHazardActorDef = {
    name: string;
    prop: string;
    // Its eye's height, tiles (where its beam's drawn from)
    eye: number;
    // Its boss is never nearer it than this (tiles, middle to middle) while it's in the fight: the
    // Guardian's centre is its own (Ocellus kept off it, wherever he's put or steps)
    keepsOff?: number;
    phases: {
        phase: number;
        state: "flying" | "pinned";
        pose: string;
        attacks: BossAmbientDef[];
    }[];
    pin?: {
        phase: number;
        fall: number;
        drop: number;
        height: number;
        pose: string;
        spotAnims?: number[];
        shake?: number;
        message?: string;
        // Heard as it lands
        sound?: number;
    };
};

// A place falling apart through a boss's phase (BossPhasesDef collapse: Ocellus's Archive in phase
// 2), one of its floor's pieces (FloorDef.pieces, by group) at a time, playing its fall (and the
// warning of its drop), every every seconds from first seconds into the phase, most in all, and
// sooner, never closer than apart seconds, as its boss's hitpoints go: by the phase's end about
// most of them have gone. Each is picked so the player has to move: the one they stand on first,
// then the one its boss is over, then one beside theirs; never one whose fall would cut the rest
// of the floor off from the place's middle (the never-cut-off rule, kept here as a group's drop
// doesn't check it), nor one they couldn't walk off in its warning with a person's reaction to
// spare; floor left cut off by it falls with it. attack: its hazard actor's (BossHazardActorDef,
// by name), begun as each piece goes (the Guardian's Thrash). shake: the camera's (0 to 1) every
// shakeEvery seconds through the phase, the room trembling; message: the first time one goes.
export type BossCollapseDef = {
    pieces: string[];
    first: number;
    every: number;
    apart: number;
    most: number;
    attack?: string;
    attackAt?: number;
    shake?: number;
    shakeEvery?: number;
    message?: string;
};

// A chase between two of a boss's phases (BossPhasesDef phases' chase, on the phase it leads to:
// Ocellus's Rift, before Unbound). At the last one's end the boss opens a portal behind it (its
// rift's look, BossAttackDef.rift: a Portal only shown) and steps through (exit: so many seconds;
// its seq and spotAnim at), and the heroes are taken after it into place (ArenaFeatures.places, by
// id) in a flash. There it's timed, not fought: nothing hurts the boss, and its bar reads status, held.
// The place's floor is the way its carve laid this run (FloorDef.carve: its tags the ways, its
// points the perches). Behind them a wave takes it tile by tile (wave: from the start's back, delay
// seconds in, its front at speed tiles a second along the way as it's walked, quicker by accel
// each second up to top; hard mode's own; each tile shaking shake seconds before the front gets
// there, then gone for good). Debris falls ahead of them (debris: its attack, a ground mark of its
// boss's, by name, its shadow growing over the attack's windup; most at once, a new lot every so
// often, shortRubble times as often on a short way, never on a fork, a bend or a meeting; each
// ahead tiles nearer the portal than the hero, a tile they can get round: never one that'd cut
// them off from the portal), and the tile it lands on falls fall seconds later, for good. The
// boss stands at its perches ahead of them in turn, going on to the next (its teleport: out,
// unseen, in) once a hero's within leave tiles of it, and now and then throws volley (its attack,
// by name) back at them from there, every seconds, within range. An anchor (FightAbilityDef.anchor)
// thrown in it holds the way within holdRadius of it against the wave hold seconds (what's
// shaking there stops), then that shakes again its full time. A hero on floor as it falls is lost
// to the void: the run's lost to cause once none is left (Sim endCause). A hero within reach of
// portal (its rift's look again, facing nx, ny) takes everyone on: a flash, and the phase begins
// (its threshold) in its own place.
// A phase's way in (BossPhasesDef phases' arrival: Ocellus's in the Vault, after the chase): as the
// last phase ends (or its chase), the fight's in the phase's place (place) and the phase begun, its
// bar and its music (from the crash), but its threshold waits. First a cut-scene, seconds long:
// the heroes held where they arrive, untouchable, the camera leaning pan.scene of the way to the
// place's middle (pan.pull through the pull, so its boss is in view on a phone). Its props (MapPropDef, by id, unseen till then) fall out of the sky onto the middle
// (fall: at seconds in, over seconds, from height tiles up, in pose); as they land (crash) the
// first plays its pose, spotAnims at the middle, debris round it, shake, and the phase's bar and
// music begin (its stage); at explode.at it plays its pose (from so many seconds into it), its
// spot animations at the middle (each turned yaw, height up, fit its radius), shake and a flash,
// its bursts again after (explode.again), and it's gone at goneAt. Its boss steps out of a portal (appear: opened at open, seen at at,
// from tiles from the middle toward the heroes and a little aside; its seq and spotAnim) and walks
// walk tiles a second to beside tiles from the middle, toward them. Then the
// pull: pull.seconds of its boss dragging what's left (pull.prop) out of it, playing seq, its guard
// down (BossDef.guard's damage) and nothing of its own; an anchor (FightAbilityDef.anchor) that
// binds it then binds it bind seconds more, the pull that much longer, stunned through; and
// without one, its first unleash of the phase (BossAttackDef.unleash) is wound up in quick
// seconds, not its own. Then its threshold, the prop gone as its new look comes (or at its end).
export type BossArrivalDef = {
    seconds: number;
    // The camera's lean to the middle (a share of the way): through the cut-scene, and the pull
    pan: { scene: number; pull: number };
    props: string[];
    fall: { at: number; seconds: number; height: number; pose: string };
    crash: {
        pose: string;
        spotAnims?: number[];
        // Debris thrown off round it (spot animations, so many, out tiles from the middle)
        debris?: { spotAnim: number; count: number; out: number };
        shake?: number;
        // Said as it lands: the phase's own toast (its name's on the bar), not one more
        message?: string;
        sound?: number;
    };
    explode: {
        at: number;
        pose: string;
        from?: number;
        spotAnims: { spotAnim: number; yaw?: number; height?: number; fit?: number }[];
        shake?: number;
        flash?: string;
        goneAt: number;
        sound?: number;
        // Its floor's rubble thrown out as it goes (FloorDef.rubble)
        rubble?: boolean;
        // More bursts after it (at seconds into the cut-scene, each its spot animations and
        // shake), so the blast holds as long as the wreck takes to go
        again?: {
            at: number;
            spotAnims: { spotAnim: number; yaw?: number; height?: number; fit?: number }[];
            shake?: number;
            sound?: number;
        }[];
    };
    appear: {
        open: number;
        at: number;
        from: number;
        seq: number;
        spotAnim: number;
        walk: number;
        beside: number;
        sound?: number;
    };
    pull: {
        prop: string;
        seconds: number;
        seq: number;
        spotAnim?: number;
        // Heard as it begins (what it's dragging out coming loose)
        sound?: number;
        shout?: string;
        message?: string;
        bind: number;
        boundMessage?: string;
        quick: number;
    };
};

export type BossChaseDef = {
    place: string;
    status: string;
    message?: string;
    shout?: string;
    exit: {
        seconds: number;
        seq: number;
        at: number;
        spotAnim: number;
        flash?: string;
    };
    wave: {
        delay: number;
        speed: number;
        accel: number;
        top: number;
        shake: number;
        // Most tiles along the way the front's ever behind the hero furthest on (pulled up to
        // there each tick, H8): it can't be outrun, and stopping long is falling
        behind?: number;
        hard: { speed: number; top: number; behind?: number };
    };
    debris: {
        attack: string;
        every: number;
        most: number;
        ahead: [number, number];
        fall: number;
        shortRubble: number;
        // Falling into its shadow: played so its spotTicks end as it lands
        spotAnim?: number;
        spotTicks?: number;
    };
    leave: number;
    teleport: {
        outSeq: number;
        inSeq: number;
        out: number;
        in: number;
        seconds: number;
        sound?: number;
    };
    volley: { attack: string; every: number; first: number; range: [number, number] };
    hold: number;
    holdRadius: number;
    portal: { x: number; y: number; nx: number; ny: number; reach: number; flash: string };
    cause: string;
};

export type BossDef = {
    // Seconds between attacks
    attackInterval: number;
    attacks: BossAttackDef[];
    // Ranged bosses stop this many tiles away, and big ones far enough off not
    // to stand over you; other melee ones walk up
    keepDistance?: number;
    // Standing under it hurts every interval seconds for damage, then a
    // damage more each time, up to max (the Mimic's stomp). It starts over once nobody's been
    // under it for first seconds (interval without it): a shorter step out keeps the count and
    // when the next comes, though one that came due meanwhile fills its ring again before it
    // lands. The first comes first seconds after stepping under, each marked by a ring filling at
    // its feet (GameView), and message is said the first time anyone's under it in the fight.
    stomp?: {
        radius: number;
        interval: number;
        damage: number;
        max: number;
        sound?: number;
        first?: number;
        message?: string;
    };
    // Dharok's set effect: hits get stronger as he loses hitpoints, up to
    // this much more at none left (1 = double)
    wretched?: number;
    // The Tombs: from raid level `from` up, its hitpoints are multiplied by hp, its hits (and its
    // poison, and Akkha's hits that take a share) by damage and the seconds between its phases'
    // ambients by ambients (over one, slower), on top of the raid level's scale. For a boss the
    // raid level's scale makes a wall from there: it eases off there and nowhere below.
    raidEase?: { from: number; hp?: number; damage?: number; ambients?: number };
    // Vampyres heal this many hitpoints for each one they hit the player for
    lifesteal?: number;
    // Gets back up this many times, with this fraction of its hitpoints (a
    // vampyre doesn't stay down without a stake). into: the enemy it gets up
    // as, looks and attacks and all (the Kalphite Queen's second form).
    rises?: { times: number; hp: number; message: string; into?: string };
    // Every boss is enraged at half its hitpoints (or at, a share of them): it attacks and moves
    // faster, and uses its enraged attacks too. What it says when it is.
    // partner: when a boss with one of these ids dies, it's enraged at once (if it's up), with
    // shout and message, its interval times tempo rather than the usual enraged one (the Scarab
    // Mages: kill one and the other's furious); last: only once every one of them's dead (the
    // last Vanguard standing). into: it comes up as this enemy instead of enraging, on the
    // nearest free ground, playing seq (the big Muttadile out of her pool once her baby's dead)
    enrage: {
        message: string;
        shout?: string;
        at?: number;
        partner?: {
            ids: string[];
            shout?: string;
            message?: string;
            tempo?: number;
            last?: boolean;
            into?: string;
            seq?: number;
        };
    };
    // Calls in enemies around itself as its hitpoints drop to each fraction
    // (Kree'arra's bodyguards); a form it gets up as (rises.into)
    // calls in its own as it's hurt in turn (Nex's bodyguards)
    summonsAt?: {
        hp: number;
        enemyId: string;
        count: number;
        // Tiles from the boss they come on (2 unless set): far enough to crawl, for healers
        distance?: number;
        message?: string;
        shout?: string;
        // Pulls the party into the realm first, on a map of two worlds (RealmRuleDef)
        realm?: boolean;
        // At this spot (world tiles) rather than round the boss (the Muttadiles' meat tree)
        at?: { x: number; y: number };
    }[];
    // While any of these enemies is up, it takes this share of what hits it (K'ril's bodyguards)
    pact?: { enemyIds: string[]; taken: number };
    // Hit while its pact holds, it sends its pact's first enemy (enemyId) across its front with
    // that one's attack (by name, a surge), every seconds at most, the other way each time
    // (Vespula's strafe before her portal)
    provokes?: { enemyId: string; attack: string; every: number };
    // Down to below of its hitpoints, it lands as into (an enemy: its grounded look, with these
    // same boss rules) for seconds, doing nothing, then flies again as itself with heal of its
    // hitpoints back. It never goes below 1 hitpoint (Vespula: only her portal's end is hers).
    lands?: {
        below: number;
        seconds: number;
        into: string;
        heal: number;
        seq?: number;
        riseSeq?: number;
        message: string;
        riseMessage: string;
    };
    // Fought with others that burrow too (the Vanguards): every `every` seconds (between the two,
    // half that on hard mode) they all sink (sinkSeq, each its own) and cross under the floor as
    // into (an enemy: the shell they cross as, unhittable, with these same burrows) over walk (its
    // attack, a surge), each to the next of at's spots round from where it was, and come up
    // there (riseSeq). The first of them alive keeps the time.
    burrows?: {
        every: [number, number];
        at: { x: number; y: number }[];
        into: string;
        walk: string;
        sinkSeq?: number;
        riseSeq?: number;
        message: string;
        // Hard mode: each of at's spots prays against a style (by its index), whoever's standing
        // on it taking damage of that one (Challenge Mode's Vanguards, so the style to use moves
        // round as they do). Sim.protectsOf
        hardProtects?: { styles: CombatStyle[]; damage: number };
    };
    // Kept level with the others that have one (the Vanguards): the healthiest more than gap of
    // its hitpoints ahead of the lowest and they're all enraged for good (enrageMessage said). Past
    // warn, spotAnim swirls over those two, and message is said the first time.
    balance?: {
        gap: number;
        warn: number;
        spotAnim: number;
        message: string;
        enrageMessage: string;
    };
    // A shield that slides back and forth between the boss and the player,
    // which its blockable attacks can't get through (like TzKal-Zuk's
    // ancestral glyph in OSRS). Its line is distance tiles from the boss towards where the
    // player was when the boss turned up, across that way, halfLength tiles
    // either side; it moves along it at speed tiles a second, and blocks
    // width tiles either side of its middle.
    glyph?: {
        // The enemy it looks like (an NPC that's never spawned)
        lookId: string;
        distance: number;
        halfLength: number;
        speed: number;
        width: number;
    };
    intro?: BossIntroDef;
    phases?: BossPhasesDef;
    // What else is in its fight to make havoc, never a target (BossHazardActorDef: Ocellus's
    // Archive Guardian)
    hazardActor?: BossHazardActorDef;
    // Seconds after one of its bullets hits a player before another can (a
    // second when unset): what a bullet hell's worth of petals can do to
    // someone stood in them
    bulletGrace?: number;
    // The most of each of its hits the player's armour can take off, as a share of the hit (all
    // of it, down to 1, when unset): the Theatre's bosses, whose many small hits armour would
    // otherwise turn to 1s
    armorCap?: number;
    // A final boss: its death animation plays this many seconds before the
    // victory screen, with the run standing still (Sim.falling; the run's time
    // is to the fall)
    fallSeconds?: number;
    // As it falls (fallSeconds), the floor (MapDef.floor) comes back, all of it, from the arena's
    // middle outwards over these seconds; spotAnims played on it as it falls (Ocellus's death)
    fallRebuild?: number;
    fallSpotAnims?: number[];
    // On a raid's expert mode, once enraged, it stares one way every `every` seconds, a quarter
    // turn at a time: a weapon's hit from within arc radians of that way does nothing to it and
    // hurts its wielder for damage instead, a hit every half second at most (Xarpus)
    // warning: seconds it shows where it'll stare before it does (0.75); hitEvery: seconds
    // between its hits back on one player (1)
    stare?: {
        every: number;
        arc: number;
        damage: number;
        message: string;
        warning?: number;
        hitEvery?: number;
    };
    // On a raid's expert mode, it changes into the next of these forms every `every` seconds,
    // keeping its hitpoints (Nylocas Vasilias's colours: each takes one style, EnemyDef.onlyStyle).
    // With offStyle it changes on normal too, where any other style does that share of its damage
    // (none on expert), on top of its prayer (EnemyDef.protects); its own style gets through its
    // prayer for ownStyle instead (1 unless set).
    colours?: { every: number; forms: string[]; offStyle?: number; ownStyle?: number };
    // Sotetseg's shadow realm: at each of these shares of his hitpoints he drags you into it for
    // seconds, where he can't be hurt and does only these attacks (by name), interval apart
    shadowRealm?: BossOrdealDef;
    // Xarpus's exhumeds: at each of these shares of his hitpoints he sinks into his pool, can't be
    // hurt, and does only these attacks, one of them raising the exhumeds (a ground attack with
    // GroundPatternDef.smother), until count of them have been smothered, or seconds have gone,
    // when he rises healed leftHeal of his hitpoints for each one still to go (on top of what each
    // exhumed that went unsmothered healed him)
    exhumes?: BossOrdealDef & { count: number; leftHeal: number };
    // Verzik's yellows: at each of these shares of her hitpoints she can't be hurt for seconds, and
    // throws only these, balls that hit hard unless you're in the pool that comes with each one
    yellows?: BossOrdealDef;
    // Akkha's fight (the Tombs of Amascut): his quadrants, his specials and his shadows
    akkha?: AkkhaDef;
    kephri?: KephriDef;
    zebak?: ZebakDef;
    // The Great Olm (OlmDef): a head in the wall and its two claws
    olm?: OlmDef;
    // Ba-Ba's rolling stones (the Tombs of Amascut): at each of these shares of her hitpoints she
    // can't be hurt for seconds, and does only these: boulders rolling across the arena in rows
    rollingStones?: BossOrdealDef;
    // Walks with its guard up, taking awakeDamage of every hit, and every `every` seconds goes
    // down for `seconds`, standing still and taking all of it, then gets up with its `wake` attack
    // (the Pestilent Bloat). seq: its animation while it's down.
    naps?: {
        every: number;
        seconds: number;
        awakeDamage: number;
        wake: string;
        seq: number;
        message: string;
        wakeMessage: string;
    };
    // Every `every` of its attacks it goes back to `at` (world tiles; one of them, picked each
    // time) with its `walk` attack (a surge, through whoever's in its way), and stays there
    // `seconds` with `seq`, healing `heal` of its hitpoints a second and doing only `attack`, every
    // `interval` seconds. Then it's enraged (its `enraged` attacks, quicker, tinted) for `fury`
    // attacks, if it has a fury (Tekton at his anvil).
    retreat?: {
        every: number;
        at: { x: number; y: number }[];
        walk: string;
        seconds: number;
        seq: number;
        heal: number;
        attack: string;
        // On hard mode, every other one of its attacks there is this instead (Tekton's lava)
        hardAttack?: string;
        interval: number;
        fury?: number;
        message: string;
        // What it draws on there (Vasa's crystals): enemyId called up at the spot of summon.at that
        // goes with its spot in at, as it gets there, with its tether (an attack, by name) cast at
        // once. It can't be hurt while one stands, and killing them ends its stay, unhealed: it
        // heals (all of seconds' heal at once) only for a whole stay. On hard mode every hardEvery
        // stays, a second one comes up at the spot across from it.
        summon?: {
            enemyId: string;
            at: { x: number; y: number }[];
            tether: string;
            hardEvery?: number;
        };
        // An attack (by name) it opens the fight with, and uses as it leaves after a whole stay
        // (Vasa's teleport)
        then?: string;
        // It goes once its hitpoints are down to share of them rather than every `every`
        // attacks, at most times times (the Muttadiles, below half)
        below?: { share: number; times: number };
        // It goes at each of these shares of its hitpoints too, whichever comes first, these or
        // `every`, and a hit stops at the next till a stay at or under it is over: however hard
        // it's hit, it's to the anvil and back (Tekton's, so a quick kill still sees his lava)
        shares?: number[];
        // Hit for share of its hitpoints while it's there (counted past any share's floor) and
        // its stay's broken off: no more heal, no fury, stunned for stun seconds and its guard
        // down for open (BossDef.guard), saying shout. Tekton's repair, so his anvil's a race
        breakable?: { share: number; open: number; stun: number; shout?: string; message?: string };
        // It goes to this enemy (by id) rather than to at, standing beside it, and only while
        // one's up: killed, there's no going, and a stay's over unhealed from then. Each stay's
        // heal is an enemyHealed from it (the Muttadiles' meat tree)
        to?: string;
    };
    // Further than this from the player, it blinks back to about keep tiles
    // from them (a fight across a big arena stays on the screen). With jump,
    // it plays downSeq for seconds where it is, then upSeq for seconds where
    // it lands, instead of just being there (The Nightmare into the ground
    // and up out of it)
    leash?: {
        distance: number;
        keep: number;
        spotAnim?: number;
        // land: what's thrown up as it comes down, landAt seconds after it's up there
        jump?: {
            downSeq: number;
            upSeq: number;
            seconds: number;
            land?: ImpactDef;
            landAt?: number;
        };
    };
    // Its animation as it charges (BossAttackDef surge), and as it stands
    // winding one up
    surgeSeq?: number;
    // How its fight looks, where it isn't the Nightmare's (BossLookDef)
    look?: BossLookDef;
    // Its guard drops after a miss, and its arena can stun it (BossGuardDef)
    guard?: BossGuardDef;
    // Its siphon (the Awakened Whisperer's Soul Siphon): its summons of enemyId (EnemyHealsDef
    // once) caught to the last with none reaching it break it, stunned stun seconds with its
    // guard down (BossDef.guard's stun look), and message on screen
    siphon?: { enemyId: string; stun: number; message: string };
    // Keeps within this many tiles of where it first stood, going after the player only along
    // there (Yama by his throne): what reaches them is what it sends across the floor
    home?: number;
    // An attack (by name) on a clock of its own (Yama's meteor): first once its hitpoints are
    // down to from of them, then every so many seconds after the last (every, a number for each
    // of its phases, BossDef.phases). It's put off while no player up could interrupt it
    // (BossAttackDef.interruptedBy) within ready seconds: their button's charging for longer.
    critical?: { attack: string; from: number; every: number[]; ready: number };
    // A hero's gaze (HeroAbilityDef kind "gaze") does nothing to it unless it stops what it can
    // interrupt (BossAttackDef.interruptedBy), and then hits it. Cast at it otherwise, from within
    // reach tiles, count pillars (locId, rising over rise seconds) come up out of the floor
    // between it and whoever cast it, distance tiles out from its middle, real occluders that hide
    // it, and sink after seconds. It says one of shouts. Cast from within tooClose.reach tiles of
    // its edge, where pillars couldn't come up between them, it does tooClose.attack (by name) on
    // them instead, straight away, whatever it was winding up, and says one of its shouts.
    gazeWard?: {
        reach: number;
        count: number;
        distance: number;
        seconds: number;
        rise: number;
        locId: number;
        shouts: string[];
        impact?: ImpactDef;
        tooClose?: { reach: number; attack: string; shouts: string[] };
    };
};

// The shared fight screen's colours (CSS), for a boss that isn't to look like the
// Nightmare: each unset is hers. edge: the stroke round the bossArena while it's
// up, or none (a court whose edges are drops). vignette: the dim round the
// screen's edges while it's up, or none. dark: its entrance's dark (r, g, b).
// lean: the camera leans towards it, so a boss north of the player stays on the
// screen (a raid's boss rooms lean only as far as keeps theirs below the boss bar).
export type BossLookDef = {
    // A light on it while its guard's down (Sim.isExposed): a core lit up. Only drawn, on a map
    // with lighting.
    exposedLight?: LightLook;
    // A faint glow on it in the phases its own light's out (EnemyDef.light phases): it's seen, but
    // not lit to aim at. Only drawn.
    darkGlow?: LightLook;
    // The camera leans towards it (GameClient's BOSS_LEAN), or share of the way, up to max tiles
    // (phone on a phone, whose short screen would put the player under the HUD): a big one that
    // never moves at the end of a small room (the Awakened Duke) is framed with you
    lean?: boolean | { share: number; max: number; phone: number };
    title?: string;
    subtitle?: string;
    edge?: string | null;
    vignette?: string | null;
    dark?: [number, number, number];
};

// A portal's mouth, in world tiles: its middle, the way its front faces (a unit vector, out of
// it) and how far it reaches either side. Crossed from in front, what's crossing comes out of its
// twin's front (Sim portals).
export type PortalMouthDef = { x: number; y: number; nx: number; ny: number; half: number };

// A statue a fight draws, and animates (BossAttackDef.statues), in world tiles:
// its south-west tile, how many tiles across, and how the map turns it (rotation, 0 to 3).
export type ArenaStatue = { x: number; y: number; size?: number; rotation?: number };

// What a boss's attacks read from the arena (MapDef.features), in world tiles: a
// ScapeRune recipe exports it map-local, and the MapDef moves it to the world
// with moveFeatures. A tile x, y is the square from x to x + 1.
export type ArenaFeatures = {
    // Cells of cell tiles from x0, y0, cols by rows; a cell's colour is (cx + cy) % 2
    checker?: { x0: number; y0: number; cell: number; cols: number; rows: number };
    // Square, size tiles across from their south-west tile: they block bolts
    // (BulletPatternDef.pillars) and a boss's sight (BossAttackDef.cover)
    pillars?: { x: number; y: number; size: number }[];
    // Rows bolts fly along, tile row y, from tile fromX to tile toX (dir: the sign
    // of the way), and the statues that fire them
    bolts?: { y: number; fromX: number; toX: number; dir: 1 | -1; statues: ArenaStatue[] }[];
    // The knight statues (BossAttackDef.from): thrown from their middles
    knights?: ArenaStatue[];
    // Rows of fire jets (BossAttackDef.cycle): tile row y, tiles x0 to x1, the
    // jet's loc drawn at the middle turned as the map turns locs (rotation)
    fires?: { y: number; x0: number; x1: number; rotation?: number }[];
    // Scenery hazards shouldn't land on
    dais?: { x: number; y: number; w: number; h: number };
    // Where a boss rising atMiddle (BossIntroDef) rises instead of the bossArena's
    // middle, the party distance tiles south of it (tile middles: x + 0.5)
    rise?: { x: number; y: number };
    // Other statues an attack animates, by group (BossAttackDef.statues group)
    statues?: Record<string, ArenaStatue[]>;
    // Wreckage standing from the start, as debris does (BossAttackDef.debris) but never going: the
    // boss's projectiles break on it and it hides from a swing with cover. Drawn as locId, turned
    // rotation quarter turns, playing its own animation; glows: drawn unlit, a fire (the Awakened
    // Leviathan's broken boats and pillars, and a fire or two in them, which LightingDef lights).
    wreckage?: { x: number; y: number; locId: number; rotation?: number; glows?: boolean }[];
    // Pairs of portals (PortalMouthDef), open in the phases that say so (BossPhasesDef gates): a
    // hero walking into one mouth comes out of the other, and bolts and bullets crossing one come
    // out of the other, turned with it. island: the floor group behind b, whose pair is shut
    // while b's tile is gone; spotAnim: drawn at each mouth while it's open (Ocellus's gates to
    // the islands)
    gates?: {
        a: PortalMouthDef;
        b: PortalMouthDef;
        island?: string;
        spotAnim?: number;
        // Played at both mouths as a hero goes through
        passSpotAnim?: number;
    }[];
    // Artefacts on plinths (Ocellus's islands, ArenaArtefactDef): walked onto, one's the hero's
    // for the rest of the run, its boon with it. One whose floor group goes first (a boss
    // devouring it, BossPhasesDef devours) is lost with it, healing that boss heal of its
    // hitpoints, with shout. None on hard mode unless hard. takenSpotAnim: played where one's
    // taken
    artefacts?: {
        list: ArenaArtefactDef[];
        heal?: number;
        shout?: string;
        hard?: boolean;
        takenSpotAnim?: number;
    };
    // Places far apart on the map that its fight moves between (Ocellus's Archive, Rift and Vault,
    // ArenaPlaceDef), the first where it begins: a phase's (BossPhasesDef place) or a dev's move
    // takes everyone there (Sim.moveToPlace), and from then the place's middle and square are the
    // fight's (rise, MapDef.bossArena)
    places?: ArenaPlaceDef[];
};

// A place on a map of several (ArenaFeatures.places): its middle (as ArenaFeatures.rise), its boss
// square (as MapDef.bossArena), where heroes are put as the fight moves there (arrive) and the
// bosses (boss; its middle when unset), all in world tiles; and the floor group of all its tiles
// (FloorDef), for what acts on the place as a whole
export type ArenaPlaceDef = {
    id: string;
    name: string;
    rise: { x: number; y: number };
    bossArena: { baseX: number; baseY: number; size: number };
    arrive: { x: number; y: number };
    boss?: { x: number; y: number };
    group?: string;
};

// An artefact of a fight's (ArenaFeatures.artefacts): its loc drawn at x, y (a tile's middle)
// until it's taken or lost, taken by a hero within reach of it, on the floor group it's lost with.
// iconObjId: the HUD's icon for it, an item's
export type ArenaArtefactDef = {
    id: string;
    name: string;
    description: string;
    locId: number;
    iconObjId: number;
    x: number;
    y: number;
    group: string;
    reach: number;
    // Turned so many quarter turns, as a map's locs are
    rotation?: number;
    boon: ArtefactBoon;
};

// What an artefact gives the hero who takes it, for the rest of the run
export type ArtefactBoon =
    // Every warning a boss gives this much longer (Ocellus's Lantern: its light on the void)
    | { kind: "warn"; seconds: number }
    // The next hit that would leave them dead leaves them at 1, once (the Mask)
    | { kind: "spare" }
    // Their next count shots of their weapons hit times as hard (the Fresnel casing)
    | { kind: "shots"; count: number; times: number }
    // The fight's anchor (FightAbilityDef.anchor) reaches reach further and binds stun seconds
    // longer (the Chainlinks)
    | { kind: "chain"; reach: number; stun: number };

// How a character fights, for the weapons only their class can find
export type CombatStyle = "melee" | "ranged" | "magic";

// sweep: hits everything in an arc in front (a scythe or a two-handed sword);
// axes: thrown at the nearest enemies, bouncing on from each to the next;
// orbit: circles the player for a while, hitting what it passes
export type WeaponKind =
    | "slash"
    | "sweep"
    | "missile"
    | "knives"
    | "axes"
    | "aura"
    | "strike"
    | "orbit";

export type WeaponLevel = {
    damage: number;
    // Seconds between uses
    cooldown: number;
    // Projectiles / targets / directions per use
    amount: number;
    // Tiles: slash or sweep reach, aura radius, strike or blast radius, how
    // far from the player an orbit circles
    area: number;
    // Sweeps: half the angle they cover, radians
    arc?: number;
    // Enemies a projectile passes through
    pierce: number;
    // Thrown axes: enemies an axe bounces on to after the first it hits
    bounce?: number;
    // Projectile speed, tiles per second (around the circle, for an orbit)
    speed: number;
    // Seconds: freeze length, how long venom lasts, how long an orbit circles
    duration: number;
    // Damage a second that its hits poison for, for duration seconds (the
    // Toxic blowpipe's venom; projectiles, auras, strikes and slashes)
    venom?: number;
    // Tiles pushed back per hit
    knockback: number;
    // What this level adds, for the level up screen
    description: string;
    // Item shown in the player's hand at this level
    objId?: number;
    // Item drawn in flight instead of a spot animation (bolts, or the atlatl's darts).
    // Knives default to the held item when this isn't set.
    projectileObjId?: number;
    // Sounds at this level, overriding the weapon's (spells sound different
    // as they upgrade)
    sound?: number;
    hitSound?: number;
    // Spot animations at this level (spells change look as they upgrade)
    projectileSpotAnim?: number;
    impactSpotAnim?: number;
    castSpotAnim?: number;
    name?: string;
};

// How an item or a spot animation is drawn in flight when its cache model needs help
// (PROJECTILE_ITEM_LOOKS, PROJECTILE_SPOT_LOOKS). The player's shots take all of it; an
// enemy's spot animation takes only its roll. Drawing only: hit sizes stay as they are.
export type ProjectileLook = {
    // Drawn this much bigger, for a model too small to see from the game's camera
    scale?: number;
    // Turned this far (2048 is a full turn), for a model that doesn't point the way it flies
    yawOffset?: number;
    // Tipped over this far about the way it flies (512 lays it on its side), for a model that
    // spins upright and so shows only its edge to the game's camera
    roll?: number;
};

export type WeaponDef = {
    id: string;
    name: string;
    kind: WeaponKind;
    description: string;
    // Item for the icon and, for thrown weapons, the projectile
    iconObjId: number;
    // Player animation when used (played while standing still)
    playerSeq: number;
    // A second animation it takes turns with, attack by attack (the Ascension crossbows' right hand
    // after the left): playerSeq first. It shares the run pose's frame (runPose).
    alternateSeq?: number;
    // A frame of playerSeq (its aim) that the upper body takes for a moment
    // after each attack on the move, over the run's legs, while it's the
    // weapon in hand: so a shot can be seen while kiting. One frame, baked
    // over each of the run's, rather than the whole swing over all of them.
    runPose?: number;
    // Cache sound effect when used, and when it hits (-1 for none)
    sound: number;
    hitSound: number;
    levels: WeaponLevel[];
    // How often it's offered on level ups
    rarity: Rarity;
    // What replaces this weapon once it's at max level and an evolution's passive is owned. Most
    // have one; with more (the Shortbow's Dark bow and Magic shortbow (i)), each has its own
    // passive, a level up with both passives offers both, and taking one is the end of the others.
    evolutions?: WeaponEvolution[];
    // Evolved weapons only come from evolution
    evolved?: boolean;
    // Class weapons: only offered to characters who fight this way
    style?: CombatStyle;
    // Weapons of a family (the godswords) share one weapon's chance of being
    // offered, and only one of them is carried
    family?: string;
    // Only comes from a pick (hilts) or an adventurer's start, never a level up's offer
    pickOnly?: boolean;
    // A slash that stabs straight ahead (the keris partisans, the fang, the rapier): it hits only
    // its strip, not the whole arc of its swoosh as other slashes do
    stab?: boolean;
    // Blows that land heavy (the Saradomin sword's; a sweep's or a slash's): a swing that hits
    // shakes the camera (ImpactDef.shake, once a swing) and shows hit, if any, on each of the
    // first few it hits, and they stagger for stagger seconds (longer with meleeKnockback): they
    // don't walk or strike, though the knockback still carries them. Bosses don't stagger.
    heavy?: { shake: number; hit?: ImpactSpotDef; stagger: number };
    // Used in place of every so many attacks (sweeps and slashes)
    special?: SpecialAttackDef;
    // Bosses and elites are hit again for these fractions of the damage (the
    // scythe hits big things three times; sweeps, slashes, projectiles and
    // strikes)
    bigHits?: number[];
    // Auras and strikes: what they hit can't move for the level's duration
    // (bosses shrug it off)
    freezes?: boolean;
    // Strikes: each impact's spot animation is scaled to this many times the
    // strike's radius and played out in full, rather than drawn as it is for
    // a moment (the Nightmare's hands coming up out of the ground)
    impactFit?: number;
    // Auras, strikes and missiles: what they hit takes this much more damage from
    // everything for the level's duration (0.2 = +20%; Shadow Burst, Ahrim's staff)
    drain?: number;
    // Multiplies the damage bonus (might) for this weapon's hits (Tumeken's
    // shadow triples it)
    mightScale?: number;
    // Aims at the toughest enemy in range rather than the nearest, and hits
    // harder the more hitpoints the target has, up to this much more (1.5 =
    // +150%) against the toughest (the Twisted bow; missiles only)
    toughTargets?: number;
    // A hit has this chance of healing the player by a fraction of its
    // damage, up to max, with this spot animation on them (the Sanguinesti
    // staff; projectiles, auras and strikes)
    lifesteal?: { chance: number; fraction: number; max: number; spotAnim: number };
    // A hit has this chance of healing a flat amount (the Amulet of blood
    // fury's way), and each upgrade raises both by its rarity (the Rubber
    // Chicken). Checked on every hit, not once a second.
    bloodHeal?: { chance: number; hp: number; maxChance: number; spotAnim: number };
    // Extra damage against bosses (0.2 = +20%)
    bossDamage?: number;
    // Orbits: the items circling the player, one for each in turn
    orbitObjIds?: number[];
    // Brought in by a task on a map, like an adventurer; in from the start
    // when unset
    unlock?: UnlockTask;
    // The style its hits count as for style damage bonuses (Rigour, Augury,
    // the rings): its class when it has one, otherwise slashes and sweeps are
    // melee, what's shot or thrown is ranged, and auras, strikes and orbits are
    // magic. Set for the exceptions (the fire spells fly, but they're magic).
    damageStyle?: CombatStyle;
    // Hits enemies with any of these tags this much harder (0.5 = +50%; the
    // Ivandis flail against vampyres and the undead)
    slayer?: { tags: EnemyTag[]; damage: number };
    // Slashes and sweeps: each enemy hit has this chance (tagChance with one of the tags) of a
    // gap in its shell, taking damage times the hit, with spotAnim on it (the Keris partisan of
    // breaching)
    breach?: {
        chance: number;
        tagChance: number;
        tags: EnemyTag[];
        damage: number;
        spotAnim: number;
    };
    // Slashes and sweeps: heals the player this much for each kill a swing of it makes (the Keris
    // partisan of the sun)
    killHeal?: number;
    // Hits this much harder while the player is below this share of their hitpoints (below
    // 0.25, damage 0.25: +25% under a quarter; the Keris partisan of the sun)
    lowHealth?: { below: number; damage: number };
    // Slashes and sweeps: each enemy caught takes these hits, a fraction of
    // the damage each, a moment apart (the Dragon claws' four)
    hits?: number[];
    // Slashes and sweeps: what it hits with one of these tags passes the hit
    // on to up to count more of them within range tiles, for this fraction of
    // its damage, with spotAnim on each (the Blisterwood flail)
    chain?: { tags: EnemyTag[]; count: number; range: number; damage: number; spotAnim: number };
    // Missiles: each shot's first hit splits it into count more, which fly on
    // to the nearest other enemies for this fraction of its damage, passing
    // through pierce more (the Crystal bow). onKill: its first kill instead, so a shot that
    // doesn't kill goes on as it is (the Bone staff)
    split?: { count: number; damage: number; pierce: number; onKill?: boolean };
    // Missiles: each shot hits this much harder for every enemy within range tiles of the player
    // as it's fired (0.05 = +5% each), up to max more (Craw's bow)
    crowd?: { range: number; damage: number; max: number };
    // Missiles: each hit has this chance of a second hit on what it hit, for this fraction of its
    // damage, with spotAnim on it (Karil's crossbow, as the Barrows set's effect)
    twice?: { chance: number; damage: number; spotAnim: number };
    // Missiles: what they hit walks at this share of its pace for the level's duration (the
    // Webweaver bow's webs; bosses shrug it off)
    slows?: { pace: number };
    // Missiles: each hit has this chance of an enchanted bolt's effect, one
    // picked by weight (the Armadyl crossbow)
    boltProcs?: { chance: number; procs: BoltProcDef[] };
    // Missiles: each attack has this chance of being the weapon's special (the Toxic blowpipe's
    // Toxic Siphon), its shots flying as projectileSpotAnim, hitting damage times harder and
    // healing the player heal of what each deals, up to max a shot
    siphon?: {
        name: string;
        chance: number;
        damage: number;
        heal: number;
        max: number;
        projectileSpotAnim: number;
    };
    // Auras: each pulse leaves the ground around the player burning for the
    // level's duration, hurting what stands in it every half second for this
    // fraction of the level's damage (Toktz-mej-tal's obsidian), with flames
    // of locId (scenery, on its own animation) on it. radius: a fraction of
    // the aura's radius. Missiles: each hit leaves the ground burning where it
    // landed instead, radius a fraction of the level's area (the Scorching bow).
    burns?: { damage: number; radius: number; locId: number };
    // At this level the player picks one of these weapons to become, at the
    // same level (the godsword's blade takes a hilt): the level up's next
    // choice is the pick, each shown as its hilt
    hilts?: { level: number; into: { weaponId: string; hiltObjId: number }[] };
    // Sweeps: kills by anything within reach tiles of the player give a soul, up to max, each
    // making its hits damage more. At max, the next swing with something in reach is a Harvest:
    // a full spin harvest.radius tiles round for harvest.damage times a swing's damage (plus
    // perLevel a level after the first), bosses and elites hit twice, spotAnim on the player,
    // costing cost of their max hitpoints (never below 1, and not while under floor of them).
    // From healsAt, each kill it makes heals 1, up to what it cost. (The Soulreaper axe.)
    souls?: {
        reach: number;
        max: number;
        damage: number;
        harvest: {
            radius: number;
            damage: number;
            perLevel: number;
            cost: number;
            floor: number;
            healsAt: number;
            spotAnim: number;
        };
    };
};

// A weapon's evolution: what it becomes, and the passive it takes
export type WeaponEvolution = { into: string; requiresPassive: string };

// An enchanted bolt's effect, when the Armadyl crossbow's bolt procs one
export type BoltProcDef = {
    name: string;
    weight: number;
    // Shown on what it hits
    spotAnim: number;
    effect: // Takes this fraction of the target's hitpoints too, up to max
        // times the bolt's damage (ruby bolts' Blood Forfeit)
        | { kind: "hpFraction"; fraction: number; max: number }
        // Hits this much harder and goes on through this many more (diamond
        // bolts' Armour Piercing)
        | { kind: "pierce"; damage: number; pierce: number }
        // Sets it burning: this fraction of the bolt's damage every second for
        // seconds (dragonstone bolts' Dragon's Breath)
        | { kind: "burn"; damage: number; seconds: number };
};

// A godsword's special attack
export type SpecialAttackDef = {
    name: string;
    // Every this many attacks (held back until something is in reach)
    every: number;
    // Multiplies the attack's damage
    damage: number;
    // Player animation (the weapon's own unless set), and the spot animation on the player
    playerSeq?: number;
    spotAnim: number;
    // Cache sound effect, the weapon's when unset
    sound?: number;
    // Hits everything within this many tiles all round the player (more with
    // area), not just what the swing reaches, with impactSpotAnim on each
    aoe?: { radius: number; impactSpotAnim?: number };
    effect?: // What it hits can't move for a while (bosses shrug it off)
        | { kind: "freeze"; seconds: number }
        // Heals the player by this fraction of the damage dealt, up to max
        | { kind: "heal"; fraction: number; max: number }
        // What it hits takes this much more damage from everything for a while
        // (0.25 = +25%)
        | { kind: "drain"; amount: number; seconds: number }
        // Sets what it hits burning: this fraction of the hit's damage every
        // second for seconds
        | { kind: "burn"; damage: number; seconds: number }
        // Heals the player to full and cures poison and boss drains (Tumeken's Light)
        | { kind: "restore" }
        // The player takes share less from every hit for seconds (the Staff of the Dead's
        // Strike of Saradomin)
        | { kind: "ward"; share: number; seconds: number };
};

export type PassiveDef = {
    id: string;
    name: string;
    description: string;
    stat: StatKey;
    // What a Common pick adds to the stat; rarer picks add more
    perLevel: number;
    // How the stat reads on the level up screen: "+12% damage", "+1.5 armour"
    effect: string;
    unit: "percent" | "flat";
    // Adds exactly perLevel a pick, whatever its rarity (one more projectile)
    whole?: boolean;
    maxLevel: number;
    // How often it's offered on level ups
    rarity: Rarity;
    iconObjId: number;
    // An interface sprite shown for it instead of iconObjId's item (Piety's
    // prayer icon)
    iconSpriteId?: number;
    // Never levelled past maxLevel, even in endless (the Divine rune pouch: one slot)
    noOverlevel?: boolean;
    // Visible gear: the item worn at each level (index = level - 1)
    equipment?: { slot: number; objIds: number[] }[];
    // Stats it adds the same amount to as well (the Ring of wealth's coins,
    // Augury's effect duration)
    alsoAdds?: StatKey[];
    unlock?: UnlockTask;
};

// What brings an adventurer (or a weapon, passive or item) in: beating a map,
// or a task done in a run there
export type UnlockTask =
    // hard: on hard mode (a raid's challenge mode)
    | { kind: "beatMap"; mapId: string; hard?: boolean }
    // Kill this boss in a run on the map
    | { kind: "killBoss"; mapId: string; enemyId: string }
    // Last this many seconds in a run on the map
    | { kind: "survive"; mapId: string; seconds: number }
    // Find this trophy in the raid's chest on the map (trophies.ts says when it can come)
    | { kind: "raidChest"; mapId: string; trophyId: string }
    // Open this many caskets in one run on the map, in its Shadow Realm (RealmRuleDef)
    | { kind: "realmCaskets"; mapId: string; count: number }
    // Have found every one of these trophies (an item's pieces: the Soulreaper axe's); mapId is
    // the map whose card lists it
    | { kind: "pieces"; mapId: string; trophyIds: string[] };

// What a quest asks for, counted over every run since quests came in
export type QuestObjective =
    // This many kills of these enemies between them; what: what they're
    // called ("chickens", "the Crazy archaeologist"), needed for more than one
    | { kind: "kill"; enemyIds: string[]; count: number; what?: string }
    // At least one kill of each of these
    | { kind: "killEach"; enemyIds: string[]; what?: string }
    // This many reward caskets opened
    | { kind: "caskets"; count: number }
    // The map beaten (not endless)
    | { kind: "beatMap"; mapId: string };

export type QuestDef = {
    id: string;
    // An OSRS quest's
    name: string;
    // The map it's done on, for the quest list; none for ones done all over
    mapId?: string;
    objective: QuestObjective;
    // Paid out once, when the run that finishes it ends
    coins: number;
};

// Combat Achievements (combatTasks.ts): challenges done in solo runs, by tier
export type CombatTier = "easy" | "medium" | "hard" | "elite" | "master" | "grandmaster";
export type CombatTaskType =
    | "killCount"
    | "speed"
    | "perfection"
    | "restriction"
    | "mechanical"
    | "stamina";

// What a kill has to be without, from its boss's arrival to its kill: hits from the boss,
// damage from these attacks by name, any damage at all, a hit while cursed, a sleepwalker
// reaching it, a healer (Phosani's parasites) healing it, or one of the map's bosses landing
// (BossDef.lands: Vespula). Damage and hits while cursed let through the goal's except.
export type CombatAvoid =
    | "hits"
    | "damage"
    | "hurtCursed"
    | "sleepwalkers"
    | "heals"
    | "landed"
    // Bosses kept level let drift too far apart (BossDef.balance: the Vanguards)
    | "drifted"
    | { attacks: string[] };

// What a run has to keep to while it beats its map
export type CombatRules = {
    // One weapon at most (evolutions replace it in place)
    oneWeapon?: boolean;
    // No rerolls, skips or banishes
    noTakeBacks?: boolean;
    noPassives?: boolean;
    // No casket gear put on
    noGear?: boolean;
    // A raid: no teleporter used; no raid points spent at the supply chest, and no supply used
    // (the Tombs of Amascut's, from the Helpful Spirit)
    noTeleports?: boolean;
    noSupplies?: boolean;
    // No sleepwalker reaching its boss
    noSleepwalkers?: boolean;
    // No death: a revive's one, and in the Tombs of Amascut each room started over
    noDeaths?: boolean;
    // Under the cold (ColdRuleDef): never frozen solid
    noFreezing?: boolean;
};

export type CombatGoal =
    // Over every solo run (and old saves' runs, at migration). maps: these, the campaign's, or
    // any that can be won; all: every one of them, rather than one
    | {
          kind: "beatMap";
          maps: string[] | "campaign" | "any";
          all?: boolean;
          hard?: boolean;
          expert?: boolean;
      }
    // Over every solo run: a map of these beaten with an adventurer of each of these styles
    | {
          kind: "beatWithEach";
          maps: string[] | "campaign" | { campaignFrom: string };
          styles: CombatStyle[];
      }
    // Over every solo run: count of these killed in all; each: one of each of them (count is then
    // their number)
    // (hard: only kills on hard mode count)
    | { kind: "killCount"; enemyIds: string[]; count: number; each?: boolean; hard?: boolean }
    | { kind: "endlessRound"; round: number; hard?: boolean }
    // In one run: a phased boss reaching this phase (counted from 1)
    | { kind: "reachPhase"; bossId: string; phase: number }
    // Kill a boss (bossIds: all its forms, the first the one that arrives) without any of
    // these, within this many seconds of its arrival if set. from: "finale" times it from its
    // last stand rather than its arrival. except: attacks whose damage doesn't count, as
    // nothing the player does can stop it (a mark, the sleepwalkers' blast). healers: only heals
    // by these count against "heals" (Phosani's egg-hatched parasites, not one that bursts out of
    // the player beside her). all: every one of bossIds killed, not one (several at once: the
    // Vanguards)
    | {
          kind: "kill";
          bossIds: string[];
          all?: boolean;
          without?: CombatAvoid[];
          within?: number;
          from?: "finale";
          except?: string[];
          healers?: string[];
      }
    // Each of these bosses killed within this many seconds of its own arrival
    | { kind: "killEachWithin"; bossIds: string[]; seconds: number }
    // Each of the map's bosses killed before the next one's due (its events), up to the last
    | { kind: "killBeforeNext"; mapId: string }
    // count of these bosses killed within this many seconds, first to last
    | { kind: "killTogether"; bossIds: string[]; count: number; seconds: number }
    // Beat the map (maps: these, the campaign's from this one on, or any), keeping to these. hard:
    // on hard mode; within: seconds; damage: taken at most, leaving out except's attacks (as a
    // kill's); hpAbove: never below this fraction. What the run's set up with, as it starts:
    // awakened, its final boss by an Awakener's orb; remixes, at least this many on; points, at
    // least this many invocation points (hard mode's among them); raidLevel, the Tombs of
    // Amascut's at least this.
    | {
          kind: "win";
          maps: string[] | "any" | { campaignFrom: string };
          hard?: boolean;
          within?: number;
          damage?: number;
          except?: string[];
          hpAbove?: number;
          rules?: CombatRules;
          awakened?: boolean;
          remixes?: number;
          points?: number;
          raidLevel?: number;
      }
    // Evolve this many weapons in one run
    | { kind: "evolve"; count: number }
    // Clear a raid's room (counted from 0)
    | { kind: "clearRoom"; room: number }
    // Kill this enemy before it gets away with the coins it stole
    | { kind: "coinsBack"; enemyId: string }
    // From a boss's arrival to its kill, never out of the fight's strike reach for longer than
    // this many seconds at a time (not while it kneels or leaps)
    | { kind: "stayInReach"; bossId: string; seconds: number }
    // In one run, a boss's guard dropped (BossDef.guard) count times by any of these causes (its
    // own attacks' names that missed, its arena's that caught it, or "Pillar"); stunned: only
    // the times it was stunned
    | { kind: "guardDown"; bossId: string; causes: string[]; count: number; stunned?: boolean }
    // In one run, the fight's button (MapDef.fight.ability) landed on its boss count times;
    // opened: only while the boss's guard was down (BossDef.guard)
    | { kind: "abilityHits"; abilityId: string; count: number; opened?: boolean }
    // In one run, this many of the map's artefacts (ArenaFeatures.artefacts) taken: never on a
    // run without them (hard mode's Ocellus)
    | { kind: "artefacts"; count: number }
    // The Tombs of Amascut: this path cleared, its room and its boss (any of them, without one)
    | { kind: "clearPath"; path?: string }
    // The Tombs of Amascut: this path's puzzle room beaten without a mistake in it (Sim's
    // tombsMistake: a pillar or vent left, a spill, a wrong step, a beam or orb)
    | { kind: "perfectRoom"; path: string }
    // A raid room's puzzle of this kind solved without a mistake once it's under way (Sim's
    // raidPuzzleMistake: the Chambers' crabs, an orb wasted once a crystal's lit; the Tightrope, a
    // guard killed)
    | { kind: "cleanPuzzle"; puzzle: string }
    // In one run, each of these tasks' goals met, whether they were done before or not (none of
    // them another allOf); win: and the map beaten
    | { kind: "allOf"; taskIds: string[]; win?: boolean };

export type CombatTaskDef = {
    // Never renamed: it's in saves
    id: string;
    name: string;
    description: string;
    tier: CombatTier;
    type: CombatTaskType;
    // The map it's done on: which runs track it, and the list's groups. None for the ones done
    // all over.
    mapId?: string;
    goal: CombatGoal;
};

export type CharacterDef = {
    id: string;
    name: string;
    description: string;
    // Sets which class weapons they can find
    style: CombatStyle;
    startingWeapon: string;
    // Worn items by equipment slot
    equipment: Partial<Record<number, number>>;
    // The outfit stays on over gear from passives and caskets (the Avian Assaulter's chicken)
    fixedOutfit?: boolean;
    // Takes no gear, passives or utility items: caskets give only coins
    noItems?: boolean;
    // A spot animation looping over their head, only for show (the Avian Assaulter's birds)
    overheadSpotAnim?: number;
    // Identity kits (hair, jaw, torso, arms, hands, legs, feet) and body
    // colours (hair, torso, legs, feet, skin), when they're not the default
    // look (Durial321's long white hair)
    kits?: number[];
    colors?: number[];
    bonus: Partial<Stats>;
    // Weapons carried at once, in place of the usual and the shop's extra slots
    maxWeapons?: number;
    // Their hits do this much more to enemies with any of these tags (0.15 = +15%)
    damageAgainst?: { tags: EnemyTag[]; damage: number };
    // A revive of their own (bonus.revival) as the HUD shows it, beside the
    // shop's Ring of life: the Pyromancer's phoenix
    reviveLook?: { name: string; objId: number };
    // Always available when unset
    unlock?: UnlockTask;
    // Played on this map alone (a boss fight's, MapDef.fight.character, or a seasonal map's,
    // MapDef.seasonalCharacter), and nowhere else: never in the roster, never unlocked, never
    // counted (the Inquisitor, Phosani's)
    only?: string;
    // A way to play rather than a bonus (CharacterTraitDef)
    trait?: CharacterTraitDef;
    // Drawn as an NPC rather than a player (Justiciar Zachariah, the Battle for Varrock's): its
    // model, its own idle and walk, and every animation its abilities play (HeroAbilityDef.seq),
    // which have to be on the NPC's skeleton
    npcLook?: HeroNpcLookDef;
    // Buttons of their own (HeroAbilityDef), in place of a map's one (MapDef.fight.ability):
    // Space and 1 to 5 on a keyboard, the touch screen's buttons. Each goes off wherever they
    // face, with or without anything to hit.
    abilities?: HeroAbilityDef[];
};

export type HeroNpcLookDef = {
    npcId: number;
    idleSeq: number;
    walkSeq: number;
    // What it plays for a weapon's swing, which is a player's animation it hasn't got
    swingSeq: number;
    // How big it's drawn, 1 as the cache has it
    scale?: number;
};

// A hero's own button (CharacterDef.abilities), played out by Sim.useAbility: the hero plays
// `seq` (held on its first frame and timed so its `strikeAt` seconds falls as it lands), and
// `windup` seconds after the press it lands, by its kind, along the way they face:
// - lunge: they dash `length` tiles straight ahead (stopping at a wall), hitting what's within
//   `width` / 2 of the strip, with `impact.trail` laid along it
// - wave: `spotAnim` flies `length` tiles at `speed` a second, hitting what it passes within
//   `width` / 2, each once
// - square: a `size` by `size` square on the nearest enemy within `length` (`length` / 2 ahead
//   if none), `spotAnim` on each of its tiles
// - checker: every `size` by `size` cell of one colour within `length` of them, each marked by
//   `markSpotAnim` from the press and struck by `spotAnim` as it lands
// - gaze: everything within `length` of them
// `freeze` holds what it hits for that many seconds; `impact` is shown where it lands (a
// lunge's at its end, a wave's where it's cast).
export type HeroAbilityDef = {
    id: string;
    name: string;
    kind: "lunge" | "wave" | "square" | "checker" | "gaze";
    iconObjId: number;
    damage: number;
    cooldown: number;
    windup: number;
    length: number;
    width?: number;
    size?: number;
    speed?: number;
    spotAnim?: number;
    // Turns the wave's spot animation this much (2048 a turn) from the way it flies
    spotYaw?: number;
    markSpotAnim?: number;
    // Shown on each of a checker's cells as it lands, with spotAnim
    cellImpact?: ImpactSpotDef;
    freeze?: number;
    seq?: number;
    strikeAt?: number;
    windupSound?: number;
    sound?: number;
    shout?: string;
    impact?: ImpactDef;
    // What the HUD's button says it does
    description: string;
};

// An adventurer's trait (CharacterDef.trait), which the sim plays out for their hero.
// timber (the Forester's): every `every` kills, their next melee swing fells a tree instead, a
// strip `length` tiles long and `width` across ahead of them, hitting everything in it for
// `damage` times the swing's own, drawn as locId falling over; and their swings cut what a map's
// rule lays (roots) cutReach tiles further out.
export type CharacterTraitDef =
    | {
          kind: "timber";
          name: string;
          every: number;
          length: number;
          width: number;
          damage: number;
          cutReach: number;
          locId: number;
          sound?: number;
          // What it throws up as it lands, along the strip (ImpactDef)
          impact?: ImpactDef;
      }
    // step (the Shadow walker's): once every `every` seconds, a hit that would take over share of
    // her hitpoints takes her into the shadows instead, seconds she can't be touched, and out
    // distance tiles on the way she's facing; on a map of two worlds (RealmRuleDef), in the
    // city, into the realm
    | {
          kind: "step";
          name: string;
          every: number;
          share: number;
          seconds: number;
          distance: number;
          spotAnim?: number;
      }
    // dig (the Treasure hunter's): a casket left on the ground buries itself after buries
    // seconds; dug up (walked over) from ready seconds it's a tier better, and at gone it's lost
    | { kind: "dig"; name: string; buries: number; ready: number; gone: number }
    // shatter (the Snow ranger's): every `every`th hit of hers chills what it hits for chill
    // seconds (at half pace); anything killed frozen or chilled shatters, hitting everything within
    // reach tiles for share of its hitpoints (eliteShare an elite's or a boss's). Under the cold
    // (ColdRuleDef) she never slides on ice, and her cold rises coldRise as fast
    | {
          kind: "shatter";
          name: string;
          every: number;
          chill: number;
          reach: number;
          share: number;
          eliteShare: number;
          coldRise: number;
          spotAnim?: number;
      }
    // lantern (the Lantern-bearer's): enemies within reach tiles of her take damage more from
    // every hit and are slow slower; her own light (LightingDef.player) is light times the size
    | {
          kind: "lantern";
          name: string;
          reach: number;
          damage: number;
          slow: number;
          light: number;
      };

export type ShopUpgradeDef = {
    id: string;
    // The OSRS skill (or item) the upgrade is themed as
    name: string;
    description: string;
    stat: StatKey;
    perRank: number;
    maxRank: number;
    baseCost: number;
    // The item it's themed as, for one the HUD shows while it lasts (Ring of life)
    objId?: number;
};

export type WaveDef = {
    // Second of the run the wave starts
    start: number;
    enemies: { id: string; weight: number }[];
    // Enemies spawned per second while under maxAlive
    spawnRate: number;
    // Spawned at once to stay above this many alive
    minAlive: number;
    maxAlive: number;
};

export type RunEventDef = (
    | { at: number; kind: "elite"; enemyId: string }
    | { at: number; kind: "ring"; enemyId: string; count: number }
    // Mid-run bosses, which drop an elite (or the odd master) casket, and the
    // final boss: killing it wins the run. hp: the boss's hitpoints on this
    // map, when they're not its own.
    // inArena: it turns up inside the map's bossArena, a few tiles from the player, not out past
    // it (the Scarab Mages' elder, while the first's being fought)
    | { at: number; kind: "boss" | "finalBoss"; enemyId: string; hp?: number; inArena?: boolean }
) & {
    // On screen as it comes, for longer than a notice (Christmas Eve's days, a line of the carol
    // each)
    message?: string;
};

// Levels past from needing more experience than they would anywhere else, more for each, up to
// times as much from level to on (stretchedXp in core/xp.ts): the first few come as fast as
// anywhere, as a run's start needs them, and the later ones far slower
export type LevelXpDef = { times: number; from: number; to: number };

// A place to play: the part of the world a run happens in, what comes at you
// there, and which map it opens up when it's beaten
export type MapDef = {
    id: string;
    name: string;
    description: string;
    // Shown on its card
    iconObjId: number;
    // World tiles: the rectangle collision is built for
    arena: { baseX: number; baseY: number; sizeX: number; sizeY: number };
    // The open square a boss with a fight of its own uses (BossDef.phases: its
    // totems' corners, its surges' lanes), in world tiles; all of the arena
    // when unset
    bossArena?: { baseX: number; baseY: number; size: number };
    // A map beaten before this one opens, whatever else it is (a raid, a boss fight): the Tombs of
    // Amascut behind Beneath Cursed Sands
    requires?: string;
    // A fight in parts, each a run of its own (a quest's bosses one after another, as OSRS's are):
    // a run plays the next part not beaten yet, its events in place of the map's, and the map's
    // beaten once the last is (SaveData.fightStages). cinematic: the part's own, played as its run
    // starts (not on a retry) in place of the map's (MapDef.cinematic): a boss's entrance.
    stages?: {
        name: string;
        events: RunEventDef[];
        victoryText: string;
        cinematic?: CinematicDef;
    }[];
    // What its boss's attacks read from the arena: pillars, rows, statues
    features?: ArenaFeatures;
    // The plane (level) the arena is on: 0, the ground floor, when unset. Some
    // dungeons are higher up (the God Wars Dungeon's main cave is on plane 2);
    // only this plane is drawn, so the ones under it don't show through.
    plane?: number;
    // Where the player starts (moved to the nearest free spot if it's blocked)
    spawn: { x: number; y: number };
    // The way the player faces as the run starts (x east, y north, any length), south when unset:
    // the way an opening cinematic's camera ends looking (MapDef.cinematic)
    spawnFacing?: { x: number; y: number };
    // A ditch two tiles deep, its south row at y, across the arena (the
    // Wilderness Ditch): the player can't cross it, enemies jump it
    ditch?: { y: number };
    // Enemies' hitpoints and damage (bosses' attacks too) on top of their own
    difficulty: { hp: number; damage: number };
    // Every hit on the player here, whatever it's from (attacks, the floor's): multiplied by scale,
    // and through armour as if there were none (Beneath Cursed Sands, which armour bought for the
    // campaign would otherwise make harmless). Poison's ticks stay as they are.
    hits?: { scale: number; throughArmor: boolean };
    // What hard mode multiplies those by here (see hard.ts for when it's unset).
    // More on the early maps, which a player with everything bought walks
    // through, and less on the late ones, which are hard enough already.
    // bullets: what its bosses' patterns' bullets a volley are multiplied by, with their gaps kept
    // as wide (a raid's, and so its expert mode's too). crowd: what everything but its bosses
    // takes in place of hp and damage (the Chambers' Challenge Mode is its bosses')
    hard?: { hp: number; damage: number; bullets?: number; crowd?: number };
    waves: WaveDef[];
    events: RunEventDef[];
    // The countdown before the final boss, and the victory title
    finalBossWarning: string;
    victoryText: string;
    // The OSRS music track that loops quietly through a run here, by name:
    // its recording goes in src/media/music, named as GameClient's musicFor
    // says, and until it's there the map plays nothing
    music?: string;
    // The track that takes over as the final boss comes (its own), as music is named and found
    bossMusic?: string;
    // Fun maps: endless from the start and outside the unlock chain (see
    // FunMapDef). Campaign maps leave it unset.
    fun?: FunMapDef;
    // For development: a run here leaves the save alone
    dev?: boolean;
    // Ground of our own, from the ScapeRune recipe with this id: the game draws it softer
    // and leaves the world past the arena showing (scaperune/CLAUDE.md)
    scaperune?: boolean;
    // A seasonal event: open from the start, outside the campaign's chain
    seasonal?: boolean;
    // Everyone plays this adventurer here, one made for the map (CharacterDef.only: the Avian
    // Assaulter at Thanksgiving Harvest)
    seasonalCharacter?: string;
    // Random events that never turn up here (RandomEventDef ids)
    noRandomEvents?: string[];
    // With nothing left to level, a level up offers only the shark, not the coins (Thanksgiving
    // Harvest, whose one weapon is maxed early)
    noLevelUpCoins?: boolean;
    // One boss fight and nothing else (Phosani's Nightmare): no waves, no
    // picks and no items, and its final boss rises as the run begins. Outside
    // the campaign's chain like a seasonal map, and open once requires (a map
    // id) has been beaten, or from the start without one; it can't be endless. Everyone plays character there,
    // an adventurer made for the fight, whose starting weapon begins at
    // weaponLevel: that's the whole kit, and the fight's balanced to it.
    // strikeReach: tiles a strike (WeaponDef kind strike) finds its targets
    // within, when it isn't the usual 12 (the boss has to be close to be hit)
    // ability: the fight's own button (FightAbilityDef).
    fight?: {
        // Open from the start when unset (Ocellus)
        requires?: string;
        character: string;
        weaponLevel: number;
        strikeReach?: number;
        ability?: FightAbilityDef;
        // Gear (items.ts, by id) everyone starts the fight wearing: the kit it's tuned to
        gear?: string[];
        // What the fight adds to its adventurer's stats (the Awakened Whisperer's: Shadow Burst
        // wider, to reach her from outside her lash)
        stats?: Partial<Stats>;
        // Played on your own only (a quest's fights): never a co-op room's map
        solo?: boolean;
        // What its adventurer's weapons hit for here, of what they do in other runs: a fight
        // tuned to a weapon that's since been strengthened as a reward for other runs keeps its
        // numbers (Ocellus's Ascension crossbows, half)
        weaponDamage?: number;
    };
    // How the map's drawn, 1 as the game is and lower darker
    brightness?: number;
    // A raid: the run's a series of rooms rather than one timeline (see RaidDef). waves and
    // events are then every room's, for what bakes and checks a map's enemies.
    raid?: RaidDef;
    // The Tombs of Amascut (docs/design/tombs-of-amascut.md): a Nexus
    // to start in, with a door to each path, and the invocations' raid level (invocations.ts) in
    // place of hard mode
    tombs?: TombsDef;
    // NPCs that sit on the map as scenery, posed with their own animation (MapPropDef): drawn by
    // the view alone, never in the sim, so they're in no hash. For what a loc can't be: a loc
    // can't play a skeletal animation (Yama on his throne, the Battle for Varrock's).
    props?: MapPropDef[];
    // An opening cinematic (CinematicDef), played as a run starts here: the camera on a path of
    // shots, NPCs acting and speaking, then the run's own camera. View only, like props.
    cinematic?: CinematicDef;
    // A floor that fights back (FloorDef): slabs of it rise under the player in waves, and rows of
    // it fall away. A prototype, on a dev map only.
    floor?: FloorDef;
    // A map of an act after the first campaign (content/acts.ts): open once requires (a map id)
    // has been beaten, in any order with the act's other maps, outside the campaign's chain. Its
    // toughness is the act's step (ActDef.steps), set as a run starts by how many of the act's
    // other maps have been beaten; difficulty is its first step's.
    act?: { id: string; requires: string };
    // The rule it's played by (RunRuleDef, core/rules): what makes it that map, run by the sim
    // every tick
    rule?: RunRuleDef;
    // A twin of the map drawn in its place while the party's in the other world (RealmRuleDef):
    // its squares are dx tiles west or east (ScapeRune's MapRecipe.twin). The sim never sees it.
    twin?: { dx: number };
    // Lights, and how bright the rest is (LightingDef). Unset on every map that's drawn as it
    // always was: those pay nothing for lights.
    lighting?: LightingDef;
    // Bosses asleep in their lairs, each woken by stepping into it (LairDef): one fought at a time
    lairs?: LairDef[];
    // What the map wants of the players, a line at a time (MapObjectiveDef)
    objectives?: MapObjectiveDef[];
    // Level ups here grant a blessing at random, at once, instead of a pick of weapons and
    // passives, and nothing gives an item: no caskets, gear, utility items or power-ups (bones,
    // coins and food still drop). The Battle for Varrock's blessings of Saradomin.
    blessings?: BlessingsDef;
    // Its levels need more experience than anywhere else: the Battle for Varrock's, where every
    // level's a blessing and its hordes are thick (LevelXpDef)
    levelXp?: LevelXpDef;
    // Scenery that burns whoever walks into it (the Battle for Varrock's fires): its locs by id,
    // which should block nothing, found where they stand as the map's collision is built
    // (RegionData.burnTiles). A hero on one of their tiles takes share of their hitpoints at once,
    // and again every so many seconds while they stay, through armour. Enemies walk through.
    burns?: { locs: number[]; share: number; every: number };
};

// A map's blessings (MapDef.blessings): what a level up can grant, and how it looks and sounds as
// it does
export type BlessingsDef = {
    // "Blessing of Saradomin", for the notice
    name: string;
    pool: BlessingDef[];
    // Granted once every blessing in the pool's been had its max times, as often as that comes
    fallback: BlessingDef;
    // Played on the hero as one's granted
    spotAnim?: number;
    sound?: number;
    // The chance a kill drops food here, over FOOD_DROP_CHANCE in Sim.ts: with no items, it's
    // most of the healing there is
    food?: number;
};

// One blessing (BlessingsDef.pool), each time it's had adding all of this again: stats, a level
// of the hero's first weapon, a weapon (or a level of it, once it's held), a share of their
// hitpoints healed, and changes to their own buttons (BlessingKitDef). A level up picks one the
// hero hasn't had max times, by weight (1 unset).
export type BlessingDef = {
    id: string;
    name: string;
    // What one more of it does, for the notice and the HUD
    description: string;
    iconObjId: number;
    max: number;
    weight?: number;
    stats?: Partial<Stats>;
    weaponLevel?: boolean;
    // A weapon's id: the first time it's had, the weapon at level 1; each time after, a level of it
    weapon?: string;
    heal?: number;
    kit?: BlessingKitDef;
};

// What a blessing does to a hero's own buttons (CharacterDef.abilities) each time it's had, to the
// ones named (every one when unset): damage and cooldown as shares (0.2 is 20% more damage, 20%
// less cooldown), length, width and size added in tiles, freeze in seconds, and for a wave, fan
// more waves either side of it
export type BlessingKitDef = {
    abilities?: string[];
    damage?: number;
    cooldown?: number;
    length?: number;
    width?: number;
    size?: number;
    freeze?: number;
    fan?: number;
};

// A rule a map is played by (MapDef.rule), which core/rules runs each tick. A rule only reads the
// map's grid and what's here, never an Act II map's own data, so it works on any map (the remixes
// put them on old ones). Shared things (roots) are the party's; what it does to a player is each
// player's own.
export type RunRuleDef = RootsRuleDef | RealmRuleDef | ColdRuleDef;

// The Stranglewood's: roots creep in from the wood (the arena's blocked ground), slowing and
// hurting whoever's on them and speeding enemies; hits cut them back, and root hearts make them
// grow. They're cells of 2 by 2 tiles, drawn by client/RootsView.ts as they're hit: a cell hurts
// where its roots stand, all of it.
export type RootsRuleDef = {
    kind: "roots";
    // Tiles a cell is across (2 when unset): 3 on the older maps a remix puts them on, where a phone's
    // view of them would cost too much at 2 (act-2-fallen-empire.md, 8.3)
    cell?: number;
    // Seconds into the run they start creeping
    start: number;
    // How many creeping fronts there are, and the seconds between each one's spreads, from start to
    // lateBy seconds, easing between
    fronts: [from: number, to: number];
    every: [from: number, to: number];
    lateBy: number;
    // Seconds a cell shows sprouts before it takes root: the warning
    sprout: number;
    // The circle roots never take (a final fight's clearing), in world tiles
    safe?: { x: number; y: number; radius: number };
    // The circle they're kept in (a boss fight's clearing), in world tiles: nothing roots outside
    // it, and they creep in from its edge as from the wood
    ring?: { x: number; y: number; radius: number };
    // On roots: a player's this much slower, and after grace seconds on them loses share of their
    // hitpoints every `every` seconds; enemies are haste faster (not fliers)
    slow: number;
    hurt: { share: number; every: number; grace: number };
    haste: number;
    // Tiles round an enemy a player's hit cuts (one on roots), and a kill on roots; seconds before a
    // cut cell can take root again from a rooted neighbour
    cut: { hit: number; kill: number; regrow: number };
    // Root hearts: enemyId turns up at a root front every `every` seconds from `from`, at most max
    // at once; roots within reach tiles of one grow twice as fast; killed, it clears clear tiles
    // round it, where nothing takes root for calm seconds
    hearts: {
        enemyId: string;
        from: number;
        every: number;
        max: number;
        reach: number;
        clear: number;
        calm: number;
    };
    // What they're drawn as (client/RootsView.ts), scenery all of it: runners laid along the
    // ground from cell to cell, picked by cell; loops standing up out of it, which are also the tips
    // pushing up where roots are coming and what wraps round the legs of a player on them; colours
    // swapped on both, after the scenery's own; and the spot animation a cut throws up
    look: {
        runners: number[];
        loops: number[];
        recolor?: [from: number, to: number][];
        cutSpotAnim: number;
    };
};

// The Lassar Undercity's: the city and its Shadow Realm (core/rules/RealmRule.ts). Black puddles open
// in the city; walk into one and the whole party's pulled into the realm, where other enemies come,
// drops are richer and each player's sanity drains. Catching lost souls opens the way back; at no
// sanity a player's thrown back, hurt, and what's on the realm's ground is lost. Whichever world the
// party isn't in waits as it was. On a map with a twin (MapDef.twin) the realm is drawn as that; on
// any other, as the look's brightness and wash alone.
export type RealmRuleDef = {
    kind: "realm";
    // A puddle opens every `every` seconds from `from`, at a spot min to max tiles from a player, for
    // open seconds (blinking its last blink), radius tiles across; walked into, the party follows
    // after pull seconds
    puddles: {
        from: number;
        every: number;
        distance: [min: number, max: number];
        open: number;
        blink: number;
        radius: number;
        pull: number;
    };
    // Each player's, 0 to max: refills refill a second in the city, drains drain a second in the
    // realm, and an enemy's hit there takes hit more. Under low the screen's edges darken. At 0
    // they're thrown back with lapse of their hitpoints gone.
    sanity: { max: number; refill: number; drain: number; hit: number; low: number; lapse: number };
    // count lost souls (enemyId) come into the realm with the party, min to max tiles off; catch
    // them all (walk into them) and a portal opens at the catcher's feet for portal.seconds,
    // portal.radius tiles across; missed, the souls come again. None (count 0): no way back but
    // the fight's button (FightAbilityDef.turn) or sanity running out
    souls: { enemyId: string; count: number; distance: [min: number, max: number] };
    portal: { seconds: number; radius: number };
    // Puddles open only in this circle, world tiles (an invader's pocket, core/rules/invasion.ts),
    // not round a player
    area?: { x: number; y: number; radius: number };
    // What drops are worth in the realm: bones' experience and coins times these, and a casket
    // this much likelier
    drops: { bones: number; coins: number; caskets: number };
    // The realm's own waves, by the map's clock, in the city's place while the party's there
    waves: WaveDef[];
    // Now and then something of the realm's rises near the party there (a tentacle): enemyId,
    // every `every` seconds in the realm, at most max at once, min to max tiles off
    risers?: { enemyId: string; every: number; max: number; distance: [min: number, max: number] };
    // From `from` seconds, each dive brings one of these in as an elite (its casket the realm's
    // surest), min to max tiles off
    elite?: { enemyId: string; from: number; distance: [min: number, max: number] };
    // How it's drawn: the realm's brightness and wash over the world, its music, the puddle's and
    // the portal's scenery, and the ripple as the world turns
    look: {
        brightness: number;
        wash: string;
        music?: string;
        puddleLocId: number;
        portalLocId: number;
        flipSpotAnim?: number;
    };
};

// Ghorrock's: the cold (core/rules/ColdRule.ts). Each player's cold rises all the time, faster on
// ice and in freezing gas; it slows them, then their weapons, and at the top freezes them solid
// for a moment, hurt. Braziers warm whoever's near one while it burns, and burn down: standing by
// one relights it, as does killing a fire elite (EnemyDef.embers) near it, whose embers warm too.
// Gas vents puff in turn, and ice (an effect mask on the map's tiles) slides. Every place is in
// world tiles, so a remix can bring its own.
export type ColdRuleDef = {
    kind: "cold";
    // Each player's, 0 to max: rises rise a second, fast on ice or in gas; from each slow's at
    // they're pace slower (the last also weapons times slower); at max they're frozen for freeze
    // seconds, losing share of their hitpoints, and it drops to after
    cold: {
        max: number;
        rise: number;
        fast: number;
        slows: { at: number; pace: number; weapons?: number }[];
        freeze: { seconds: number; share: number; after: number };
    };
    // Where the braziers stand (their south-west tiles, size tiles across): within reach tiles
    // of a lit one the cold falls warm a second. Each burns burn seconds (guttering its last
    // gutter), and is lit again by standing within relight.reach for relight.seconds, or by a fire
    // elite killed within relight.kill tiles
    braziers: {
        at: { x: number; y: number }[];
        size: number;
        reach: number;
        warm: number;
        burn: number;
        gutter: number;
        relight: { reach: number; seconds: number; kill: number };
        // Left lit as the final boss wakes (a fight's, where he's up from the start); they all
        // go out when unset
        stayLit?: boolean;
    };
    // A fire elite's embers: size tiles across for seconds, warming warm a second within reach
    // tiles, and burning share of the hitpoints of whoever stands on them every `every` seconds
    embers: {
        size: number;
        seconds: number;
        reach: number;
        warm: number;
        share: number;
        every: number;
    };
    // A hit by one of these weapons takes perHit off the cold
    fire: { weapons: string[]; perHit: number };
    // Gas vents: each puffs a cloud size tiles across every `every` seconds, out of step with the
    // others, frosting over warn seconds first and lasting puff; inside, share of your hitpoints
    // every hurtEvery seconds
    vents: {
        at: { x: number; y: number }[];
        size: number;
        every: number;
        warn: number;
        puff: number;
        share: number;
        hurtEvery: number;
    };
    // The ice (an effect mask: core/world/EffectMask.ts): ellipses of tiles, rx by ry about x, y,
    // where a player slides, grip of the way to where they steer each tick
    ice: { pools: { x: number; y: number; rx: number; ry: number }[]; grip: number };
    // The cold only rises in this circle, world tiles (an invader's pocket, core/rules/invasion.ts),
    // and falls thaw a second out of it
    area?: { x: number; y: number; radius: number; thaw: number };
    // How it's drawn: a brazier, drawn brazierScale as big, with fire (fireScale as big) in it
    // while it's lit; a vent's gas as it frosts over (its jet is the map's) and the spot animation
    // of its puff; the ice block round someone frozen; the fire of a fire elite's embers; a wash
    // over the whole map; and the spot animation a relight throws up
    look: {
        brazierLocId: number;
        fireLocId: number;
        brazierScale?: number;
        fireScale?: number;
        gasLocId: number;
        puffSpotAnim: number;
        iceBlockLocId: number;
        embersLocId: number;
        wash?: string;
        relightSpotAnim?: number;
        // One puff over a vent's cloud, this much bigger, rather than five (his room's nine
        // vents' puffs are heavy for a phone)
        puffOne?: number;
        // The brazier's own lit loc, drawn while it burns over the map's own unlit one, in place of
        // the bowl and fire (the Ice demon's room, whose braziers are the map's)
        litLocId?: number;
    };
};

// What a light looks like and how far it reaches (docs/DEVELOPMENT.md, Lights). Every kind of light
// is one: a map's, a loc's, an enemy's, a spell's, a floor tile's, a boss's.
export type LightLook = {
    // Tiles. Full strength out to under half of it, then a soft fade to its edge.
    radius: number;
    // 0xRRGGBB (WARM_LIGHT, a lantern's, when unset)
    color?: number;
    // How much it adds to what it lights, at its middle (1 when unset). On a dark map 1 lights
    // things about as they'd be anyway; on a lit one 0.5 is a strong glow.
    intensity?: number;
    // 0 to 1: a fire's unsteady light, up to this much of its strength. Only drawn.
    flicker?: number;
    // A slow throb, this much of its strength every seconds. Only drawn.
    pulse?: { amount: number; seconds: number };
};

// A map with lights (lights.glsl). Each part's optional; a map with any of it draws with the lit
// programs. See "Lights" in docs/DEVELOPMENT.md for every kind of light.
export type LightingDef = {
    // How bright what's out of every light is, 0 to 1 (1, as it always is, when unset; about 0.16
    // is the dark: shapes, not detail), and its tint (0xRRGGBB, white when unset). A boss's phase
    // can change it for a while (BossPhasesDef light, Sim.dimTo).
    ambient?: number;
    ambientColor?: number;
    // Lights that stay put, world tiles. Sim lights: weapons aim by them (litTargetsOnly). rides:
    // a floor's tile (world tiles) it's out while gone, the light of what stands on it
    // (FloorDef.riders: a brazier falling with its floor)
    lights?: (LightLook & { x: number; y: number; rides?: { x: number; y: number } })[];
    // A light round each player. A sim light.
    player?: LightLook;
    // Scenery that lights itself, by loc id: every one on the map. Only drawn: weapons don't aim
    // by it, so a fire that should count is in lights too.
    locs?: Record<number, LightLook>;
    // The rule (the Scar's): weapons only pick targets within half a tile of a sim light's edge,
    // and the minimap only shows those. Shots carry on into the dark and hit what they meet.
    litTargetsOnly?: boolean;
    // A lantern's (powerups.ts, LANTERN_ID) weight among the power-ups that drop here (0
    // everywhere else), and lanterns lying on the ground as the run starts, world tiles
    lanternWeight?: number;
    lanterns?: { x: number; y: number }[];
};

export type TombsDef = {
    // Where the party stands in the Nexus, in world tiles: where a raid starts, and where a path
    // brings it back to
    nexus: { x: number; y: number };
    paths: TombsPathDef[];
    // The Wardens, once all four paths are done (in development): their room, in world tiles
    wardens?: TombsWardensPlaces;
    // The way to the Wardens in the Nexus, in world tiles: open once every path's done
    wardensDoor?: { x: number; y: number };
    // Where the Helpful Spirit stands in the Nexus, in world tiles
    spirit?: { x: number; y: number };
    // The raid's fight button (Sim.ability): a share of the boss's hitpoints, doubled while its
    // guard's down (BossDef.guard), and it breaks a spell the boss channels
    ability?: FightAbilityDef;
};

// One of the Helpful Spirit's bundles (the Tombs of Amascut's), free, one taken each time: what's
// in it, each supply so many (least to most), some only by chance
export type TombsBundleDef = {
    id: string;
    name: string;
    description: string;
    objId: number;
    contents: { supplyId: string; count: [least: number, most: number]; chance?: number }[];
};

// Which Warden: Elidinis' or Tumeken's
export type WardenSide = "elidinis" | "tumeken";

// The Wardens' room, in world tiles (maps/tombsOfAmascut.ts): where the party's brought in, the
// obelisk's middle and each Warden's, each side's orb spawn tile and gap tile (where standing
// blocks that side) and the x its troughs end at, the troughs' rows, and the floor
export type TombsWardensPlaces = {
    arrive: { x: number; y: number };
    obelisk: { x: number; y: number };
    elidinis: { x: number; y: number };
    tumeken: { x: number; y: number };
    sides: Record<
        WardenSide,
        { spawn: { x: number; y: number }; gap: { x: number; y: number }; end: number }
    >;
    troughs: number[];
    floor: { x0: number; y0: number; x1: number; y1: number };
    // The last phase's room (OSRS's own, square 61,80): where the party's brought in, where the
    // Warden stands (on its platform in the floor's middle, where the obelisk was, at the mouth of
    // the crater behind it: FloorDef.holes), and the floor (the map's MapDef.floor)
    last?: {
        arrive: { x: number; y: number };
        at: { x: number; y: number };
        floor: { x0: number; y0: number; x1: number; y1: number };
    };
};

// The Wardens' first phase (content/tombs.ts's WARDENS; Sim.stepWardens). The obelisk is what's
// fought. It sends an energy orb down one of three troughs each side every `every` seconds (a step
// of a tile each stepSeconds, steps of them), each one that gets there charging its Warden; one a
// player walks into on the way is soaked (orbs.soak), and charges nothing. A Warden
// charges perSecond and perOrb more (Ancient Haste: haste), and full, discharges (its seq and seal),
// paused for pause seconds, its attacks taking turns: pyramids, then a shot.
export type WardensDef = {
    obeliskId: string;
    wardens: Record<
        WardenSide,
        {
            enemyId: string;
            // Its pyramids' loc as they glow, the seal it discharges each attack with, its shot
            // (a spot animation homing on each player over the shot's flight) and the share of a
            // player's hitpoints it takes
            pyramid: number;
            pyramidsSpotAnim: number;
            shotSpotAnim: number;
            shotSeal: number;
            shotShare: number;
            name: string;
        }
    >;
    orbs: {
        lookId: string;
        every: number;
        stepSeconds: number;
        steps: number;
        // Walked into anywhere along its trough (within reach of it), an orb's soaked: its Warden
        // gets nothing from it, and whoever soaked it carries its energy, each worth bonus more
        // against the obelisk, one fading every fade seconds, up to max; soaking one more while
        // full overcharges them for overShare of their hitpoints. On its spawn tile it can't be.
        soak: { reach: number; max: number; bonus: number; fade: number; overShare: number };
    };
    charge: {
        // Each side's charge as the fight opens
        start: Record<"elidinis" | "tumeken", number>;
        full: number;
        perSecond: number;
        perOrb: number;
        haste: { perSecond: number; perOrb: number };
        // The charging platform under each Warden, empty to full (45606 to 45626)
        platforms: number[];
    };
    discharge: { seq: number; pause: number };
    // Pyramids: 3 by 3 cells over the floor, cols by rows from the floor's corner offset by
    // `from`, each Warden's every other cell (Elidinis' those whose column and row add up odd),
    // none on the obelisk. Up `appear` seconds after the discharge, hurting whoever's in one every
    // `every` seconds from firstHit to lastHit, gone at `leave`.
    pyramids: {
        cell: number;
        cols: number;
        rows: number;
        from: { x: number; y: number };
        appear: number;
        firstHit: number;
        lastHit: number;
        every: number;
        leave: number;
        damage: number;
        // A glow on each cell from when it's up till its first hit: what's about to hit, readable
        // on the tomb's floor. Only drawn.
        light?: LightLook;
    };
    shot: { flight: number; impactSpotAnim: number };
    // As a Warden discharges, the obelisk flickers: open (damage times what it's hit for) for
    // seconds, haste's with Ancient Haste, gold while it is (light)
    flicker?: { seconds: number; haste: number; damage: number; light: LightLook };
    // Seconds before the first orbs, once the party's in
    holdShare: number;
    startDelay: number;
    message: string;
    endMessage: string;
    two: WardensPhaseTwoDef;
    three: WardensPhaseThreeDef;
};

// The Wardens' second phase (Sim.stepWardens): the Warden with the more charge wakes after wake
// seconds, its forms (each hurt by one style alone, the next flipping it) as bosses. hp is its
// hitpoints before the room's scaling. Hits of the open style fill its shield (shield, a share of
// its hitpoints); full, it kneels (its exposed form) and throws its core out `distance` tiles,
// which takes coreMultiplier times what it's hit for off the Warden, for seconds[i] while the
// Warden's above below[i] of its hitpoints (the last otherwise). Meanwhile the obelisk opens
// firstOpen seconds after it's up, and `every` seconds after each special ends, warning for warn
// seconds (its ring round it, the special's colour), taking its specials in turn.
export type WardensPhaseTwoDef = {
    wake: number;
    wakeSeq: number;
    hp: number;
    forms: Record<
        WardenSide,
        {
            // The open style first, then the other; the exposed (kneeling) form; the core
            styles: ["magic" | "ranged", "magic" | "ranged"];
            forms: [string, string];
            exposed: string;
            core: string;
            // The other Warden's wreck
            wreck: string;
        }
    >;
    obeliskId: string;
    shield: number;
    coreMultiplier: number;
    distance: number;
    seconds: number[];
    below: number[];
    kneelSeq: number;
    standSeq: number;
    // Seconds from the kneel to the core's out, and from its going back to the Warden's up
    kneel: number;
    stand: number;
    deathSeq: number;
    // Seconds from its last hitpoint to the last phase
    toLast: number;
    obelisk: {
        firstOpen: number;
        every: number;
        warn: number;
        openSeq: number;
        closeSeq: number;
        // Each strike, of a player's hitpoints, armour or not
        damage: number;
    };
    // Two pairs of closing walls: rings out from the middles of two opposite edges, a tile a
    // `step`, `rings` of them, at most `wide` tiles either side of the line; north and south,
    // and pause seconds after they start, east and west
    beam: {
        warnSpotAnim: number;
        spotAnim: number;
        step: number;
        rings: number;
        wide: number;
        pause: number;
        // Each tile glows, harmless, this many seconds before it's struck (glowSpotAnim): the
        // ring round the obelisk alone left the strikes unseen until they hurt
        glowAhead: number;
        glowSpotAnim: number;
    };
    // Four arms that turn: a glow on one of five patterns, struck `strikeAfter` seconds later,
    // a pattern every `every` seconds, rounds of them (WARDENS_WINDMILL, below the def)
    windmill: {
        warnSpotAnim: number;
        glowSpotAnim: number;
        spotAnim: number;
        every: number;
        strikeAfter: number;
        rounds: number;
    };
    // Skulls thrown at random tiles every `every` seconds, flying for flight, then lightning over
    // the 7 by 7 round each (all but the cross through it) strikeAfter seconds after they land
    skulls: {
        warnSpotAnim: number;
        projectile: number;
        shadowSpotAnim: number;
        spotAnim: number;
        count: number;
        every: number;
        flight: number;
        strikeAfter: number;
        half: number;
    };
    message: string;
    kneelMessage: string;
    standMessage: string;
    endMessage: string;
};

// The Wardens' last phase: the other Warden back (its form, and its charging form for the
// siphons), on the map's floor (MapDef.floor), slamming a half of it every `every` seconds (below
// half its hitpoints, `quicker`; Overclocked, Overclocked 2 and Insanity quicker still), east, west
// then both. At each of `at`, it charges: siphons (count[i]) land over the floor, each stopped by
// a player stepping on it within window seconds (Insanity: insanityWindow); all stopped, it
// staggers for a share of its hitpoints; any left, the floor erupts. The second and third bring
// a path boss's phantom each (east, then west, phantomOffset tiles off it at the floor's edges).
// At enrage, it heals heal of its hitpoints, its slams stop, lightning strikes the floor instead,
// and a row of it tears away from the back every rowEvery seconds, till the row in front of it.
export type WardensPhaseThreeDef = {
    hp: number;
    forms: Record<WardenSide, { form: string; charging: string; phantoms: [string, string] }>;
    // Amascut's phantom, watching from offset tiles behind it, and as she is once it's enraged
    amascut: { enemyId: string; enragedId: string; offset: number };
    every: number;
    quicker: number;
    invoked: { overclocked: number; overclocked2: number; insanity: number };
    rowSeconds: number;
    slamSeqs: { east: number; west: number; both: number };
    at: number[];
    count: number[];
    // Where they land: shapes, each a set of lines of [x, y] points in tiles from the middle of
    // the row in front of the Warden (y north), the siphons spread evenly along them
    formations: [number, number][][][];
    window: number;
    insanityWindow: number;
    siphon: {
        enemyId: string;
        reversed: string;
        reach: number;
        beamSpotAnim: number;
        skull: number;
    };
    chargeSeq: number;
    staggerSeq: number;
    releaseSeq: number;
    stagger: number;
    restart: number;
    phantomSpotAnim: number;
    phantomOffset: number;
    enrage: {
        at: number;
        heal: number;
        seq: number;
        rowEvery: number;
        firstRow: number;
        // Lightning in the slams' place: a walk of count bolts every every seconds, each bolt's
        // shadow warn seconds before it strikes, for damage of a player's hitpoints
        lightning: {
            first: number;
            every: number;
            warn: number;
            count: number;
            shadowSpotAnim: number;
            spotAnim: number;
            damage: number;
            // A glow under each bolt's shadow till it strikes. Only drawn.
            light?: LightLook;
        };
        message: string;
    };
    message: string;
    siphonMessage: string;
    staggerMessage: string;
    releaseMessage: string;
    phantomMessage: string;
};

// A path out of the Nexus: its door, in world tiles (its middle), which a player walks up to, and
// its room once it's built: where the party's brought in
export type TombsPathDef = {
    id: string;
    name: string;
    door: { x: number; y: number };
    room?: {
        arrive: { x: number; y: number };
        // What it's played as (content/tombs.ts), and the spots its issues come at (Apmeken's
        // pillars and vents: their middles in world tiles, and how close counts as at one)
        puzzle?: "apmeken" | "het" | "scabaras" | "crondis";
        spots?: TombsSpotDef[];
        // The Het room's puzzle, in world tiles: where the Caster statue's beam starts (heading
        // south), the Shielded statue it has to reach (a rect), Het's Seal's middle, and the floor
        // the mirrors and Orbs of Darkness keep to
        het?: {
            beam: { x: number; y: number };
            target: { x0: number; y0: number; x1: number; y1: number };
            seal: { x: number; y: number };
            floor: { x0: number; y0: number; x1: number; y1: number };
        };
        // The Crondis room, in world tiles: the palm's middle; each waterfall, where you stand to
        // fill up (fill) and where it's drawn (at, the loc's middle, and its rotation); and each
        // corridor: its floor's tiles (x0 to x1, y0 to y1), its spear statues' columns either
        // side (low, high), its waterfall, and whether that's at its y0 end (clouds come from it)
        crondis?: {
            palm: { x: number; y: number };
            falls: {
                fill: { x: number; y: number };
                at: { x: number; y: number };
                rotation: number;
            }[];
            lanes: {
                x0: number;
                x1: number;
                y0: number;
                y1: number;
                low: number;
                high: number;
                fall: number;
                fromLow: boolean;
            }[];
        };
        // The Scabaras room's boards, each plate's middle in world tiles: Sequence's, Lights out's
        // ring (in order round it), Addition's, and Matching's two boards (SCABARAS in tombs.ts)
        scabaras?: {
            sequence: { x: number; y: number }[];
            lights: { x: number; y: number }[];
            addition: { x: number; y: number }[];
            matching: { north: { x: number; y: number }[]; south: { x: number; y: number }[] };
            // The slates by the way in that say what Addition's symbols are worth, Addition's
            // Ancient tablet with its number, and Sequence's Ancient button
            slates: { x: number; y: number }[];
            tablet: { x: number; y: number };
            button: { x: number; y: number };
        };
        // The barrier between the safe corridor and the room: the party comes in behind it, and
        // the room starts once someone walks through. It's the sim's: a line at world x (the
        // corridor east of it) or world y (the corridor south of it, the room walked north), held
        // while the room's on, and the loc drawn on its tiles while it's shut.
        gate?: TombsGateDef;
        // Where its enemies come in, in world tiles: the Apmeken room's holes in the walls
        entrances?: { x: number; y: number }[];
        // The path's boss, after its room: the party's brought to arrive, and it rises at `at`
        // once someone's walked north past world y `line.y` (out of the safe area at its arena's
        // south end), as the room waits for the barrier; up, that line holds
        boss?: {
            enemyId: string;
            arrive: { x: number; y: number };
            at: { x: number; y: number };
            line: { y: number };
            // Her rolling stones (BossDef.rollingStones): she goes up to her altar and the party's
            // put at the arena's foot, and they're over once someone gets back up to her. With Mind
            // the Gap, the arena's middle (pit, world tiles) is a drop that kills, meanwhile.
            boulders?: {
                altar: { x: number; y: number };
                start: { x: number; y: number };
                pit: { x0: number; x1: number; y0: number; y1: number };
                // The arena's sarcophagi along its sides, and their locs' rotation as they stand
                sarcophagi?: { x: number; y: number; rotation: number }[];
            };
            // Akkha's four quadrants (BossDef.akkha): the floor's middle and half its width, in
            // world tiles. Quadrant 0 is the north-west and they go round clockwise.
            quadrants?: { middle: { x: number; y: number }; half: number };
            // Kephri's swarms' way in, round the arena's edge clockwise (BossDef.kephri)
            swarms?: { x: number; y: number }[];
            // Zebak's island (where his acid, jugs, boulders and waves go) and the tops of its
            // Rock steps up from the water (where his blood clouds come in) (BossDef.zebak)
            island?: { x0: number; y0: number; x1: number; y1: number };
            steps?: { x: number; y: number }[];
        };
    };
};

// A Tombs room's barrier (TombsPathDef room gate): a line at world x or world y, never both
export type TombsGateDef = { locId: number; tiles: { x: number; y: number }[] } & (
    | { x: number; y?: undefined }
    | { y: number; x?: undefined }
);

export type TombsSpotDef = { kind: "pillar" | "vent"; x: number; y: number; reach: number };
// An NPC posed on a map as scenery (MapDef.props): npcId playing seq over and over, its middle at
// x, y (world tiles), turned yaw (2048 a turn, 0 facing south) and drawn scale times its size.
// Give it a loc that blocks where it stands, as it blocks nothing itself.
export type MapPropDef = {
    npcId: number;
    seq: number;
    x: number;
    y: number;
    yaw?: number;
    scale?: number;
    // A prop that acts (Ocellus's Archive Guardian): its name (Sim.setPropPose), and its poses by
    // name, each an animation played from when it's set, then on into then (looped when unset);
    // seq is its pose till one's set. Drawn only while the fight's in place (ArenaFeatures.places)
    id?: string;
    poses?: Record<string, { seq: number; then?: string }>;
    place?: string;
    // Not drawn till the sim poses it (Ocellus's Guardian and Blade falling into the Vault,
    // BossArrivalDef), nor once it's hidden it (Sim.hideProp)
    unseen?: boolean;
    // A lair's boss, asleep (MapDef.lairs, by LairDef.id): from its fight's start drawn as awake
    // instead (his throne, empty), or not at all without it, as it's up and fighting; and so once
    // it's beaten.
    lair?: string;
    awake?: { npcId: number; seq: number };
};

// A boss asleep in its lair on a map to walk round (the Battle for Varrock's Yama on his throne,
// and his generals). Its fight starts when a player steps into where it's fought: the map's floor
// (MapDef.floor), or an area of its own. The boss's intro plays (BossIntroDef, rising at at with
// the players brought distance south of it), and every way out is sealed with fire until it's
// dead. On a map to walk round with nothing coming (isPeaceful), hits land only while it's on.
// Beaten, the seal lifts and the map's free to walk round again. A death there ends the run, as
// any does: Retry starts the run at start if it's the map's only lair (getRetryLair), or the map
// over otherwise, without its opening cinematic either way.
export type LairDef = {
    // Its name among the map's lairs (requires, empowered, MapPropDef.lair)
    id: string;
    enemyId: string;
    hp: number;
    // Where it rises (its middle), and where a retry starts the player, in world tiles: start is
    // inside, so the fight's on again at once
    at: { x: number; y: number };
    start: { x: number; y: number };
    // Where it's fought, if not on the map's floor: world tiles x0 to x1 by y0 to y1, and with rows
    // ("#" inside, the north row first, as FloorDef's ascii) only those tiles of the box
    area?: { x0: number; y0: number; x1: number; y1: number; rows?: string[] };
    // What seals each way out: a loc playing its own animation (fire), on every tile it seals,
    // drawn this much bigger; sound as it's sealed and lifted. spacing: drawn on tiles at least
    // this far apart instead, every tile still sealed, for a long seal on a phone (bigger, so
    // they meet: the Grand Exchange's pad is ringed by a hundred tiles of it). smoke: a spot
    // animation played on each flame as it goes out.
    seal: { locId: number; scale: number; sound?: number; spacing?: number; smoke?: number };
    // On screen as it's sealed, and once the boss is beaten; and what it says as it falls
    message: string;
    victory: string;
    shout?: string;
    // As it's beaten, each hero still up gets this share of their hitpoints back, with spotAnim
    // on them (a general's: the hordes are still to come)
    heals?: { share: number; spotAnim?: number };
    // Played as it wakes (LairOpeningDef), but not on a retry, which starts on its floor
    opening?: LairOpeningDef;
    // Sealed from the run's start until these of the map's lairs are beaten (by id), with message on
    // screen as it opens (Yama's palace, until his generals are dead), and a cinematic of its
    // seal lifting first (LairUnsealingDef)
    requires?: { lairs: string[]; message: string; unsealing?: LairUnsealingDef };
    // Fought after any of these lairs is beaten (by id), its boss is empowered: hp and damage times
    // its own, tempo times its time between attacks, and its attacks marked empowered too
    // (BossAttackDef.empowered). message: on screen as the other's beaten.
    empowered?: { by: string[]; hp: number; damage: number; tempo: number; message: string };
    // Its boss's death wins the run, as a final boss's does (Yama)
    final?: boolean;
    // Pillars standing in it from the run's start, solid and hiding what's behind them from its
    // boss's cover attacks (BossAttackDef.cover), drawn as locId size tiles across from their
    // south-west tiles. Sparing someone from one that crumbles them (BossAttackDef.crumbles) brings
    // that one down, with impact, and they all come down once the boss is down to crumbleAt of its
    // hitpoints.
    pillars?: {
        locId: number;
        scale?: number;
        size: number;
        at: { x: number; y: number }[];
        impact?: ImpactDef;
        crumbleAt?: number;
    };
};

// A line of what the map wants of the players (MapDef.objectives), done once these of its lairs are
// beaten (LairDef.id). The HUD shows the first that isn't, with how many of its lairs are, where a
// boss's bar goes while none is out.
export type MapObjectiveDef = { text: string; lairs: string[] };

// A lair's cinematic as its boss wakes (Yama on his throne, before he rises). It's on the sim's
// clock, from the tick a player steps onto the floor: the party's held where they stand, turned to
// where it'll rise, until introAt seconds in, when the floor's sealed and the boss's intro begins
// (BossIntroDef). So every player sees it at once, and nobody's hit while watching. Its last shot,
// the run's camera, comes during the intro. Skipped, the camera's the player's own again, and a
// solo run goes straight on to the intro.
export type LairOpeningDef = {
    cinematic: CinematicDef;
    introAt: number;
};

// A locked lair's cinematic as what it requires is beaten (LairDef.requires): the camera to its
// seal, which dies down liftAt seconds in, flame by flame out from from (world tiles; its boss's
// spot, LairDef.at, unless set), slowly enough to be watched. It's on the sim's
// clock as a lair's opening is, from the tick it's unlocked: the party's held and unhurt, and what's
// about is sent off, nothing more coming until it's over (and its message on screen then). Skipped
// in a solo run, the seal's lifted at once.
export type LairUnsealingDef = {
    cinematic: CinematicDef;
    liftAt: number;
    from?: { x: number; y: number };
};

// A map's opening cinematic (MapDef.cinematic), played as a run starts on the map (not on a
// retry): the camera follows its shots, its cast act out its cues, and then the camera is the
// run's own, behind the player. Each player's game plays it on its own clock and draws it alone
// (client/Cinematic.ts, client/CinematicView.ts): nothing of it is in the sim or its hashes, so
// co-op can't fall out of step over it. The player's input is held until it's over, and any key,
// click, tap or controller button skips it. A solo run doesn't step until the camera's on its way
// back to the player (the last shot's start); a co-op run goes on, with the player standing still.
export type CinematicDef = {
    // How long it lasts, in seconds: the last shot's (the run's camera) at
    seconds: number;
    // Who's in it (CinematicActorDef), and what they do (CinematicCueDef, in any order)
    cast: CinematicActorDef[];
    cues: CinematicCueDef[];
    // Where the camera is (CinematicShotDef), in order of at, the first at 0 and the last the
    // run's camera
    shots: CinematicShotDef[];
};

// An NPC in a cinematic, drawn only while it plays: npcId playing seq over and over (until a cue
// says otherwise), its middle at x, y (world tiles), turned yaw (2048 a turn, 0 facing south) and
// drawn scale times its size. prop: it stands in for the map's prop at that index (MapDef.props)
// while the cinematic plays, so the scenery itself can act (Yama off his throne's idle). head:
// tiles above the ground their overhead chat sits at, when it isn't the top of their model (Yama's
// is his throne's back, well over his head). light: a light on them while they're drawn, on a map
// with lighting (a tomb's boss, seen in the dark).
export type CinematicActorDef = {
    id: string;
    npcId: number;
    seq: number;
    x: number;
    y: number;
    yaw?: number;
    scale?: number;
    prop?: number;
    head?: number;
    light?: LightLook;
};

// Something that happens at seconds into a cinematic, to actor (its id): any of
// - seq: they play it from then, once and held on its last frame, or over and over with loop;
// - say: said over their head in the game's overhead chat, for sayFor seconds (3 when unset);
// - spotAnim: a spot animation played out on them, once, lifted lift tiles off the ground and
//   scale times its size;
// - sound: a sound effect (the cache's id) played;
// - gone: they're no longer drawn.
export type CinematicCueDef = {
    at: number;
    actor: string;
    seq?: number;
    loop?: boolean;
    say?: string;
    sayFor?: number;
    spotAnim?: number;
    lift?: number;
    scale?: number;
    sound?: number;
    gone?: boolean;
};

// Where a cinematic's camera is at seconds in: looking at x, y (world tiles), lift tiles above the
// ground there, from distance tiles away, at pitch and yaw (RS angle units, as CameraRig's: pitch
// -512 straight down and 0 level, yaw 0 facing north). Between shots it moves smoothly through
// them (a monotone curve, so it never overshoots one); hold eases it to a stop on that shot. It
// turns the short way round from one shot's yaw to the next, so a turn of half a circle or more
// needs a shot on the way.
// player: the run's own camera, behind the player, as the cinematic ends there.
export type CinematicShotDef =
    | {
          at: number;
          x: number;
          y: number;
          lift: number;
          pitch: number;
          yaw: number;
          distance: number;
          hold?: boolean;
      }
    | { at: number; player: true };

// A floor that rises and falls away, after the Wardens' third phase in the Tombs of Amascut
// (core/ArenaFloor.ts runs it, client/FloorView.ts draws it). It's a rectangle of 1 by 1 tiles,
// each drawn by the game as a slab, so each can shake, rise and fall on its own. Its front is
// north, where a boss would stand: slams travel out from it, and rows fall away from the south,
// the back, towards it. Every hit is warned by the tiles themselves shaking.
//
// Everything past rect, slam, drop and script has a default, so a floor of the Wardens' slabs is
// those and nothing else. To make it your own (scaperune/CLAUDE.md, "Floors that fight back"):
// shape or ascii for which tiles there are, skins for what they look like, tiles for which skin,
// type and slab size goes where.
// The void laid over something (BossAttackDef.voids, FloorDef.voids): a loc every tiles apart,
// fitted so its model reaches fit tiles from its middle (the void pool's black is about half
// that across each way), no more than most of them (the nearest the hero)
export type VoidPoolsDef = { locId: number; every: number; fit: number; most?: number };

// What a floor's carve keeps (FloorDef.carve): its tiles (world), each's skin and tag (a number
// of the fight's: the Rift's ways), and points the fight reads (the Rift's perches, world)
export type FloorCarving = {
    tiles: { x: number; y: number; skin?: number; tag?: number; junction?: boolean }[];
    points: { x: number; y: number }[];
};
export type FloorCarveDef = { group: string; lay: (random: () => number) => FloorCarving };

export type FloorDef = {
    // World tiles, both ends in: the box the floor's in. Its tiles are counted from its south-west
    // corner (floor tiles) by everything below.
    rect: { x0: number; y0: number; x1: number; y1: number };
    // Tiles of the rectangle that aren't floor (the Wardens' crater): gone from the start, never
    // drawn, risen or put back. Row spans in world tiles, both ends in.
    holes?: { y: number; x0: number; x1: number }[];
    // Which tiles of the box are floor (FloorShapeDef; all of it when unset). The rest is the
    // pit's dark from the start: blocked, and never there.
    shape?: FloorShapeDef;
    // A hand-drawn floor, a row a string, the north row first, from the box's south-west corner:
    // "." and " " are no floor, any other character is, and tiles rules can pick tiles out by
    // their character (FloorWhereDef "chars"). With shape too, the floor's where both say.
    ascii?: string[];
    // Laid a whisker over the map's own ground, not over a pit (the Battle for Varrock's
    // palace): nothing under it can show, so no light's drawn under its tiles and no cut edge
    // beside what isn't floor, and a tile's its top alone (its sides are a whisker) but while
    // it's coming up. Nothing on it should fall.
    onGround?: boolean;
    // What its tiles look like (FloorSkinDef); tiles rules pick them by index. When unset, one:
    // the slam's own slab, rising with its animation.
    skins?: FloorSkinDef[];
    // Which skin, type, turn and slab size each tile has: every rule that covers a tile is
    // applied, in order, a later one over an earlier. Every tile starts as skin 0, "normal", unturned,
    // and a tile on its own.
    tiles?: FloorTileRuleDef[];
    // For the tiles rules' shares and weights: the same seed lays the floor out the same way
    seed?: number;
    slam: {
        // Seconds a tile shakes before it rises
        warn: number;
        // Seconds after it starts rising that it hits whoever's on it: while it's up
        hurt: [from: number, to: number];
        // Of the player's hitpoints
        damage: number;
        // Seconds after a hit from the floor before it can hit them again
        grace: number;
        // The slab coming up: a 1 by 1 tile, its top flush with the ground at rest
        spotAnim: number;
        // As tiles come up (one a tick at most, where they are), and as one hits the player
        sound: number;
    };
    drop: {
        // Seconds a tile shakes and sags before it falls
        warn: number;
        // Of the player's hitpoints, for being on a tile as it goes; they're pushed to the
        // nearest tile that isn't going, over shove seconds
        damage: number;
        shove: number;
        // The slab tumbling, and how long it's drawn falling into the dark
        spotAnim: number;
        fall: number;
        // Rows a script's dropRows never takes: the last in front of the boss (a fight's own
        // dropRows can say otherwise, with keep)
        keepRows: number;
        // As tiles fall, and as the player's hurt by one; heard at most once every soundGap
        // seconds (H8: the Rift's wave, a few tiles every tick, played it all the time)
        sound: number;
        soundGap?: number;
        // A fragile tile's warning is this much of warn (default 0.5), and it falls by itself
        // after it's risen this many times (default 2)
        fragile?: { warn?: number; hits?: number };
        // Holes, falling rows and fragile tiles never cut the floor in two (so nobody's left on
        // an island) unless this is set
        islands?: boolean;
    };
    // What it throws up, all spot animations (client/FloorView.ts): dust as a slab comes up and
    // as a tile goes, and a chip of rock (crumbling off a tile about to go, and falling with it)
    effects?: { dust: number; fallDust: number; rock: number };
    // What's under the floor, seen through its holes (locs, drawn by client/FloorView.ts on a
    // regular grid): pillars holding it up, beams between them, and the arena's wall going down
    // round its edge, over a glow far below
    under?: { pillar: number; beam: number; wall: number };
    // What's far down under a floor, seen through its holes (client/FloorView.ts): one of locs in
    // each every-by-every cell of the floor, picked and placed in it by the floor's seed, depth
    // tiles down (between the two), turned any way, tinted (Ocellus's lower Archive: its roots
    // and fallen shelves). Only near a hole, as under is.
    // round: drawn too in the void within this many tiles of the floor's edge, whole or not, so
    // what's far below shows past the floor from the start
    below?: {
        locs: number[];
        every: number;
        depth: [number, number];
        tint: number;
        round?: number;
    };
    // What floats in the void round the floor (client/FloorView.ts), drawn all the time: one of
    // locs in each every-by-every cell of the box that's void within reach tiles of the floor,
    // depth tiles down, scaled, turned and bobbing slowly, all by the floor's seed (the Archive's
    // rubble)
    drift?: {
        locs: number[];
        every: number;
        reach: number;
        depth: [number, number];
        scale: [number, number];
        tint?: number;
    };
    // Each tile's height and ramp drawn by hand, as ascii is (a row a string, the north row first):
    // a character a tile in ascii, its height in tiles in heights; in ramps, "^", ">", "v" and
    // "<" are ramps up north, east, south and west. Laid before the tiles rules, which can say
    // otherwise. A ramp's height is its middle's: ramps one after another the same way make one
    // long slope (FloorTileRuleDef.ramp).
    levels?: { ascii: string[]; heights: Record<string, number>; ramps?: string[] };
    // Heights closer than this many tiles are a step anyone walks up, not a ledge (where ramps
    // that don't line up meet)
    step?: number;
    // Its pillars stop a boss's bullets too (BulletPatternDef: a rift's bolts), as they stop
    // everyone's shots
    pillarsStopBullets?: boolean;
    // How it breaks up as it falls, the Fractured Archive's way (FloorCollapseDef,
    // client/FloorView.ts): drawn only, the floor's rules are the same without it
    collapse?: FloorCollapseDef;
    // Big pieces of scenery that are the floor's look over some of its groups (FloorPieceDef,
    // client/FloorView.ts): the real Archive's slices and straights. Drawn only: the tiles they
    // cover aren't drawn, and the floor's rules are the same without them
    pieces?: FloorPieceDef[];
    // The pieces' faces wholly more than this many tiles under the floor left out (the slices'
    // rock hangs 12 tiles down), for a phone
    piecesCut?: number;
    // How many slabs deep a hole's edge is drawn (FloorView's EDGE_TINTS, all four when unset)
    edgeLayers?: number;
    // Seconds a piece is still drawn falling after its last tile's gone (the Archive's fall on
    // down 12 tiles, out of sight, several thousand triangles each), and as long before it's
    // together again as it comes back; all of its animation without
    piecesFall?: number;
    // Groups that go as one (FloorUnitDef): the Archive's slices and straights, which can't be
    // seen to break in pieces of their own
    units?: FloorUnitDef[];
    // Scenery that stands on the floor and goes with it (FloorRiderDef, client/FloorView.ts): the
    // Archive's and the Rift's braziers. Drawn only
    riders?: FloorRiderDef[];
    // What's left of something blown apart, lying on it (FloorRubbleDef: the Guardian's wreckage
    // in Ocellus's Vault): nothing till it's thrown (BossArrivalDef explode.rubble), then each
    // piece blocks exactly the footprint it's drawn over while every tile under it stands
    rubble?: FloorRubbleDef;
    // The void coming up through its tiles as they're warned to go, in these groups (a place's):
    // a loc on every so many tiles of what's warned, the nearest few (BossFightView, Ocellus's
    // Vault and Rift)
    voids?: VoidPoolsDef & { groups: string[] };
    // A group of its tiles laid afresh for each run (Ocellus's Rift): what lay keeps of it, from
    // the run's own random numbers (the same seed, the same tiles); the rest are taken out as the
    // run begins, never floor (ArenaFloor.carve)
    carve?: FloorCarveDef;
    // The light under the floor, in its cracks as tiles tremble and far below (0xRRGGBB)
    glow?: number;
    // How a pattern shows every tile it'll hit from the moment it starts, unless it says
    // otherwise (FloorCue; subtle when unset)
    cue?: FloorCue;
    // A slab coming up this near a player shakes the camera this much, and a tile going from under
    // or beside them this much (ImpactDef.shake; Settings can turn it off)
    shake?: { slam: number; drop: number };
    // What the floor does, at seconds into the loop, and then the loop again from the top
    script: FloorBeatDef[];
    loopSeconds: number;
    // How much the tiles' effects do (FloorTileRuleDef.effect), over their defaults
    tileEffects?: FloorTileEffectsDef;
    // Fallen tiles rise back by themselves (FloorRebuildDef); a tiles rule can say otherwise
    rebuild?: FloorRebuildDef;
    // Patterns by name, for triggers, phases and bosses to start (FloorActionDef "pattern")
    patterns?: Record<string, FloorPatternDef>;
    // What stepping on a tile with a trigger does (FloorTileRuleDef.trigger: its name here)
    triggers?: Record<string, FloorTriggerDef>;
    // The floor's phases by name (FloorActionDef "phase"): another script, and skins swapped
    phases?: Record<string, FloorPhaseDef>;
};

// Rubble thrown out over a floor (FloorDef.rubble), from a point (world tiles, height tiles up) on
// an arc peak tiles high, each piece over flight seconds after its own delay, to lie where it
// lands. A piece is a loc's model fitted to its footprint (world tiles, x0 to x1 and y0 to y1: the
// model's own extent, unturned, in model tiles from its origin, stretched to it), and blocks
// exactly that box (Sim.rubbleBoxes) while it lies there: its tiles drawn scorched dark (scorch, a
// tint), so its edge reads. It goes as the first tile under it goes, falling with it, and is back
// once they all are (the floor's riders', client/FloorView.ts). Bolts and spells pass over it.
export type FloorRubbleDef = {
    from: { x: number; y: number; height: number };
    peak: number;
    flight: number;
    scorch: number;
    // Its models drawn this many times taller than they are (their footprint's still exact)
    tall?: number;
    pieces: FloorRubblePieceDef[];
};
export type FloorRubblePieceDef = {
    loc: number;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    extent: { x0: number; z0: number; x1: number; z1: number };
    turn?: number;
    delay?: number;
};

// A loc standing on a floor (FloorDef.riders), drawn by client/FloorView.ts rather than laid with
// the map, so it goes with the floor: it rattles as the tile it's on is warned, falls with it,
// turning over and fading, and comes back with it. Its middle in world tiles (x, y), turned
// (0 to 3, as a loc's rotation), playing its own animation if animated (a brazier's flame). on:
// the world tile it stands on, when that isn't the one under it (a brazier over the void beside
// an island, which falls with the island's tile). Its light, if it has one (LightingDef lights,
// rides), goes out as it falls.
export type FloorRiderDef = {
    locs: { loc: number; animated?: boolean }[];
    x: number;
    y: number;
    turn?: number;
    on?: { x: number; y: number };
};

// A floor that breaks up in blocks as it falls (FloorDef.collapse), as the Fractured Archive's
// does, drawn by client/FloorView.ts from the floor's own falls (the sim never reads it). Blocks
// are size by size tiles, laid from origin (world tiles, a block's south-west corner) both ways.
// At least least of a block's tiles going together (in the same half second) go as a block:
// - through their warning, a crack (one of cracks, locs) opens across the block's middle;
// - one of bursts (spot animations, played once) grows over it, timed to be full as the tiles go
//   (bigBursts instead when big or more tiles go in that tick, far and wide);
// - as they go, rubble (a spot animation) kicks up at its middle and debris falls with it.
// Scaled to what's going (a full block at 1). Only the most blocks nearest the player are
// drawn so, each within near tiles; the rest fall tile by tile, as any floor's do.
export type FloorCollapseDef = {
    size: number;
    origin: { x: number; y: number };
    least: number;
    cracks?: number[];
    bursts: number[];
    bigBursts?: number[];
    big?: number;
    rubble?: number;
    debris?: number[];
    near: number;
    most: number;
};

// A piece of the floor that's one big model over a group of its tiles (FloorDef.pieces), as the
// Fractured Archive's floor is its slices and straights, drawn by client/FloorView.ts from the
// floor's own falls (the sim never reads it). Its tiles (group) aren't drawn as tiles: whole is
// drawn while none of them is going. Once one is, parts are drawn instead, each over its own
// tiles (its group): while they're warned, its warning loc on its seq (held at its last frame),
// starting so it ends as its fall loc starts; then its fall loc on its seq once, starting at
// seconds before its tiles go, so they go as it's seen to break away; gone once that's played.
// A part whose tiles aren't going yet is its fall loc at its first frame, whole.
// Locs are at world tiles, their footprint's south-west corner as the map places one, turned
// quarter turns (as a map's loc: its size, unturned, swapped on odd turns), at the group's height.
export type FloorPieceDef = {
    group: string;
    // Tiles up (or down) it's drawn, over the floor's base: its tiles' height
    height?: number;
    whole: FloorPieceLocDef[];
    parts: FloorPiecePartDef[];
    // What a dev button does to make it fall (?devtools), and its name there
    fall?: FloorActionDef[];
    name?: string;
};
export type FloorPieceLocDef = {
    loc: number;
    size: [x: number, y: number];
    x: number;
    y: number;
    turn?: number;
    seq?: number;
};
// A group of the floor that goes as one (FloorDef.units): what takes some of its tiles for good
// in pieces (a phase's rings as they obliterate the floor from the edge in) takes it all, none
// sooner than it would have, each stage after seconds after the first (its pieces' fall, staged)
export type FloorUnitDef = {
    group: string;
    stages: { group: string; after: number }[];
};
export type FloorPiecePartDef = {
    group: string;
    warn?: FloorPieceLocDef;
    fall: FloorPieceLocDef & { seq: number; at: number };
};

export type FloorBeatDef = {
    at: number;
    // A pattern to start, or something else to do (FloorActionDef); one of them
    pattern?: FloorPatternDef;
    action?: FloorActionDef;
    // On-screen notice as it starts
    message?: string;
};

// What standing on a tile does to whoever's on it (FloorTileRuleDef.effect, or its skin's).
// burn: hurts, a share of their hitpoints every so often (lava); enemies too. heal: heals the
// player, a share of their hitpoints every so often (a glyph). haste and slow: faster or slower,
// enemies too (a speed plate, mud or sand). ice: they keep their momentum and steer only a little
// each tick, so they slide (enemies aren't moved by it).
export type FloorEffect = "burn" | "heal" | "haste" | "slow" | "ice";

// How much: burn's and heal's share of the player's hitpoints, every so often (seconds), and
// burn's hit on an enemy; haste's and slow's change to speed (0.4 is 40% faster or slower); ice's
// grip, how much of the way to where they're steering they get each tick (0 to 1)
export type FloorTileEffectsDef = {
    burn?: { damage?: number; every?: number; enemyDamage?: number };
    heal?: { amount?: number; every?: number };
    haste?: number;
    slow?: number;
    ice?: { grip?: number };
};

// Fallen tiles coming back: after seconds, warned for warn seconds (a light far down the hole and
// the tile rising into view), taking rise seconds to come up. A rule's rebuild (seconds, or 0 for
// never) is over this, for its tiles.
export type FloorRebuildDef = { after: number; warn?: number; rise?: number };

// A tile that does something when it's stepped on (a pressure plate): what, and then not again for
// cooldown seconds (5 when unset); once, never again. A trigger that starts disarmed does nothing
// until something arms it (FloorActionDef "arm"). Only players set them off.
export type FloorTriggerDef = {
    actions: FloorActionDef[];
    cooldown?: number;
    once?: boolean;
    armed?: boolean;
    message?: string;
};

// Something done to the floor, by a trigger, a beat, a phase or a boss's attack (Sim.floorAct),
// after delay seconds if it has one. pattern: start one (or one of FloorDef.patterns by name).
// drop: a group's tiles fall (warned as a fall is); raise: a group's fallen tiles come back;
// slam: a group's tiles rise, a warning from now (a trap). dropUnder: the tile under whoever it's
// aimed at falls (a boss's). arm: a trigger armed or disarmed. phase: one of FloorDef.phases.
export type FloorActionDef = (
    | { kind: "pattern"; pattern: FloorPatternDef | string }
    // whole: all of the group at once or none of it, by the never-split rule (an island going)
    // forever: all of it, whatever it splits, never to rebuild by itself
    | { kind: "drop"; group: string; whole?: boolean; forever?: boolean }
    | { kind: "raise"; group: string }
    | { kind: "slam"; group: string }
    | { kind: "dropUnder" }
    | { kind: "arm"; trigger: string; armed?: boolean }
    | { kind: "phase"; phase: string }
) & { delay?: number };

// A phase of the floor (FloorActionDef "phase"): its own script from now (with its own loop), and
// skins swapped on every tile, [from, to] by index, effects going with them (their skins'); and
// what's said as it starts
export type FloorPhaseDef = {
    script?: FloorBeatDef[];
    loopSeconds?: number;
    skins?: [from: number, to: number][];
    message?: string;
};

// What a skin does as it rises, falls, and cracks (a fragile tile's rise that brings it nearer
// giving way), each a spot animation and a sound, either or both (FloorSkinDef.material)
export type FloorMaterialDef = {
    rise?: FloorMaterialFxDef;
    fall?: FloorMaterialFxDef;
    crack?: FloorMaterialFxDef;
};
export type FloorMaterialFxDef = { spotAnim?: number; sound?: number; scale?: number };

// side: one half of the floor rises, row by row away from the front, the middle column with it
// (east or west), or all of it but the middle three columns (both); outward, row by row away from
// the origin's row instead, both ways (a boss standing in the floor's middle). sweep: every row from the
// front, each with a gap of gap tiles that wanders a tile at a time. ripple: square rings out from
// a tile (the player's, or the middle), with spokes along which nothing rises (a cross, or the
// diagonals), the tile itself first. dropRows: rows from the back fall away, one after another
// (never past the floor's keepRows, or the pattern's own keep).
// holes: single tiles fall away at random, never next to another hole or the floor's edge.
// restore: everything that's fallen comes back up, front first. lanes: below.
// How a pattern shows the tiles it'll hit from the moment it starts, so where's safe can be read
// before the wave gets there (client/FloorView.ts). Either way each tile's last second before it
// rises or falls is a strong warning: the tremor and the light through its seams.
// subtle: the floor still reads as stone. Marked tiles are a shade darker, with a thin warm line
// in their seams and the faintest tremor; the safe shape is there if you look for it.
// bold: the pattern's whole shape lit at once. Marked tiles' edges glow gold, bleeding in over
// them and breathing slowly, building to a wide bright glow; for a signature attack whose
// telegraph is the point.
export type FloorCue = "subtle" | "bold";

// Which tiles of a floor's box are floor, in floor tiles from its south-west corner (FloorDef).
// rect: a box, both ends in. ellipse: within rx and ry of a middle (a circle when they're the
// same). ring: between inner and outer of a middle, round (or square, by square). diamond: within
// r of a middle, counting steps. cross: the middle's row and column, width tiles wide. union: in
// any of them. minus: in from, and not in cut. A middle can be in half tiles (11.5 is between
// 11 and 12); it's the box's middle when unset.
export type FloorShapeDef =
    | { kind: "rect"; x0: number; y0: number; x1: number; y1: number }
    | { kind: "ellipse"; rx: number; ry: number; cx?: number; cy?: number }
    | { kind: "ring"; inner: number; outer: number; square?: boolean; cx?: number; cy?: number }
    | { kind: "diamond"; r: number; cx?: number; cy?: number }
    | { kind: "cross"; width: number; cx?: number; cy?: number }
    | { kind: "union"; of: FloorShapeDef[] }
    | { kind: "minus"; from: FloorShapeDef; cut: FloorShapeDef };

// What a floor's tiles look like: a model at a tile's middle, its top at the floor. A spot
// animation's (its model, recoloured as the cache has it, and its animation as its rise), a loc's,
// or a model's own. It should be a tile across (a slab more tiles across is stretched to them).
export type FloorSkinDef = {
    spotAnim?: number;
    loc?: number;
    model?: number;
    // Colours (the cache's HSL) and textures swapped, after the cache's own swaps
    recolor?: [from: number, to: number][];
    retexture?: [from: number, to: number][];
    // Bigger or smaller (1 as it is), and raised (tiles, up), as baked
    scale?: number;
    // Tiles across it's made (1 when unset): a slab of the tiles it's on draws it as it is, and a
    // bigger or smaller one stretches it (a 2 by 2 pillar on a 2 by 2 slab)
    size?: number;
    height?: number;
    // A tint over it (0xRRGGBB)
    tint?: number;
    // How it comes up: its spot animation's own rise ("anim", only a spotAnim skin with one), or
    // lifted, tipped the way the wave goes and settled back in code ("code", the default for
    // everything else)
    rise?: "anim" | "code";
    // How it falls: tumbling away as drop.spotAnim does ("tumble", only for a 1 by 1 tile of the
    // slam's slab), or dropping and turning over in code ("code", the default otherwise)
    fall?: "tumble" | "code";
    // A steady light along its edges while nothing's coming (0xRRGGBB): a glyph's glow
    light?: number;
    // Another skin (its index) drawn under this one, for a model that's only a decal (a rune
    // that lies on a floor), or one that doesn't cover its tiles (a pillar standing on them)
    under?: number;
    // How the cues look on it, for a skin the floor's own light doesn't suit: the light's colour
    // (FloorDef.glow when unset), its strength and width (times as much), and the tremor before
    // a tile's own warning (times as much)
    cue?: { color?: number; strength?: number; width?: number; tremor?: number };
    // A glow all over it, in its tint's colour (0 to 1): lava's; and how much more it glows at the
    // height of a slow pulse, each tile on its own beat
    glow?: number;
    pulse?: number;
    // A spot animation played now and then on a share of its tiles at rest (lava's embers): every
    // so many seconds, on one tile in share (4 when unset)
    idle?: { spotAnim: number; every: number; share?: number; scale?: number };
    // What standing on it does (FloorEffect), unless a tiles rule says otherwise
    effect?: FloorEffect;
    // Its dust, chips and sounds as it rises, falls and cracks (FloorMaterialDef; FLOOR_MATERIALS)
    material?: FloorMaterialDef;
    // Skins (their indices) to draw instead once a fragile tile's risen once, twice and so on, so
    // you can see when it's about to go; without, it darkens and sits askew a little more each time
    stages?: number[];
};

// What a tile does. normal: rises and falls. solid: never rises or falls. reinforced: rises,
// never falls. fragile: falls faster, and falls by itself after rising a few times (drop.fragile).
// safe: never rises or falls, as solid does; for the glyphs a floor promises as safe spots.
// pillar: never rises or falls, and nobody can walk through it (give it a pillar's skin).
export type FloorTileType = "normal" | "solid" | "reinforced" | "fragile" | "safe" | "pillar";

// Where a tiles rule applies (FloorTileRuleDef), in floor tiles. A shape (FloorShapeDef); checker:
// alternate squares of size tiles (1 when unset), odd ones if odd; border: within width tiles
// (1) of the floor's edge, or of no floor; stripes: every every tiles along x or y, width wide
// (1), from offset (0); chars: the ascii map's tiles with any of these characters; all: every
// tile.
export type FloorWhereDef =
    | FloorShapeDef
    | { kind: "all" }
    | { kind: "checker"; size?: number; odd?: boolean }
    | { kind: "border"; width?: number }
    | { kind: "stripes"; axis: "x" | "y"; every: number; width?: number; offset?: number }
    | { kind: "chars"; chars: string };

// A rule laying out a floor's tiles (FloorDef.tiles). Only where it says (everywhere when unset),
// and of those only a share of them (all when unset), picked by the floor's seed.
// skin: which (FloorDef.skins), or one of several by weight; type: what it does; turn: quarter
// turns (0 to 3), or any by chance; slab: tiles that rise and fall as one piece, [x, y] tiles
// across, laid from the south-west wherever the whole of one fits in what the rule covers and
// isn't in a slab already.
// effect: what standing on it does (FloorEffect; "none" for nothing, over its skin's). rebuild:
// seconds after it falls that it comes back, 0 never (FloorDef.rebuild when unset). trigger: the
// name of what stepping on it sets off (FloorDef.triggers). group: a name for its tiles, for
// actions (FloorActionDef). height: tiles up (or down, below 0) it stands, a platform or a sunken
// tile; ramp: a slope up the way it says, from the tile behind it to the one ahead (core/floorLayout.ts).
export type FloorTileRuleDef = {
    where?: FloorWhereDef;
    share?: number;
    skin?: number | { skin: number; weight: number }[];
    type?: FloorTileType;
    turn?: number | "random";
    slab?: [x: number, y: number];
    effect?: FloorEffect | "none";
    rebuild?: number;
    trigger?: string;
    group?: string;
    height?: number;
    ramp?: "north" | "east" | "south" | "west";
};

export type FloorPatternDef = (
    | { kind: "side"; side: "east" | "west" | "both"; rowSeconds: number; outward?: boolean }
    | { kind: "sweep"; rowSeconds: number; gap: number }
    | {
          kind: "ripple";
          at: "player" | "middle";
          ringSeconds: number;
          radius: number;
          spokes: "cross" | "diagonal";
      }
    | { kind: "dropRows"; rows: number; rowSeconds: number; keep?: number }
    | { kind: "holes"; count: number }
    | { kind: "restore"; rowSeconds: number }
    // Lanes width tiles wide, every spacing tiles, one through the player (or the middle): down
    // the floor north to south (axis "y"), across it (axis "x"), or both, crossing. A lane down
    // it rises from its north end, a tile every tileSeconds; one across it from the middle out.
    // Between two lanes is safe (Yama's shadow lanes).
    | {
          kind: "lanes";
          axis: "x" | "y" | "both";
          at: "player" | "middle";
          spacing: number;
          width: number;
          tileSeconds: number;
      }
    // A plus: the row and column through a tile (the player's, or the middle), out to arm tiles
    // each way, the tile first and then a tile further out every tileSeconds. Off a diagonal from
    // it is safe (a Voidflare's burst).
    | { kind: "plus"; at: "player" | "middle"; arm: number; tileSeconds: number }
) & {
    // Its own cue (FloorCue), over the floor's
    cue?: FloorCue;
};

// A raid's rooms, one after another. Each has its waves for a while, then the party's taken into
// its boss's room, which nobody leaves while the boss is up. Killing it takes them on to the next
// room, and the last room's boss is the final boss.
export type RaidDef = {
    rooms: RaidRoomDef[];
    // Seconds of waves a room has at the least (60 when unset)
    minWaveSeconds?: number;
    // Off hard mode, how many of each floor's rooms with a `roll` a raid keeps, picked at random as
    // it starts (the Chambers of Xeric's layouts); the rest are skipped. Hard mode plays them all.
    rolls?: Record<RaidRollKind, number>;
    // Has an expert mode, opened by a win on hard (the Theatre's)
    expert?: boolean;
    // The raid points that make the chest's best chance of a purple (PURPLE_POINTS when unset):
    // a raid of more rooms earns more over a clear
    purplePoints?: number;
    // On hard mode, this share of each room's waves past the first room's (the Chambers' later
    // halls, shorter on Challenge Mode)
    hardWaves?: number;
    // Levels each hero goes up as a room with a boss or a puzzle is cleared (the Chambers': its
    // rooms have no waves of their own, so a build hardly grew past its halls)
    clearLevels?: number;
};

type RaidRollKind = "combat" | "puzzle";

// What a raid's supply chest sells between rooms, for raid points (like the Theatre of Blood's
// supplies): hitpoints back, or a boost for a while
export type RaidSupplyDef = {
    id: string;
    name: string;
    description: string;
    objId: number;
    price: number;
    effect:
        | { kind: "heal"; fraction: number }
        | { kind: "buff"; stats: Partial<Stats>; seconds: number; cures?: boolean };
};

export type RaidRoomDef = {
    name: string;
    // World tiles: where the party starts the room, where they're brought for the boss, and where
    // the boss turns up
    start: { x: number; y: number };
    arrive: { x: number; y: number };
    bossAt: { x: number; y: number };
    // The boss's room, in world tiles
    chamber: { minX: number; minY: number; maxX: number; maxY: number };
    // Where the hall's teleporter stands, in world tiles: walking up to it offers to skip the
    // rest of the room's waves (Sim's raidTeleports)
    teleporter?: { x: number; y: number };
    // The run's second the boss comes if no boss before took any time: the room's
    // waves last the gap between this and the last room's (at least minWaveSeconds), from when
    // the room starts. The waves' starts and the events' times are from the room's start too.
    at: number;
    waves: WaveDef[];
    events: RunEventDef[];
    // None for a hall that's only waves (the Chambers of Xeric's scavengers): on to the next room
    // once its time's up
    boss?: string;
    bossHp?: number;
    // More bosses at once with it, each with bossHp and at its spot (the Vanguards): the room's
    // cleared once they're all down. hard: only in hard mode (Challenge Mode's third shaman);
    // hp: its own hitpoints rather than bossHp (the big Muttadile)
    others?: { boss: string; at: { x: number; y: number }; hard?: boolean; hp?: number }[];
    // Seconds its boss can take for all of a room's speed points (getRoomPoints): what its fight's
    // tuned to take a strong player
    par: number;
    // How its hall looks while its waves are on: drawn this bright (as MapDef.brightness, lower
    // darker), and the world washed with this colour ("#rrggbb", multiplied over it in the
    // shader, so white is no change)
    hall?: { brightness?: number; wash?: string };
    // A room a raid off hard mode may skip (RaidDef.rolls): its floor, and what kind it's rolled as
    roll?: { floor: number; kind: RaidRollKind };
    // A puzzle to solve before its boss turns up (Sim.stepRaidPuzzle): the room's cleared once
    // it's solved and its boss is dead (or solved, in a room with no boss)
    puzzle?: RaidPuzzleDef;
};

// A raid room's puzzle (RaidRoomDef.puzzle), by its kind
export type RaidPuzzleDef =
    | IceDemonPuzzleDef
    | CrabsPuzzleDef
    | TightropePuzzleDef
    | ThievingPuzzleDef;

// The Chambers of Xeric's Thieving room, a room with no boss. Its chests (each one's tile: cut out
// of the room and drawn by the puzzle, as look.closed, look.grubs while it has grubs and look.open
// emptied) open as a hero stands on one (within reach of its middle). Most hold grubs
// (grubs.min to grubs.max); poison.chests of them, picked as the room starts, a poison cloud
// instead (poison.spotAnim, hurting whoever's within poison.radius poison.damage every poison.every
// seconds, for poison.seconds), each with a tell for the observant (poison.tell, dripping off it
// every poison.tellEvery seconds); and one a swarm of bats (bats.count of bats.enemyId for each
// hero). A hero carries grubs.carry at most, the rest left in the chest; a chest of grubs emptied
// shuts again grubs.refill seconds later, to be searched again. Within trough.reach of the
// trough they're fed to the corrupted scavenger (scavenger.enemyId at scavenger.at, never hurt),
// one every feed seconds; goal grubs (perHero more for each hero past the first) and it's full
// and asleep (scavenger.asleepId): the room's done. Left unfed hungry.after seconds it loses a grub
// every hungry.every seconds. The crowd comes in meanwhile, as the Ice demon's. On hard, hard's
// goal and poisoned chests instead.
export type ThievingPuzzleDef = {
    kind: "thieving";
    chests: { x: number; y: number }[];
    look: { closed: number; open: number; grubs: number };
    reach: number;
    grubs: { min: number; max: number; carry: number; refill: number };
    poison: {
        chests: number;
        damage: number;
        every: number;
        seconds: number;
        radius: number;
        spotAnim: number;
        tell: number;
        tellEvery: number;
    };
    bats: { enemyId: string; count: number };
    scavenger: { enemyId: string; asleepId: string; at: { x: number; y: number } };
    trough: { x: number; y: number; reach: number };
    feed: number;
    goal: number;
    perHero: number;
    hard: { goal: number; poisonChests: number };
    hungry: { after: number; every: number };
    crowd: { enemies: { id: string; weight: number }[]; every: number; most: number };
};

// The Chambers of Xeric's Tightrope, a room with no boss. Its guards (deathly rangers and mages,
// standing still where they are, out in the chasm) fire across the rope together every `every`
// seconds (hardEvery on hard), each down the rope's tiles within lane tiles of its own column,
// warned warn seconds before: a hit's the guard's own damage, named its attack. The guards can't
// be hit (EnemyDef.unhittable), so the crossing's timing is the puzzle. The keystone (drawn as keystone.locId) is taken standing within its
// reach and carried back to the barrier (drawn as barrier.locId, turned yaw): there the room's
// done, and the guards still up are gone. A carrier who goes down drops it back where it was.
export type TightropePuzzleDef = {
    kind: "tightrope";
    rope: { y: number; x0: number; x1: number };
    guards: { enemyId: string; x: number; y: number; attack: string; impact: number }[];
    lane: number;
    every: number;
    hardEvery: number;
    warn: number;
    // Keystones the barrier takes, one a crossing there and back (hardTrips on hard)
    trips: number;
    hardTrips: number;
    keystone: { x: number; y: number; locId: number; reach: number };
    barrier: { x: number; y: number; locId: number; yaw: number; reach: number };
};

// A Jewelled crab's colour, and an orb's
export type CrabColour = "white" | "red" | "green" | "blue";

// The Chambers of Xeric's Jewelled crabs, a room with no boss. An orb comes out of the carving
// (orb.at, heading orb.dx, orb.dy) orb.every seconds after the last one's gone, orb.speed tiles a
// second, always turning right off a crab or a wall, for orb.life tiles at most. A white orb takes
// the colour of a crab it meets; a coloured one fizzles on a crab of another colour. A crystal
// (its tile, and the colour of orb it wants) is lit by an orb of that colour, and drawn as
// litLocId; an orb of another colour fizzles on it. Each crystal has its crab, on one of its spots
// picked as the room starts, cycling its colours every crabs.cycle seconds; standing within
// crabs.reach of it holds its colour, and crabs.hold seconds after (hardHold on hard). Once its
// crystal's lit the crab scuttles off, and once all are the room's done. The crabs' ids are by
// colour, and orb.look is what an orb's drawn as (never spawned); the crowd comes in meanwhile,
// as the Ice demon's
export type CrabsPuzzleDef = {
    kind: "crabs";
    orb: {
        at: { x: number; y: number };
        dx: number;
        dy: number;
        every: number;
        speed: number;
        life: number;
        look: string;
    };
    crystals: { x: number; y: number; wants: CrabColour; spots: { x: number; y: number }[] }[];
    litLocId: number;
    crabs: {
        ids: Record<CrabColour, string>;
        cycle: number;
        hold: number;
        hardHold: number;
        reach: number;
    };
    crowd: { enemies: { id: string; weight: number }[]; every: number; most: number };
};

// The Chambers of Xeric's Ice demon: a storm's cold over the room while it's on (cold, a
// ColdRuleDef whose braziers start out and are lit only by kindling). Standing within reach tiles
// of a sapling cuts a kindling every cut seconds, carry at most; by a brazier (within the cold's
// braziers.reach) each is fed in a kindling every feed seconds, burning burn seconds more, up to
// most. Every brazier lit for melt seconds (each one out slows it by a quarter) melts the demon out
// of his ice: the room's boss. Meanwhile icefiends come out of the storm (at, by the mound) every
// `every` seconds while fewer than `most` are up (in pairs on hard), walk to a lit brazier and,
// stood at it for snuff seconds, put it out; and the room's crowd comes in, one every crowd.every
// seconds while fewer than crowd.most are up. Till he's out, the storm (stormLocId) stands where
// he'll rise (the room's bossAt), so there's something of him to see
export type IceDemonPuzzleDef = {
    kind: "ice_demon";
    cold: ColdRuleDef;
    stormLocId: number;
    saplings: { x: number; y: number }[];
    reach: number;
    kindling: { cut: number; carry: number; feed: number; burn: number; most: number };
    melt: number;
    icefiends: {
        enemyId: string;
        at: { x: number; y: number };
        every: number;
        most: number;
        snuff: number;
    };
    crowd: { enemies: { id: string; weight: number }[]; every: number; most: number };
    // Out, he freezes over again at each of these shares of his hitpoints (a hit stops at the
    // next till then): the storm's back, every brazier out, and he can't be hurt till melt more
    // seconds of every brazier lit have melted him out again (the Chambers' own, not OSRS's)
    refreeze?: { at: number[]; melt: number; message: string };
};

// A fun map runs endless from the start: there's no final boss, and a new
// round (everything tougher, see endless.ts) starts every fifteen minutes of
// waves. Bosses turn up at random from a pool instead of on a schedule.
export type FunMapDef = {
    // Bosses picked at random, the first at firstAt seconds into the run and
    // each after it every few minutes (between every[0] and every[1] seconds)
    bosses: {
        pool: string[];
        firstAt: number;
        every: [number, number];
        // The whole pool turns up at once instead (Pest Control's portals),
        // and the next lot comes a few minutes (every) after the last of them
        // is killed rather than on the clock. Killing them all drops this
        // casket where the last one fell, with the message.
        together?: { casket: CasketTier; message: string };
    };
    // Everyone plays this adventurer here, unlocked or not (Durial321 in
    // Falador)
    character?: string;
    // Seconds between chat lines from the enemies near the player (they say
    // their EnemyDef.chat lines)
    chatEvery?: number;
    // Lines the player says now and then, every few seconds (between every[0]
    // and every[1])
    playerChat?: { lines: string[]; every: [number, number] };
    // A map to walk round: no clock to end it or turn its rounds over, no bosses on one (an empty
    // pool) and no random events. With no waves either it's that and nothing more (isPeaceful):
    // nothing hurts but a lair's boss while it's fought (MapDef.lairs), and the HUD's only the
    // minimap, hitpoints and the hero's buttons. With waves (the Battle for Varrock's hordes) it's
    // a run as any, levels and all, that ends with its final lair's boss (LairDef.final).
    explore?: boolean;
};

// Where a piece of gear is worn. The client's equipment slots, plus the ring
// (which no one sees).
export type GearSlot =
    | "head"
    | "cape"
    | "neck"
    | "body"
    | "shield"
    | "legs"
    | "hands"
    | "feet"
    | "ring";

// Worn for the rest of the run once equipped; one per slot
export type GearDef = {
    kind: "gear";
    id: string;
    name: string;
    objId: number;
    rarity: Rarity;
    slot: GearSlot;
    stats: Partial<Stats>;
    unlock?: UnlockTask;
    // Only made in the Armoury, by upgrading this piece (an ornament kit, an
    // imbue, a fortified version): never in a casket by itself. Its stats are
    // that piece's and a bit more.
    variantOf?: string;
    // The set it's part of (see sets.ts); a variant is part of its piece's
    set?: string;
};

// Pieces of gear that do more together: wearing enough of them gives a bonus
// on top of their own stats
export type SetDef = {
    id: string;
    name: string;
    // Pieces worn it takes for the bonus (of those with this set in items.ts)
    needed: number;
    // The bonus, for the UI: "+10% damage"
    bonus: string;
    stats?: Partial<Stats>;
    // A boost to the weapons of these kinds, or these weapons: more damage
    // (0.15 = +15%), faster (0.1 = 10% shorter cooldown), and more area
    weapons?: {
        kinds?: WeaponKind[];
        ids?: string[];
        damage?: number;
        cooldown?: number;
        area?: number;
    };
};

// What a utility item does when it's used
export type ItemUse =
    // Heals, and can change some stats for a while too (a Saradomin brew)
    | { kind: "heal"; amount: number; stats?: Partial<Stats>; seconds?: number }
    // A timed boost to some stats (stretched by effect duration)
    | { kind: "buff"; stats: Partial<Stats>; seconds: number }
    // Cures poison and boss drains and curses, keeps them off for a while
    // (stretched by effect duration), and can heal too
    | { kind: "cure"; seconds: number; heal?: number }
    // Pulls every bone on the ground to the player
    | { kind: "bones" }
    // Hurts everything around the player
    | { kind: "blast"; damage: number; radius: number; spotAnim: number }
    // Experience worth this many levels at the current level
    | { kind: "xp"; levels: number }
    // Up this many whole levels from the current one, its progress kept (the Dark relic's)
    | { kind: "levels"; levels: number }
    // Co-op: a teammate can revive the player once more. Taken from the
    // casket at once, never kept, and only found in co-op.
    | { kind: "revive" }
    // One of a raid's supplies (the Tombs of Amascut's, from its Helpful Spirit): does what it does
    | { kind: "supply"; supplyId: string };

// Carried in the inventory and used when the player wants (1-4); copies of
// the same item stack in one slot
export type UtilityDef = {
    kind: "utility";
    id: string;
    name: string;
    objId: number;
    rarity: Rarity;
    // What it does, in a sentence. A buff has none: its stats are its lines, then how long
    // they last (describeItem).
    description?: string;
    use: ItemUse;
    unlock?: UnlockTask;
};

export type ItemDef = GearDef | UtilityDef;

// Clue scroll reward caskets: the tier sets how rare the item inside is likely
// to be, and how many coins come with it
export type CasketTier = "easy" | "medium" | "hard" | "elite" | "master";

export type CasketDef = {
    tier: CasketTier;
    name: string;
    objId: number;
    color: string;
    // Relative chances of the item's rarity, before luck
    rarityWeights: Record<Rarity, number>;
    coins: [min: number, max: number];
};

// What a power-up does when it's picked up. Damage is at the start of a run;
// it grows as the enemies' hitpoints do.
export type PowerUpEffect =
    // Sets up a cannon by the player that shoots the nearest enemies in range,
    // amount at a time every interval seconds
    | {
          kind: "cannon";
          damage: number;
          interval: number;
          amount: number;
          range: number;
          seconds: number;
      }
    // Raises one of the thralls to fight beside the player
    | { kind: "thrall"; seconds: number }
    // Kills everything that isn't a boss; bosses lose this fraction of their
    // hitpoints
    | { kind: "nuke"; bossDamage: number }
    // Pulls every drop on the ground to the player
    | { kind: "magnet" }
    // A fixed-duration stat boost, with its activation spot animation on the player
    | {
          kind: "buff";
          stats: Partial<Stats>;
          seconds: number;
          spotAnim: number;
          spotAnimTicks: number;
      }
    // Everything that isn't a boss stands still, and so does whatever turns up
    // meanwhile
    | { kind: "freeze"; seconds: number }
    // Rides off at this many times the speed with nothing able to hurt them,
    // for a set time: Effect duration doesn't stretch it
    | { kind: "sled"; seconds: number; speed: number }
    // A rock (locId) falls on the thickest crowd within range of the player,
    // delay seconds later, hitting everything within radius and throwing what
    // lives back this many tiles. Bosses lose bossDamage of their hitpoints.
    | {
          kind: "rock";
          delay: number;
          range: number;
          radius: number;
          damage: number;
          knockback: number;
          bossDamage: number;
          locId: number;
          spotAnim: number;
      }
    // A giant NPC charges through the crowd this many times, ignoring walls.
    // Each pass it hits everything within radius once, for damage, and throws
    // it this many tiles aside. Drawn at scale, playing walkSeq.
    | {
          kind: "rampage";
          seconds: number;
          passes: number;
          speed: number;
          radius: number;
          damage: number;
          knockback: number;
          npcId: number;
          walkSeq: number;
          scale: number;
      }
    // A ring (locId, drawn at scale) opens at the player's feet and warps
    // whatever walks within radius far away, showing spotAnim where it was: its frames from
    // spotAnimFrom ticks in, for spotAnimTicks (the part of it that's seen)
    | {
          kind: "ring";
          seconds: number;
          radius: number;
          locId: number;
          spotAnim: number;
          spotAnimFrom: number;
          spotAnimTicks: number;
          scale: number;
      }
    // Opens as a treat or a trick (see trickOrTreat.ts)
    | { kind: "pumpkin" }
    // Carved as a feast or a fowl trick (see TurkeyDay.ts)
    | { kind: "cooked_turkey" }
    // Opened as nice or naughty (see presents.ts)
    | { kind: "present" }
    // Everything within range runs laps around the player at this many times
    // its speed, radius tiles out, and can't attack; a line for the player to
    // shout
    | {
          kind: "laps";
          seconds: number;
          range: number;
          radius: number;
          speed: number;
          shout: string;
      }
    // A light: bonus tiles on the player's own light (LightingDef.player), or a light of its own
    // that big, for seconds (Effect duration stretches it), shrinking back over the last fade
    // seconds. Its look is the player's light's, or the lantern's. Only on a map with lighting.
    | { kind: "light"; bonus: number; seconds: number; fade: number; look?: LightLook }
    // Everything on the map as it's used turns into a sheep for seconds (Effect duration
    // stretches it), one of sheep at random, wandering about at speed times its own pace and
    // stopping to graze, unable to hurt anyone; it dies as one too. Elites and bosses turn into
    // golden, drawn at its bossScale for a boss. Now and then an ordinary enemy turns into the
    // penguin instead (penguin.chance), or the rare one (rare.chance), which wanders off away
    // from the player; either lets its escapees out when it's killed. Every so often one of them
    // says shout (each about every shoutSeconds), with one of shoutSounds, unless its look has its
    // own. Whatever turns up while it lasts is turned too, till the end. What can't be hit, and
    // ordinary enemies that can't move or carry a flag, stay as they are (Sim.canPolymorph).
    | {
          kind: "polymorph";
          seconds: number;
          speed: number;
          sheep: PolymorphLook[];
          // attackShoutSeconds: how long its line is up when it says it with an attack
          golden: PolymorphLook & { bossScale: number; attackShoutSeconds: number };
          penguin: PolymorphLook & { chance: number };
          rare: PolymorphLook & { chance: number };
          shout: string;
          shoutSeconds: number;
          shoutSounds: number[];
      };

export type PolymorphEffect = Extract<PowerUpEffect, { kind: "polymorph" }>;

// What runs out of a polymorphed animal when it's killed: count NPCs, off away from the player at
// speed tiles a second for seconds, drawn at scale. Looks only: they're not in the sim.
export type PolymorphEscapees = {
    npcId: number;
    walkSeq: number;
    count: number;
    speed: number;
    seconds: number;
    scale: number;
};

// Which of a polymorph's animals something's turned into
export type PolymorphKind = "sheep" | "golden" | "penguin" | "rare";

// What a polymorphed enemy is drawn as: an NPC, at scale whatever size the enemy itself was (a
// boss at the golden look's bossScale). deathSeq -1 sinks it, as an enemy with no death animation
// does. attackSeq plays while one that fights on (a golden sheep) attacks. shout and shoutSounds
// stand in for the polymorph's own. escapees run out of it when it's killed (the penguin's agents).
// pace is what the polymorph's speed is multiplied by for it (1 unless set).
export type PolymorphLook = {
    npcId: number;
    idleSeq: number;
    walkSeq: number;
    deathSeq: number;
    attackSeq?: number;
    scale: number;
    pace?: number;
    shout?: string;
    shoutSounds?: number[];
    escapees?: PolymorphEscapees;
};

// What the player has in hand and how they stand while a power-up lasts. Baked
// with the player (GameAssets.getPowerUpLookRequests), so it's on at once.
export type PowerUpLook = { objId: number; idleSeq: number; moveSeq: number };

// Dropped now and then by enemies, picked up by walking over it and used there
// and then
export type PowerUpDef = {
    id: string;
    name: string;
    description: string;
    // Item for the icon, and on the ground unless locId is set
    objId: number;
    // Scenery drawn on the ground instead (the set-up cannon)
    locId?: number;
    // Drawn this many times bigger on the ground than other power-ups
    scale?: number;
    // Centre an offset item model on the pickup before it rotates. It's baked once by its obj id,
    // so every other use of that item gets the centred model too
    centerGroundModel?: boolean;
    // Relative chance of being the one that drops (0: it drops some other way)
    weight: number;
    // Only for heroes of this style (the Imbued heart's magic): it drops only with one in the
    // party, waits on the ground for one of them, and the Old Man and a quiz offer it only to them
    style?: CombatStyle;
    // Its loot beam and minimap dot, when it isn't POWER_UP_COLOR
    color?: string;
    // Coins the Mysterious Old Man wants for it, at the start of a run
    price: number;
    // Flashes the screen this colour ("#rrggbb") when it's used
    flash?: string;
    // Cache sound effect when it's picked up (-1 for none)
    sound: number;
    // Cache sound effect when it wears off
    endSound?: number;
    // Cache sound effect each time it lands a blow
    hitSound?: number;
    // Worn while it lasts
    look?: PowerUpLook;
    effect: PowerUpEffect;
};

// What walking up to a random event's visitor does
export type RandomEventEffect =
    // Sells power-ups for the run's coins (the Mysterious Old Man)
    | { kind: "shop"; leaveLabel: string }
    // An odd one out to spot, for a free power-up
    | { kind: "quiz"; options: number; right: string; wrong: string; leaveLabel: string }
    // Experience, as a share of a level
    | { kind: "xp"; levels: number; message: string; sound: number }
    // Hitpoints, as a share of the maximum. ignoredHit: a share of the maximum
    // taken when they're left waiting, which never kills.
    | { kind: "heal"; fraction: number; ignoredHit?: number; message: string; sound: number }
    // A casket on the ground, as good as an elite's
    | { kind: "casket"; message: string; sound: number }
    // A boost for a while; name and objId are for its timer
    | {
          kind: "buff";
          name: string;
          objId: number;
          stats: Partial<Stats>;
          seconds: number;
          // Keeps poison and drains off, like an antidote
          cures?: boolean;
          message: string;
          sound: number;
      }
    // No one to walk up to: this boss comes straight for the player, with
    // hitpoints that keep up with the run. Not while another boss is out.
    | { kind: "ambush"; enemyId: string };

// Someone from OSRS's random events, turning up now and then during a run
export type RandomEventDef = {
    id: string;
    name: string;
    // Relative chance of being the one that turns up
    weight: number;
    // Not before this many seconds into the run
    minSeconds?: number;
    // Standing around to be walked up to; an ambush has none of these
    npcId?: number;
    idleSeq?: number;
    // On screen when they turn up, and when they're left waiting too long
    arrive?: string;
    leave?: string;
    // Said over their head while they wait
    shouts?: string[];
    // What they say on the screen they open (shop and quiz)
    speech?: string;
    effect: RandomEventEffect;
};

// An Arceuus thrall: follows the player and attacks what's near. Ranged and
// magic thralls shoot from beside the player; melee ones go after things.
export type ThrallDef = {
    id: string;
    name: string;
    npcId: number;
    idleSeq: number;
    walkSeq: number;
    attackSeq: number;
    style: CombatStyle;
    // Floats through walls
    ghost?: boolean;
    damage: number;
    // Seconds between attacks
    interval: number;
    // Tiles it shoots from, or how far from the player a melee one goes
    range: number;
    knockback: number;
    // Ranged and magic: the projectile, and where it hits
    projectileSpotAnim?: number;
    impactSpotAnim?: number;
    // Cache sound effect when it attacks
    sound: number;
};
