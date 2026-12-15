# Christmas Eve: the seasonal map's design

The plan for a Christmas map to sit beside Hallowed Night and Thanksgiving Harvest, written
2026-12-15, and built to its defaults the same day: section 12 says where the build differs. Every id below was looked up in the cache (osrs-242) with
the scripts in `scripts/cache/`. Animations marked "check" have no label in the cache, so pick
them in the browser before building on them. Once it's built, the data in `src/game/content/` is
the truth if this drifts.

## 1. What it is

A seasonal map, open from the start, listed on the Fun tab under Hallowed Night and Thanksgiving
Harvest. Its id is `christmas` and its name is **Christmas Eve**.

**The one idea: Santa's village on the night it's raided, counted out as the twelve days of
Christmas.** It's a snowbound hamlet round a great Wintumber tree, and the run lasts twelve
minutes. Each minute is a "day", and on each one Anti-Santa sends something worse, announced on
the HUD ("On the fifth day of Christmas, Anti-Santa sent... a ring of snow imps!"). Jack Frost comes
on the fourth day, the Nutcracker on the eighth, and Anti-Santa himself on the twelfth.

It shouldn't feel like Ghorrock. Ghorrock's snow is hostile: there's a cold rule, braziers, and
ice that hurts. This snow is cosy. The village is bright at dusk, its trees twinkle, the fire's
lit, and the danger is the naughty things coming in from outside.

|             | Hallowed Night                        | Thanksgiving Harvest               | Christmas Eve                                  |
| ----------- | ------------------------------------- | ---------------------------------- | ---------------------------------------------- |
| Map         | ScapeRune: a graveyard hamlet         | The real Hosidius Vinery           | ScapeRune: Santa's snowbound village           |
| Length      | 15 minutes                            | 7 minutes                          | 12 minutes, a minute for each day of Christmas |
| Look        | Moonlit greys and blues, orange       | Gold fields                        | White snow, red, green and gold, warm lights   |
| Bosses      | Slash Bash, The Mimic, The Nightmare  | Oddenstein, Evil Chicken, Forester | Jack Frost, the Nutcracker, Anti-Santa         |
| Drop        | Trick or treat pumpkins               | Cooked turkeys, feast or fowl      | Presents, nice or naughty                      |
| Adventurer  | Anyone                                | Everyone plays the Avian Assaulter | Anyone (see section 10)                        |
| Its own bit | The Mimic lying on the map as a chest | Birds round your head              | The days announced, each minute                |

## 2. The map

A ScapeRune recipe of our own, `src/game/scaperune/maps/christmasEve.ts`, built the way
`hallowedNight.ts` is: hand-made, simple on purpose, flat snow with all of its look in what
stands on it. Five squares with a square of margin, so a 192 by 192 arena. Pick squares nothing
else uses. Nothing checks for overlaps, so go through `devMaps.ts` and every recipe's
`MAP_X`/`MAP_Y` first. Hallowed Night is at 72,72, and most of x 62 to 98, y 66 to 120 is taken.

```
 +--------------------------------------------------------------+
 |  snowy evergreens all round (the boundary)                   |
 |                                                              |
 |   SANTA'S WORKSHOP            THE CANDY CANE GROVE           |
 |   longhouses, toy boxes,      fenced plots of candy canes,   |
 |   the fireplace, Santa        gingerbread, crates            |
 |   at his door (a prop)                                       |
 |                  \                  /                        |
 |                   \  THE VILLAGE   /                         |
 |                    \    GREEN     /                          |
 |                     [ Great Wintumber tree ]                 |
 |                      presents, tables, lanterns              |
 |                     (Anti-Santa's square)                    |
 |                        * spawn, south of the tree            |
 |                   /                \                         |
 |   THE SLEIGH YARD                   ANTI-SANTA'S CAMP        |
 |   presents piled high,              his portal, broken       |
 |   snowmen, Santa's logs,            candy canes, an igloo,   |
 |   a frozen pond (optional)          coal, trampled snow      |
 |                                                              |
 +--------------------------------------------------------------+
```

- **Ground**: the snow biome's own floors (`BIOMES.snow`): underlays 58, 218 and 59, road 82,
  and its blue ice showing through in patches (60390 to 60400, which don't block). Paths of trodden
  snow join the four places to the green, in the shape Hallowed Night's `PATHS` take.
- **The Village Green** is the middle, and the final fight's square, held open the way
  `HALLOWED_BOSS_ARENA` is (`build` throws if anything solid lands in it). The **Great Wintumber
  tree** (46539, 2 by 2, seq 5058) stands about 6 tiles north of the spawn, so it's the first
  thing on screen. It's a composition, not one big loc: a ring of Festive Presents (46467 to 46470) under it, Festive tables (46495) to the sides, and small lanterns.
- **Santa's Workshop** (north west): two or three Rellekka longhouses (the snow biome's
  `rellekka_house` and `rellekka_hut` prefabs), toy boxes (18798 to 18803) and a Toy Stall (5595)
  against their walls, a Toy corner (9324), and the Decorated festive fireplace (46499, 1 by 3,
  seq 3105) against a wall. **Santa Claus** stands at the workshop door as a `MapDef.props` entry
  (NPC 12602, idle 10674), with his tile blocked in the recipe, as Yama's throne is.
- **The Candy Cane Grove** (north east): plots fenced with Candy cane fence (55931/55932 and
  55944/55945, 1 by 2), rows of candy canes inside (55919 to 55943; the walk-through ones from
  46474), gingerbread (46449 to 46452) and Gingerbread hoppers (46446), and Candy cane crates
  (55965). It's the map's farm: Hallowed Night's fields with canes for pumpkins, built by the same
  `placeField` code.
- **The Sleigh Yard** (south west): presents piled high, snowmen (46516), Santa's logs (46536),
  hay for the reindeer. Optional: a **frozen pond** to slide on (see section 9).
- **Anti-Santa's Camp** (south east): the **Christmas portal** he came through (46442, 5 by 1,
  seq 9843), Broken candy canes (55967), an Igloo (26837), and trampled grey snow. It's the one
  dark corner, as the witch's hollow is on Hallowed Night.
- **Boundary**: a thick belt of the snow biome's evergreens (1330 to 1332) at the arena's edge,
  as `placeBoundary` does on Hallowed Night.
- **Lights** (`lighting`, a `LightingDef`): Wintumber trees (19038, 46538, 46539) and the
  fireplace as glowing locs (`LightingDef.locs`), lanterns along the paths, and a soft dusk
  `ambient`, not Hallowed Night's dark. A first `brightness` of 1.0, to tune by eye.
- **Dressing**: `dressGround` last of all, with the snow biome's decor (561, 560, 559).

Check that the Wintumber tree's model really twinkles with seq 5058 (not every loc's model moves
with its animation), and look at every festive loc in the game before building with it, as
`scaperune/CLAUDE.md` says under Trying a new loc. The gingerbread and candy canes are Christmas
event scenery that no map here has used before.

## 3. The run: twelve days

Twelve minutes (`CHRISTMAS_RUN_LENGTH = 12 * 60`), with the waves on Lumbridge's pace squeezed
into it as Thanksgiving's are. Each minute's event says which day it is. That needs one new,
optional field: a `message` on `RunEventDef`, put up for a few seconds as the event fires, the way
a boss attack's first `message` is (`GameClient.showInstruction`). `finalBossWarning` won't do: it's
the countdown banner for the last minute before the final boss. The words play on the old carol
without quoting it.

| Day | At    | Event                               | What the HUD says, after "On the Nth day of Christmas, Anti-Santa sent..." |
| --- | ----- | ----------------------------------- | -------------------------------------------------------------------------- |
| 1   | 1:00  | Elite: a Christmas goose            | "...a goose in a Wintumber tree!"                                          |
| 2   | 2:00  | Ring of 24 toy soldiers             | "...two dozen toy soldiers, wound up tight!"                               |
| 3   | 3:00  | Three elite penguins (three events) | "...three penguin spies!"                                                  |
| 4   | 4:00  | **Boss: Jack Frost**                | "...Jack Frost himself!"                                                   |
| 5   | 5:00  | Ring of 30 snow imps                | "...a ring of snow imps!"                                                  |
| 6   | 6:00  | Ring of 36 nutcrackers              | "...a regiment of nutcrackers!"                                            |
| 7   | 7:00  | Elite: the Yeti                     | "...a Yeti, down from the mountains!"                                      |
| 8   | 8:00  | **Boss: the Nutcracker**            | "...the Nutcracker, marching!"                                             |
| 9   | 9:00  | Ring of 48 naughty helpers          | "...his naughty helpers, snowballs ready!"                                 |
| 10  | 10:00 | Two elite ice trolls                | "...ice trolls, hungry for Christmas dinner!"                              |
| 11  | 11:00 | Ring of 60 naughty helpers          | "...every naughty helper he had!"                                          |
| 12  | 12:00 | **Final boss: Anti-Santa**          | "...himself! Anti-Santa's here for the presents!"                          |

From 11:00 the `finalBossWarning` banner counts down to him: "Anti-Santa is coming down the
chimney...".

Between the days, an elite at each half minute from 1:30, as Hallowed Night has one every minute
or so, drawn from that stage's waves.

The waves, in the `paced` form the other maps use, fifteen stages over the twelve minutes. Waves
don't scale hitpoints: every map follows Lumbridge's curve by choosing enemies whose own
hitpoints fit each stage. Hallowed Night goes from 5 (crypt rats) through 15 to 20 (the
afflicted, werewolves) and about 40 (zombies, ghouls) to 50 to 66 (feral vampyres, giant crypt
spiders). So the new enemies get about 5 hitpoints for geese and penguins, 10 for toy soldiers,
17 for snow imps, 42 for nutcrackers and 50 for naughty helpers. The borrowed wolf (10) and
icefiend (9) are early, and the ice troll (62) is late.

1. Christmas goose 3, penguin 2
2. Penguin 3, Christmas goose 1
3. Toy soldier 3, penguin 1
4. Toy soldier 2, wolf 2, icefiend 1
5. Snow imp 3, wolf 1
6. Snow imp 3, toy soldier 1
7. Nutcracker 3, snow imp 1
8. Nutcracker 3, snow imp 2
9. Nutcracker 2, naughty helper 1
10. Naughty helper 2, nutcracker 2
11. Naughty helper 3, snow imp 1
12. Ice troll 2, naughty helper 2
13. Ice troll 2, nutcracker 2
14. Naughty helper 3, ice troll 1
15. Ice troll 2, naughty helper 2, nutcracker 1

Each day's ring is of whatever that stage's waves hold, as Hallowed Night's rings are.

Difficulty starts at the other seasonal maps' (`hp: 1.25, damage: 1.15`) and hard mode at
Hallowed Night's (`hp: 1.5, damage: 1.3`), both to tune from sims (section 8).

## 4. Enemies

The festive ones are new. The wild winter ones are borrowed from other maps, as Hallowed Night
borrows all of its. None of Ghorrock's: they're tuned for Act II.

| Id                | Name            | From the cache                                                                                                                                      | Role                                                           |
| ----------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `christmas_goose` | Christmas goose | Goose, NPC 12597: idle 4539, walk 6819, attack 6817 (6820, 6822 the same), death check (6816?)                                                      | Fast and weak, early, in flocks. Its elite is the day 1 goose. |
| `penguin`         | Penguin         | NPC 2063: idle 5668, walk 5666, attack 5669, death check (5667?). Only 94 high, so `scale` about 2.5                                                | Early fodder; spies, after Cold War.                           |
| `toy_soldier`     | Toy soldier     | NPC 9251: idle 3712, walk 3713, death 3714 (falls flat). No attack: it walks into you (`attackSeq` its walk)                                        | Wind-up toys, slow, marching in lines. `scale` about 2.        |
| `snow_imp`        | Snow imp        | Drawn as a player in the **Snow imp costume** (21847, 21849, 21851, 21853, 21855, 21857), `scale` about 0.6, punch 422                              | The swarm. Chat: "Presents! All ours!"                         |
| `nutcracker`      | Nutcracker      | A player in the **Festive nutcracker** outfit (27576, 27572, 27574, 27578, staff 27580), or the Sweet one (27584, 27582, 27583, 27585, staff 27586) | Mid-run melee, tougher, marching.                              |
| `naughty_helper`  | Naughty helper  | A player in the **Antisanta** outfit (12892 to 12896), throwing snowballs                                                                           | Ranged. Late.                                                  |
| `yeti`            | Yeti            | NPC 2847, size 3: idle 296, walk 293, attack 294, death check (295 and 297 aren't one)                                                              | The day 7 elite. A big enemy (`radius` over 1).                |
| `wolf`            | Wolf            | Borrowed                                                                                                                                            | Early (10 hitpoints).                                          |
| `icefiend`        | Icefiend        | Borrowed (God Wars)                                                                                                                                 | Early (9 hitpoints).                                           |
| `ice_troll`       | Ice troll       | Borrowed                                                                                                                                            | Late, and the day 10 elites.                                   |

Drawing enemies as players in outfits is how the fun maps' enemies work (`EnemyDef.outfits`,
`content/fun/enemies.ts`), and every piece above is a real item, so it follows Show it with real
assets. Run `scripts/cache/check-fun-outfits.ts` on them.

Things to settle while building:

- **Snowballs**: enemy shots fly a spot animation (`EnemyShotDef.spotAnim`), not an item. Find the
  snowball's own projectile spot animation in the cache (`scripts/cache/spotanims.ts`) before
  reaching for anything else.
- **Missing death animations**: the goose's, the penguin's and the Yeti's need picking in the
  browser. `deathSeq` is required.
- Each new NPC needs `scripts/cache/npc-looks.ts` run afterwards, and Monster diary lore in a
  new `monsterLore/` file is optional. The outfit enemies aren't OSRS monsters: say so rather
  than make lore up.

## 5. The bosses

### Jack Frost (day 4, 4:00)

NPC 6481 (one model, 25749), on the human skeleton, so he can play any player animation: burst
cast 1979 for his spells. About 3,000 hitpoints, a boss's casket when he dies.

- **Frost Barrage**: marks on the ground where the player stands, a second's warning, then Ice
  Barrage's impact (spot animation 369, as `justiciarKit.ts` uses). Caught in it, you're frozen
  for 1.5 seconds (`PlayerEffectDef` `freeze`, the King Black Dragon's ice breath). The warning has
  to be long enough to step out at walking speed.
- **Icicle Fan**: a spread of icy shots at the player. Pick the spot animations from the cache's
  ice spells.
- **Flurry**: a ring of snowflakes out from him with a gap to slip through (a pattern's `gap`).
- He calls a few snow imps in (`summon.scatter`) at half his hitpoints.

### The Nutcracker (day 8, 8:00)

A giant nutcracker: a player in the Festive nutcracker outfit at about 2.5 times the size, with a
`radius` over 1. About 6,000 hitpoints. His moves are a toy soldier's, made big:

- **March**: a lunge in a straight line across the green (`line`), shown before he goes. If he
  misses, his `guard` drops for a moment (`opens`), which is the opening to hit him.
- **Crack**: his jaw snaps on the ground round him (a ring close in), the thing to back away from.
- **Toy box**: he throws out toy soldiers to spots round him (`summon.thrown`), out of reach in
  the air.

No boss has been an outfit at this size yet. Try it first. If it reads badly, the fallback is
the Yeti as this boss, with its own model.

### Anti-Santa (day 12, 12:00, the final boss)

NPC 12598, size 2 (model 50072): idle 10661, walk 10657. His other animations have no labels:
10662 (2.4 s, reaches furthest: a swing), 10658, 10659 and 10660 (short), and 10663, 10664 and
10665 (long; 10664 plays sound 7607 every five frames). Pick them in the browser. **He has no
death animation**, so his fall needs one of the long ones (`fallSeconds`), or he fades. That's
the first thing to try.

Three phases by hitpoints (`until` and `threshold`, as Justiciar Zachariah's):

1. **The naughty list** (full to 60%): **Lump of Coal**, shots at the player, dodgeable at walking
   speed. **Anti-presents**, marks on the ground round the player that burst after a windup.
   **Sack Swipe**, a wedge in front of him, close in.
2. **The stolen sleigh** (60% to 25%): everything above, and a **Sleigh Run**, a dash across the
   square that leaves a trail of coal dust (`trail`), shown first.
3. **Blizzard** (under 25%): snow imps pour in, a ring with a gap every few seconds, and he's
   quicker. His shout: "No presents for anyone!"

The `victoryText`: "Anti-Santa is beaten! Christmas is saved!" Santa stays at his workshop door throughout. An optional opening cinematic (section 9)
would show him there.

Every attack that hits where the player stands has to hit each player in co-op
(`forEachHeroInReach`), and both bots need to read the new shapes (`scripts/game/bossReads.ts`).

## 6. Naughty or nice: presents

The map's drop, as pumpkins are Hallowed Night's and turkeys are Thanksgiving's. A loot-bearing
kill now and then drops a **Present** (item 6542), lying on the ground as a Festive Present
(loc 46468). Walk over it and it's nice or naughty.

| Weight | Kind    | What it says                                                 | What it does                                                       |
| ------ | ------- | ------------------------------------------------------------ | ------------------------------------------------------------------ |
| 3      | Nice    | "Nice! A Christmas dinner heals you."                        | Heals 35% (icon: Christmas dinner, 32934)                          |
| 3      | Nice    | "Nice! The present's full of coins."                         | 80 coins                                                           |
| 2      | Nice    | "Nice! A mug of eggnog: faster and stronger for 20 seconds." | Might +0.2, move speed +0.15, 20 s (icon: Eggnog, 27563)           |
| 1      | Nice    | "Nice! A sled! Hold on tight."                               | The Sled power-up, as if picked up (8 s, unhittable)               |
| 3      | Naughty | "Naughty! Snow imps burst out of the box!"                   | 5 snow imps round the player, dropping nothing but bones           |
| 2      | Naughty | "Naughty! A lump of coal: weighed down for 6 seconds."       | A debuff, move speed -0.3, 6 s (icon: Antisanta's coal box, 12897) |

How it's built:

- `src/game/content/presents.ts`, in the shape of `trickOrTreat.ts` and `TurkeyDay.ts`:
  `PRESENT_MAPS = ["christmas"]`, a chance a kill (about 0.014) and a gap between drops
  (about 22 s). A `present` power-up in `powerups.ts`, and a `rollPresent` and `openPresent` in
  `Sim.ts` beside `rollTurkey`.
- `rollPresent` only touches the Rng on the Christmas map, as `rollPumpkin` and `rollTurkey` only
  do on theirs, so every other map's seeded runs, and `core/runHash.test.ts`, stay as they are.
- The sled outcome is a new kind (`{ kind: "powerUp"; id }`). The other five kinds are the
  pumpkin's.
- A `present` trophy source (`{ kind: "present"; chance }`), as `pumpkin` and `turkey` are.
- Pumpkins, turkeys and presents are three copies of one thing. Folding them into one
  `SeasonalDropDef` would be a good tidy, but it's a follow-up of its own, and it must keep every
  seeded run the same.

## 7. Rewards

**Collection log** (a new entry for the map, `content/collectionLog.ts`). All of these are items
the Wardrobe store doesn't sell, so nothing comes off sale:

| Trophy               | Item  | How                                                                                                    |
| -------------------- | ----- | ------------------------------------------------------------------------------------------------------ |
| Snow globe           | 20832 | Sometimes found in a present (1 in 50)                                                                 |
| Gingerbread shield   | 24437 | Found in a present (1 in 100), with every iced and coloured look (24428, 24430, 24431, 24438 to 24440) |
| Candy cane           | 22719 | A rare drop from a snow imp (1 in 400)                                                                 |
| Christmas cracker    | 962   | Very rarely found in a present (1 in 1,000)                                                            |
| Giant present        | 20836 | Beating Jack Frost and winning                                                                         |
| Christmas dinner     | 32934 | Beating Anti-Santa: the win's reward                                                                   |
| Antisanta's coal box | 12897 | The Nice List combat task's reward (or a second win)                                                   |
| Golden snowball      | 27560 | Winning on hard mode, as Thanksgiving's Golden egg is                                                  |

The worn ones (the shield, the cane, the present, the dinner) go in `FOUND_PIECE_TROPHIES` in
`content/wardrobe.ts`, so finding one makes it wearable.

**Quests** (`quests.ts`, with icons in `questIcons.ts`):

| Id                     | Name             | Objective                                | Coins |
| ---------------------- | ---------------- | ---------------------------------------- | ----- |
| `cold_war`             | Cold War         | Kill 300 penguins (OSRS's penguin quest) | 1,000 |
| `christmas_jack_frost` | Jack Frost       | Kill Jack Frost                          | 1,000 |
| `christmas_nutcracker` | The Nutcracker   | Kill the Nutcracker                      | 1,200 |
| `saving_christmas`     | Saving Christmas | Kill Anti-Santa                          | 2,500 |

**Combat Achievements** (`combatTasks.ts`), two as the other seasonal maps have:

- **Thaw Out** (medium): kill Jack Frost without being caught by Frost Barrage
  (`without: [{ attacks: ["Frost Barrage"] }]`).
- **Nice List** (hard): kill Anti-Santa, all three phases, without being hit by a Lump of Coal.

Both have to be doable every run by playing well. Probe the coal's speed in a throwaway test
first, as the rules say for any homing shot.

## 8. Building it, in order

1. The recipe, `scaperune/maps/christmasEve.ts`, listed in `shippedMaps.ts`, with its boss square
   exported. Check it with `preview.ts` and `check-maps.ts`, and look at it in the game.
2. The enemies and bosses: `content/christmas.ts`, in the way `thanksgivingenemies.ts` holds
   Thanksgiving's, joined into `ENEMIES`.
3. The waves and events in `waves.ts` (`CHRISTMAS_WAVES`, `CHRISTMAS_EVENTS`), and `message` on
   `RunEventDef` with its display.
4. The `MapDef` in `maps.ts`, after Thanksgiving: `seasonal: true`, `scaperune: true`, the boss
   arena, `lighting`, `props` for Santa, and the Santa hat (1050) as its icon.
5. Presents (section 6), the trophies, the quests and the combat tasks.
6. `bun run tsx scripts/i18n/extract.ts` for the new text (English only).

## 9. Later, if wanted

- **An opening cinematic** (`MapDef.cinematic`): the camera comes down the Great Wintumber tree to
  the green, then to Santa at his door, then Anti-Santa's portal flickering in the south east.
  Vardhelm's is the one to copy, placed with the shot editor (`?director=christmas`).
- **A frozen pond** in the Sleigh Yard to slide on. Ice tiles exist (`EffectMask`, Ghorrock's),
  but only a cold rule or the Frozen remix paints them today, so a plain map needs a small hook
  to have ice without the cold.
- **Falling snow.** There's no weather in the game. It would need a spot animation from the cache
  and a way to draw it over the map.
- **Santa as a random event** on this map only: he turns up and offers one of three presents. A
  new offer means teaching the bot's `eventChoice` too.
- **A pet**, as Thanksgiving's Chompy chick. No festive pet in the cache has a follower NPC. A
  goose (12605, the one with Pet in its menu) could follow, scaled down, if a non-follower NPC
  works as a pet. (Built: a penguin, for Cold War. See section 12.)

## 10. Open for Dynny

1. **The name**: Christmas Eve, or something else ("Snowfall Eve", "A Gielinor Christmas")?
2. **Twelve minutes and the twelve days**: keep the gimmick, or a plain 15-minute run like
   Hallowed Night?
3. **A seasonal adventurer?** Thanksgiving makes everyone play the Avian Assaulter. This plan
   leaves Christmas open to anyone, as Hallowed Night is. A Snowballer with a snowball weapon is
   possible, but it's a new weapon to balance.
4. **The Nutcracker as a giant outfit**, or the Yeti as the day 8 boss instead?
5. **The store's festive pieces**: the Santa and Antisanta outfits, the Black and Inverted santa
   hats, the Reindeer hat and the Festive elf hat are all sold in the Wardrobe today. Should any
   become found-only rewards, as the h'ween masks are? That takes them off sale. This plan
   doesn't, and uses unsold items instead (section 7).
6. **A weapon unlock** from Anti-Santa, as the Nightmare brings two on Hallowed Night? Nothing's
   planned, since a weapon's a balance job of its own.
7. **What's left for later** (section 9): the cinematic, the pond, snow, Santa's visit, a pet.

## 11. Checks before it's done

- `bun run test`, `bun run tsc --noEmit -p .`, Prettier on what changed, and `bun run test:maps`
  for the new recipe.
- Sims, before and after, in the pull request: `MAP=christmas` for everyone, 3 seeds;
  `HARD=1` against normal on 6 seeds; `PARTY=2` and `PARTY=4`; the bosses with `DODGE=1` and
  `REACT=0.25`; `CA=1` for the two tasks.
- `check-items.ts` (the present's and trophies' ids), `check-fun-outfits.ts` (the outfits),
  `sprites.ts check`, `npc-looks.ts`, and the Collection log, Wardrobe and quest tests.
- In the browser, on a desktop and a phone: the map from the play camera, the twinkling trees,
  Santa's prop, each boss's attacks and Anti-Santa's fall, a present opening, the day messages.
- The pull request lists everything new from the cache: the festive locs, NPCs 12597, 2063, 9251,
  2847, 6481, 12598 and 12602, and the outfit and trophy items.
- `CHANGELOG.md` under Unreleased, for players. `docs/GAMEPLAY.md`: the map list, the bosses,
  presents beside Trick or treat, and the Collection log. `CLAUDE.md`'s table: a row for the map.

## 12. Built as

Built to the plan's defaults (section 10 unanswered): Christmas Eve, twelve minutes, no seasonal
adventurer, the Nutcracker as a giant outfit, nothing taken off sale in the Wardrobe, no weapon
unlock, and section 9 left for later. Where it differs from the plan above:

- **The recipe** (`scaperune/maps/christmasEve.ts`) is on map squares 66 to 70 by 72 to 76, five
  squares with one of margin. The snow is Ghorrock's two underlays (58, 216): a third (59) left
  red and yellow patches.
- **The map was redrawn as Santa's village** after the first playtest found it barren. Section
  2's layout is gone; what's there now:
    - **The square**: paved with the Christmas event's own tan path (overlay 199, the paths of
      the event's square), with the Great Wintumber tree and its presents in the middle, benches
      facing it, lamps, snowmen, parasol tables with stools and a market along its north side
      (the Toy Stall and five others facing in). The map's `bossArena` is the square
      (`CHRISTMAS_BOSS_ARENA`).
    - **Four streets** off it, 9 wide and kept clear, lined with the event's snowy hedges (each
      run with its sloped end pieces, none shorter than 3, or two ends make a notch) and lamps.
      An end piece (46484) fills half its tile. The event's own keep their full sides to the
      hedge they end and to the path, which leaves a point on the path; ours keep theirs to the
      hedge and away from the street (the playtest asked for it), so each end slopes down to
      the street and its point is behind. 25 cottages from Rellekka
      (`VILLAGE_PREFABS`, its huts, houses and longhouses) stand along them with their doors on
      the street, each with a lamp by its front door, at half of them a lit tree, often presents
      on the step, and garlands (46506) on the south front, the face the camera sees. Two of
      their rectangles were a row short at first and lost their north walls (the playtest found
      one), and Rellekka's yard fence (4262), which runs off some of them, is left out: cut with
      them it was stubs. `check-prefabs.ts` doesn't check a map's own prefabs, so check them with
      a copy of it.
    - **Santa's yard**, north of the square: his hall (the event's own, cut whole), a red carpet
      laid as the event lays it, with Santa at its end, his workshop (Rellekka's longhall, its
      furniture swapped for workbenches against the walls, toy boxes, toys on the floor and three
      toys come to life as props), the post office with a scribe at his table, and sleds being
      loaded from piles of presents.
    - **Round it, about 50 tiles out**: the frozen pond (overlay 33, a pale blue: the first, 535,
      read as dark water at night) with penguins on it and benches and lamps round it, a snowball
      fort, a fenced tree farm, the candy cane farm, a hamlet round a second tree, and Anti-Santa's
      camp. Snowy firs in clumps fill the rest.
    - **Lamps** are the Lantern (11468, Canifis's: a post with a lantern hung from it), lit
      warm in `lighting.locs`. 22570, the first, is a lamppost lying broken. Unturned, its
      lantern hangs east of the post, and it turns clockwise. Canifis hangs every one over its
      path, so these hang over the street, the carpet, the pond, the tree or the way in.
    - **What a phone sees**: a median view of about 34k triangles and the heaviest 102k, inside
      Santa's hall, whose walls alone are about 50k (the committed first map's were 17k and 37k).
      The event's garland is 2,520 triangles, so a cottage has one every 4 tiles, the hall keeps
      only those on its north wall, and the ones hanging down its length (46507, 766 each, which
      from above lie on the floor) are left out. Snow tufts are mostly the lighter ones (42912
      is 330), and the lit tree (46538) is 1,140.
    - **It plays harder for the bot.** On the open snow it kited clear of almost everything (a
      warrior at level 3 with 96 kills at 4:00); in the village the crowd reaches it. With
      everything bought, the warrior, wizard and ranger on 5 seeds went from 4 wins and 2 deaths
      of 15 (a mean of 970 s) to 1 win and 8 deaths (774 s), the warrior dying every run, mostly
      to the naughty helpers' snowballs, from 6:41 on. The Hallowed Night's is 1 win of 15. With
      no shop, all 42 adventurers on 3 seeds went from a mean of 437 s to 329 s.
- **The geese** are scale 0.22: NPC 12597's model is big, and at 0.45 a goose was twice the
  hero's length.
- **The days' lines** are `RunEventDef.message`, a notice that stays up 7 seconds
  (`EVENT_MESSAGE_SECONDS` in `Sim.ts`). Any map's event can have one now.
- **The bosses** are plain `BossDef`s, no `phases`: Jack Frost 2,000 hitpoints on the map (1,500
  his own), the Nutcracker 5,000, and Anti-Santa 9,000. Anti-Santa's three phases are his
  attacks by hitpoints: the coal, presents and sack from the start, the Sleigh Run from 60%
  (`whileHp`), and from a quarter (`enrage.at`) the Blizzard of snow imps and the Snowstorm ring.
  He has no death animation, so he has no `fallSeconds`.
- **Tuned by the bot** against the Hallowed Night, which has the same `difficulty`. The first
  numbers lost every run: the naughty helpers came in rings of 48 and 60 and filled the last
  waves, each throwing every 3 seconds, and Jack Frost took 3 to 11 minutes to kill. The bot
  kites ahead of a boss, and he stopped to cast so often (every 2 seconds, a Frost Barrage of
  three) that he trailed 10 to 20 tiles behind, where every hit went to the crowd in front of
  him. Now he walks at 2.1, casts every 2.6 seconds, barrages two at a time and freezes for a
  second; the helpers throw every 4.5 seconds, for 4, in rings of 24 and 36 and as a share of
  the late waves; and the Nutcracker has 5,000.
- **Presents** (`content/presents.ts`) are a third copy of the pumpkin's code, as section 6
  said. The eggnog is a buff with a look of its own (`look`, the Eggnog's icon), and the sled is
  the Sled power-up, used there and then.
- **Antisanta's coal box** is a win's reward having beaten the Nutcracker, not the Nice List's:
  a Combat Achievement can't give a trophy of its own.
- **Of the first trophies, none goes in `FOUND_PIECE_TROPHIES`.** The Candy cane, the Giant
  present and the Christmas dinner are weapons, which the Wardrobe doesn't dress, and the
  Gingerbread shield's look is sold already under another of its ids: listing them would only
  take that one off sale.
- **Rewards added after the playtest** (section 10's fifth question, answered for one outfit):
    - **The Festive nutcracker outfit**, the Nutcracker's own (hat 27576, top 27572, trousers
      27574, boots 27578), is found-only now: a win having beaten him gives each player the
      first piece they haven't found, in that order, till it's whole. That's a `map` trophy
      with `onePerWin` (`Sim.awardMapTrophies`), so the sim has to know what a save's found:
      `getTrophiesFoundForRuns` (the raid chests' filter, widened) hands it those, solo and in
      a co-op loadout. No roll, so it's the same on every copy. The staff (27580) isn't a piece:
      the Wardrobe has no weapon slot.
    - **It was sold**, so taking it off sale would have taken it away (a found piece is the
      trophy's, and a bought one is dropped as the save loads). `SOLD_BEFORE_FOUND` in
      `save.ts` turns a piece bought before into its trophy as the save loads instead, with no
      new save version: it's what loading does every time.
    - **The Pet penguin** comes with Cold War (300 penguins). No penguin follows anyone in OSRS,
      so the pet is one of the quest's own (NPC 830, idle 5668, walk 5666), as the Chompy chick
      is the Thanksgiving quest's, and its icon is the Clockwork suit (10595), the real Cold War
      quest's penguin costume. The Penguin mask (12428) is sold in the Wardrobe, and a worn item
      as a trophy would take it off sale.
- **The Nutcracker's quest** is Wound Up, 500 toy soldiers: a quest's kill target needs an NPC's
  face for the quest list, and the Nutcracker is a costume.
- **Not written**: Monster diary lore for the new enemies.
