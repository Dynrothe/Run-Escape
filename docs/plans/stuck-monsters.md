# Monsters stuck on scenery

Written on the `feature/dev-tools` branch, from `release-0.39.0`, as a working record: what was
seen, what's been measured, what's been ruled out and what's still to decide. Add to the log at
the bottom as the work goes on, so the next person (or their agent) can pick it up from here.

## 1. The report

In play, monsters were often seen held up by scenery instead of coming at the party, mostly the
bigger-looking ones, in some of the Theatre of Blood's rooms. Room 3 (Nylocas Vasilias, among
Darkmeyer's houses) was the one noticed. This came from a player's run, not from a test.

## 2. How enemies get to the player

- One flow field per hero (`core/world/FlowField.ts`): Dijkstra out from the hero's tile over a
  window round them, with OSRS step rules (`canStep`: walls on a tile's edges, and a diagonal
  needs both straight ways round the corner open). Every walking enemy reads its next tile from it
  (`Sim.ts`, the enemy step: `flowField.getStep`, then heads for that tile's middle).
- The field is worked out for something one tile wide. It doesn't know an enemy's size.
- Moving is done with the enemy's real collision circle (`moveCircle` with `enemy.radius`), and
  scenery that blocks only part of its tile (`ArenaGrid.getSolidBox`) blocks the circle but not
  the field's step. So the field can send an enemy a way its circle can't follow.
- The only way out for one that's stuck is `relocate`, which only happens once it's
  `RELOCATE_DISTANCE` from the player, much further than these were.

## 3. What's been measured

`scripts/dev/stuck-monsters.ts` (see The dev menu in `docs/DEVELOPMENT.md`), every room, 280 s of
each room's waves, 3 seeds, the warrior standing still at the room's start with nothing bought:

```sh
bun run tsx scripts/dev/stuck-monsters.ts --seconds 280
```

| Room               | Stuck (episodes) | Stuck seconds | Mostly                                                    |
| ------------------ | ---------------- | ------------- | --------------------------------------------------------- |
| 1 Maiden           | 0                | 0             |                                                           |
| 2 Bloat            | 0                | 0             |                                                           |
| 3 Nylocas Vasilias | 0                | 0             |                                                           |
| 4 Sotetseg         | 108              | 416           | Mutated bloodvelds, against walls 20-25 tiles off         |
| 5 Xarpus           | 27               | 105           | Vyrewatch and Nylocas Hagios, against walls 7-8 tiles off |
| 6 Verzik           | 58               | 262           | Nylocas Ischyros, mostly in the crowd 6 tiles off         |

What that says, and doesn't:

- **Room 4 is the clearest case.** The same spots on every seed (round 5391-5394, 4523 and 5366,
  4527), in the walled maze of Sotetseg's room, every one of them touching the map's collision.
- **Room 3 shows nothing with the hero standing at its start.** The report was from a moving
  party, so the hero's spot matters: try `--stand x,y` at other places in the room, or play it
  with the dev menu's Stuck monsters view on.
- **The enemies' collision circles are small** (radius 0.35 to 0.45 tiles, under one tile across)
  even where their models are big. So "too wide for the gap" isn't the cause for these, which was
  the first guess. The model's size and the collision circle's size are different things: one
  looking big says nothing about the other.
- Room 6's are mostly "crowd" just past the queue distance: probably the crowd round a hero who
  never moves, not scenery. Worth a look before counting it.

## 4. Ways to fix it (not started)

None of these is chosen yet. Measure first (the table above, then the same after), and remember
whatever changes in `core/` has to stay deterministic for co-op (`fm`, seeded `Rng`,
`runHash.test.ts` unchanged unless the change is meant to move it).

1. **Make the field agree with the circle**: don't step into a tile whose blocked part the
   circle can't pass (a clearance check per tile, worked out with the grid, like `Steps`), or give
   bigger enemies their own field. Fixes the cause; costs some of the tick, which is already mostly
   flow fields (Keeping it light on a phone).
2. **Cost narrow tiles more** in the one field. Cheaper, but only makes it less likely.
3. **Unstick**: an enemy that's made no progress for a few seconds is moved somewhere it can
   reach the hero from, off screen, the way `relocate` does. A safety net, not a fix.
4. **Spawn only where the field reaches**, for enemies spawned into a walled pocket.
5. **Change the room's scenery**. Only that room, and it changes how it looks.
6. **Smarter steering round what blocks it** (an idea, not researched yet): an enemy that's
   pressed on a wall or object picks a way round that object itself (along its edge, to its
   nearer end), rather than only following the flow field or, past the field, walking straight.
   It would cover both the field's blind spots (the Barrows case below) and scenery the field
   steps past. What it costs per enemy, and whether it stays deterministic for co-op, are the
   questions to answer first.

## 5. Rules for the dev tools

Agreed before any were written:

- **Never in a build.** Everything is in `src/game/dev/`, imported only inside
  `import.meta.env.DEV` checks, so the website and apps don't have it at all, not just switched
  off. No dev tool behind a URL flag alone. `scripts/dev/check-dev-leaks.ts` checks a build.
- **One key**: F9 opens the dev menu, and new tools go in its list.
- **Watching never changes the run**: the stuck watch and view only read the sim. The menu's god
  mode, speed, auto picker and room jump do change it, and are off in co-op.
- **Output an agent can use**: the script's `--json`, and `devMode.report()` in the browser, give
  the same shape of data.

## Log

- 2026-12-02: Branch from `release-0.39.0` (first `dev/stuck-monsters`, now `feature/dev-tools`). Added the stuck watch, the dev
  menu (F9: stuck view, speed, god mode, raid room), `stuck-monsters.ts` and `check-dev-leaks.ts`.
  First measurements above. The cause in room 4 isn't confirmed yet: next is to look at its spots
  in the dev menu's view, and to try room 3 with the hero moving.
- 2026-12-02: The dev menu got a proper panel (sections, switches, a draggable header), and an
  Auto picker: level ups, caskets and random events answered as the balance bots do. Their rules
  moved from `simulate-run.ts` and `tombsBot.ts` into `src/game/dev/autoPick.ts`, which the
  scripts import; the bots' output is the same as before on the same seeds (Theatre of Blood and
  Lumbridge with `simulate-run.ts`, a Tombs room with `simulate-tombs.ts`). God mode moved from a
  `?devtools` HUD button into the menu.
- 2026-12-02: Auto play in the dev menu: the balance bot moves the hero in the browser. Its
  steering moved, unchanged, from `simulate-run.ts` into `scripts/game/botSteer.ts`, which the
  script imports. Checked by running the old and new script on the same seeds: the same output
  on the Theatre of Blood (`DODGE=1`), Lumbridge, Ghorrock, the Lassar Undercity, Awakened
  Vardorvis (`DODGE=1 SLOPPY=1`), the Awakened Leviathan (`REACT=0.25`), the gauntlet and the
  Battle for Varrock's Xarth (`LAIR=xarth FARM=60`). The branch is now `feature/dev-tools`.
- 2026-12-02: **The balance bot plays the waves better** (`botMove` in `scripts/game/botSteer.ts`),
  so its sims' numbers move: compare old results only with old code. It gives what hits harder
  more room (and everything more when it's hurt), runs less from shooters, keeps out of what's
  about to explode, goes looking for the nearest enemy when it's well and nothing's on it (to
  1.5 tiles with mostly melee, 6.5 otherwise), values caskets and power-ups over coins over bones
  and food only when hurt, and turns more gradually. Before and after, warrior, wizard and ranger:

    | Map (settings, runs)                  | Survived    | Kills         | Coins         | Caskets   | Stuck       |
    | ------------------------------------- | ----------- | ------------- | ------------- | --------- | ----------- |
    | Lumbridge (5 seeds, 15 runs)          | 511 → 516 s | 1,690 → 1,729 | 268 → 288     | 4.3 → 5.1 | 2.1 → 1.8 s |
    | Barrows (5 seeds, 15 runs)            | 313 → 336 s | 783 → 1,093   | 175 → 199     | 3.1 → 3.5 | 0.1 → 0.1 s |
    | Morytania, `META=max ARMOURY=max` (9) | 776 → 768 s | 5,423 → 4,618 | 1,495 → 1,354 | 8.8 → 9.3 | 3.3 → 2.3 s |
    | Theatre of Blood, the same (9)        | 413 → 629 s | 1,016 → 1,910 | 474 → 1,477   | 4.9 → 9.0 | 0.3 → 0.2 s |

    Barrows had its first win. Morytania is within the seeds' noise (2 runs went the full 17 minutes
    instead of 4). Not changed: `fightMove` (phased bosses) and `DODGE`, which stays opt-in. In the
    browser the hero still turns back on itself often (24 times in 15 s at 2x on Barrows): smoother
    movement is still to do.

- 2026-12-02: **The bot's tuning, measured properly.** `scripts/dev/compare-bots.ts` plays the
  release's bot and this one on the same seeds and marks each number better, worse or within
  noise; `--jobs` runs each adventurer's seed in its own process (all the cores but two), which
  gives the same output as one process (checked on Lumbridge, Ghorrock and the Theatre of Blood,
  and the tool's own report with 1 job and 12) and is about 7 times faster here. The first version
  above (3 seeds) looked worse on Morytania: with 16 seeds, the warrior was the one worse, and
  only for giving hard hitters more room, which kept a melee hero out of its own reach. Its numbers
  are in `tuning` in `botSteer.ts` (BOT_TUNE tries others), set to the best of the variants tried.
  Against the release's bot, warrior, wizard and ranger, 16 seeds each, nothing is clearly worse:

    | Map (settings)                    | Survived    | Kills         | Coins         | Caskets   | Wins  |
    | --------------------------------- | ----------- | ------------- | ------------- | --------- | ----- |
    | Lumbridge                         | 504 → 518 s | 1,684 → 1,743 | 277 → 327     | 5 → 5.8   | 1 → 3 |
    | Barrows                           | 273 → 322 s | 624 → 860     | 129 → 178     | 2.3 → 3.4 | 0 → 1 |
    | Morytania, `META=max ARMOURY=max` | 709 → 787 s | 4,223 → 5,283 | 1,276 → 1,592 | 7.9 → 8.5 | 2 → 1 |
    | Theatre of Blood, the same        | 545 → 589 s | 1,311 → 1,370 | 815 → 911     | 6.6 → 7.1 | 0 → 0 |

    Not every adventurer is better on every number: within the seeds' noise, the Theatre of Blood's
    warrior and ranger lived shorter (606 → 552 s, 531 → 431 s), the Barrows warrior killed less, and
    Morytania had a win fewer. 16 more seeds would say which of those are real.

- 2026-12-02: **Auto play turns smoothly.** The bot's moves are as before, but the browser's Auto
  play turns the hero towards each at most 9 degrees a tick, and turns straight back at once only
  with an enemy within 2.5 tiles (`autoPlay.ts`; the script's runs aren't touched). Headless, 9
  runs a map: sharp turns (over 120 degrees in a fifth of a second) went from 23 to 14 a minute on
  Lumbridge and stayed about 16 on Barrows, and it lived longer on both (452 s and 324 s a run,
  against 409 s and 301 s turning back at once every time). Never turning back at once was
  smoothest (9 a minute) but lived 267 s on Barrows.
- 2026-12-02: **Collisions in the sims.** `STUCK=1` on `simulate-run.ts` records enemies stuck on
  scenery and where the bot was pinned, every run, with hotspots at the end (`stuckReport.ts`; the
  runs are the same with it on: checked). `scripts/dev/sim-report.ts` is everything in one table,
  in parallel, and writes the hotspots for the dev menu's Sim hotspots, which draws them and has a
  Go to each. First look, 4 seeds each, everything bought: the Theatre of Blood loses about 150 s
  of enemies a run to scenery, worst a Feral Vampyre by the fence at 5238, 4366, and a Blood spawn
  pinned 55 s at 5166, 4378; Barrows loses about 1,770 s a run, worst crypt spiders and ghouls at
  3550, 3278 and Loar Shades at 3510, 3322. Those are the places to look at next.
- 2026-12-02: **Barrows' hotspots: enemies the flow field can't see.** Each stuck episode now says
  where the nearest hero stood. At the two worst spots (3510, 3322 and 3550, 3278) every enemy was
  pressed on the same line of scenery for minutes, the hero standing still 15 to 25 tiles away in
  a walled passage. `scripts/dev/flow-reach.ts` shows why: the flow field from the hero doesn't
  reach them, though they do connect, 118 and 94 steps round. That's past the field's 48 tiles
  (`FLOW_FIELD_SIZE` 96 across: the "Enemies only path 48 tiles" trap in
  `src/game/scaperune/CLAUDE.md`), so they take the fallback in the enemy step, straight at the
  hero, into the wall. It isn't their size (0.35 to 0.45 tiles), and isn't room 3's or room 4's
  cause unless those are the same: check them with `flow-reach.ts` too. Ways to fix it are
  section 4's, with one more that fits this exactly: an enemy the field doesn't reach is
  relocated (`Sim.relocate`, as one too far away already is) after a few seconds, or the field
  grows (its cost goes as its area).
- 2026-12-02: **Reported, not fixed.** The Barrows finding stays a finding for now: the game is
  unchanged. Option 6 in section 4 (steering round what blocks it) is the direction to research
  next, alongside relocating an unreachable enemy or a bigger field.
- 2026-12-02: **Every map's hotspots** (branch `analysis/map-hotspots`). `sim-report.ts` on 26 maps
  (the campaign, Act II, the fun and seasonal maps and the Theatre of Blood; not the one-boss fights
  or the Tombs), warrior, wizard and ranger, 4 seeds, `META=max ARMOURY=max`, runs capped at 20
  minutes (`--minutes`, new). `scripts/dev/hotspot-causes.ts` (new) sorts each stuck episode by
  why, from where the hero stood: **beyond** (connects, but past the flow field's window),
  **sealed** (doesn't connect), **wall** (the field reaches it, pressed on scenery), **crowd** (the
  field reaches it, held by enemies).
    - First pass counted enemies that aren't after the hero: the God Wars Dungeon's armies fighting
      each other (`faction`), the Scar's light leeches and Castle Wars' carrier (`flees`), Pest
      Control's spinners (`heals`). The stuck watch leaves those out now (and a faction's enemy
      fighting another's); God Wars went from 15,097 s a run to 1,588, Castle Wars 4,667 to 2,478,
      the Scar 3,888 to 2,513, Pest Control 1,177 to 665, and the maps without them didn't move.
    - Over all maps' sampled episodes: **beyond 41%, wall 41%, crowd 18%, sealed almost none**.
      Beyond is most of the Desert (73%), Kourend (71%), Barrows (86%), Stranglewood (65%) and the
      Grand Exchange (61%), the maps with the most stuck time but the Scar and Castle Wars.
    - Wall and crowd are largely queues: the bot stands for minutes in a one-tile gap (Fremennik's
      2736, 3756), the field brings every enemy to it, and those that don't fit wait, the outer ones
      against the rocks. That's the bot's habit as much as the enemies': a person seldom waits in a
      nook that long. The stuck monsters view at a hotspot (the dev menu's Go) shows which.
    - Stuck seconds a run, most first: Desert 4,197, Kourend 3,478, Scar 2,513, Castle Wars 2,478,
      Fremennik 1,930, Stranglewood 1,920, Barrows 1,767, God Wars 1,588, Varlamore 1,476, Lumbridge
      1,405; the Theatre of Blood 85, the least.
- 2026-12-02: **Fixed: enemies past the field's reach are brought round.** An enemy the flow field
  has had no way from for `UNREACHABLE_RELOCATE_TICKS` (3 s) is relocated, as one left
  `RELOCATE_DISTANCE` behind already is (`Sim.relocate`, to a spot the field reaches), not a boss,
  a stationary or pocketed one, a flier, or one that heals, flees or circles. Deterministic (ticks
  and the seeded `Rng`), and `runHash.test.ts` is unchanged; `core/unreachable.test.ts` fails
  without it. Same 26 maps and seeds as above, before and after: enemies' stuck time **32,392 →
  23,047 s a run** over them all; Desert 4,197 → 817, Kourend 3,478 → 1,924, Barrows 1,767 → 701,
  Stranglewood 1,920 → 1,132, Falador 1,063 → 461, the past-reach share 0 to 7% on every map.
  Maps without any past-reach enemies came out exactly as before. **A trade-off for players**:
  more enemies get to you, so some maps are a little harder (Varlamore 3 wins → 2 of 12, its runs
  851 → 810 s; Karamja and Kourend a win fewer; the Lassar Undercity 600 → 573 s) and some easier
  (Stranglewood 2 → 5 wins, the Grand Exchange 933 → 1,041 s); at 4 seeds a map, much of that is
  luck. What's left is mostly queues at gaps the bot stands in, and crowds.
- 2026-12-02: **Castle Wars' hotspots are by design, and left alone.** What's left there (about
  2,500 s a run) is its two teams (`faction` zamorak and saradomin) meeting at the bridge: each
  comes from its own side, so one queues behind its own front line. The watch leaves out one
  touching the other team, not one queued behind it, so those still count; that's expected, and
  isn't a bug to fix. Read Castle Wars' (and God Wars') stuck numbers with that in mind.
- 2026-12-04: **Merged into release-0.40.0, with two more left where they are.** An enemy
  fighting another army (`faction`, at its `foe`) and a ranger or mage in range of the hero
  (shots go over walls) are busy where they are, as the stuck watch already counts them, so their
  time starts over instead of their being brought round mid-fight (`relocatesWhenUnreachable`;
  `unreachable.test.ts` has both). `hotspot-causes.ts` and `flow-reach.ts` now work the field
  out from the tile the game's does (`fieldTarget`, the nearest open one when the hero stands on
  a solid tile). Sims on release-0.40.0 (`sim-report.ts`, warrior, wizard and ranger, 4 seeds,
  `META=max ARMOURY=max`), before, the PR as written and fixed: enemies' stuck seconds a run
  Barrows 1,417 → 760, the Desert 3,482 → 681, Kourend 4,014 → 1,971 (wins 12, 10 and 5 of 12
  → 12, 10 and 4); God Wars and Castle Wars exactly as before (relocation never fired there). The
  fix came out the same as the PR as written on all five: neither case came up in these runs.
