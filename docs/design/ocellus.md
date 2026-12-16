# Ocellus: the fight's plan

A plan, written 2026-11-30 on the `ocellus` branch, before anything is built. Dynny asked for it
that day. The fixed points in section 1 are his, with his update of the same afternoon: **a fight
of our own, not a copy of the raid's, on a map we build**. Everything else, the attacks and all the
numbers, is a proposal to tune by playtest. The real fight and its cache assets are the
inspiration and the parts bin (sections 2 and 3). The bar is what the earlier fights learnt:
Zachariah's playtests (`justiciar-zachariah.md`, section 1: the player acts and doesn't only dodge,
an attack about every 1.3 s, lots of effects, hitboxes exactly as drawn), Yama's and the generals'
plans (`yama.md`, `varrock-generals.md`), Phosani's principles (`phosanis-nightmare.md`, section
2), real assets before overlays, and a phone under 69k triangles.

Research notes, cache dumps, probes and screenshots are outside the repository, in
`~/assistant/plans/ocellus/` on the build VM (`RESEARCH.md` there lists them).

## 1. Dynny's brief (fixed)

- **A new standalone boss fight: Ocellus**, the final boss of The Fractured Archive, OSRS's fourth
  raid (released 2026-10-20): a Guardian of Guthix trying to ascend and take Guthix's place.
- **The hardest fight in the game so far**: harder than the Awakened four and Justiciar Zachariah.
- **The newest flagship fight.**
- **Map and fight designed together**: the map changes during the fight, and his attacks change the
  map.
- **Unique, not the OSRS fight 1:1, on a custom map** (Dynny's update, 2026-11-30 16:38Z): his
  identity and themes (Guthix, ascension, the void, portals, the archive, the Blade), his models,
  animations, spot animations and locs, and the music are the inspiration. The mechanics and the
  arena are ours.
- **Engine changes are fine** if the plan needs them: plan them (section 11).
- **Music: "Ascension".**

**Ours to tune:** every attack, number and timing below, the hero and their button, the unlock,
the rewards and hard mode. Section 15 asks what most needs his answer.

## 2. What the real fight is (in short)

From the OSRS Wiki's Ocellus and Fractured Archive strategy pages (sources in `RESEARCH.md`).
Four phases on a round platform over the void, for a team (solo: 2,500 hitpoints in phase 1 and
5,250 after):

| Phase | What happens                                                                                                                                                                                                                                                                                                      |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | He walks quadrant to quadrant throwing earth (orange) and water (blue). At each stop he gathers energy through seven cracks the team blocks by standing on them; then a slam. At 66% he gathers four times from the middle and releases what wasn't blocked. Four censers give one boon each.                     |
| 2     | The room is split into quadrants by orange and purple portals: purple ones fire, where the orange ones cross is safe, and an orange one carries the team to the next quadrant. The Blade stores damage done to it, and he takes half of it.                                                                       |
| 3     | He wields the Blade and breaks the room into four diagonal quadrants, with floating rocks to jump between them. He chases a tank, sweeps, spins void, floats and erupts the floor (Untether), and sends void bombs (Rift, Siphon, Augmenter). At 75, 50 and 25% he destroys the quadrant you're on: stay and die. |
| 4     | The last platform. He turns the floor round him to void and deflects one style, then the other; tears half your hitpoints into a soul fragment to fetch back; and drops void chains on your tile every 1.2 s.                                                                                                     |

The Archive's music changes as he takes up the Blade: "Ascension" (track 894, Artur Baryshev, 7:05)
plays from phase 3, in place of "Artifacts of Old".

## 3. What we take, and what's new

| Taken from OSRS (inspiration or assets)                                                                                                     | Ours                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Ocellus himself: his three forms, every animation, spot animation and his voice lines' tone                                                 | Every attack's shape, timing and counterplay, and how the four phases are built                                                               |
| A round Guthixian platform over the void; the octagon and its compass-rose floor                                                            | **The Archive's Heart**, a ScapeRune arena of our own: the platform, four island stacks off its corners, the lower Archive seen through holes |
| Portals, orange and purple                                                                                                                  | **Gates** (orange, ours to use, to the islands) and **rifts** (purple, his, that his volleys and your bolts pass through)                     |
| The Blade, and his lost arm                                                                                                                 | **The Blade refuses him**: in phase 2 it stands in the floor, charged by your bolts and his own volleys, and throws him off when it's full    |
| A room destroyed quadrant by quadrant                                                                                                       | **You choose what he destroys**: Unleash breaks the quadrant you're standing on, and your Anchor can hold it                                  |
| A soul fragment to fetch back                                                                                                               | Flung across the gaps or onto an island, so fetching it is a crossing                                                                         |
| Void chains crashing on your tile                                                                                                           | Kept close to the real, as phase 4's footwork                                                                                                 |
| The six Guthixian artefacts in the room's hall (Fresnel casing, Chainlinks, Fragment, Mask, Anchor, Lantern)                                | **The Anchor** is the fight's button; four of the others are boons on the islands, which he devours as he climbs                              |
| Ascension crossbows, the raid's own weapon                                                                                                  | The hero's weapon (section 6)                                                                                                                 |
| The final platform                                                                                                                          | **Ascension is the clock**: in phase 4 he rises, the floor falls ring by ring, and only the Anchor drags him down                             |
| Dropped: tanks, prayers and style switching, censers, energy cracks, Untether, Void Spin, Insolence, void vines, deflects, the team scaling |                                                                                                                                               |

The real fight is a team's and a prayer-switcher's. Ours is one player on the move, so everything
that asks for a second player or an overhead prayer is gone, and what's left is redone as
something to read on the floor and something to do about it.

## 4. Shape

|             | Zachariah (`zachariah`)           | Awakened four (Act II)           | **Ocellus**                                                      |
| ----------- | --------------------------------- | -------------------------------- | ---------------------------------------------------------------- |
| Who         | The Saradominist                  | Each map's adventurer            | **The Archivist**, a Guthixian with Ascension crossbows (6)      |
| Danger from | The court's statues, him up close | Him and his map's rule           | **The floor itself**, which he takes away, and him               |
| The button  | Smite                             | Chop, Blackstone, Kindle, Shadow | **Anchor**: holds the floor, binds him, drags him out of the sky |
| Phases      | 3, a kneel between                | 3                                | **4**, each a new place to stand                                 |
| Length      | 4-5 min for a person              | 1:34-2:27 for the careful bot    | **5-7 min for a person** (section 9)                             |
| Music       | Blade of Forgotten Justice        | Blood Rush and the others        | **Artifacts of Old, then Ascension** from phase 3 (section 10)   |

## 5. The arena: the Archive's Heart

A ScapeRune recipe (`scaperune/maps/archiveHeart.ts`, recipe `ocellus`) on one map square, built
from the Archive's own kit but laid out by us. The real room (map square 64,88, level 1) was looked
at for its parts and look, not cut: it's a plain octagon on a corridor, made for a raid team.

### 5.1 Layout

_Since build G (5.4) the platform is the real Archive's slices and straights round a plateau of our
tiles, 31 across; the octagon below is the first build's._

```
                N
     [NW island]       [NE island]        islands: 7 x 7, shelves round their back
          \  gate     gate  /            gates: one on the island, one on the rim
           .-----------------.
         /    NW   |   NE     \           the platform: an octagon 27 across
        |          |           |          seams: N-S and E-W, 2 tiles of floor that
     W  |-------[HEART]--------|  E              fall at phase 3 (stepping stones stay)
        |          |           |          the Heart: 5 x 5 in the middle, the last floor
         \    SW   |   SE     /
           '--------+--------'
          /  gate   |   gate  \
     [SW island]  bridge  [SE island]     the bridge: the way in, which falls behind you
                    |
                  start
```

- **The platform**: an octagon 27 tiles across, its floor a `FloorDef` of the Archive's Guthixian
  floor tiles (locs 63207 and 63224, models of 16 and 22 triangles: cheaper than the Wardens' 52 a
  slab) in grey with the purple compass rose of the real room's floor laid through it, eight spokes
  from the Heart to the rim. The rose is the room's own look, not a mechanic painted on: but the
  Rending Charge (7.1) runs down its spokes, so a player learns to read it. Section 14 has the risk.
- **The Heart**: a 5 by 5 dais in the middle (the real room's centre piece, 62955), solid until the
  very end. The Blade rises from it in phase 2.
- **Four quadrants** (NE, NW, SE, SW), each a floor `group`, split by **seams**: the N-S and E-W
  lines from the Heart to the rim, two tiles wide. The seams are floor until phase 3. Two
  **stepping stones** per seam (2 by 2, at 6 and 10 tiles out, drawn as the jump platforms,
  62686-62690) stay when they fall.
- **Four gates**, one on each diagonal face of the rim, each paired with a gate on its island
  (section 8). Dormant (62684, unlit) in phase 1, open from phase 2.
- **Four islands**, 7 by 7, 4 tiles of void off each corner, with the Archive's shelves (62777,
  62778, fallen 62781) round their back edge and a plinth with one artefact (62964-62969) in the
  middle. They're out of his reach, but not out of the fight (section 8).
- **The bridge**: 3 tiles wide from the south rim to the start, as the real room's entrance is. It
  falls behind the player as the fight starts (the seal).
- **The rim**: the Archive's roots (62769, 62770) on the eight corners and its four braziers
  (62894, 62895) between, lit. No wall: the edge is a drop into the void, as the Owl's Court's is
  (`look.edge` null).
- **Below**: black void, and 65 to 125 under the floor, **the lower Archive**: shelves, roots and
  a faint purple glow (map-depth.md, Part 2's "black void with a lit ledge below"). Only seen
  through holes in the floor, so it costs a phone nothing until the floor goes (`FloorDef.under`
  draws only what's near a hole).

**Built as** (step 2, 2026-11-30), `scaperune/maps/archiveHeart.ts` (the map, squares 90 to 92 by
80 to 82, the arena square 91,81) and `content/archiveHeart.ts` (its `FloorDef`, lights and the
fight's reads):

- **Everything walked on is the floor** (`MapDef.floor`): the platform, the bridge and the islands,
  one `FloorDef` over a pit as the Wardens' is (`digFloorPit`), laid out from an ascii map the recipe
  writes (`ARCHIVE_HEART.ascii`, one character a tile, `ARCHIVE_CHARS` saying what each is). Groups
  for the fight to act on: `heart`, `quadrant_ne`/`nw`/`se`/`sw`, `seam_n`/`e`/`s`/`w` and `seams`,
  `stones_n`... and `stones`, `island_ne`... and `islands`, `bridge`.
- **The seams are 3 wide, not 2**: 2 doesn't sit in the middle of a platform 27 across with a Heart
  5 across. So each **stone** is the seam's width by 2 along it, at 5-6 and 9-10 tiles out from the
  middle, drawn as the jump platform (62686) a tile. A stone spans its seam, so once the seam falls
  it's a crossing between the quadrants either side (no jumping).
- **The rose** is the seams and the two diagonals, one tile wide, in a muted purple (the floor tile
  recoloured, hue 50); the rest is the tile (63207) and a shade darker, turned at random.
- **The Heart** is the real room's centre piece (62955) as a 5 by 5 slab, `solid`. Its model is a
  column six tiles tall with the dais on top (the loc lowers it): drawn 6 down, so it goes down into
  the pit, seen only once the floor round it goes.
- **No braziers on the rim**: they stand on the islands' outer corners (one each, lit), with a shelf
  (62777, 62778) along each outer edge, so the islands are the lit ones. The rim has the roots
  (62769, 62770) at its eight corners, hanging over the void. The island's scenery tiles are floor
  of type `pillar` under map locs on the bridge's level, so they block and stop shots. **The
  plinths and artefacts aren't placed yet** (step 9: they're walked onto).
- **The gates** are the orange portal (62684, `QUADRANT_WALL_INACTIVE`; the purple 62685 is the
  active one) laid diagonally (type 11), in the void just off each diagonal face and off each
  island's inner corner, facing each other across the gap; each has a mouth, the floor tile in
  front of it (`ARCHIVE_HEART.gates`, `ARCHIVE_GATES` in world tiles). Inert scenery until portals
  (step 5), which will likely want them drawn by the fight, lit and animated.
- **Nothing under the floor yet** (`FloorDef.under` unset): nothing falls until his attacks do, and
  the lower Archive is step 10.
- **Lit**: ambient 0.72 with a faint violet, a brazier light on each island, the Heart's green
  pulse, and the void's purple in each gap between rim and island.
- **Open by default**: `fight.requires` is now optional (`isMapUnlocked`). Solo (`fight.solo`).
- **Ocellus** stands on the Heart as a placeholder (npc 16674, idle 14804, speed 0, 16,000
  hitpoints) with one stand-in attack, Earth as a plain 3 by 3 blast (the fight-map test asks every
  boss to attack): step 3 replaces it.

Lit (`MapDef.lighting`): the braziers, a faint purple from every hole in the floor (more holes,
more void light: the room darkens and purples as he wins), Ocellus's own glow, the Blade's light in
phase 2, the gates' orange.

### 5.2 How the map changes, phase by phase

| Phase                | The map                                                                                                            | What changes it                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Start                | Whole platform, the bridge, dormant gates, four lit islands                                                        | The bridge falls behind you as his intro ends                                                                   |
| 1, the Keeper        | Whole platform; tiles crack and fall where his earth lands, and come back                                          | Earth bolts crack a tile (falls 3 s later, back 10 s after); the Rending Charge weakens the spokes it runs down |
| 1 → 2                | The Heart splits open, the gates light, the Blade rises from the Heart                                             | His transformation (14837); the Blade's root fire (4281)                                                        |
| 2, the Blade         | The Blade in the middle; its hand sweeps the platform; rifts open and close; gates open to the islands             | The hand scars where it's crossed; he devours an island you stay on too long                                    |
| 2 → 3, the Sundering | The seams fall: four quadrants on their own, crossed by stepping stones, gates and the Heart. Two islands crumble  | His P2 → P3 (14878, 14881): the Blade's first swing                                                             |
| 3, Unbound           | Quadrants are lost one at a time, the one you stood on; stones are shattered and come back; the void shows through | Unleash drops your quadrant unless it's anchored; Cleave shatters the stones it crosses                         |
| 3 → 4, Obliteration  | Everything but the Heart and two rings round it falls. The other two islands go                                    | "Run.", and the floor falls from the rim in over 4 s                                                            |
| 4, Ascension         | A disc of floor, smaller every 12 s; he hangs above it                                                             | The void eats a ring from the edge; your Anchor pulling him down puts a ring back                               |
| Victory              | The floor rebuilds outward from the Heart, shelves rise on the islands again                                       | His death (14872, 4274-4276); the Blade falls into the Heart (4280)                                             |

Every tile that falls goes the way the Wardens' floor does: warned (its tremor and the light in
its seams), then gone, and whoever was on it is put on the nearest floor and hurt
(`ArenaFloor`, `Hero.drag`). The floor never cuts the player off from the Heart (`drop.islands`
false) until phase 4, where the disc is all there is.

### 5.3 The arena rework (2026-12-01)

Dynny's playtest: "The map feels very simple." He approved the plan: the real Fractured Archive's
crumbling pieces on a richer terrain of our own. The fight's structure (the Heart, four quadrants,
seams and stones, four islands and their gates, the bridge, phase 4's disc and rings) is as it
was, so its logic and tests hold.

**The collapse pieces, looked at first** (in the game, on this map, with a throwaway hook:
`~/assistant/plans/ocellus/collapse-findings.md` and `shots-build-f/collapse-test/`). The
"5 by 5 rubble chunk" (4331 to 4333) isn't rubble: it's the void's purple cracks bursting over a
5 by 5 area, empty at its first frame and full at its last (1.2 s), with longer rays on 4332 and 4333. 4334 is a ring of rubble and dust kicking up (2.6k triangles). The cracks (62703 to 62705)
are dark purple splinters about a tile across; the debris (4346 to 4348) chips of the floor falling
from above. The Unleash "wedge" (4317 to 4320) is the raid's diagonal void surface, its middle cut
out, so it doesn't fit our quadrants and isn't used. Nothing in the raid is the floor itself
breaking: it drops its tiles under these effects, and so do we. Every piece sits on its base at
the floor's top, its middle its pivot, so the tiles stay through the warning and drop at the
burst's last frame.

**Built as**, `scaperune/maps/archiveHeart.ts` (`levelAt`, `ARCHIVE_HEART.levels`) and
`content/archiveHeart.ts`:

- **The plateau and the dais**: everything within 6 tiles of the Heart (each way) is one level,
  so the phase 4 disc, the Hand's crossing near the Heart and the Blade's line are as they were
  to walk. The Heart stands three quarters of a tile over it, up stairs on all four sides (a ramp
  tile each, `FloorDef.levels` ramps) with a landing at each corner, so it's walked round as one.
- **Broken slabs**: past the plateau the north quadrants are a slab half a tile higher and the
  south ones half a tile lower, so the room rises to the north as the camera likes. The seams east
  and west run out at the plateau's level, causeways between them. Each slab meets the plateau
  and the causeways by a ramp all along its edge. A terrace 10 tiles out north and south is higher
  still (north) or lower (south), up a ramp along it.
- **Ragged edges**: tiles on the rim, and here and there one in, broken off (never a seam's, a
  gate mouth's or a terrace's), mirrored east to west.
- **Ruins**: one of the Archive's pillars (63200, 752 triangles, four tiles up and six down into
  the void) on each quadrant, 4 out and 8 north or south, a floor `pillar` drawn by the floor.
- **Walls**: the real room's straight wall pieces (62927, 62928, 3 by 11, 770 triangles) along
  the north face on the void a tile out, and sunk 2 tiles along the east and west faces so they
  don't loom (the map's ground raised or sunk under them).
- **The islands** are stacks at their own heights (the map's ground: north-east 2.25 tiles up,
  north-west 1.5, south-east half a tile down, south-west a tile down), their shelves, braziers
  and gates with them.
- **The void**: rubble adrift in it round the floor (`FloorDef.drift`, the gap's jump rocks
  62686 to 62690, 2.5 to 8 tiles down, bobbing), and the lower Archive drawn past the rim from the
  start (`below.round`), not only through holes; both only near the camera.
- **The real tile locs**: the floor was already the Archive's tile loc (63207); the plainer one
  (63224) is now mixed in, as the real floor has both.

**Every fall uses the real collapse** (`FloorDef.collapse`, drawn by `FloorView.drawCollapse`
from the floor's own falls; the sim never reads it). Blocks are 5 by 5 from the Heart's
south-west corner. Six or more of a block's tiles going within the same half second go as a
block: its crack opens across its middle through the warning, the void's burst (4331, or 4332 and
4333 when 60 or more tiles go at once) grows over it to be full as the tiles drop, and the rubble
(4334) and the debris (4347) play as they go, at the nearest block going. The tiles fall as
before, turning, with their chips. The four nearest blocks within 12 tiles are drawn so, on a
phone too. So an Unleash's quadrant goes as four whole blocks and the part blocks of its edges, the
Sundering's seams and Obliteration's rings as the blocks they cut through; a tile on its own (his
earth, a spoke's second crack, a chain) keeps the floor's own crack and fall. The rebuilds (his
death, an Earth tile back, a stone) come back up as before, at their heights.

**How the terrain plays**:

- **Ramps are the chokes once the Archive breaks.** Before the Sundering everything's joined by
  ramps (but the terraces, up their own ramps), so the dodges of phases 1 and 2 go any way. Once
  the seams fall, the stones and the Heart's stairs are the only ways between the quadrants, and a
  quadrant reaches the Heart by its two stairs and its landing. Ledges count in the floor's pieces
  (`ArenaFloor.ledgeBetween`), so nothing that splits the floor across a ledge is allowed to fall,
  and Unleash's cut-off follows the ledges.
- **The ruins are cover.** A floor pillar already stopped your bolts and his water; it now stops
  his rifts' bolts (`FloorDef.pillarsStopBullets`) and the Blade's hand (`Sim.handReach`): what's
  behind a ruin from the Heart is in its shadow, and the hand's strip is drawn only to the ruin, so
  what's drawn is what's hit. A spoke stops at a pillar too, but the ruins stand between the
  Rending Charge's spokes, off the diagonals the gates are on (on them, they stood in every test's
  and the bot's way), so in this fight they don't.
- **Never trapped**: check-maps, `floorLint` (in one piece but the islands, all of it reached from
  the start over ramps), the arena's and the fight's tests (the floor never cut into more pieces,
  the Heart always reached) pass. Tests that walked straight at the Heart now walk up its stairs.
- **Not done: "the void eats the lowest slabs first" in phase 4.** The disc is on the plateau, one
  level, so there's nothing lower to take first. A disc of steps (its outer ring lowest) was the
  plan, but the ledges between them cut the chains' and the Beam's dodges; its rings go by radius,
  as before. The rest of the room, outside the disc, falls at Obliteration from the edge in.
- **Tried and dropped**: the first cut had ledges between each slab and the plateau, with three
  wide ramps, and terraces with three ramps each. The careful bot won 3 of 100 (from 50%) and the
  reacting bot 0 of 200, nearly all of them dying in phase 2 to the Hand and Rift Volley: the
  bot's dodges ran into ledges (a person's would too, near the rim). Taking the heights out one at
  a time: none at all, 43%; only the raised Heart, 25%; no terraces, 15%. Ramps all along the
  edges, the causeways level and a step of a fifth of a tile walked up as one (`FloorDef.step`,
  where ramps that don't line up meet) brought it to the numbers in 9.

### 5.4 The real slices (build G, 2026-12-01)

Dynny's "Do it" to the prototype (`~/assistant/plans/ocellus/proto-findings.md`): the arena is now
built from the Fractured Archive's real floor pieces, as its recommendation said. The fight's
structure (the Heart, four quadrants, seams and stones, four islands and their gates, the bridge,
phase 4's disc and rings) is as it was.

**Built as**, `scaperune/maps/archiveHeart.ts` (the layout), `maps/archiveSlices.ts` (the real
room's kit, written by `scripts/cache/ocellus-slices-layout.ts` from the cache) and
`content/archiveHeart.ts`:

- **The quadrants are the real slices**: each is the real room's two slices (9 by 12, 87 tiles,
  round outer rim) and its three collapse pieces, moved as one unit 2 tiles out along its
  diagonal, so the disc (5.5 round) is clear of them. **The seams are the real straights** (3 by
  11), moved 3 tiles out to start past the plateau, with our tiles from them in to the Heart's
  stairs (a seam is 9 tiles of ours and the straight's 30). The two stones per seam (at 8 and 12
  out) are the jump rocks on the straight, so they stay when it goes.
- **Our tiles**: the Heart's dais and stairs as before; a plateau round it, 5 out each way but
  where the slices are (the disc is all ours, a test says so); and an **apron** of two tiles each
  side of a straight, between it and the slices, the quadrant's. The arena is 31 across now (27
  before), the islands 5 off the rim's tile on the diagonal (four void tiles between, as before), the bridge up to the south straight's
  end. The real walls round the rim are gone (they're the straights now); the roots stand by the
  straights' ends.
- **Heights**: the north quadrants and straight a fifth of a tile over the plateau, the south ones
  a fifth under, the east and west straights at its level (causeways) with their aprons ramps up
  or down to the slices: every step a fifth of a tile or less, so there's no ledge anywhere till
  the seams fall (build F's lesson). Build F's ±0.5 slabs and terraces don't fit: the slices are
  flat, and they meet the plateau directly at their inner corner. The Heart's dais is as it was.
- **The ruins** stand on the slices (5 out and 9 north or south), no tile under them.
- **How each fall maps**:
    - **Unleash** takes the whole quadrant group: the slices play the real collapse (all three
      pieces gone as the tiles go), its aprons and plateau quarter fall as our tiles under build
      F's blocks (crack, burst, rubble, debris).
    - **The Sundering**: our seam tiles go at 4.6 s (as before); the straights one after another
      round the Heart, 0.4 s apart from 4.6 s (north, east, south, west), each its first band,
      then its second and third 0.3 and 0.7 s later, as the real collapse runs out from the Heart;
      a straight plays CRACKING_IDLE through its warning and CRACKING_COLLAPSING as it goes.
      Never a shorter warning than before; all of it inside his 7.4 s change.
    - **Obliteration** (`FloorDef.units`): a slice or straight goes whole, at the latest any of its
      tiles would have by the rim-in fall (never sooner), its outer pieces' tiles 0.3 s after its
      inner one's, shaking from the threshold's start (about 5 s); our tiles go from the rim in as
      before.
    - **Small drops stay on our tiles**: the slices and straights are `reinforced`, so Earth's
      `dropUnder`, the spokes' `rend` and the Anchor's hold leave them (a test). His earth and the
      Rending Charge crack and drop the plateau, aprons, seams' tiles of ours and the stones; on a
      slice they only hurt. Nothing drops part of a quadrant now (Unleash was already whole).
    - The **rings**, the **islands** and **Cleave's stones** are our tiles, as before.
- **The warning**: through its warning a piece rattles more as it comes (0.02 to 0.09 tiles),
  sags, and pulses with the void's purple (the floor's `glow`), quicker and stronger to the end,
  under build F's cracks and bursts (which draw over it as over tiles). A straight has its own
  cracking.
- **Bridges**: the aprons are the quadrant's, so they go with it; the stones are cut off and go
  with it as before (Unleash's cut-off); the start's bridge falls at the seal.
- **The rebuild** at his death plays each piece's fall backwards, up out of the void and together
  again as its last tile's back (draw only, no cost).
- **A boss is never put on an island**: a quadrant he stood on falling put him on the nearest
  floor, which on the bigger quadrants was its island, out of reach (a `GOD=1` seed stalled 14
  minutes). He goes to the nearest standing floor that isn't one of the gates' islands.
- **Reach**: the Hand reaches past the straights' ends (16), the spokes 17, his step round the rim
  at 12 out (10.5 before).

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`, nothing of his retuned):

| Bot (seeds)                  | Build F       | Build G                                                       | Target    |
| ---------------------------- | ------------- | ------------------------------------------------------------- | --------- |
| `GOD=1` (20)                 | 20 wins, 5:27 | 20 wins, **5:21** (4:52 to 5:56); phases 79, 67, 110 and 70 s | 4:30-6:00 |
| Careful (200)                | 22.5%         | **37.5%** (75; 3 die in phase 2, 115 in 3, 7 in 4)            | 15-25%    |
| Reacting, `REACT=0.25` (300) | 1.0%          | **1.3%** (4; 124 die in phase 2, 162 in 3, 10 in 4)           | 1-3%      |
| `ANCHOR=never` (30)          | 0             | **0**                                                         | 0         |
| `HARD=1` careful (300)       | 5% (build E)  | **2.7%** (8)                                                  | ≤ 3%      |
| `HARD=1` reacting (200)      | 0 (build E)   | **0**                                                         | 0         |

**The careful bot is out of its band again.** On the level slices it hardly dies in phase 2 (3
of 200, 26 on build F's ledges; the Hand and Rift Volley did a third of the damage they did), so
more of them reach phase 3 and 4. It's also jumpy: the same layout read 32% before the Sundering's
straights went round the Heart in turn, and 41.5% with the islands a tile further out (a tile in
changed nothing; they stay where build F had them). Tried and dropped, each moving the careful bot
a little and the reacting bot down: the Hand at 35°/s (careful 31%, reacting 1.7%), his phase 3
walk 3.4 (31.5%, 1.0%), Cleave 14 and the void bolt 7 (29.5%, 0.7%). As before, a person should
land between the bots; the playtest decides.

**Phone** (`frameProbe` at 844 × 390, the phone's camera, one sample each): at rest 42k (build F
41k), a pair of Rending Charges 52k, phase 2's rift 57k; the Sundering 65k as the straights crack,
**70k to 77k as they collapse** and 74k just after, from beside the south straight (58k elsewhere
on the broken floor); an Unleash's quadrant through its warning, burst and fall 63k to 67k;
Obliteration 66k to 68k; the disc 39k; his death's rebuild 46k to 52k. **The Sundering is over
the 69k budget**: the slices in view are 16k of it (one sample: 58k without them), the rest is
phase 3 as build F had it (59k). What brought it from 88k: a cut model is culled by the faces it
still draws (the slices' rock 12 tiles down had kept all eight in every frustum: 51k at rest
before), a falling piece is drawn only 0.6 s after its last tile goes (`FloorDef.piecesFall`, and
as long before it's back), the four straights collapse round the Heart 0.4 s apart, and the lower
Archive is one piece to every 7 by 7. Not tried: drawing the slices only on a desktop.

**Tick** (`Sim.step` timed on the real map): 0.1 to 0.2 ms on average through every phase; at
their peaks the Sundering 1.5 to 3.3 ms, an Unleash's quadrant falling 3 ms (8.6 ms before a
fallen boss's free spot asked its tile's test first), Obliteration 1 to 2.3 ms, the rebuild 0.2
ms; one-off 27 ms as he rises (not the floor's).

## 6. The hero: the Archivist

A fight adventurer (`CharacterDef.only: "ocellus"`), never in the roster, as the Inquisitor and the
Saradominist are. Guthix's vestments (mitre 10454, robe top 10462, legs 10466, cloak 10448) and
**Ascension crossbows** (34681), the raid's own two-handed pair, new to the game as a weapon:

- `kind: "missile"`, fired left and right in turn (player seqs 15113 and 15115; ready 15110, walk
  15111, run 15112), bolts as spot animation 4437 (its model, 3135, is to be checked by eye: it may
  be an older bolt the new one reuses).
- A ranged hero against a boss who chases in phase 3: kiting is the play, and **bolts pass through
  portals**, which phase 2 is built on.
- Moves 20% faster (as the Inquisitor), so 4 tiles a second. Tuned, like the Awakened, at the shop's
  every upgrade (`META=max ARMOURY=max`), with **every hit through armour** (`MapDef.hits`,
  `OCELLUS_HITS`). The numbers below take 50 hitpoints as a full save's.

**Built as** (step 1, 2026-11-30): the Archivist (`characters.ts`, `only: "ocellus"`) wears the
mitre, robe top and legs, cloak and stole (10472), and moves 20% faster; hitpoints are the
tuning's. The crossbows are `ascension_crossbows` (`weapons.ts`, `pickOnly` until the reward step
unlocks them for other runs), fired left then right (`WeaponDef.alternateSeq`, new: the sim takes
turns between `playerSeq` and it, both share the run pose, frame 7). Their stance is the pair's own
ready and run (15110, 15112, `stances.ts`). **The bolt** is the Ascension bolts' item (34684), drawn
3x and turned as every crossbow's bolt is (`PROJECTILE_ITEM_LOOKS`): 4437 is the right flight graphic
by name (`ASCENSION_CROSSBOWBOLT_TRAVEL`) and in the bolts' teal, but it's the plain bolt model every
crossbow's flight graphic is (3135, like 27, 1181 and 1468), and a few pixels long from the game's
camera. The seqs name no sound: the Armadyl crossbow's (2707) stands in. Five levels, the fight at
the fifth; the numbers are placeholders for the `GOD=1` tuning. A dev map to fire them on:
`scaperune_ascension_range` (the Wardens' room, chickens and goblins).

**Anchor** (`MapDef.fight.ability`, Space / the pad's bottom button / the big touch button). The
Guthixian anchor from the real room's hall (loc 62968, 284 triangles), thrown down where you stand,
for 6 s, every 10 s:

1. **It holds the floor**: no tile within 2 of it falls while it stands (it cracks instead). In
   phase 3 a quadrant with an anchor in it survives Unleash, cracked (7.3).
2. **It binds him**: if he's within 4 tiles as it lands (5 while his guard's down), its chain
   (Ocellus's entangle, 4290-4292) catches him: stunned 2.5 s, guard down, double damage. Then 8 s
   when it only drops his guard (Zachariah's `stunGrace`, so it can't lock him).
3. **It drags him down**: in phase 4, from up to 5 tiles under him, it pulls him out of the sky for
   4 s (7.4), and the ring the void last took comes back.

One button, three uses, all about the floor and holding him to it: Guthix's balance against his
climb. A press too soon is held 0.3 s, as Smite's is.

**Anchor, built as** (step 4, 2026-11-30): `OCELLUS_ANCHOR` (`content/archiveHeart.ts`), a
`FightAbilityDef` with `anchor` (`Sim.fireAnchor`). Thrown down where you stand whether he's near
or not, every 10 s, standing 6 s: the anchor loc (62968) drops onto the floor and sinks back
into it, with a faint green ring of what it holds. No tile whose middle is within 2 of it falls
while it stands (`ArenaFloor.hold`): one that's shaking to go when it lands is kept, and one asked
to fall meanwhile isn't; both crack instead, and a cracked tile falls sooner next time. Ocellus
within 4 of it (from his middle) as it lands, or 5 while he's spent, is caught by its chain (the
entangle's loop, 4291, laid from the anchor to him): stunned 2.5 s with his guard down, then 8 s
when the chain only drops his guard (`guard.stunGrace`, "You cannot hold me!"). It does no damage
of its own. One anchor of yours at a time. The drag-down (use 3) is phase 4's. The HUD's button is
the Anchor item's icon (32232: none of the hall's artefacts is an item), and its hint has its own
words (`FightAbilityDef.guideText`): "The Anchor holds the floor round it, and binds Ocellus if
he's close. Press Space to throw it where you stand." Guard down, it pulses "Guard down! Get
close!" as Smite's does.

## 7. Ocellus, phase by phase

Hitpoints **16,000** to start (section 9). Phases by hitpoints (`BossPhasesDef` without totems),
each threshold a pause of 2.4 s in which he's untouchable and the map changes, with the boss bar a
full bar a phase (`barPerPhase`):

| Phase         | Hitpoints | His form                          | An attack every                  | New to read                                    |
| ------------- | --------- | --------------------------------- | -------------------------------- | ---------------------------------------------- |
| 1, the Keeper | 100-72%   | Hooded, robed (npc 16674)         | 1.2 s                            | Earth, water, the spokes                       |
| 2, the Blade  | 72-44%    | Rooted arm, reaching (16675)      | × 0.9 (Blade's on its own clock) | The hand, rifts, the Blade's charge, the gates |
| 3, Unbound    | 44-14%    | The Blade in a root arm (16677)   | × 0.85                           | Slash, Cleave, Unleash, Siphon, void entities  |
| 4, Ascension  | 14-0%     | The same, risen (idle high 14841) | × 0.8                            | The rings, chains, the beam                    |

He reaches anywhere on the platform with his spells, so there's no leash; in phase 3 he walks after
you (3 tiles a second, slower than you) and his melee reaches 3 tiles.

Each attack below gives its tell (what's in the world), its hitbox (what's drawn is what's hit),
the counterplay, what it does to the map, and a number to start from. Damage is out of a full
save's 50 hitpoints, through armour.

### 7.1 Phase 1: the Keeper

He keeps the Archive as he always has, still believing it. He stands off, teleports round the rim
and casts.

| Attack             | Tell                                                                                               | Hitbox                              | Counterplay                                    | The map                                                                 | Damage | Warning      |
| ------------------ | -------------------------------------------------------------------------------------------------- | ----------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------- | ------ | ------------ |
| **Earth**          | Orange bolt (4231, 4232) arcs from his hand to where you stood; the tile glows as it lands         | 1.3 tiles round the tile            | Keep moving                                    | That tile cracks, falls 3 s later and comes back 10 s after             | 5      | 0.9 s flight |
| **Water**          | Blue bolt (4228-4230) fast and straight at you                                                     | 0.4 radius                          | Step aside as it leaves his hand               | Pushes you 1.5 tiles: off a cracked tile, or over an edge into the drop | 4      | 0.7 s windup |
| **Rending Charge** | He charges (14809, 4260); four spokes of the rose light from him (4236-4259), straight or diagonal | 1.6-wide strips from him to the rim | Stand between spokes, 3 or more tiles from him | Tiles on a lit spoke go fragile; lit again, they fall                   | 9      | 1.3 s        |
| **Keeper's Step**  | He's gone in a flash (14812, 4266) and back on the rim's far side (14813, 4267)                    | None                                | Turn and find him                              |                                                                         |        |              |

From 85% the Rending Charge comes as a pair (straight, then diagonal 0.6 s later): the pockets
between are 22.5° wide, wide enough only 3 tiles or more from him, so close in isn't safe.

**Fighting back.** A Rending Charge that catches no one leaves him **expended** (14810): his guard's
down 2 s, double damage, gold. The Anchor binds him from 4 tiles, so the play is to stand at 3 to 4
tiles between two spokes, throw the anchor as the charge goes off, and shoot him through his stun.
His earth cracks the floor round you; your anchor stops it falling (a ring of 2), so it's a shield
too.

**Built as** (steps 3 and 4, 2026-11-30), `content/archiveHeart.ts` (`OCELLUS_ENEMIES`,
`OCELLUS_ANCHOR`), tested in `core/Ocellus.test.ts`:

- **The intro**: the Hooded Figure (16672) is Ocellus's own model (62668, 62669) under another
  name, so there's nothing to swap: he stands on the Heart and plays his transformation (14814,
  4.2 s) through a 5 s intro (`BossIntroDef`, `atMiddle`, `holds`, `faces`), the player held on the
  platform two tiles in from its south rim (`OCELLUS_START_DISTANCE`, 11), not on the bridge. As
  it ends, his first phase's opener, **the seal** (a ground attack with no marks, its `floor` a
  `drop` of the `bridge` group), shakes the bridge for 3 s and drops it, never to come back
  (`rebuild: 0` on its tiles). A boss fought by its hitpoints now begins its first phase with that
  phase's `opener`, as it does each later one.
- **Earth**: a blast at where you stood, 1.3 round it, damage 5, 0.9 s, his bolt (4232) seen in
  flight the whole of it (`BossAttackDef.flight`) and his cast (4231) on him (`windupSpotAnim`).
  As it lands it cracks that tile (`floorAt: "landing"`, a `dropUnder` there): it shakes 3 s
  (the floor's `drop.warn`) and falls, and the floor's `rebuild` brings it back 10 s after.
- **Water**: a wave (`wave`, so its line's drawn and it flies down where you stood as he began)
  of his blue bolt (4229, drawn twice its size: `projectileScale` now scales a wave's spot
  animation too), 0.4 round, damage 4, 0.7 s, pushing whoever it hits 1.5 tiles on (`push`).
- **Keeper's Step**: a teleport (`rim`) round the rim, 10.5 tiles from the Heart's middle, **not
  to the rim's far side from you**: from the rim, that was 20 tiles off, off the top of the
  screen, and a person can't find what isn't drawn. He goes as far round from where he stood as
  he can while 6 to 13 tiles from you, playing teleport out (14812, 4266) and in (14813, 4267),
  turned to you; the camera leans further towards him than other bosses' does (`lean`, 0.45 of
  the way, up to 5 tiles, 3.5 on a phone).
- **The Rending Charge**: a ground attack (`toMiddle`, his step there and back being his
  `leash.jump`, which never leashes; no jump when he's on the Heart already) of four `spokes`
  out from the Heart's middle, straight (the seams) or diagonal (two attacks, one each), 1.6
  wide, to the floor's edge inside the platform's square. Warned 1.3 s, plus the 1 s step back
  when he's on the rim, as red strips filling out from him and the floor's own crack (4236) laid down each spoke, turned along it, lit violet: the crack model is the Archive's tile breaking up, in
  its colours, and unlit it's lost on the floor. His charge (4260) swirls on him. The tiles each
  spoke's line runs through crack (`rends`, `ArenaFloor.rend`: drawn darker and askew); a
  cracked tile it runs over again falls, on half the warning (1.5 s), and comes back whole.
  The Heart never cracks. Damage 9.
- **The pair** from 85% (`whileHp`): straight, then the diagonals 0.6 s later, all eight shown
  from the start; the single charges are above 85% only.
- **Spent**: a charge whose every spoke misses (`GroundHazard.cast`: one cast) drops his guard 2 s
  (`opens`), double damage, and he slumps (`missSeq`, 14810).
- **Changed by H2b** (16.10): he rises 6 tiles south of the Archive's middle, not on it,
  Keeper's Step goes round 9 tiles out, and the Rending Charge is cast from where he stands (no
  `toMiddle`, no step back), its spokes running across the room.
- **Past 72%** he keeps phase 1's kit through the later phases' thresholds (0.72, 0.44, 0.14, a
  2.4 s pause at each, a full bar each), each a little quicker (`tempo` 0.9, 0.85, 0.8), so the
  fight can be played and the bots can run it end to end till steps 6 to 8 build theirs. The
  phases are named as the design names them.

### 7.2 Phase 2: the Blade

The kneel: he reaches into the Heart (his transformation, 14837 and 4268), it cracks open in root
fire (4281), and the Blade rises (4280) and stands there. He can't lift it: that's what cost him
his arm. So he fights through it, and the gates light (62685).

| Attack          | Tell                                                                                                 | Hitbox                                                                                 | Counterplay                                                                                 | The map                             | Damage            | Warning      |
| --------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------- | ----------------- | ------------ |
| **The Hand**    | The Blade's shadow-slash (4335) runs from the Heart to the rim and turns, 50° a second, all the time | A line 1.2 wide from the Heart's edge to the rim, with a notch 1.5 wide at 6-7.5 tiles | Cross it near the Heart (its middle moves slower than you), through its notch, or by a gate | Scars where it's crossed (cosmetic) | 7 (once a second) | Always there |
| **Two Hands**   | From 55%, a second hand opposite                                                                     | As above                                                                               | As above, with half the room between                                                        |                                     | 7                 |              |
| **Rift Volley** | A purple rift opens by him and its twin 6-8 tiles behind you (4271, 4272)                            | Five bolts (4269), 0.25 s apart, out of the twin at you                                | Keep moving; or stand so the **Blade's between you and the twin**                           | Rifts close after 4 s (4273)        | 6 each            | 1.2 s        |
| **Discharge**   | The Blade pulses (4305) and a ring goes out from the Heart, with gaps where the hands are            | 1 tile thick, 6 tiles a second                                                         | Go through where a hand is, or be out of its way                                            |                                     | 6                 | 1.0 s        |

**The Blade refuses him.** The Blade (npc 16683, its own idle 14946) has a charge, shown on its own
bar. Your bolts that hit it charge it; his rift bolts that hit it charge it three times as much.
Full, he reaches for it ("It is mine!"), and it throws him off: stunned 4 s, guard down, and the
charge lands on him as 6% of his hitpoints. Then it starts again. Expect two or three a phase. The
play is to stand where his volleys go through the Blade, and to spend spare bolts on it when he's
out of reach.

**The rifts are yours too.** Your bolts that go into his twin rift come out of the one by him,
behind his guard: half as much again. So a rift volley is something to step out of and then shoot
back into.

**The gates.** Walking into a rim gate takes you to its island (section 8), and back the same way,
0.4 s untouchable as you go. The hand can't reach the islands, so a gate is the way across the
hand when it's against you. But he devours an island you stay on (section 8).

**Built as** (steps 5 and 6, 2026-11-30), `content/archiveHeart.ts` (`ARCHIVE_PORTALS`,
`OCELLUS_ENEMIES`), `core/portals.ts` and `Sim.ts` (Portals, a phase's hands and discharges),
tested in `core/Ocellus.test.ts`:

- **The threshold** (`BossPhasesDef.phases[i].threshold`, a phase's own changes to the fight's):
  3.6 s, his transformation (14837) on his reaching form (16675, `EnemyDef.looks` and `lookSeqs`,
  each form baking only its own seqs; `phases[i].look` switches it and its idle). He comes to the
  Blade's side, the side you're on, so the camera has him; the Blade (16683, idle 14946) stands in
  the Heart's middle from the threshold's start, up out of its root fire (4281); the gates open.
- **He fights from the rim, not beside the Blade.** His reaching form has no walk or cast of its
  own, so he keeps Keeper's Step round the rim (its spot animations only) and casts from there.
  That's what makes the Blade's line work: stood between him and the Blade, his volleys' rifts
  open past it. Beside the Blade, the Blade could never be between you and a twin behind you.
- **The Hand** is new (`BossAttackDef.hand`, `BossPhasesDef` `hands`, `Sim.hands`): Phosani's
  sweep is bullets in volleys that turn between them, which would leave gaps along a line that's
  meant to be there all the time, and a line of bullets standing in the air every tick costs more
  than a segment test. A line 1.2 across from the Heart's edge (2.5) to 14 out, turning 50 degrees
  a second, 7 once a second to whoever's across it. **Its notch moves** (5 to 10 tiles out and
  back over 8 s), not fixed at 6-7.5: fixed, the ring it sweeps would be a place to stand all
  phase. Drawn as a strip on the floor, hot pink with a pale edge, the notch left out (the
  warning that never goes). The cache's shadow slashes didn't do, looked at in the game: the big
  one (4335) is a dark cloud of 3,193 triangles, lost on the floor and four a hand would be half a
  phone's budget; the small ones (4336 to 4338) don't show at its size. Its scars aren't built. Two hands from 55%, opposite.
- **Rift Volley** (`BossAttackDef.rift`, a pattern with `origin: "rift"`): the rift by him 2.4
  behind him, turned to him; **its twin 5 to 6 tiles from you, 115 to 135 degrees round from him,
  on the Blade's side**, not 6-8 straight behind you: the camera leans to him, so straight behind
  you was off the bottom of the screen. Then five bolts (4269) out of the twin, 0.25 s apart, each
  aimed afresh, 1.2 s after it opens (its windup is 1.2 over phase 2's tempo). The rift stays 4 s
  after; the orange safe portal (4271 to 4273) is its look (see the gates).
- **Bolts back through a rift**: a crossbow bolt fired at him from within 6 tiles in front of the
  twin is aimed into it (`Projectile.via`), comes out of the rift by him and steers on to him, for
  1.5 times its damage (`behindDamage`). A rift's one way for bolts (into the twin), so a bolt
  can't come round again; his own bullets never go back through their own rift.
- **The Blade** (`EnemyDef.charge`, stood by `phases[i].stands`): it's hit, not hurt; crossbow
  bolts pierce it, so shooting him through it charges it too. Your bolts give what they'd have
  hit for; each of his bolts that reaches it stops there and gives 105 (three of your bolts).
  Full at 1,500: he's put beside it, thrown 3 tiles off (`flung`), stunned 4 s with his guard down
  (whatever his stun grace), and hit for 6% of his hitpoints, not doubled. Aimed at only when
  nothing else is in reach. Its charge is a bar of its own under his (`BossView.fight.charge`).
- **Discharge** (`BossAttackDef.discharge`): the Blade pulses (4305) for 1 s while the floor it'll
  pass over fills red and its gaps stay clear; then a ring 1 thick goes out from the Blade's edge
  at 6 tiles a second to past the rim. **Four gaps, 30 degrees each**: one where the hand will be
  as it goes and the rest evenly round. With only the hands' gaps a person across the platform
  had no way out of it (tested: from anywhere on the platform a gap is reached after a reaction).
  The Heart isn't a refuge (the ring starts at the Blade); the islands are out of its way.
- **The gates** (`ArenaFeatures.gates`, `Sim.portals`): the rim's mouth is the corner where its
  mouth tile meets the gate, facing back over the platform; the island's the same, facing in.
  Pressing into one from in front (within 0.3 of its face, square on) takes you out of the other,
  untouchable 0.4 s (blinking), and that pair won't take you again for 1.5 s. Walking past along
  the rim doesn't. A gate whose island's floor is gone is shut. Bolts and his bullets crossing a
  mouth come out of the other, turned with it, once each. Open from phase 2, and in phase 3 till
  step 7 decides. The fight draws them (the orange safe portal, 4272, at each mouth); the map's
  dormant gate (62684) is still under it.
- **Devouring** (`phases[i].devours`): 6 s on an island and it starts to go, debris (4346) over it,
  and falls 3 s later, all of it at once (`FloorActionDef` drop `whole`: one piece fewer, not a
  split); it comes back with the floor's rebuild for now. The artefacts are step 9.
- **The Blade lay flat** on the Heart in phase 2's screenshots: its npc's idle (14946) is
  `FX_OCELLUS_DEATH_SWORD`, the Blade falling at his death and lying there (the real room's Blade
  you commune with after the fight). Played as an idle, it lay on its side. It's drawn unanimated
  now (`idleSeq` -1), standing, 2.3 times its size (the animation's scale), as tall as he is.
- **Changed by H2b** (16.10): he kneels 6 tiles off the Guardian's centre, and the Blade full
  lashes out at him where he stands (`charge.lash`); he isn't put beside it or `flung`.
- **His kit in phase 2**: Rift Volley, Discharge, Keeper's Step and Earth (a filler, at Zachariah's
  pace), the hands all the time. Water and the Rending Charges are phases 1, 3 and 4's. Phases 3
  and 4 keep phase 1's kit and the Keeper's look till steps 7 and 8.

### 7.3 Phase 3: Unbound

The Sundering, the kneel into phase 3: the Blade answers him at last. A new arm of Guthix's roots
grows from his shoulder (14878, 4282, 4283, 14881), he takes the Blade, and its first swing breaks
the platform: **the seams fall** (four quadrants, crossed by the stepping stones and the Heart),
and two islands crumble into the void (falling debris 4346-4348). **Ascension** starts here.

He walks after you now, with the Blade.

| Attack            | Tell                                                                                                                          | Hitbox                                                       | Counterplay                                                                                                                     | The map                                                                          | Damage                | Warning |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --------------------- | ------- |
| **Shadow Slash**  | The Blade drawn back (14846, held on its first frame till it's due)                                                           | A 100° cone, 3.2 tiles                                       | Out of the cone or out of reach                                                                                                 | Leaves void cracks (62703, 4323) on the floor it crossed, 4 s                    | 8; cracks 2 per 0.5 s | 0.8 s   |
| **Cleave**        | The Blade raised high (14848); its lightning (4338) runs out along the floor                                                  | A strip 2 wide, 9 long, running out at 15 tiles a second     | Step off the strip. Missed, his guard's down 2 s                                                                                | **Shatters the stepping stones it crosses** (back 8 s later)                     | 10                    | 1.0 s   |
| **Unleash**       | He rises (14857, 14858) and the quadrant you're on glows from end to end (4317-4320, turned to it)                            | The whole quadrant                                           | **Leave it**: a stone, the Heart or its gate. Or anchor it                                                                      | **The quadrant falls**, for the rest of the fight. Anchored, it cracks and stays | 18                    | 3.0 s   |
| **Soul Siphon**   | His hand out (14855); half your hitpoints torn out of you as a fragment (4309-4311), flung to the farthest quadrant or island | None: it can't be dodged                                     | **Fetch it** before it drifts back to him (1 tile a second): stones, gates                                                      | The reason to cross                                                              | Half of what you have | 1.0 s   |
| **Void entities** | Every 20 s, one is thrown onto a quadrant you're not on                                                                       | Rift: a burst 3 tiles round after 8 s. Siphon: a beam to him | **Rift** (16678): shoot it down (60). **Siphon** (16679): stand in its beam to block it (you heal 1 a second), or shoot it (80) | Makes you cross                                                                  | Rift 10               | 8 s     |

**Unleash is the phase.** He destroys the quadrant you stand on as he casts it, so where you are
when he rises is where the floor goes: the player chooses. He casts it at most twice in the phase
on quadrants that fall, and never while only two stand, so phase 3 ends with two to four quadrants
left: all four, if every Unleash was anchored. After it he's slow to come down (14861): guard down
2 s.

**The fragment.** Fetched, you get your hitpoints back. Reaching him, he heals ten times what it
held. It's flung where the floor's worst for you, often an island, so it's a crossing under
pressure. It never takes the last hitpoint.

**Fighting back.** Kite him round a quadrant and make his Cleave miss (2 s open); anchor him as he
comes down from an Unleash (bind 2.5 s, double); shoot the Siphon's beam's source when you can't
stand in it.

**Built as** (step 7, 2026-11-30), `content/archiveHeart.ts` (`OCELLUS_ENEMIES` and the attacks
under "Phase 3"), the fields in `Sim.ts` that do it (section 11's rows 2 and 7), tested in
`core/Ocellus.test.ts`:

- **The Sundering** (the phase's `threshold`): 7.4 s, untouchable. His reaching form plays the
  arm growing (14878, the root arm's glow, 4283, on him); 4.6 s in he's the Blade in his root arm
  (16677, `threshold.form`) playing the rest (14881). The seams shake from 1.6 s and fall as he
  changes, for good (`FloorActionDef` drop `forever`), and two islands with them (`threshold.devour`:
  none you're on first, then the farthest; in step 9, the ones with their artefacts). The stones
  stay; every quadrant still touches the Heart at its corner, so nothing's cut off (tested). The
  Blade goes as the phase begins (he's holding it). The gates stay open; he devours an island you
  stay on, as in phase 2.
- **He walks after you**, 3 tiles a second (`phases[i].walk`), his form's own walk (14849).
- **Shadow Slash**: a cone swing, 100 degrees and 3.2 out, 0.8 s, the slash (14846) held drawn
  back till its blow falls (`strikeAt`), damage 9. The cone overlay is the warning, not the big
  slash spot animation (4335, 3.2k triangles, and the phone's budget); the small one (4337) as it
  lands. It leaves three void cracks across the wedge (`scars`: round marks 0.7 across, 2.2 out,
  2 every half second for 4 s, drawn as 4323), not cracks the size of the cone: the floor under a
  whole cone at 2 a half second was more than anything else in the phase.
- **Cleave**: a line swing, 2 wide and 9 long, 1.0 s, the superior slash (14848), damage 12, its
  lightning (4338) down the strip as it lands. It hits all at once, not running out at 15 a
  second. The stones under its strip fall at once (`shatters`) and are back 8 s later (their
  rule's `rebuild`); missed, his guard's down 2 s.
- **A void bolt** (new): his projectile (14850, 4294, 4297, 4293), 0.8 s down where you stood,
  damage 6, from 4 tiles out. Without something that reaches, a player 9 tiles off had nothing to
  step for but the entities and the Siphon, and he walks slower than you.
- **Unleash** (`BossAttackDef.unleash`): 3 s, him rising (14857, 4321 on him), the quadrant shaking
  from the start, its tiles' edges lit violet (the floor's own bold warning). The real room's
  unleash glow (4317-4320) was tried and dropped: it's the raid's diagonal wedge, which isn't our
  quadrants, and 2.8k triangles. As it
  lands whoever's on it is hit for 11 and put on the nearest floor (the floor's fall takes its
  share too: about 18 in all), and it's gone for good, with any stones it leaves cut off from the
  Heart. **The quadrant's the one you're on as it begins** (on a stone or the Heart, the nearest
  still standing). **An anchor thrown on it during the windup, or standing there as it began,
  holds it**: it cracks and stays ("The Anchor holds the quadrant!"). Twice a phase at most, never
  while only two stand, never while you're on an island (its gate's on the quadrant it'd take, and
  you'd be stranded), and only below 42%. After it, 14861 and his guard down 2 s.
- **Soul Siphon** (`siphon`): 1 s (14855), half your hitpoints (never the last) torn into a
  fragment flung over 1 s to the standing floor farthest from you (an island's only if its gate's
  open), drifting back to him at 1.5 tiles a second. Walked into, it's your hitpoints back (4314);
  reaching him, he heals ten times what it held, never past the top of the phase. Every 12 s at
  most, in phases 3 and 4. It's damage through armour, so it counts in a task's damage.
- **The void entities**: one every 20 s at most (`spaced`), thrown onto the middle of a quadrant
  you're not on (`summon.thrown.onGroups`). The **Void Rift** (16678, 60 hitpoints) bursts 3 round
  for 10 eight seconds after it lands, its reach outlined in red and filling; shot down, it
  doesn't. The **Void Siphon** (16679, 80) beams to him (the voidflare's heal, 4303, laid along it),
  healing him 20 a second, unless you stand across the beam: then it heals you 1 a second and him
  nothing. It's gone 16 s after it lands. Both are aimed at by your crossbows as anything nearer
  than him is (a flare's never aimed at; one to shoot down is). The Augmenter's hard mode's.
- **His kit in phase 3**: Shadow Slash, Cleave, the void bolt, Unleash, Soul Siphon and the
  entities, tempo 0.85. Phase 1's and 2's attacks are their own phases' now (each attack's
  `phases`).

### 7.4 Phase 4: Ascension

Obliteration, the kneel into phase 4: "Run." Everything falls from the rim inwards over 4 s but the
Heart and two rings round it (a disc about 9 across); the last two islands go. He rises above the
Heart, the room darkens, and the void's purple light comes up through the holes.

He's above the floor now (`BossState.lift`), and takes a quarter of every hit. Every 12 s the void
takes the outer ring of what's left. **Your Anchor, thrown within 5 tiles of the point under him,
drags him down**: grounded 4 s, guard down, double damage, and the ring the void last took comes
back. When the Heart's last tile goes, he's ascended: the void takes you, and the run's lost
("Ascension").

| Attack          | Tell                                                                        | Hitbox                                                  | Counterplay                                | The map                    | Damage | Warning |
| --------------- | --------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------ | -------------------------- | ------ | ------- |
| **Void Chains** | A chain circles over you (4340), and crashes (4339): six times, every 1.2 s | Your tile, 0.7 round its middle                         | Step a tile each time                      | Each crash cracks its tile | 6      | 1.2 s   |
| **The Beam**    | He points the Blade down at you (14850, 4294)                               | A strip 1.6 wide from under him through you to the edge | Step off it                                |                            | 12     | 1.2 s   |
| **Soul Siphon** | As in phase 3                                                               |                                                         | The fragment's on the far edge of the disc |                            |        |         |

H9 (section 16.16): up, he drifts round the disc away from you; every other chain crash is led
to where you're running; dragged down, he strikes back with a shockwave out from where he lands.

With nothing done, the disc goes in about 50 s, and he can't be killed in time at
a quarter of the damage. With every anchor dragging him down (every 10 s for 4 s, at double) the
floor holds and he dies in about 45 s. The Anchor is the phase.

**His death.** The Blade falls from his hand into the Heart (14872, 4274-4276, 4280), and the floor
rebuilds from the Heart outwards (`raise`, tile by tile), the islands' shelves rising out of the
void: the Archive kept.

**Built as** (step 8, 2026-11-30), as phase 3's, with section 11's rows 5 and 14:

- **Obliteration** (the threshold, 4.5 s, "Run.", unleash in on him): every tile farther than
  5.5 from the Heart's middle falls from the edge in over 5 s, each shaking only half a second
  first, for good (`rings`, `ArenaFloor.doom`),
  the last two islands with them, and **the seams within the disc come back up**: with the cross
  cut out of it the disc was four corners joined at the Heart's. **A quadrant lost in phase 3
  stays lost**, its part of the disc too (`keepLost`): mistakes compound, as section 9 says. The
  disc's 11 across, not 9: four rings of 12 s make the design's "about 50 s" with nothing done.
- **Lifted** (`lift`, `BossState.lift`): he's put over the Heart's middle, idle high (14841),
  drawn 2.5 tiles up (rising and sinking over 0.6 s), and takes a fifth of every hit, not the
  design's quarter (the first tuning pass: phase 4 was the careful bot's easiest). He doesn't
  walk.
- **The rings**: 12 s after the threshold, then every 12 s, the next ring in (radii 5.5, 4.5, 3.5,
  then the Heart) shakes 3 s (falling debris, 4346, here and there over it) and falls for good. Whoever's on it is
  put on the nearest floor and hurt, as for any fall. **The Heart's the last**: as it goes, he's
  ascended, and the run's lost to it (`Sim.endCause` "ascension", the results saying "He ascended.
  The void has taken you."). Anchors don't hold what's going for good.
- **The drag-down**: the Anchor thrown within 5 of the point under him brings him down for 4 s
  (on the ground, his guard down, so a hit's twice his whole, not a fifth) and gives back the
  ring the void last took (one shaking stays, and its 12 s start again). It binds him too when
  it's within 4 of his middle, as anywhere.
- **Void Chains**: a ground attack on the middle of your tile (`spots` `tile`), 0.8 round, 1.2 s,
  six times (`chain`), the telegraph (4340) circling there and the crash (4339), damage 8. Each
  crash cracks its tile (`rends` on a round mark), so a tile marked twice falls: step on.
- **The Beam**: a line swing from under him through you, 2 wide and 16 long, 1.2 s (14850, 4294 on
  him), damage 16, its impact (4293) down the strip. It comes on its own, and straight after a
  chain's last crash (`follow`), so the two are read together.
- **Soul Siphon** as phase 3's, its fragment on the disc's far side; and phase 3's void bolt.
  Tempo 0.8.
- **His death**: 6 s (`fallSeconds`) for his death (14872) with its spot animation (4274) and the
  Blade's drop (4280) on him, while the floor comes back from the Heart out over 4.5 s
  (`BossDef.fallRebuild`), all of it, the islands and the bridge too. The islands' shelves are the
  map's, not the floor's: they never went.

### 7.5 The dodge arithmetic

The Archivist moves 4 tiles a second, radius 0.35. Every warning leaves a person's reaction (a
quarter of a second) over what the step takes, as `awakened-vardorvis.md` asks:

| Attack                   | To be clear                                       | Takes  | Warning                  | Spare       |
| ------------------------ | ------------------------------------------------- | ------ | ------------------------ | ----------- |
| Earth                    | 1.3 + 0.35 from its tile                          | 0.41 s | 0.9 s                    | 0.49 s      |
| Water                    | 0.4 + 0.35 sideways                               | 0.19 s | 0.7 s                    | 0.51 s      |
| Rending Charge           | 0.8 + 0.35 sideways                               | 0.29 s | 1.3 s                    | 1.01 s      |
| The Hand, near the Heart | its middle moves slower than you                  | —      | always                   | —           |
| Rift Volley (each bolt)  | 0.4 + 0.35 sideways                               | 0.19 s | 1.2 s, then 0.25 s apart | keep moving |
| Discharge                | a hand's gap, or out of the ring's way            | —      | 1.0 s                    | —           |
| Shadow Slash             | out of a 3.2 cone from 2 tiles                    | 0.39 s | 0.8 s                    | 0.41 s      |
| Cleave                   | 1 + 0.35 sideways                                 | 0.34 s | 1.0 s                    | 0.66 s      |
| Void bolt                | 0.45 + 0.35 sideways                              | 0.2 s  | 0.8 s                    | 0.6 s       |
| Unleash                  | at most 6 tiles to a stone, the Heart or the gate | 1.5 s  | 3.0 s                    | 1.5 s       |
| Void Chain               | 0.8 + 0.35 from its tile's middle                 | 0.29 s | 1.2 s                    | 0.91 s      |
| The Beam                 | 1 + 0.35 sideways                                 | 0.34 s | 1.2 s                    | 0.86 s      |

The Hand is the one that can't be outrun at the rim (its tip moves 8.7 tiles a second there): it's
crossed, not fled, and its notch and the gates are the ways over.

## 8. The islands and the artefacts

Each island has a plinth with one of the Archive's artefacts (the real room's hall has six on
pedestals). Stepping on the plinth takes it: a boon for the rest of the fight, shown on the HUD
beside the Anchor.

| Artefact (loc)             | The boon                                                                        |
| -------------------------- | ------------------------------------------------------------------------------- |
| **Lantern** (62969)        | Lights the void: every warning a quarter of a second longer for you (its light) |
| **Mask** (62967)           | The next hit that would kill you leaves you at 1, once                          |
| **Fresnel casing** (62964) | Your next ten bolts hit for three times                                         |
| **Chainlinks** (62965)     | The Anchor's chain reaches 6, and binds 1 s longer                              |

**He devours what's left.** Open from phase 2. An island you stay on for 6 s starts to go (its
shelves glow and shed debris, 4346), and goes 3 s later: the gates are a way through, not a place
to hide. At the Sundering and at Obliteration he takes two islands each, the ones whose artefacts
are still there first, and each artefact he takes heals him 3% ("The Archive is mine to read."). So
the player's asked to cross over mid-fight, under his rifts, to claim them while they can.

The Fragment (62966) is in the Blade (it's what charges), and the Anchor (62968) is the button: so
all six of the hall's artefacts are in the fight.

**Built as** (step 9, 2026-12-01), `ArenaFeatures.artefacts` (`ArenaArtefactDef`, `ArtefactBoon`),
`Sim.artefacts` and each hero's `artefacts`, `OCELLUS_ARTEFACTS` in `content/archiveHeart.ts`,
tested in `core/Ocellus.test.ts`:

- **Where**: one on each island's middle tile, its loc drawn by the fight (`BossFightView`), not
  the map's, so it can go: the Lantern on the south-east island, the Mask the south-west, the
  Fresnel casing the north-west, the Chainlinks the north-east. The locs (2 by 1, 280 to 1,126
  triangles) are each artefact on its own low stand, not a plinth of their own, and small from
  the game's camera: a ring of Guthix's green breathes on the floor round a standing one, so it
  reads as something to walk onto. Walked within 0.9 of its middle, it's yours: it rises and
  fades, the soul fragment's regain (4314) plays, and a toast says what it does.
- **The boons** as the table, with the Lantern's quarter second added to every windup of his
  (chains' links too, `startBossAttack`), the Mask a hit that would kill leaving 1 (once), the
  Fresnel casing ten shots at three times (drawn no differently: the bolts are too small to
  tell), the Chainlinks the Anchor's reach 2 further (4 to 6, 5 to 7 while he's spent) and its
  bind a second longer.
- **The HUD**: a row of four small squares left of the Anchor's button (`ArtefactRow`), faint
  while an artefact's on its island, lit green once yours (the Fresnel casing's shots left on
  it), greyed when spent or lost, struck through when lost. None of the artefacts is an item, so
  the icons are items that look the part: a lit bullseye lantern (4550), a tribal mask (6335),
  the observatory's lens (603) and a chain (22414).
- **Devoured**: an artefact is lost when the floor under it goes, whoever took it (he heals 3% of
  his hitpoints for it, never past his phase's top, "The Archive is mine to read."). At the
  Sundering he takes the islands with their artefacts first (after none you're on). At the
  Sundering and at Obliteration he's at his phase's top already, so the 3% does nothing there:
  what's lost then is the boon. It heals him only when an island you've stood on too long goes
  with its artefact still on it.
- **Hard mode** has none (`artefacts.hard` unset), as section 9 proposed.
- **The bot** (`artefactTrip`, `bladeFightMove`) crosses to the nearest island with an artefact
  through its gate when nothing's coming and the straight walk to the gate's clear, walks onto
  it, and goes back through as before. `GATES=never` never does.

## 9. Why it's the hardest, and the numbers to aim at

The hardest fights today, by the bots (`awakened-vardorvis.md` 10, as they are since 2026-11-13,
`META=max DODGE=1`, seeds 1 to 200): the careful bot wins 36% (Duke) to 96% (Whisperer) on
normal, the reacting bot (`REACT=0.25`, a person's reaction) 4% (Vardorvis) to 13%; on hard,
careful 1% to 19%, reacting 0 to 1. The hardening of 2026-11-12 (careful 1 in 22 to 1 in 29 on
normal, reacting none) was what Dynny found "way too hard", and eased. Justiciar Zachariah's
careful bot wins about one in three on normal.

Ocellus should be past all of them, and not back at the hardening's wall:

| Target (normal, `META=max DODGE=1`, 200 seeds) | Ocellus                                                     | The hardest today     |
| ---------------------------------------------- | ----------------------------------------------------------- | --------------------- |
| Careful bot wins                               | **15-25%**                                                  | 36% (Duke)            |
| Reacting bot wins (`REACT=0.25`)               | **1-3%**                                                    | 4% (Vardorvis)        |
| Hard, careful                                  | **≤ 3%**                                                    | 1% (Duke)             |
| Hard, reacting                                 | 0                                                           | 0                     |
| `GOD=1` careful bot's whole fight              | **4:30-6:00**                                               | 1:34-2:27 (Vardorvis) |
| `ANCHOR=never` (never uses the button)         | **never wins**: phase 4 can't be done                       |                       |
| `GATES=never` (never takes a gate)             | wins far less: no artefacts, fragments lost, Unleash harder |                       |

What makes it hardest, and what keeps it fair:

- **Length and four phases**: the longest fight, so a win is learnt phase by phase; a death in
  phase 4 at 3% is the story it's built for.
- **The floor is a resource that runs out.** Mistakes compound: a quadrant lost in phase 3 is space
  you don't have in phase 4's opening. No other fight takes room away permanently.
- **Two clocks at once in phase 4**: the rings and his chains.
- **Every hit through armour**, 50 hitpoints, no food, the Mask the only second chance (and only if
  claimed).
- **But every hit is read**: every warning in 7.5 leaves a person's reaction and more, nothing hits
  that isn't drawn, the only unavoidable hit (the Siphon) can be got back, and phase 4's clock is
  answered by a button the player has had all fight.

**Starting numbers**: 16,000 hitpoints (phase 1 4,480, phase 2 4,480, phase 3 4,800, phase 4
2,240), the attacks in section 7, an attack every 1.2 s. Tune hitpoints first by `GOD=1` to the
length, then damage and warnings by the wins, as the Awakened were.

**Phase 1's sanity pass** (steps 3 and 4, `MAP=ocellus META=max ARMOURY=max DODGE=1`, before any
tuning, his later phases still phase 1's kit): `GOD=1` 2:48 on average over 20 seeds (2:41 to
2:57), phase 1 about 48 s of it. The careful bot won 24 of 24, taking 21 of its 50 on average over
the whole fight; reacting (`REACT=0.25`) 24 of 24, taking 64 (its hitpoints come back between
hits); `ANCHOR=never` 24 of 24, 7 s slower. The reacting bot throws the Anchor 11 to 13 times a
fight and binds him 6 to 9 times. Phase 1 alone is far too easy for section 9's targets, as
expected: the hitpoints are set for a 5 to 6 minute fight, and the hard parts are phases 2 to 4.
Every warning is tested against 7.5 (a reaction, then the step, clear).

**Phases 1 and 2's sanity pass** (steps 5 and 6, the same flags, 24 seeds, phases 3 and 4 still
phase 1's kit): `GOD=1` 3:05 on average (2:39 to 4:35), phase 2 about 53 s of it, the Blade
refusing him about twice, 24 of the bot's bolts back through his rifts. The careful bot won 21 of
24, taking 66 on average; reacting (`REACT=0.25`) 10 of 24, taking 103, nearly all its deaths in
phase 2 (the Hand first, then Rift Volley and phase 1's Earth); `GATES=never` 24 of 24 careful
and 11 of 24 reacting: without artefacts or fragments yet, the gates are only an escape, and the
bot's no better for them. At the design's 50 degrees a second the Hand hit the careful bot three
to nine times a fight; at 40 it's one to four. A tick as a whole island (49 tiles) or a quadrant
(107) falls is about 1 ms (the flow fields worked out again), 0.1 ms on most.

**The whole fight's first pass** (steps 7 and 8, `MAP=ocellus META=max ARMOURY=max DODGE=1`,
his hitpoints 16,000 to **28,000**, phases at the same shares, so phase 1 7,840, phase 2 7,840,
phase 3 8,400, phase 4 3,920):

| Bot (seeds)                 | Wins                 | Where it ends                                  |
| --------------------------- | -------------------- | ---------------------------------------------- |
| `GOD=1` (20)                | 20, **4:56** average | 4:35 to 5:19; phases about 80, 72, 86 and 65 s |
| Careful (40)                | **25 (62%)**         | 14 die in phase 3, 1 in phase 4                |
| Reacting, `REACT=0.25` (80) | **1 (1.3%)**         | 49 die in phase 2, 28 in phase 3, 2 in phase 4 |
| `ANCHOR=never` (20)         | **0**                | 13 die in phase 3; 7 reach phase 4 and ascend  |
| `GATES=never`, careful (20) | 11 (55%)             | (before the last damage pass)                  |

The reacting bot's on target; the careful one isn't, far above 15-25%. What kills it is phase 3
(damage piling up between Soul Siphons); **phase 4 almost never does**: it dodges every chain and
beam (it reacts at once), drags him down about five times a phase and loses at most a ring or
two, as the design's arithmetic says it should. Two damage passes (phases 3 and 4's attacks up
by about a fifth, the Siphon every 12 s and drifting faster, the chains and the Beam wider, the
Beam after the chains, a fifth of each hit while he's up) moved it from 62% to 62%; quickening
phases 3 and 4 (tempo 0.8 and 0.75) took it to 47% but the reacting bot to 0 of 80, so that was
put back. The gap between the bots is phase 2's (the Hand) for the reacting bot and nothing in
particular for the careful one. Step 11 needs a lever that costs the careful bot more than a
person: phase 4 is where the design has room (the rings every 10 or 11 s, fewer rings, the
drag-down giving back a ring only when he's bound too), or phase 3's Siphon not given back by a
fetch in full. The tick's 0.05 to 0.13 ms on average with phases 3 and 4 in.

**The final tuning** (step 11, 2026-12-01, `MAP=ocellus META=max ARMOURY=max DODGE=1`, with the
artefacts in and the bot taking them). The artefacts alone moved the careful bot from 62% to 58%
and the reacting bot from 1.3% to 7% (the Lantern's quarter second is worth most to a bot that's
a quarter second late). What was tried, 100 careful and 100 to 300 reacting seeds each:

| Change                                                               | Careful | Reacting |
| -------------------------------------------------------------------- | ------- | -------- |
| With the artefacts, nothing else                                     | 58%     | 7%       |
| A fetched fragment gives back half                                   | 52%     | 3%       |
| And phases 3 and 4 quicker (tempo 0.75, 0.7), rings 11 s, Hand 32°/s | 61%     | 1%       |
| Half back, Hand 34°/s, Siphon every 10 s, 40% back                   | 57%     | 0%       |
| Half back, Hand 34°/s, phases at 75/50/14% (phase 3 the longest)     | 55%     | 2%       |
| And 31,000 hitpoints                                                 | 45%     | 0%       |
| Hand 30°/s                                                           | 61%     | 3%       |
| Hand 32°/s (200 and 300 seeds)                                       | 46%     | 1.0%     |
| And phase 4 harder (rings 10 s, 0.15 of a hit while he's up)         | 47%     | —        |
| **Hand 31°/s (200 and 300 seeds): kept**                             | **50%** | **2.3%** |

**Kept**: 31,000 hitpoints; phases at 75%, 50% and 14% (phase 1 25%, phase 2 25%, phase 3 36%,
phase 4 14%), the second hand from 63% and Unleash from 48% with them; the Hand at 31 degrees a
second (from 40); a fetched fragment gives back half of what it held (`siphon.back`). Rings stay
12 s (10 on hard).

**Why the careful bot stays near half.** Every lever tried costs the reacting bot as much as the
careful one or more, and the reacting bot is the one at the floor of its band. Phase 4 can't
touch the careful bot at all: it dodges every chain and Beam the tick they start and drags him
down every time it's ready, so of the careful runs that reach phase 4 nine in ten win, at 10 s
or 12 s rings, a fifth or 0.15 of a hit (one more change there moved it from 46% to 47%).
Phases 3 and 4 quicker gave him more attacks to miss and more guard downs, and the careful bot
more openings: it went up. What kills the careful bot is phase 3's attrition (the Siphon above
all, then the void bolt and the floor), which kills the reacting bot first. The gap between the
two is the Hand, a pure reaction test: at 40 degrees a second the reacting bot died there 57
times in 100 and the careful one 3; easing it was the one lever that raised the reacting bot
more than the careful one, and the hitpoints and the longer phase 3 then took the careful one
down. The bot reacts at once and plans the Hand's notch to the tick, which a person can't; a
person will sit between the two bots, and the playtest decides where. The careful target
(15-25%) isn't met; the reacting one (1-3%) is. `GATES=never` doesn't make the careful bot worse
(56%): its trips to the islands for the artefacts cost it about what their boons give. For the
reacting bot the gates matter (0.3% without them, 2.3% with). `ANCHOR=never` died 9 times in phase
2, 28 in phase 3, and the 13 that reached phase 4 ascended. **The tick** is 0.08 to 0.16 ms on
average through each phase; at its peak 5 to 6 ms as a quadrant falls to Unleash and 2 to 3 ms
through Obliteration's fall, with one-off ticks of about 26 to 28 ms as he rises and as he dies
(his death's floor coming back, not a fall).

The final table, filling in the targets above:

| Bot (seeds)                   | Ocellus                                                                  | Target        |
| ----------------------------- | ------------------------------------------------------------------------ | ------------- |
| `GOD=1` (20)                  | 20 wins, **5:20** on average (4:53 to 5:48); phases 78, 68, 108 and 71 s | 4:30-6:00     |
| Careful (200)                 | **99 wins, 50%**                                                         | 15-25%        |
| Reacting, `REACT=0.25` (300)  | **7 wins, 2.3%**                                                         | 1-3%          |
| Hard, careful (300)           | **15 wins, 5%**                                                          | ≤ 3%          |
| Hard, reacting (200)          | **0**                                                                    | 0             |
| `ANCHOR=never` (50)           | **0**                                                                    | never wins    |
| `GATES=never`, careful (200)  | 113 wins, 56%                                                            | wins far less |
| `GATES=never`, reacting (300) | 1 win, 0.3%                                                              |               |

**With the arena rework** (5.3, 2026-12-01, the same flags, nothing of his retuned): the
terrain alone took the careful bot into its target and kept the reacting bot in its band.

| Bot (seeds)                  | Before the rework | With it                                                                  |
| ---------------------------- | ----------------- | ------------------------------------------------------------------------ |
| `GOD=1` (20)                 | 20 wins, 5:20     | 20 wins, **5:27** on average (4:53 to 5:50); phases 80, 72, 111 and 72 s |
| Careful (200)                | 99 wins, 50%      | **45 wins, 22.5%** (26 die in phase 2, 120 in phase 3, 9 in phase 4)     |
| Reacting, `REACT=0.25` (300) | 7 wins, 2.3%      | **3 wins, 1.0%** (183 die in phase 2, 112 in phase 3, 2 in phase 4)      |
| `ANCHOR=never` (30)          | 0                 | **0**                                                                    |

What costs the careful bot more is phase 3: past the Sundering the quadrants meet only at the
stones and the Heart's stairs, so kiting him round and leaving a quadrant to Unleash take the
long way, and phase 2's Hand and Rift Volley a little (the ruins in the way of a dodge, the
terraces' edges). The careful target (15-25%) is met for the first time; the reacting bot is at
the bottom of its band, so there's no room to make it harder. Hard mode wasn't re-run.

### Hard mode

Open once he's beaten, as the other fight maps' are: 1.3 times his hitpoints and damage, and his
attacks 15% closer together (`HARD_BOSS_INTERVAL`). Ours on top, proposals:

- No artefacts: he's read the islands before you came.
- Phase 4's void takes a ring every 10 s, not 12.
- The Void Augmenter (16680) joins the entities: alive, his attacks come 15% faster.

### Unlock, rewards

- **Unlock**: once all four Awakened fights and Justiciar Zachariah are beaten (`fight.requires`
  takes one map today: section 11.13). He's on the Bosses tab, last.
- **Pet: Orion** (follower npc 16631, the Blade-wielding look, idle 14882, walk 14883; his robed
  look is 16632), the trophy's icon the item Orion (34646). 1 in 10 for killing him, certain on
  hard, as the Dark squirrel is.
- **The Ascension crossbows' look** on the Wardrobe's found pieces (`FOUND_PIECE_TROPHIES`): for a
  first kill. A proposal: they're the fight's weapon, never sold.
- **Combat Achievements** (ideas, all doable every run): _The Archive Holds_ (end phase 3 with all
  four quadrants), _Refused_ (the Blade throws him off three times in phase 2), _Grounded_ (in phase
  4, never let the void take more than two rings), _Keeper of Relics_ (claim all four artefacts),
  _Nothing Lost_ (fetch every fragment), a speed task, and their hard versions. Unleash's and the
  Siphon's damage go in `except` where a task avoids damage only if they truly can't be avoided
  (the Siphon can't; Unleash can).

**Built as** (step 11, 2026-12-01), with Dynny's answers (section 15):

- **Unlock**: open from the start, no requirement (built in step 2).
- **Hard mode**: the map's `hard`, 1.3 times his hitpoints and **1.5 times his damage** (1.3 as
  proposed left the careful bot winning 8.5% of 200; 1.45 times the hitpoints instead was 5.5%,
  and 1.5 times the damage 5% of 300: multipliers don't bring it to 3%), and
  `HARD_BOSS_INTERVAL`, as every fight map's; no artefacts (`ArenaFeatures.artefacts` without
  `hard`); a ring every 10 s (`rings.hardEvery`); and the **Void Augmenter** (16680, idle 14903, 80 hitpoints), thrown in
  phase 3 as the Rift and the Siphon are and spaced with them (`BossAttackDef.hard`: only hard
  mode picks it). While it's up his time between attacks is 0.85 times (`EnemyDef.quickens`), and
  it's gone by itself 16 s after it lands, or shot down.
- **The Ascension crossbows as the reward** (Dynny's answer 8): beating him unlocks them for
  other runs (`unlock` `killBoss`, as Phosani's Nightmare staff and Kree'arra's Armadyl crossbow
  are), no longer `pickOnly`, offered to ranged adventurers on a level up. In the fight they
  were tuned to (16 to 23 a bolt) they're the weakest ranged weapon at its top (32 a second on
  one target by `measure-weapon-dps`, the Crystal bow 35, the Armadyl crossbow 74, the Twisted
  bow 85 and 150 on a boss). So their levels' damage is doubled (32, 38, 46), 64 a second at
  their top with two pierced, under the Armadyl crossbow on one target and over the Bow of
  Faerdhinen (58), and the fight keeps its numbers by `MapDef.fight.weaponDamage` 0.5: the
  Archivist's bolts hit for exactly what they did. Not their look on the Wardrobe (the default
  of section 15's question 8): the weapon is the reward.
- **Orion**: the trophy (item 34646) and its pet (`pets.ts`, follower 16631, the Blade-wielding
  look, idle 14882, walk 14883), 1 in 10 for killing him and certain on hard, as the Dark
  squirrel is. His model is 4.8k triangles, the heaviest pet: it follows on every map.
- **Combat Achievements** (`combatTasks.ts`, ten): reach phase 2 (easy) and phase 4 (medium); take
  all four artefacts in one fight (hard, a new goal, `artefacts`, never followed on hard mode,
  which has none); bind him with the Anchor six times (hard); kill him (elite); make his Cleave
  miss three times (elite); kill him without being hit by Unleash or the Beam (master); kill him
  in under 5:30 (master, `COMBAT_SPEED_SECONDS.ocellus`, a guess above the `GOD=1` bot's 4:56);
  kill him on hard (master); and kill him on hard taking 15 or less, the Siphon not counted
  (grandmaster). Section 9's _The Archive Holds_, _Refused_, _Grounded_ and _Nothing Lost_ need
  goals of their own (quadrants standing at a phase's end, refusals in a phase, rings taken,
  fragments lost); they're left for a later pass.

## 10. Music

**"Ascension"** (OSRS track 894, in our cache's music index as MIDI; 7:05), from phase 3, when he
takes up the Blade, as in OSRS. Before it, **"Artifacts of Old"**, which it replaces there.

How music's wired today: `MapDef.music` names a track, and `GameClient` plays its recording from
`src/media/music` (the name in lower case with underscores, from the OSRS Wiki) for the whole run
(`musicFor`, at the run's start). The game never plays the cache's MIDI. So:

- `src/media/music/ascension.ogg` and `artifacts_of_old.ogg`, from the wiki
  (`File:Ascension.ogg`, 5.95 MB, 7:12). Zachariah already plays another of the Archive's tracks,
  Blade of Forgotten Justice.
- A track for a phase (section 11.11): `BossPhasesDef.phases[i].music`, crossfaded by `GameClient`
  as the phase begins. With only `MapDef.music`, it'd be Ascension from the start, which is a fine
  first build.

**Built as** (step 10, 2026-12-01): `MapDef.music` Artifacts of Old, and phase 3's `music`
Ascension. `GameClient` crossfades on the phase's `bossStage` event, as the Sundering begins (3 s,
`GameAudio.playMusic`'s `fade`: the old track goes quiet as the new comes up, then it's let go).
A trailer's recording takes the switch at once, as it took tracks before.

**The rest of step 10, built as**:

- **The lower Archive** (11.12): `FloorDef.below`, a scatter of the Archive's roots (62769,
  62770, 300 triangles) and fallen shelves (62781, 778) far down, one to every 5 by 5 tiles of
  floor, its spot, piece, depth (3 to 6 tiles) and turn from a hash of its cell and the floor's
  seed, tinted the void's dim purple, drawn only where a hole's near (`FloorView.drawBelow`, as
  `under` is). The standing shelves (1.9k) were left out for the phone. Nothing's drawn while the
  floor's whole. `FloorDef.under` stays the Wardens' pillars and beams.
- **Sounds**: the game never plays an animation's own sounds, so his attacks were silent. Each now
  has the sound its own animation's frames name (`OCELLUS_SOUNDS`, from `sounds.ts seqs`): the
  charge's gathering and burst, his teleport, Unleash going up and landing, the slash, the
  superior slash (Cleave), his death, the reach into the Heart, the root arm and Obliteration
  (a phase's own threshold `sound`, new). The chains' crash and the Beam borrow two of the
  transformation's (12535, 12631): their own animations have none. The Anchor plays his expend's
  crash (12505) as it lands, and the player bends to set it down (827, the bury).
- **Water's bolt** is drawn three times its size, not twice.
- **Lights**: the room darkens as the floor goes, `phases[i].light`: ambient 0.72, 0.62 from phase
  3, 0.5 in phase 4.
- **The intro**: "Hooded Figure" on screen as he stands there (`BossIntroDef.before`, until 2.4 s
  after he rises), fading to "Ocellus, The Archive's Heart" as he changes. The shot editor
  (`?director=`) is for a map's `MapDef.cinematic`; his intro is a `BossIntroDef` with its pan, so
  it's tuned in the content, not there.
- **A dev's start at a phase**: `?devtools` on the dev server shows **Next phase (dev)** beside God
  mode in a boss fight (`Sim.devNextPhase`), to play a phase on its own.

## 11. Engine changes

Each is a field any boss can have, as the Arena fights' were, so a later fight can reuse it.

| #   | Change                                                                                                                                                                                                             | Files / systems                                                                                                                                                                                                                                                         | Why                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| 1   | **Portals**: pairs of mouths. A hero walking in comes out of the twin (0.4 s untouchable, 1.5 s before that pair takes them again); a bolt or a boss bullet crossing a mouth comes out of the twin, turned with it | `content/types.ts` (`ArenaFeatures.portals`, `BossAttackDef.rift`), `core/Sim.ts` (`stepPortals`, `stepProjectiles`, `stepBullets`), `core/arena.ts` (mouth crossing), `core/PlayerMovement.ts`, `client/BossFightView.ts` (`drawPortals`), `scripts/game/bossReads.ts` | Gates and rifts (7.2, 8): the fight's biggest new system |
| 2   | **Floor groups a boss acts on**: drop the group under a hero (`dropGroupUnder`), unless held; keep at least N; `erode` (the outer ring on a clock) and `raiseRing`                                                 | `core/ArenaFloor.ts`, `content/types.ts` (`FloorActionDef`, `FloorPatternDef`), `Sim.floorAct`                                                                                                                                                                          | Unleash, Obliteration, phase 4's rings                   |
| 3   | **A hold on the floor**: tiles within r of a point don't fall till then (they crack)                                                                                                                               | `core/ArenaFloor.ts` (`hold`), `client/FloorView.ts` (held tiles' glow)                                                                                                                                                                                                 | The Anchor                                               |
| 4   | **`FightAbilityDef.anchor`**: places a loc for so long, holds the floor, binds the boss in reach, drags down a lifted one                                                                                          | `content/types.ts`, `Sim.useAbility` (`fireAnchor`), `client/BossFightView.ts` (the anchor and its chain), `ui/AbilityButton.tsx`                                                                                                                                       | The button                                               |
| 5   | **A lifted boss** (`BossState.lift`): drawn higher, a share of each hit while up, pulled down                                                                                                                      | `core/Sim.ts` (`damageEnemy`), `client/GameView.ts` (actor height; bolts aim up at it)                                                                                                                                                                                  | Phase 4                                                  |
| 6   | **A charge the boss can be refused by**: a stationary enemy that can't die, charged by hits and more by the boss's own bullets; full, it stuns the boss and hits it for a share                                    | `content/types.ts` (`EnemyDef.charge`), `core/Sim.ts` (beside the totems, whose hitpoints are already the charge they need), the boss bar's second bar                                                                                                                  | The Blade (7.2)                                          |
| 7   | **A soul fragment**: a share of a hero's hitpoints taken into a pickup flung to a spot, drifting to the boss; fetched, it heals; reaching the boss, it heals the boss                                              | `core/Sim.ts` (beside `walkTo.heals` and the food pickup), `Hero` (whose it is), the view (4309-4316)                                                                                                                                                                   | The Siphon                                               |
| 8   | **Relics on plinths**: stepping on one gives a boon; a boss devours the group it's on                                                                                                                              | `ArenaFeatures.relics`, `core/Sim.ts`, `Hero.relics`, HUD row                                                                                                                                                                                                           | The islands (8)                                          |
| 9   | **Spokes**: strips out from the boss down set angles (four straight or four diagonal), each one's tiles made fragile                                                                                               | `content/types.ts` (a ground or swing shape), `core/arena.ts`, `bossReads.ts`                                                                                                                                                                                           | The Rending Charge                                       |
| 10  | **A turning hand**: a line from a point that turns all the time, with a notch                                                                                                                                      | Phosani's sweep (a one-bullet spread that turns each volley) may do: a beam drawn as the slash spot animation along it is the new part, `BossFightView`                                                                                                                 | The Hand                                                 |
| 11  | **Music by phase**                                                                                                                                                                                                 | `content/types.ts` (`BossPhasesDef.phases[i].music`), `client/GameClient.ts` (crossfade on the phase event)                                                                                                                                                             | Ascension from phase 3                                   |
| 12  | **What's under the floor, by map**: the lower Archive's shelves, roots and glow                                                                                                                                    | `content/types.ts` (`FloorDef.under` as a kit), `client/FloorView.ts`                                                                                                                                                                                                   | Holes that show the Archive below                        |
| 13  | **An unlock of several maps**                                                                                                                                                                                      | `content/types.ts` (`fight.requires` as a list), `content/maps.ts` (`isMapOpen`), the map screen                                                                                                                                                                        | After all of Act II's fights and Zachariah               |
| 14  | **Ascension as a loss**: the floor's last tile gone ends the run                                                                                                                                                   | `core/Sim.ts` (`endRun` with a cause), the results' words                                                                                                                                                                                                               | Phase 4's clock                                          |
| 15  | **The bot**: gates, rifts (stepping out, shooting back), the Blade's line, choosing the quadrant for Unleash, anchoring, fetching fragments, the rings                                                             | `scripts/game/simulate-run.ts` (`fightMove`, `kitPlan`), `scripts/game/bossReads.ts`, flags `ANCHOR=never`, `GATES=never`                                                                                                                                               | Its numbers are how it's tuned                           |

Already there, and used as they are: the floor's falls, cracks, rebuilds, groups and `drop` action
and its pit (`ArenaFloor`, `FloorView`, the Wardens'); `BossDef.guard` and `opens`, `stunGrace`;
`strikeAt`; hitpoint phases, thresholds and `barPerPhase`; `ImpactDef`; `tether` (the Siphon's beam);
a boss's summons (`summon.thrown`) and `EnemyDef.bursts` (the Rift); `ground` marks with `chain`
(the void chains); `BossIntroDef` with `pan` and `faces`; `MapDef.lighting`; `MapDef.hits`; trophies
and pets.

**Built so far** (steps 3 and 4): row 3 (`ArenaFloor.hold`, with `cracked` tiles and `rend`), row 4
(`FightAbilityDef.anchor`: holding and binding; dragging down is phase 4's) and row 9 (`spokes`, a
ground attack's spots, each a strip `GroundHazard`), and the bot's spokes, earth, water, falling
tiles and anchoring (`anchorFightMove`, `anchorPress`, `ANCHOR=never`). Not in the table but
needed: the floor's never-split rule now counts pieces (`ArenaFloor.splits`), since the Archive's
floor is five from the start. `docs/DEVELOPMENT.md`, Boss fights as data, has the fields.

**Built in steps 5 and 6**: row 1 (`ArenaFeatures.gates`, `BossAttackDef.rift`, `Sim.portals`,
`core/portals.ts`; heroes, crossbow bolts and boss bullets through; no co-op prediction, as the
fight's solo), row 6 (`EnemyDef.charge`, stood by `BossPhasesDef` `stands`), row 10 (a hand of
its own, `BossAttackDef.hand`: Phosani's sweep didn't do, 7.2's notes say why), and of row 15 the
gates, the rifts and the Blade's line (`bladeFightMove`, `handPlan`, `GATES=never`). New beside
them: a phase's own form, threshold, hands and islands it devours (`BossPhasesDef.phases[i]`
`look`, `threshold`, `hands`, `devours`), each form baking its own seqs (`EnemyDef.lookSeqs`),
`BossAttackDef.discharge`, and a floor group dropped whole (`FloorActionDef` drop `whole`).

**Built in steps 7 and 8**: row 2 (`BossAttackDef.unleash`, `FloorActionDef` drop `forever`,
`BossPhasesDef` `rings`, `ArenaFloor.doom`, `spare`, `raiseTiles`, `cutOff`), row 5
(`BossPhasesDef` `lift`, `BossState.lift`, the view's height), row 7 (`BossAttackDef.siphon`,
`Sim.fragments`), row 14 (`Sim.endCause`, the results' words) and of row 15 Unleash, the
fragments, the stones, the drag-down and the rings (`escapeFloor`, `walkVia`, `fetchFragment`,
`voidStand`, `anchorPress`). New beside them: a phase's `walk`, its threshold's `form`, `floor`
and `devour`, `shatters`, `scars`, `spaced`, `summon.thrown.onGroups`, `EnemyDef.siphons`,
`bursts.shootable`, `BossDef.fallRebuild` and a ground mark's `tile` spot. `docs/DEVELOPMENT.md`
has them.

**Built in steps 9 to 11**: row 8 (`ArenaFeatures.artefacts`, `Sim.artefacts`, `Hero.artefacts`,
the HUD's row), row 11 (`BossPhasesDef.phases[i].music`, `GameAudio`'s crossfade) and row 12
(`FloorDef.below`: a scatter far down, not `under` as a kit), and of row 15 the artefacts, a spare
quadrant for Unleash, and the long walk round to him across the gaps. Row 13's dropped (open from
the start). New beside them: `BossAttackDef.hard`, `EnemyDef.quickens`, `rings.hardEvery`, a
phase's `threshold.sound`, `BossIntroDef.before`, `siphon.back`, `MapDef.fight.weaponDamage`, the
`artefacts` Combat Achievement goal and `Sim.devNextPhase`.

**Built in the arena rework** (5.3): `FloorDef.levels` (heights and ramps drawn by hand, ramps one
after another the same way one slope), `FloorDef.step`, ledges in the floor's pieces, cut-offs
and rebuilds (`ArenaFloor.ledgeBetween`), `FloorDef.collapse` (the Archive's blocks breaking up,
drawn only), `FloorDef.drift` and `below.round`, `FloorDef.pillarsStopBullets`, a hand and a spoke
stopped by a floor pillar (`Sim.handReach`, `spokeLength`), the boss view's ground on the floor's
heights, and the bot's walks and dodges round ledges (`walkVia`, `straightOver`, `openTo`).
Every other fight's run hash is as it was (each fight map's, seeds 1 and 2, normal and hard).

Co-op: section 15 asks. If it's in, portals need the movement prediction to know them (or to be
corrected as on ice), each hero's Anchor is their own, Unleash takes the quadrant most of the party
is on, the fragment is the hero's own, and everything that hits where a player stands goes through
`forEachHeroInReach`.

## 12. On a phone

The budget is 69k triangles at 844 × 390 (the phone's camera at 15 tiles). The Owl's Court is
46-52k with all its statues, Yama's busiest 62k. Measured from the cache (triangles):

| Piece                                            | Each               | At most on a phone's screen | Plan                                                                                 |
| ------------------------------------------------ | ------------------ | --------------------------- | ------------------------------------------------------------------------------------ |
| Floor tile (63207)                               | 16                 | ~300 tiles: 4.8k            | Tops only at rest, as the palace's are                                               |
| Ocellus, phase 1 / 2 / 3                         | 3.4k / 3.5k / 4.8k | 1                           | The heaviest boss yet: no stand-ins round him                                        |
| The Blade (npc 16683)                            | 0.8k               | 1                           | The npc, not the loc (2k)                                                            |
| Gate (62685)                                     | 1.8k               | 2                           | The rim's; an island's gate as its spot animation (4272, 1.7k) only once you're near |
| Rift (4272)                                      | 1.7k               | 2                           | One pair at a time                                                                   |
| Unleash's quadrant (4317)                        | 2.8k               | 1                           | One quadrant at a time                                                               |
| Rending Charge cracks (4236-4259)                | 1.1k               | 4 spokes                    | One spot animation per 3 tiles of spoke, 4 spokes, not 8                             |
| Shelves (62777), fallen (62781), roots, braziers | 0.3-1.9k           | 2 islands in view, 4 roots  | Islands are mostly off a phone's screen from the platform                            |
| Void entities (16678-16680)                      | 0.3k               | 2                           |                                                                                      |
| The lower Archive under the floor                | —                  | near holes only             | Grows as the floor goes; check phase 3's emptiest floor                              |

**Measured at rest** (step 2, `frameProbe` at 844 × 390, the phone's camera, Ocellus on the Heart
and nothing falling): 19k at the start on the bridge, 27k by the Heart, 27k at the north-east
gate, 24k by the south-west one and 36k on the north seam with both north islands in view, of
which the world (the map's roots, shelves and gates) is 5-17k and the floor and actors the rest.
`floorLint`'s rough count: 33k at rest, 53k at its busiest (`SKIN_TRIANGLES` has the Archive's
skins, their tops estimated).

**Measured in phase 1** (steps 3 and 4, `frameProbe` at 844 × 390): 31k by the Heart at rest
with nothing coming, **34k at its busiest** (the pair of Rending Charges winding up, eight spokes
of cracks, with him on the Heart and tiles falling round you), 32k with the Anchor down and its
chain on him. Each spoke's cracks are two of the crack model (1.1k each), so eight spokes are
about 18k: the pair is the heaviest thing in phase 1.

**Measured in phase 2** (steps 5 and 6, `frameProbe` at 844 × 390): 35k with both hands
turning and the Blade up, 39k with a rift open and its bolts in the air, 40k through a
Discharge's warning and its ring, **41k at its busiest** (on the rim by the north-east gate, both
its portals and the island in view, his rift by him), 27k on an island. The portals are the
orange safe portal (4272, 1.7k) at each mouth, his rift the same tinted purple; the hands and the
ring are drawn on the floor, not as models.

**Measured in phases 3 and 4** (steps 7 and 8, `frameProbe` at 844 × 390): 35k with a Shadow
Slash winding up by the Heart, **40k at phase 3's busiest** (an Unleash's quadrant shaking with
the stones and the Heart in view), 30k with a Void Rift and a Void Siphon's beam up, 31k with a
ring of the disc shaking and him lifted, 20k on the disc after it. **Obliteration was 81k to 100k**
(every tile past the disc shaking a second and then falling with its chips and dust at once):
each shakes half a second now, over 5 s not 4, and only one in four of what goes for good
(`ArenaFloor.lost`) throws up chips, dust and grit (`FloorView`'s `MANY_SHARE`), which brought it to
**46k at its peak**, sampled every second through it. The real room's unleash glow (4317-4320,
2.8k) isn't used (7.3).

**Measured with steps 9 to 11 in** (`frameProbe` at 844 × 390, the phone's camera, one sample
each): phase 1 at rest 33k, a pair of Rending Charges 35k; phase 2 with a rift open by the
north-east gate 38k, on an island by its artefact 30k; phase 3's Unleash on the south-east
quadrant 42k (its peak), the lower Archive seen through the seams and the fallen quadrant 37k to
40k; Obliteration sampled each 1.2 s from its start 33k, 33k, 36k and 37k, then the disc with the
lower Archive all round it 37k, and the chains 30k. The lower Archive adds 2k to 5k where it's
seen (its pieces are 300 and 778 triangles, one to every 5 by 5 tiles near a hole). All well under
69k.

**Measured with the arena rework** (5.3, `frameProbe` at 844 × 390, the phone's camera, one sample
each): phase 1 at rest 41k, a pair of Rending Charges 47k; phase 2 with a rift open 50k; phase
3's Sundering 59k (its peak), an Unleash's quadrant through its cracks, burst and crumble 53k,
56k and 55k; Obliteration sampled as it falls 44k, 44k and 57k, then the disc 42k, a ring shaking
48k and crumbling 50k; his death with the floor coming back 50k. The first cut was 48k at rest
and 70k at the Sundering: the raised tiles' sides were drawn down to the void's level all round
the rim (1.75 tiles of a tile drawn again and again), and the rubble and the lower Archive past
the edge all round. The sides now go down only to the floor beside them (the rim has its cut
edge already), and what's round the floor is drawn only near the camera. **The tick** (`TICKS`,
the sim alone): 0.04 to 0.08 ms on average through each phase; at its peak 2.1 ms as Unleash's
quadrant falls (5 to 6 ms before: the floor's flow field), 0.3 ms through Obliteration's fall,
and one-off ticks of 15 ms as he rises and 17 ms as he dies (26 to 28 before).

Busiest by estimate before it was built: phase 2 with two rifts and a gate in view about 35k, phase 3's Unleash with
holes and the lower Archive 40-50k. Each phase's busiest moment is measured with `frameProbe` at
844 × 390 before its pull request, and `floorLint`'s rough count is held to 69k.

## 13. Build order

Each step is about one agent's job, with its tests and a sim, and lands as its own pull request
(or a branch of steps, at Dynny's word).

1. **The hero and the crossbows**: the Archivist, the Ascension crossbows weapon (both seqs in turn,
   the bolt checked by eye, `stances.ts`), `content/ocellus.ts` with the ids, `slim-cache` picking
   them up. A dev map to fire them on.
2. **The arena**: `archiveHeart.ts` (platform, Heart, seams and stones as groups, islands, gates as
   features, the bridge, the rim, the void, lighting), `shippedMaps.ts`, the `MapDef` with `fight`,
   `test:maps`, `floorLint` and a phone count at rest.
3. **Phase 1**: Ocellus as a `BossDef` (intro from the Hooded Figure, 16672 to 16674), Earth, Water,
   Keeper's Step, the Rending Charge (spokes, 11.9), expended guard. The bot reads spokes.
4. **The Anchor** (11.3, 11.4): hold, bind, the HUD button and its guide; phase 1 played with it.
5. **Portals** (11.1): the gates first, then rifts; heroes and bolts through; the bot and its tests;
   co-op's movement if co-op's in.
6. **Phase 2**: the Blade (11.6), the Hand (11.10), Rift Volley, Discharge, islands open; the
   threshold set piece.
7. **Phase 3**: the Sundering, Slash, Cleave and the stones, Unleash (11.2), the Siphon and fragment
   (11.7), void entities.
8. **Phase 4**: lift (11.5), the rings, drag-down, chains, the Beam, the loss by Ascension (11.14),
   his death and the floor rebuilt.
9. **Islands and artefacts** (11.8), devouring.
10. **Music by phase** (11.11), the lower Archive (11.12), impacts, lights, the intro's cinematic
    (the shot editor), a phone pass per phase.
11. **Unlock (11.13), hard mode, the pet, Combat Achievements**, `GAMEPLAY.md`, `CHANGELOG.md`,
    `DEVELOPMENT.md`'s Boss fights as data, and the bot's full sweeps (section 9's table).

## 14. Checks, and risks

**Sims.** `MAP=ocellus META=max ARMOURY=max DODGE=1`, 200 seeds, careful and `REACT=0.25`; `GOD=1`
for the length (20 seeds); `HARD=1`; `ANCHOR=never` (must never win), `GATES=never`; each phase on
its own with a start-at-phase flag for tuning. `CA=1` for the tasks.

**Tests** (`core/Ocellus.test.ts`): a hero and a bolt through a gate and a rift; Unleash drops the
quadrant you're on and not an anchored one, and never fewer than two; the stones shattered and
back; the Blade's charge from bolts and from his volley, and the refusal; the fragment fetched and
reaching him; the rings on their clock and one back for a drag-down; Ascension ends the run; the
floor never cuts you off from the Heart before phase 4; every warning's spare time (7.5) as a test,
as Zachariah's shadows are tested tile by tile.

**Risks.**

- **Too much to read.** Four phases each with a new verb (spokes; the Hand, rifts and the Blade;
  choosing the quadrant; the Anchor's clock) is the most any fight has asked. The first playtest
  should be phase by phase (a dev start-at-phase), so each can be judged on its own.
- **The rose on the floor.** The Owl's Court's checker read as a board game when it was laid as
  rugs. The rose is the real room's floor, and quiet; the charge's own cracks are the tell. If it
  reads as painted-on, the spokes go and the charge picks its angles from where you are.
- **Portals and co-op.** Teleporting heroes are new to the movement rules co-op's prediction shares;
  a guest's prediction will need them or will jump. Solo first.
- **Floor and the flow field.** A quadrant falling is a hundred tiles at once: the grid's version
  goes up and every flow field's worked out again in one tick. Measure the tick (`TICKS=1`).
- **The phone.** Ocellus's phase 3 model is 4.8k on its own, and gates and rifts are heavy.
- **The bot.** It has never had to choose where to stand for the map's sake, nor use a portal. Its
  numbers will lag a person's more than on other fights; the `GOD=1` length and the two bots'
  bracket are the measures, as for the Awakened.
- **Not verified here**: how any of it looks in the game (nothing was built or drawn in the
  game; the real room and the models were looked at in the map viewer and drawn offline), the
  Ascension bolt's model (4437 has model 3135 and no animation in this cache), the crossbows' seqs on
  a player, and RuneLite's names for the ids (they're from its current list, but every id used
  above was checked to exist in `osrs-242_2026-11-03`).

## 15. Open for Dynny

**Dynny's answers (2026-11-30), which override the defaults below and anything above:**

1. The hero: **the Archivist**.
2. Co-op: **solo only** (`fight.solo`). Co-op came after (16.20): one Ocellus for the party,
   everyone the Archivist.
3. How hard: **the targets in section 9**.
4. Phase 4's loss: **yes**, the floor running out ends the run.
5. Music: **as in OSRS**: Artifacts of Old for phases 1 and 2, then Ascension from phase 3, so
   music by phase (11.11) is in.
6. The unlock: **open by default**, with no fights needed first, so 11.13 (an unlock of several
   maps) is dropped.
7. The artefacts: **yes**.
8. Rewards: **the Ascension crossbows as a weapon** are the main reward, unlocked by beating him
   for use in other runs. **Keep the pet drop**: Orion, 1 in 10, certain on hard.

The questions as asked, each with what we'd do if he doesn't say.

1. **The hero.** The Archivist, a Guthixian with Ascension crossbows, made for the fight? Or the
   player's own pick of Act II's four? _Default: the Archivist._
2. **Co-op.** Solo only (`fight.solo`), as the first build? _Default: solo first, co-op after, as
   the team fight OSRS's is._
3. **How hard.** Careful bot 15-25% and reacting bot 1-3% on normal (section 9): harder than the
   Awakened as they are, easier than their hardening. _Default: those._
4. **Phase 4's loss.** The floor running out kills: the fight's only clock. _Default: yes, at 12 s a
   ring._
5. **The Archive's music.** Artifacts of Old for phases 1 and 2, then Ascension? Or Ascension
   throughout? _Default: both, Ascension from phase 3, as in OSRS; Ascension throughout until music
   by phase is built._
6. **The unlock.** All four Awakened fights and Zachariah, or the Forgotten Four gauntlet cleared?
   _Default: the five fights beaten._
7. **The artefacts.** Four boons on islands he devours? _Default: yes; they can be cut without
   touching the rest if the fight's too busy._
8. **Rewards.** Orion 1 in 10 (certain on hard), the crossbows' look for a first kill. _Default:
   those._

## 16. The restructure: the Guardian, the chase, the Vault (Dynny, 2026-12-01)

Dynny's ideas (18:34Z) and answers (18:38Z), which override sections 5 and 7 where they differ:

- Phase 1: the **Archive Guardian** (the raid's first boss) is at the centre, firing its laser.
  You still fight **Ocellus**; the Guardian is there to cause havoc.
- Phase 2: **the Blade falls from the sky**, strikes the Guardian and pins it to the ground; the map
  starts shaking and falling apart. You fight Ocellus.
- Then Ocellus goes **through a portal** and you chase him: a very quick escape, islands crumbling
  under you and ground spots falling. **Falling is a loss.** 30-45 s.
- You land in a **new arena**. The Guardian and the Blade fall from the sky to its centre, the
  Guardian explodes, the Blade remains. **Ocellus grabs the Blade and the fight goes on as it is**
  (Unbound, then Ascension), unless something better comes up.

### 16.1 Shape

| Part                              | Where                                                                                                  | Music                                        | Ocellus                                                                                                            | The Guardian                                                                                                                     | The floor                                                                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Phase 1, the Keeper** (100-72%) | **The Archive**: a new arena, the real round room's look (walls, shelves, braziers) on the real slices | Artifacts of Old                             | As now: Earth, Water, Rending Charge, Keeper's Step                                                                | Flies over the centre (14745): **Hyper Beam** and **Mushrooms**                                                                  | Whole; tiles crack and fall back as now                                                                                          |
| **Phase 2, the Blade** (72-44%)   | The Archive                                                                                            | Artifacts of Old                             | As now: the Hand, Rift Volley, Discharge; **the Blade refuses him** becomes "he can't pull it out of the Guardian" | **Pinned** at the centre by the Blade (4280 drop, 14747 to the ground, 14746 held, 4281 root fire): thrashes, **vines** round it | **Falling apart**: the room shakes and a quadrant or straight goes every ~15 s with the real collapse; about half is gone by 44% |
| **The chase** (at 44%, 30-45 s)   | **The Rift**: a path of islands through the void                                                       | Artifacts of Old rising, or silence + rumble | Opens a portal (4271), steps through (14812, 4266); seen ahead now and then                                        | Gone                                                                                                                             | Islands crumble behind and under you; **falling ground spots** (debris 4346, 1 s shadow); falling is a loss                      |
| **Arrival** (~8 s)                | **The Vault**: build G's floating Heart arena                                                          | **Ascension** starts                         | Steps out of his portal                                                                                            | Falls from the sky with the Blade in it, crashes at the centre, **explodes** (14749, 4261-4265)                                  | The crash cracks the ring round the centre                                                                                       |
| **Phase 3, Unbound** (44-14%)     | The Vault                                                                                              | Ascension                                    | As now; starts with **the Pull** (16.4)                                                                            | Its wreck                                                                                                                        | As now: the Sundering, Unleash, stones, islands                                                                                  |
| **Phase 4, Ascension** (14-0%)    | The Vault                                                                                              | Ascension                                    | As now                                                                                                             |                                                                                                                                  | As now: Obliteration, the disc and rings                                                                                         |

### 16.2 The Guardian's havoc

It isn't a target (bolts pass through, no bar), has its own clock, and never attacks while Ocellus
is mid-kneel.

| Attack         | Phase                    | Tell                                                                                                                  | Hitbox                                                    | Counterplay                                                                                                                                                       | The map                                                                               | Damage                     | Warning |
| -------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------- | ------- |
| **Hyper Beam** | 1, every ~12 s           | "The Guardian focuses on you": a thin red line from its eye to you, following you for 1.5 s, then holding still 0.5 s | A 1.4-wide line from it to the rim through where you were | Be off the line when it holds; or **put a pillar or Ocellus between you**: the beam stops at a pillar, and hits Ocellus (6% of his hitpoints, his guard down 2 s) | **Burns the tiles it crosses**: cracked, they fall 3 s later and come back 10 s after | 20                         | 2.0 s   |
| **Mushrooms**  | 1, between beams         | Three mushrooms (14756) pop up round you                                                                              | 1 tile round each, after 3 s                              | Walk out                                                                                                                                                          |                                                                                       | 6, and your run slowed 2 s | 3.0 s   |
| **Vines**      | 2, pinned                | Roots crack the floor (3x3 glow) round the centre, 2-4 at a time                                                      | 3x3                                                       | Keep away from the centre, or step out                                                                                                                            |                                                                                       | 8                          | 1.2 s   |
| **Thrash**     | 2, when a quadrant falls | It heaves against the Blade; a shockwave from the centre                                                              | A ring, 1 thick, 5 tiles a second                         | Cross it at a gap, or be beyond 9 tiles                                                                                                                           |                                                                                       | 6                          | 1.0 s   |

H2b (16.10) changed the Hyper Beam: the cache's beam (4204), through pillars (there are none
now) and through him; and the centre's the Guardian's alone.

### 16.3 The chase

Its own phase, timed, not by hitpoints: Ocellus's bar shows "Pursue" and stays where it was.

- A path of islands, 3-5 tiles across, through the void towards a portal, branching twice (one way
  shorter but with more falling spots). About 40 tiles in all at the Archivist's speed: 30-35 s for
  a clean run.
- Each island shakes when you step on it and **falls 2 s later** (1.4 s on hard); islands also fall
  behind you on a timer, so you can't wait.
- **Falling ground spots**: a shadow grows for 1 s, then a chunk lands (4346): 8 damage and the
  tile goes. 1-3 at a time ahead of you.
- Now and then Ocellus, seen ahead on an island, throws a Rift Volley back at you.
- The Anchor works: thrown on an island, it holds it 4 s (its usual cooldown).
- Falling is a loss. Reaching the portal: a white flash, and the Vault.

### 16.4 The Vault, and the Pull

The arrival is a short cut-scene (you can't be hurt): the Guardian falls out of the sky with the
Blade in it, crashes at the Heart and explodes; the Blade stands in the crater. Ocellus steps out of
his portal and walks to it.

**The Pull** (the "something better" for step 4): he has to drag the Blade out of the wreck, 6 s.
He's guard-down and takes double damage; **anchored during the Pull, he's bound 4 s more and loses
his first Unleash's warning shortcut** (it comes with the full 3 s). Then he has it (14878, 4282,
4283, 14881), the Sundering breaks the floor, and phase 3 goes on as now.

### 16.5 Engine work

1. **One map, three places**: the Archive, the Rift and the Vault are far apart in one map; the
   fight moves the player (as a fairy ring does) and the camera, and keeps the boss's state.
   Floor groups per place.
2. **A hazard actor**: the Guardian as an NPC that isn't a target, with its own attack clock and
   states (flying, pinned, wreck). Skeletal animations (14745-14772) through the actor bake: to
   check in game first.
3. **A timed phase** with no boss on the floor (the chase), and its loss.
4. **Scripted moments**: the Blade's fall onto the Guardian; the Guardian's fall and explosion.
5. **Collapse over time** in phase 2 (quadrants and straights on a schedule, never cutting you
   off).

### 16.6 Build order

- **H1**: the Guardian in game (skeletal check), the Archive arena, the three places in one map.
- **H2**: phases 1-2 with the Guardian; the Blade's fall; the Archive falling apart.
- **H3**: the chase.
- **H4**: the arrival, the Pull, phases 3-4 moved to the Vault.
- **H5**: tuning (sims in section 9's bands, with the chase's deaths counted), phone, shots.

### 16.7 H1, as built (2026-12-01)

**One map, three places.** Ocellus's map is 3 by 6 squares now (x 90-92, y 80-85, a square of void
round it): **the Vault** is build G's arena where it was (square 81, the same tiles, so build G's
numbers and the tours' coordinates hold), **the Rift** the two squares north of it (82-83) and
**the Archive** the next (84). Their boxes are 37 to 42 rows of void apart, more than either camera
sees past an edge. It's one floor (`FloorDef`, a box 47 by 242 over all three, ~11k tiles, ~2k
before) with a group of each place's tiles (`archive`, `rift`, `vault`); the Archive's own groups
are `a_`-named, the Vault's are as they were.

- **Places** (`ArenaFeatures.places`, `ArenaPlaceDef`): each its middle (as `rise`), its boss
  square (as `MapDef.bossArena`), its arrival and its group. `Sim.place`, `bossSquare`,
  `riseSpot` and `arenaMiddle` go by the place the fight's in, so his step round the rim, the
  spokes, the hands, the Blade, the Discharge and phase 4's rings all turn about the place's
  middle. `Sim.moveToPlace(id)`: every hero to the place's arrival (side by side), the bosses to
  its middle, everything in the air and on the ground of his attacks cleared, the boss's windup
  dropped. A phase's `place` moves the fight as its threshold begins. The client **cuts** the
  camera when `placeIndex` changes (its eased height and its lean towards him snap; the player's
  `prevX`/`prevY` are set, so there's nothing to interpolate): no pan across the void.
- **The flow** (minimal, as H1 asks): phases 1 and 2 in the Archive, phase 3's threshold moves
  everyone to the Vault at once (the chase, H3, will go between), phases 3 and 4 there as before.
  The Vault's arrival is on its south-west quadrant's slices, 4 west and 8 south of the Heart (not
  the south straight: the Sundering drops it at once). Phase 4's Obliteration takes only the
  place's floor (`place.group`), timed rim-in over the Vault alone.
- **Moved to phase 3 with the islands**: the gates (they were open from phase 2) and the islands'
  devouring. The Archive has no islands, so the artefacts can't be fetched before phase 3 now.
- **Dev**: `?devtools` adds **Next place** (Archive, Rift, Vault and round) and a button for each
  of the Guardian's poses; each of the Archive's quadrants and straights has its **Drop** button
  (the floor pieces' own, as the Vault's).

**The Archive** (`scaperune/maps/ocellusArchive.ts`): the real round room's look, on its real pieces,
our own layout:

- **The centre**: the real centre piece over a 5 by 5 (`a_centre`, solid), where the Guardian
  hovers (and H2 pins it); a ring of our tiles round it (`a_core`, Chebyshev 3), which every
  quadrant and straight touches, so any of them can go without cutting the rest off.
- **Four quadrants**, each the real room's two slices (85 tiles of slice and its two pillars),
  moved **a tile** out along their diagonal (the Vault's are 2), and a strip of our tiles beside
  each straight (its apron): `a_quadrant_<c>` falls whole, its slices playing the real collapse.
  **Four straights**, moved a tile out along their seams (4 to 13 out): `a_straight_<s>`, band by
  band. Both are `reinforced` as the Vault's are: Earth and the spokes crack only our tiles.
- **Eight pillars** (the room's 63200-63202, random), on the slices 7.6 out at 22.5° off each
  seam: between the Rending Charge's spokes, so they're cover from a line out of the centre (the
  Hyper Beam, H2) without blocking a spoke. They stop shots and his rift bolts as the Vault's
  ruins do (`pillarsStopBullets`), and stand when the floor round them falls.
- **Round it, over the void**: the real room's walls (`TFA_WALLKIT_ARCHIVE02`) where the real room
  has them, its floor level's pieces (skull-carved west, north, east, a filler either side of
  each, a skull-carved corner on each diagonal; 15 locs), the south's two fillers the north's
  turned round, with a gap for the bridge; and its four braziers on the diagonals a tile off the
  rim, as the real room's stand.
- The bridge in from the south (10 long, 3 wide), dropped by the seal as before (one `bridge`
  group with the Vault's, which nobody walks now). 29 across, its rim 14 out; the walls' inner faces
  at 18.
- No shelves: the real round room has none, and over the void they'd float. The wall kit's lower
  pieces (`CORNER00`, `FILLER00`, `STRAIGHT00`, the level below's) aren't laid: the floor's level's
  read as walls from the game's cameras.

Phase 1 and 2's kit fits it unchanged: the rim at 12 is floor all round (the diagonals' slices
reach 12.7), the spokes run to the rim (17 is past it), the Hand's 16 is past the straights' ends.

**The Rift** is a placeholder: six 5 by 5 islands, zig-zagging south, each joined to the next by a
path 2 wide (groups `rift_0` to `rift_5`, in order), about 70 tiles end to end. H3 lays it out.

**The Archive Guardian** (16660) is a prop that acts (`MapPropDef` `id`, `poses`, `place`;
`Sim.setPropPose`): drawn over the Archive's centre, facing south, only while the fight's there,
in a pose the sim says (each played once into its `then`, or looped): fly 14745, land 14747 into
ground 14746, take off 14748 into fly, special 14753, enraged 14754, spawn 14755, death 14749 into
its pose 14758. It isn't in the sim's hash, nor a target. Its **skeletal animations play** through
the actor bake (`ActorBakeLoader` takes a skeletal seq a pose every 3 client ticks), as Yama's
throne does.

**Its spot animations** (4199-4208, all skeletal) **play too**: the spot animation bake takes the
same path (`SpotAnimModelLoader` poses with the NPCs' animator, skeletal seqs included), each
baked with all its frames (4199 30 frames for its 90 ticks, 4204 140 for 420, and so on). In the
game, played as plain effects on the floor, the dust (4200), the leaves (4202) and the two spawn
vines (4206, 4207) show; the rest don't, as placed, and looking at their frames off line says why
(`~/assistant/plans/ocellus/` probe `spotbox.ts`): they're made to be played on the Guardian, high,
turned its way. **4204, its enrage, is the Hyper Beam**: a charge round the eye, then a beam 20
tiles long along the model's back (-z), from about 4 tiles up; **4205, its special**, sweeps 20
tiles out and 18 either side; 4199 (its ranged spot) is see-through for its first half, then a
line 8 tiles forward; much of 4199 and 4204's first frames are under the model's origin, so under
the floor if played at its height. So H2 can use 4204 for the beam, played at the Guardian, raised
to its eye and turned to the player (an effect's height is already there; its turn is H2's to
check), and keep drawing the beam's line itself as the hitbox, as the Hand's strip is. Nothing
needed fixing in the client.

**Phone** (`frameProbe` at 844 × 390, the phone's camera, 30 frames a sample): the Archive at
rest 42k to 50k (50k from the start of the bridge, the most of it in view; the walls are about 10k
of the world's triangles, the Guardian 2.3k); a quadrant collapsing 56k to 58k through its
warning, **61.5k** as it falls, 54k after; a straight 56k to 58k; the Vault on arrival 47k. All
under the 69k budget. No cost from the other two places: what's off screen isn't drawn.

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`, nothing retuned), to see nothing's
broken, not to tune:

| Bot (seeds)  | Build G                                      | H1                                                      |
| ------------ | -------------------------------------------- | ------------------------------------------------------- |
| `GOD=1` (20) | 20 wins, 5:21 (4:52-5:56); 79, 67, 110, 70 s | 20 wins, **5:36** (5:08-6:11); phases 82, 67, 121, 73 s |
| Careful      | 37.5% of 200 (3 die in phase 2, 115 in 3)    | **16%** of 100 (2 die in phase 2, 79 in 3, 3 in 4)      |

The careful bot dies more in phase 3 because it reaches the Vault with fewer artefacts: 1.2 a
run, 2.9 before. The gates opened in phase 2 and it fetched them then; now they open as phase 3
begins, when the Sundering takes two islands, their artefacts with them, first. It happens to be
in the 15-25% band; H5 tunes the fight as it'll be. The first `GOD=1` run stalled 9 of 20 seeds
in phase 3: a boss thrown by the Blade (`flung`) or mid-step (`leap`) as the fight moved landed
back in the Archive. `moveToPlace` clears both now (a test).

**Tick** (`Sim.step` on the real map): 0.2 to 0.26 ms on average through every phase (0.1 to 0.2
before: the floor's box is five times the tiles), at their peaks 1.4 ms as an Archive quadrant
falls, 1.7 ms a straight, 3.6 ms in phase 2, 4.3 ms through Obliteration.

**Deviations from 16.1, and what H2 should know**:

- **Ocellus and the Guardian share the centre**: his intro rises at the Archive's middle (the
  place's `rise`) and the Rending Charge steps him back there, under the Guardian (it hovers high
  enough that they don't cross in the shots, but they're one spot). H2 might give the Guardian's
  pin its own spot, or his charge another middle.
- The Blade stands at the place's middle in phase 2 (as before), which is where the Guardian is:
  right for "the Blade falls and pins it", but its fall and the pin are H2's.
- The Guardian is a prop, not a sim actor: H2's hazard actor (its clock, the beam's line, mushrooms,
  vines, thrash) is new sim state; the prop's poses are how it's drawn. The beam's line of sight
  can use the floor's pillar tiles as the Hand's and the spokes' already do.
- The pillars stand in the way of his Rift Volley's bolts too (`pillarsStopBullets`): south of the
  Blade, a twin rift's bolts often hit one (the test now stands south-east).
- The Archive's collapse needs only H2's schedule: every quadrant and straight has its fall (the
  pieces' `fall`, as the dev buttons use). A group's drop isn't checked against the
  never-cut-off rule, so the schedule keeps to it itself; the core ring touches every quadrant and
  straight, so any one can go and what's left stays joined to the centre (the map test walks
  each place; a test of the schedule is H2's).
- The braziers and pillars stand over the void once the floor round them falls, as the Vault's ruins
  do.

### 16.8 H2, as built (2026-12-01)

**The Guardian is a hazard actor** (`BossDef.hazardActor`, `BossHazardActorDef`; `Sim.hazardActor`,
`stepHazardActor`): not an enemy (no bar, nothing aims at it, bolts go through), drawn as the
Archive's prop (its poses set by the sim, now turned too: `propPoses` `yaw`), with a clock for
each of its attacks per phase (`BossAmbientDef`s, its first after `delay`, each may set a pose).
Its attacks are Ocellus's (`ATTACKS`, weight 0 and no phases, so he never picks them): what hits
you is said to be his, and they're baked with him. Its clocks **stand still** while he's in his
intro, a threshold, stunned, or while the Blade's falling onto it: nothing of its starts then
(what's already going finishes). It's `flying` in phase 1, `pinned` in phase 2 and `gone` from
phase 3 (the fight's in the Vault). Dev: a button for each of its attacks (`devHazardAttack`).

| Attack         | As built                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hyper Beam** | Phase 1, every 12 s from 6 s in. "The Guardian focuses on you": it turns to you, its enrage's pose (14754) and the charge round its eye (4204, frames 140-240: the cache's own beam isn't stopped by pillars, so ours is drawn); a thin red line from its eye through you, **following you 1.4 s**, then **held 0.6 s** with its 1.4-wide strip filling. It fires from the centre piece's edge (2.5 out, so never at him under it) to the rim, **stopped by a pillar** (`spokeLength`) and **by Ocellus**: he takes **6%** of his hitpoints (a hit's roll either way) and his guard drops **2 s**. 20 damage. The tiles it crosses crack and fall 3 s later, back 10 s after (the floor's `dropUnder`, as his earth's: the slices and straights are reinforced, so only our tiles). Drawn: a white-hot beam from its eye to where it stopped, 0.5 s. |
| **Mushrooms**  | Phase 1, every 12 s from 12 s in (6 s after each beam). Three round you, one over where you stand (a tile out, 1 round each): the mushroom loc popping up (62578, its 14756 played once), the Guardian's special pose (14753). They burst 3 s later: 6, and **your run slowed 2 s** (−0.35, "Spores: slowed").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Vines**      | Phase 2, every 10 s. 2 to 4 squares of 3×3 round the centre (3.5 to 7 out, on standing floor), the first by you when you're that close (`GroundPatternDef` spots `middle`); glowing 1.2 s (a red square filling, its spawn's vines 4206 growing), then 8 (4207 as they hit).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Thrash**     | Phase 2, as each piece of the collapse goes (2 s into its 3 s warning, so the ring's out as it falls). A ring from the centre, shown 1 s first (`BossDischarge.warnTick`), out from 2.5 to 9 at 5 tiles a second, 1 thick, four gaps of 40° (one where each hand will be, as the Discharge's). 5 damage. Beyond 9, or in a gap, it passes you.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

**The Blade falls** (`BossHazardActorDef.pin`): as phase 2's threshold begins (his reach, 3.6 s),
the Blade (its stood enemy, as before) is unseen for 0.8 s, then falls from 14 tiles up over 0.7
s (`Enemy.dropIn`, drawn quicker as it comes) onto the Guardian, which is slammed down (14747,
then 14746 held: `pinned`), the root fire (4281) round it and the camera shaking; "The Blade
falls from the sky and pins the Guardian!" All within his threshold. 4280 (the sword's own drop)
isn't used: it's the same Blade model, which would be drawn twice. **He can't pull it out of
the Guardian**: the Blade's charge is as it was, its words changed, and he stands **4.3 from
the centre** (`BossPhasesDef.standsBeside`: the pinned Guardian's 2.5, his 1.5 and a little),
off the Guardian as he reaches for it and as it throws him off.

**The Archive falling apart** (`BossPhasesDef.collapse`, `BossCollapseDef`; `Sim.stepCollapse`,
`collapsePick`): the room trembles (a shake every 4 s); a quadrant or straight goes every 16 s
from 10 s in, playing its real collapse and the floor's own warning (3 s, a straight's outer bands
later, never shorter), and sooner as his hitpoints go (the n-th once the phase is (n − ½)/4 done,
never closer than 8 s): **four of the eight by the end of phase 2**. The pick: never one whose
fall would leave floor cut off from the centre from where the player stands, nor one they
couldn't walk off in its warning with a reaction to spare (3 s: 0.25 + the walk at 4 tiles a
second < 2.75 s); of the rest, **the one you're on**, then the one he's over, then the nearest
you. Any floor its fall would leave cut off from the centre falls with it (none can, as laid
out: the core ring touches every piece; the check is the schedule's own). Its tests: four
pieces in ~60 s, everything left joined to the centre, and time to walk off, over six seeds
wandering the room; the piece you're on taken first, and sooner by his hitpoints.

**The bots** (`bossReads.ts`): the Guardian's line, as it follows and as it's held, is in
`ocellusDanger` (its strip from 2.5 out to where it stops: behind a pillar is clear); 3×3 marks
are read as squares. On a line about to land (the beam, his spokes) the bot steps **straight off
it sideways** (`lineDodge`), on the roomier side, chosen once a line and kept while the line
follows (it'd catch up the other way), before it walks off a tile that's going: walking off a
cracked tile down the beam's own line was how the careful bot took most of its beams at first.
It doesn't use him as cover (0.1 to 0.15 beams on him a run, by chance).

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`):

| Bot (seeds)            | H1                                                  | H2                                                                     |
| ---------------------- | --------------------------------------------------- | ---------------------------------------------------------------------- |
| `GOD=1` (20)           | 20 wins, 5:36 (5:08-6:11); phases 82, 67, 121, 73 s | 20 wins, **5:28** (5:06-6:10); phases 80, 64, 118, 71 s; 4 pieces down |
| Careful (200)          | 16% of 100 (2 die in phase 2, 79 in 3)              | **13%** (26; 12 die in phase 2, 156 in 3, 6 in 4)                      |
| Reacting, `REACT=0.25` | 1 of 100 (52 die in phase 2, 45 in 3), H1 re-run    | **1 of 300** (189 die in phase 2, 107 in 3)                            |
| `ANCHOR=never` (30)    |                                                     | **0** (1 dies in phase 2, 20 in 3, 9 in 4)                             |

What the Guardian takes a run, careful / reacting: the beam 1.8 / 7, Thrash 3 / 3.4, the vines
1.3 / 2.4, the mushrooms 0.7 / 0.5 hitpoints; most of phase 2's deaths are still the Hand and
his rifts, with less floor to dodge them on.

**Retuned** (in order, by the sims): Thrash's gaps 30° → 40° and its damage 6 → 5; the vines
every 6 → 8 → 10 s; the collapse from 8 s → 10 s in, every 15 → 16 s (the fourth piece is the
one that most often came before a phase 2 death); and, of his, **the second hand from 63% →
58%** (the one change to Ocellus). The careful bot went 10.5% → 14% → 16% → 13% over these (±2.4
at 200 seeds); the reacting bot stays at 0 to 1 in 300. **Not met: the reacting bot's 1-3%.**
It was already short in H1 (1 in 100, half its deaths in phase 2: the Archive has no gates to
step out of the Hand by, as the Vault's islands were); H2's collapse and Thrash add to that wall.
H5's tuning, with the chase's deaths counted, is the place to ease phase 2 for it (the Hand's
turn or damage, or the Archive's floor).

**Phone** (`frameProbe` at 844 × 390, the phone's camera, 30 frames): phase 1 with the beam
locked on 44.5k, firing 43.3k (the beam is drawn on the overlay: no triangles); the Blade falling
51.5k, the Guardian slammed down 50.4k-51k; vines (three) 55.6k; Thrash 50.6k; a collapse's
warning 60.1k, its fall 60.1k, with Thrash 59k; half the Archive gone 51.8k. All under 69k.

**Tick** (`Sim.step` on the real map): 0.2 to 0.29 ms on average through phases 1 and 2 (as H1);
a beam locking or firing 0.2 ms; picking a piece of the collapse 0.9 to 1.3 ms (3 to 4 ms the
first time, warming up), its fall and Thrash at most 1.8 ms; phase 2's worst 5.5 ms (the first
pick).

**Deviations from 16.2**:

- The beam follows you **1.4 s and holds 0.6 s** (the design's 1.5 and 0.5): from its middle
  it's 1.05 to be clear of it (0.26 s), and 0.5 less a reaction left 0.25. Its warning is 2.0 s
  as the design says.
- It's fired from the centre piece's edge (2.5 out), so it can't hit him under it in phase 1
  (the charge steps him there). It doesn't reach out over floor gone for good (the bridge).
- **Its tiles crack only where they're ours**: the slices and straights are reinforced (they go
  only whole), so a beam across a quadrant cracks its apron and the core ring, not its slices.
- The cache's beam (4204's frames 255 on) isn't played: it sweeps up from under the floor to 20
  tiles and isn't stopped by a pillar or him. Ours is drawn on the overlay. 4205 (its special's
  20-tile sweep) isn't used: the mushrooms take its pose (14753) only.
- The mushrooms' ring isn't turned: east, 120° and 240° round you, always.
- Thrash is 5 damage with 40° gaps, the vines every 10 s, not 6 and 30°, and 8 (the sims).
- The collapse picks its pieces where you are, so on its own it took four on one side in the
  shots (you stood south): "about half gone" can be a half.

**For H3 (the chase)**:

- The Guardian's `gone` from phase 3; H3's chase is a phase with no Guardian in it, so give it no
  entry in `hazardActor.phases`. The Vault's arrival (H4) wants it back as a prop in the Vault
  (its own `MapPropDef` there, or the Archive's `place` widened), its fall and explosion scripted
  (`pin`'s pattern: a delayed `dropIn`, a pose set as it lands).
- `Enemy.dropIn` (unseen, then falling from height over its ticks) is how the Blade comes down:
  H4's Guardian-and-Blade fall can use it for the Blade, the prop's pose for the Guardian.
- `BossCollapseDef` takes any of the floor's pieces by group: the Rift's islands could crumble on
  it (every, apart, the player's first), but the chase wants islands that go as you step on them,
  a timer of its own.
- The Archive's half-gone floor isn't seen again after phase 2 (the fight moves on), so nothing
  needs it back.

### 16.9 H3, as built (2026-12-02)

**How it plays.** At phase 2's end (his 50%: the Archive's phases' `until`), Ocellus doesn't kneel
into Unbound: he says "You will not follow where I go!", a rift opens beside him (4271, then 4272
standing), he steps into it (his teleport, 14812, and 4266) and is gone. 2.6 s after his threshold
began the screen flashes the void's purple and you're on the Rift's first island, him ahead on the
first fork (4267 as he steps out), his bar reading **"Pursue"**, held where it was (empty: phase 2's
done). "After him through the Rift! The islands fall as you step on them: keep moving!" The
Archive's music goes on. The islands are the Archive's stone, lighter and darker by turns, joined
by necks of the gap's rocks (3 across, over the void); a short way's islands are the rose's purple.

- **Each island shakes as you step on it and falls 2 s later** (1.4 s on hard), for good: the
  floor's own warning, then gone. The first, where you land, starts shaking 1.2 s in. A fork, a
  bend or a meeting (5 by 5, the way turning across it: 6 tiles with its neck, 1.5 s at your pace,
  more than hard's 1.4) shakes a third longer (2.6 s, 1.82 s on hard), the first island too.
- **They fall behind you on a timer too**: 4 s in, then 2.6 tiles a second along the shortest way
  from the first island (`behind`), so an island nobody stepped on (the way not taken) goes anyway
  and there's no waiting it out.
- **Debris**: a shadow grows on a tile ahead of you for 1 s (`GroundPatternDef.shadow`), the
  debris's short fall (4347) coming down into it as it does; 8 to whoever's under it (0.6 round)
  and the tile falls 0.5 s later, for good. A lot every 1.5 s (0.75 s on a short way), of 1 (65%),
  2 or 3, never more than 3 at once, each 2.5 to 6.5 tiles nearer the portal than you along the
  way, never on the island you're on, a fork, bend or meeting, or within 4.5 of the portal, and
  never where it'd leave you no way on to the portal that doesn't pass beside a debris tile still
  there (`chaseWayOn`, the tile and the four beside it counted gone).
- **Ocellus ahead**: at each of his five perches (the forks, the meetings, the last island) he
  faces you, and once you're within 9 tiles he teleports on to the next (4266 out, unseen 0.8 s,
  4267 in); at the last he steps through the portal ahead of you. Every 8 s while you're 5 to 15
  tiles off (2.5 s after he arrives) he throws a **Parting Volley**: three of his rift bolts back
  at you, 0.35 s apart, each aimed afresh, after his 0.9 s cast (phase 2's tempo), 4 each.
- **The Anchor**: thrown on an island it holds it 4 s (the shaking stops, the tiles cracked), then
  it shakes again for its 2 s: its 6 s on the floor. Its cooldown as ever (10 s).
- **Falling is a loss**: a hero on a tile as it falls is taken by the void, and the run's lost
  ("You fell into the Rift. The void has taken you.", `Sim.endCause` "rift").
- **The portal**: within 1.2 tiles of it (the last island's south edge), a white flash, 0.35 s held
  (nothing can hurt you), and phase 3's threshold begins in the Vault as before (H1's
  `moveToPlace`): his reach into Unbound, the Sundering, Ascension starting.

**The Rift** (`maps/ocellusArchive.ts`): 48 islands in the map's two middle squares (45 by 68
tiles with the braziers), 41 rows of void from the Vault and 38 from the Archive. From the start
(north) a trunk to the first fork; there a long way round a bend (east 22, south 18) or a short
way across (a diagonal staircase of 4 by 4 islands, each sharing 2 by 2 or more with the next);
they meet, the trunk turns south and west to the second fork, and again a long way round (west
18, south 22) or a short way across, meeting before the last island and its portal. Walked from
the start to the portal: **103 tiles by the short ways, 124 by the long** (113 or 114 one of
each), 26 to 31 s at the Archivist's 4 tiles a second, and his 2.6 s portal and the flash on top.
The trunk's and long ways' islands are 3 or 4 along and 3 to 5 across, each joined to the last
by a neck of rocks 3 across; the junctions 5 by 5; four of the Archive's braziers stand over the
void off the bends and the start, lit. Each island's a floor group (`rift_<n>`, a character of
`RIFT_CHARS`, hiragana).

**Engine** (`BossChaseDef`, `phases[i].chase`; `Sim.chase`, `startChase`, `stepChase`): the chase
is phase 3's way in, not a phase of its own (see deviations). `passThreshold` starts it at phase
2's threshold, holding him there (`pauseEnd` and `shieldEnd` far off, so the Guardian, the hands
and the collapse stand still and nothing hurts him) and leaving the Blade in the Guardian; when a
hero reaches the portal, `endChase` runs the threshold into phase 3 (`nextPhase`, split out of
`passThreshold`). A boss in a chase does only its windup's landing in `stepBoss`. Its two portals
are his rift's look drawn by the portals' own view, `Portal.shown` (they take nothing through). An
unseen enemy (`dropIn` not begun) isn't pushed off the player or moved off fallen floor. Debris
that lands on a tile already going with its island falls sooner (its 0.5 s). `?devtools`' Next
phase steps through a chase at once (`devEndChase`), and dev god mode doesn't fall. The HUD's bar
reads the chase's `status`; the loss is `ui.result.rift`.

**The bot** (`bossReads.ts` `chaseMove`, `chasePress`): a timed way to the portal over the
islands, 8-way and never across a corner, each tile reached while it's there (0.55 s to spare at
3.8 tiles a second; an island it steps onto shaking from then, so off it in time), its 4 tiles
beside debris kept off till the debris tile's gone; failing that a dash with less to spare, or a
short wait; across his bolts only with time to spare once it's off the island it's on; the way it
chose kept to (a third cheaper), the long way round on half the runs; and the Anchor thrown when
there's no way on and the island it's on is going. `simulate-run.ts` counts the chase apart from
the phases ("chase N s" on the phases line, "chase stage" in the fight line, "lost to rift").

**The chase alone** (`chasebench`: the chase from phase 2's end, the bot running it, 100 seeds, 50
hitpoints, no shop upgrades: 4 tiles a second; time from his threshold to the Vault):

| Bot                     | Through      | Time               | Hitpoints lost        |
| ----------------------- | ------------ | ------------------ | --------------------- |
| Careful                 | 99 (1 fell)  | 33.6 s (29.8-37.4) | 7.6 (all his volleys) |
| Careful, `ANCHOR=never` | 99 (1 fell)  | 33.6 s (29.8-37.4) | 7.7                   |
| Careful, `HARD=1`       | 96 (4 fell)  | 31.9 s (29.4-36.0) | 10.6                  |
| Reacting, `REACT=0.25`  | 94 (6 fell)  | 36.9 s (31.5-40.2) | (god mode)            |
| Reacting, `HARD=1`      | 70 (30 fell) | 34.9 s (32.0-38.2) | (god mode)            |

The careful bot is never under debris as it lands: what hurts in the chase is his volley.

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`, the archivist; a death "in the chase" is
one there, falling or by hitpoints, of the runs that reached it):

| Bot (seeds)             | H2                                                                 | H3                                                                                                              |
| ----------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `GOD=1` (20)            | 20 wins, 5:28 (5:06-6:10); phases 80, 64, 118, 71 s; 4 pieces down | 20 wins, **5:58** (5:29-6:20); phases 80, 63, 118, 72 s, **the chase 31.2 s** (27.9-34.7); none fell            |
| Careful (200)           | **13%** (26; 12 die in phase 2, 156 in 3, 6 in 4)                  | **11%** (22; 12 die in phase 2, **7 in the chase** of 188 there (1 fell), 157 in 3, 2 in 4); the chase 31.2 s   |
| Reacting, `REACT=0.25`  | **1 of 300** (189 die in phase 2, 107 in 3)                        | **1 of 300** (188 die in phase 2, **22 in the chase** of 112 there (8 fell), 88 in 3, 1 in 4); the chase 34.7 s |
| `ANCHOR=never` (30)     | **0** (1 dies in phase 2, 20 in 3, 9 in 4)                         | **0** (2 die in phase 2, **1 in the chase** of 28 there (fell), 20 in 3, 7 in 4)                                |
| Careful, `HARD=1` (100) |                                                                    | **0** (54 die in phase 2, **10 in the chase** of 46 there (3 fell), 36 in 3); the chase 29.2 s                  |

GOD's fight is half a minute longer by the chase: 5:58, at the top of 4:30-6:00 (H2's 5:28 and the
chase's 31 s; the rest's untouched). The careful bot's 11% is H2's 13% less the chase's 7 (3.7% of
the runs that reach it, under the 10% aimed at), within the 200 seeds' ±2.2. Most of the chase's
careful deaths are by hitpoints, his volley on a bot that phase 2 wore down. The reacting bot
loses 22 of its 112 chases (8 falling: a quarter of a second late it still dithers where a plan
changes under it); its 1 in 300 is H2's. On hard 10 of the 46 careful runs that get there die in
it (3 fall: the islands go in 1.4 s), and none wins (hard's ≤3% holds; H2 had no hard figure).

**Retuned** (by the chase's bench and the sims): the necks 2 → 3 across; the junctions shake a
third longer and take no debris (debris landing on a 5 by 5 as you turned across it, its 2 s
shaking, was most of the careful bot's falls); no debris within 4.5 of the portal (the last
island's dash took the reacting bot); debris landing on an island already going takes its tile
sooner; and his volley 4 bolts of 6 every 6 s → **3 of 4 every 8 s** (it took 4 of the first 23
careful chases, on bots phase 2 had worn down).

**Phone** (`frameProbe` at 844 × 390, the phone's camera, 30 frames): the Archive as he steps
through his portal 52.8k to 54.5k (as phase 2 was); the Rift 18.7k (an island shaking under you)
to **40.2k** at its busiest (debris landing on the short way, the islands behind falling), his
volley 33.6k to 36.6k, the Anchor holding 27.9k, the portal out 21.1k; the Vault on arrival 53.5k
(phase 3's threshold, as before). All under 69k: the Rift's islands are the Archive's tiles and
the gap's rocks, a few thousand triangles in view.

**Tick** (`Sim.step`): through the chase 0.16 ms on average (the bench: p99 0.5 ms, p99.9 0.83 ms),
its worst 3 to 5.6 ms (a lot of debris's way-on checks, or moving into the Rift); the whole fight
0.2 ms on average, p99 1.2 ms. The fight's worst tick (36 to 110 ms in the sims) is 5 s in, as his
intro ends in the Archive, not the chase's.

**Deviations from 16.3**:

- **It isn't 40 tiles**: 40 tiles at the Archivist's 4 a second is 10 s, not 30-35. The way's
  103 tiles walked (the short ways) to 124 (the long), for 30 to 35 s with his portal and the
  flash; 30-45 s was Dynny's answer, so the time won over the tiles. It makes the fight half a
  minute longer (GOD 5:58, at the top of its band): H5 can take that from the phases if 5:30 is
  wanted.
- **Not a phase of its own**: the chase is phase 3's way in (`BossChaseDef` on phase 3), so his
  phases stay four (the HUD's, the Combat Achievements' "reach phase 4", the attacks' `phases`)
  and phase 2's index holds through it. His bar reads "Pursue", held: empty, as phase 2 left it.
- **Junctions shake a third longer** (2.6 s, 1.82 s hard): straight across one with its neck is
  1.5 s at the Archivist's pace, more than hard's 1.4, and turning across it more than 2 s with a
  step aside; the rest are 2 s (1.4 s).
- **No debris on junctions, the island you're on, or the last island**; and never where the way
  on would have to pass beside debris still there. In the first sims debris at a junction, landing
  as you crossed it, was what took the careful bot.
- **Debris is 4347** (the debris's short fall, 1.2 s) rather than 4346 (its 3 s fall from 8 tiles
  up): played so its fall ends as the shadow's done. 8 damage, as the design says, and the tile
  goes 0.5 s after it lands (a person under it has that to step off; the bot never is).
- **His volley is the Parting Volley**, not his Rift Volley: three bolts from him, not out of a
  rift behind you (the camera leans to him; behind you is off the screen's edge in the chase), 4
  each, every 8 s. Four of 6 every 6 s took the careful bot, worn down by phase 2, in 1 chase in 6.
- **The Anchor holds 4 s, then the island shakes its 2 s again**: 6 s in all, the anchor's own
  time on the floor.
- **His portals are his rift's** (4271 opening, 4272 standing, tinted his purple, drawn by the
  portals' view as his Rift Volley's are), small: the one he steps into opens beside him (behind
  him it was under the pinned Guardian), the one out stands at the last island's south edge.
  4266/4267 are his teleport's, played as he goes and as he comes out at each perch.

**For H4**:

- `endChase` calls `nextPhase`, which runs phase 3's threshold at once in the Vault. H4's arrival
  (the Guardian's fall, the Pull) goes between: a cut-scene step in `BossChase` after `out` (the
  heroes are already frozen and untouchable through the flash), or `nextPhase`'s threshold made
  longer with the arrival's beats in it.
- He's unseen through the portal (`dropIn` far off) and `endChase` clears it, so he's at the
  Vault's middle as phase 3's threshold begins; H4's "steps out of his portal" can set his
  `dropIn` (as the Rift's teleports do) for his walk to the Blade.
- The Archive's Guardian prop is `gone` (the hazard actor's phase 3 has no entry); the Blade
  was vanished as the chase began. Both come back as H4's props/enemies in the Vault.
- The bot's chase read is `chaseMove`; it reads `Sim.chase` only, so H4's arrival needs nothing of
  it, but `anchorPress` goes through `chasePress` only while `Sim.chase` is set.

### 16.10 H2b, the Guardian's centre and the cache beam, as built (2026-12-02)

**Dynny's request** (H2b): "It should use the beam from cache, pillar does not need to block it.
Ocellus should not be able to stand at the center with the guardian as well. Redesign the fight
to take this into consideration." Phases 1 and 2 changed as below; the chase and the Vault didn't.

**The centre is the Guardian's.** Ocellus is never within **5.5 tiles** of the Archive's middle
while the fight's there (`BossHazardActorDef.keepsOff`: the Guardian's 5 by 5 is 3.5 from its
middle corner to corner, his radius 1.5, and a little). Everything that places him keeps to it:
his intro rises **6 tiles south** of the middle, between it and you (`BossIntroDef.offMiddle`;
you're held 11 south, so he's 5 from you, the Guardian behind him); **Keeper's Step goes round at
9 tiles** (was 12, see the sims); phase 2's kneel is **6 tiles** off the centre
(`standsBeside`, was 4.3); and as a backstop `Sim.keepOffHazardActor` puts him back out to 5.5,
on floor, every tick and whenever the floor's fall moves him. The test walks three seeds through
phase 1 and 2 (his attacks, the Guardian's, the collapse, a refusal) and finds him never nearer.

**Rending Charge from where he stands.** No `toMiddle`, no step back, no leash jump: the four
spokes (straight or diagonal, the pair from 85%) run out from him to the floor's edge, across the
room (`ARCHIVE_SPAN`, 34 tiles at most; from the rim, two cross the room and two run off behind
him). Warned 1.3 s as before (it was 2.3 s with the step from the rim). Between spokes, 3 or more
tiles from him, is still safe; all missing still drops his guard 2 s. The strips are the same red
strips and violet cracks, now long ones.

**The Blade refuses him without him coming to it.** Full, the pinned Blade lashes out at him
wherever he stands (`EnemyDef.charge.lash`, `Sim.lashFrom`): its discharge (4305) on the Blade and
laid every 1.2 tiles from it to him, 1.2 up, and the root fire (4281) on him. He takes 6% of his
hitpoints, is stunned 4 s with his guard down, and isn't moved (`fling` is gone from the Blade;
`flingOff` stays for a charge without a lash). "He can't pull the Blade out of the Guardian! It
lashes out at him."

**The Hyper Beam is the cache's beam (4204), unblockable.** Its warning is ours as before: the
red line from its eye following you 1.4 s, then held 0.6 s with its strip filling (a warning
only, no damage of its own). Then the Guardian fires its own enrage, 4204, played on it at floor
level (as the real game plays it on the NPC) and turned down the locked line; its charge round the
eye shows through the warning (its frames 191 to 291), and **frame 291 is the fire tick**: the
moment its beam comes up out of the floor past the Guardian's edge. Nothing stops it: no pillars
(gone), and it goes through Ocellus.

- **What it hits is what's drawn of it** (probe `plans/ocellus/h2b/beamsweep.ts`: the model at
  each baked frame, which half-tiles along the line have some of it above the floor): out to 3.5
  as it fires, 7.5 by 0.3 s, 10 by 0.54 s, **17 by 0.6 s**, 24 (past the walls) by 0.9 s; its near
  end lifting off from 0.9 s (out past 9 by 1.02 s), gone at 1.2 s. Its middle is 0.8 to 1.4
  across (wider where it sweeps), so the hitbox stays 1.4 wide. `beam.sweep` is that table;
  `Sim.beamStretch` interpolates it, and `stepHazardBeam` hits whoever's in `[tail, front]` once.
  Its far end bends a tile or two sideways past 16 out: past the rim, where nobody stands.
- **20 to you**; **him in it, 6%** of his hitpoints and his guard down 2 s (once a beam, not while
  stunned). It passes through him, so the counterplay is to line him up as it follows and step
  out sideways as it holds.
- **The tiles it sweeps over crack** (our tiles: slices and straights are reinforced), falling 3 s
  later and back 10 s after, as before. It's a ray out from the centre, as it was, so it can't cut
  the floor in two; the collapse's never-cut-off rule is untouched (the beam's phase 1, the
  collapse phase 2).
- Our drawn beam (the white-hot line) is gone; `BossFightView` draws only the warning line.

**The Archive's 8 pillars are gone** (their tiles are the slices': 87 a quadrant), and with them
the `a_pillars` group and the two pillar skins only they used. `pillarsStopBullets` stays on the
floor for the Vault's ruins. The map's grid hash didn't change (the pillars were the floor's).

**The bot** (`bossReads.ts`): it reads the fired beam as danger over its whole line while it's
over the floor, a tile more than other lines (`BEAM_KEEP`: a step back into a beam that lingers a
second was most of the reacting bot's hits), and `lineDodge` keeps to its side off the line from
the follow through the fire (`beamLive`). **It lines him up** (`lineUpHim`): while the beam
follows, if a spot on the ray from the Guardian through him (in front of him or past him) is safe
and reachable before the lock, it goes there, then steps off as it holds; never through his earth
or water. Spokes from him need nothing new (the bot reads strips wherever they start).

**Numbers changed**: the centre's keep 5.5; intro and kneel 6 off; Keeper's Step 12 → 9; the
charge's reach 34; the beam's sweep (its fire frame 291) with its width (1.4) and damage (20) as
before; the lash's spots. Nothing else in phases 1 and 2.

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`, the archivist):

| Bot (seeds)             | H3                                                                               | H2b                                                                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `GOD=1` (20)            | 20 wins, **5:58** (5:29-6:20); phases 80, 63, 118, 72 s, the chase 31.2 s        | 20 wins, **5:34** (4:46-6:35); phases 64, 55, 121, 71 s, the chase 30.5 s; **0.75 beams on him** a run                                  |
| Careful (200)           | **11%** (22; 12 die in phase 2, 7 in the chase of 188 there, 157 in 3, 2 in 4)   | **22%** (44; **2 die in phase 2**, 3 in the chase of 198 there (1 fell), 146 in 3, 5 in 4); 0.6 beams on him, 0.9 hp of beam            |
| Reacting, `REACT=0.25`  | **1 of 300** (188 die in phase 2, 22 in the chase of 112 there, 88 in 3, 1 in 4) | **4 of 300, 1.3%** (**91 die in phase 2**, 23 in the chase of 209 there (16 fell), 168 in 3, 14 in 4); 0.7 beams on him, 2.5 hp of beam |
| `ANCHOR=never` (30)     | **0** (2 die in phase 2, 1 in the chase, 20 in 3, 7 in 4)                        | **0** (1 dies in phase 2, 1 in the chase, 20 in 3, 8 in 4); 0.8 beams on him                                                            |
| Careful, `HARD=1` (100) | **0** (54 die in phase 2, 10 in the chase of 46 there, 36 in 3)                  | **1** (1 in phase 1, **50 in phase 2**, 9 in the chase of 49 there (4 fell), 39 in 3); 0.7 beams on him                                 |

Phases 1 and 2 are easier than H3's for every bot, not harder: fewer die in phase 2 (the careful
bot 2 of 200 against 12, the reacting bot 91 of 300 against 188, hard 50 against 54), so more reach
phase 3, and the careful bot's 22% is H3's 11% with those runs added (still in 15-25%). The
reacting bot is in its 1-3% band for the first time (H1 to H3 all had it at 1 in 100 to 300). The
beam takes less than it did (careful 0.9 hp a run, H2's 1.8; reacting 2.5, H2's 7): the cache's
beam lingers, but it can't be hidden from behind a pillar either way, and the bot now keeps a tile
off it. He's in it 0.6 to 0.75 times a run (H2 0.13), a third of those because the bot lines him
up. GOD's fight is 24 s shorter (phase 1 64 s from 80: no step back to the centre for each charge,
and his guard down more often, the beam through him and the charges from the rim missing more);
one seed's 6:35 is over the band's 6:00.

**Retuned** (by the sims): as first built (Keeper's Step still at the rim's 12), every bot did worse
in phase 2: the careful bot 13% with 19 of 200 dying in phase 2, the reacting bot 0 of 300 with 222,
hard 81 of 100. Rerun on H3's code (same seeds, this machine) the careful bot took 7 hp of earth and
1.7 of water a run; H2b's 12 and 3.4. He no longer came to the centre for his charges, so he was
always at the rim, and half the ring the bot keeps round him (5 to 8.5) was over the void, so it had
nowhere to step. **Keeper's Step 12 → 9** gave phase 2 back (above). The bot's keep off the fired
beam (`BEAM_KEEP`, 1 tile) took the reacting bot's beam from 9.5 hp a run to 2.5.

**Phone** (`frameProbe` at 844 × 390, the phone's camera, 30 frames): the Archive at rest without
its pillars 46.5k; the beam following 50.8k, firing 50.9k to 51.6k (4204 is 2,375 triangles, one
at a time); **the beam firing as a quadrant falls with Thrash 57.2k**; his pair of charges from the
rim 52.9k; the kneel 45.6k; the Blade's lash 50.3k. All under 69k.

**Tick**: through the fight 0.17 ms on average (GOD, 20 runs), p99 0.64 ms; the beam's sweep is a
segment test per hero and a crack along its new stretch, a tick, for 60 ticks (not measurable in the
mean). The worst tick (82 ms) is 5 s in, as his intro ends, as in H3.

**Deviations**:

- **Keeper's Step at 9, not the rim's 12.** With the centre his no longer, he was always at the
  rim, and half the ring a person keeps round him was over the void: the careful bot took twice
  the earth and water it did in H3 and three times as many died in phase 2. At 9 that's back.
- **The beam sweeps; it isn't all at once.** The cache's beam comes out of the floor by the
  Guardian and swings out along it in 0.9 s, so what it hurts does too: 10 tiles out you're hit
  half a second after the fire tick, at the rim 0.6 s. The warning's end is when it comes out of
  the floor.
- **Fired at floor level, not raised to the eye**: played as the game plays it on the Guardian,
  its beam comes from the eye (4 up) and runs down to the floor; raised, it'd float over the room.
- The lash is the discharge (4305) laid along the way, not a projectile: nothing in the cache
  flies from the Blade, and 4281 laid 6 to 10 times was 7k to 12k triangles.
- The beam's warning strip does no damage now (the beam does), and the beam is dropped (strip,
  effect and all) if the phase changes under it.

**Rough spots**:

- Earth is still the careful bot's biggest phase 1 hit (12.6 a run, H3's 7), and on hard
  30 (H3's 14): what he throws from 9 out reaches more of the floor you're on than from the centre
  or the rim. Phase 2 makes up for it (above); H5 can look at Earth's weight or interval.
- The beam passes through the centre piece and him; a person standing between the Guardian and
  him takes the beam with him (as Dynny asked: nothing blocks it).
- The lash's discharge spots are small (4305 is 428 triangles at 83%): it reads as a short purple
  chain, the root fire on him the clearer half.
- His spokes from the rim cross the whole room, so the cracked tiles of two charges cross each other
  more than spokes from the middle did; the never-cut-off test still holds (90 s, a seed).
- The reacting bot falls in the chase more (16 of 209 that got there): more of them get there, and
  hard's and late bots' chase is H3's.

**For H4**: nothing of H2b reaches the Vault: `keepsOff` acts only while the hazard actor's in its
prop's place; `charge.lash` is the Blade's in the Archive (H4's Blade in the Vault is pulled, not
charged); the Vault's `RENDING_*`-free kit and its ruins (and `pillarsStopBullets`) are as they
were.

### 16.11 H4, the arrival in the Vault and the Pull, as built (2026-12-02)

**How it plays.** Through the chase's portal, its white flash, and you're in the Vault, on the
south-west quadrant where phase 3 always began; phase 3 has begun (the bar reads **Unbound**, phase
3 of 4, full), but his threshold waits for a cut-scene of **5.6 s**, the camera leaning three
quarters of the way to the Heart:

| At    | What                                                                                                                                                                                                                                                                               |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | You're held where you land and nothing can hurt you; the Anchor doesn't go. He's unseen.                                                                                                                                                                                           |
| 0.4 s | **The Guardian falls out of the sky with the Blade still in it**, pinned as phase 2 left it (14746), from 18 tiles up over a second, quicker as it comes (H2's `dropIn` fall), onto the Heart, turned to you.                                                                      |
| 1.4 s | **The crash**: slammed down (14747), the root fire round it (4281), debris thrown off four ways (4347), the camera shaking (0.8). "The Guardian crashes into the Vault, the Blade still in it!" **Ascension starts here**, with phase 3's name.                                    |
| 2.4 s | **It blows apart**: its death (14749, from 3 s in: its collapse), the void chain's explosion (4339, at 3.5 tiles' radius), his own explosion (4261), the root fire again and the floor's four bursts (4262-4265, a quarter turn each); the camera shaking (1), a pale green flash. |
| 3 s   | The Guardian's gone; **the Blade stands in the wreck**, as it stood in phase 2's earlier builds (16683, unanimated, at 2.3).                                                                                                                                                       |
| 2.8 s | His portal opens (his rift's, as the chase's) 5 tiles out from the Heart toward you and a little aside; at **3.2 s he steps out** (14813, 4267) and walks to the Blade's side (2.8 from its middle, between it and you).                                                           |
| 5.6 s | You're free: **the Pull**.                                                                                                                                                                                                                                                         |

**The Pull, 6 s.** "Come to me!" He drags the Blade out of the wreck (his reach, 14837, on his
reaching form), the root fire round it, nothing of his own: **his guard's down** (the bar's guard
marker, his guard's own doubling: **double damage**). "He's dragging the Blade out of the wreck: his
guard's down! Anchor him there." The camera leans 0.3 of the way to the Heart through it, you and him both in view (on a
phone he was off the top of the screen without it), back to you over its last 0.8 s. **Anchored
during the Pull** (within the Anchor's reach, 5 with his guard down; from where you land it's a
1.5-tile walk in), he's **bound 4 s more**: the Pull's 10 s, stunned through all of it, the chain
on him, "Anchored to the wreck! He's bound, and his Unleash will come slowly." and **his first
Unleash comes with its full 3 s warning**. Not anchored, his first Unleash of the phase comes quick:
**2.2 s**. Then the Sundering as before (7.4 s, untouchable: the arm, 14878 and 4283; his form with
the Blade, 14881, at 4.6 s, as the Blade standing in the wreck goes), and phase 3 as it was.

Chosen: **held, not free to move**, in the cut-scene. It's 5.6 s; free to move, you'd walk under the
falling Guardian or away from what the camera's showing, and the camera leans off you. Free from
the Pull, when there's something to do.

**Which cache effects** (checked in game, `plans/ocellus/h4/try/`): 4261 (his P1 explode on an NPC)
is a column a tile across and 3.5 up, lost inside the Guardian; 4262-4265 are the Rending Charge's
crack burst (the same model as 4241, out along a quarter turn), faint on the Heart. Neither reads as
an explosion on its own, so the void chain's explosion (4339, the purple shards, 2.1k triangles) at
3.5 tiles' radius is its middle, with the root fire's flames up out of it; 4261 and 4262-4265 are
kept under it for the crater's cracks. 4346 (the 3 s debris fall from 8 up) is too slow for the
crash; 4347 is used. **4282 and 4283**: 4282 (P2_TO_P3_ARM01) and 4283 (its glow) are the same
skeletal arm (1,581 triangles each, 100 ticks); the Sundering plays 4283 on him as it did, 4282
not (it'd draw the arm twice). 14878 is the reach on his reaching form (P2_TO_P3_PART1, 4.8 s),
14881 the rest on his Unbound form: as built in step 7.

**Engine** (`BossArrivalDef`, `phases[i].arrival`; `Sim.arrival`, `BossArrival`):

- `nextPhase` begins the phase (its index, speed, light, clocks) and, for a phase with an arrival,
  runs `startArrival` instead of its threshold: everyone to the place (`moveToPlace`), the boss
  unseen (`dropIn` far off) at its portal's spot and held (`pauseEnd`, `shieldEnd` far off), the
  heroes frozen through the cut-scene. The threshold half of `nextPhase` is `beginPhase` (its
  form, gates, floor, devours and what stands for it), run once at the Pull's end; its
  `bossStage` is pushed at the crash instead (so the music crossfades then), never twice.
- `stepArrival` (after `stepChase`) plays the beats on their ticks and walks him in; `stepBoss`
  does nothing of his through the cut-scene and the Pull (`arriving`). Nothing hurts a hero in the
  cut-scene (`damagePlayer`), the fight's button doesn't go (`fireAbility`); in the Pull his
  `pauseEnd` is cleared so his guard can drop and hits land, and he's kept at the wreck.
- **Props that fall** (`Sim.dropProp`: a prop that acts posed with a `fall`, from height tiles up,
  unseen before it starts) and **props unseen till posed** (`MapPropDef.unseen`) or gone
  (`Sim.hideProp`): the Vault's Guardian (`vault_guardian`, the Archive Guardian's poses) and the
  Blade (`vault_blade`, 16683 at 2.3, unanimated) on the Heart, drawn by `GameView.drawProp`.
- The anchor's bind in the Pull is `anchorPull` (from `fireAnchor`): the Pull `bind` s longer,
  `stunEnd`/`exposedEnd` to its end, the stun's stars for all of it. The quick Unleash is
  `BossPhase.quickUnleash`, taken by the phase's first `unleash` in `startBossAttack`.
- The camera's lean is the client's (`getIntroPan`, `BossArrivalDef.pan`: scene and pull).
- `?devtools`' Next phase in the cut-scene or the Pull goes straight to the Sundering
  (`devEndArrival`: the Guardian gone, the Blade there). A run that ends mid-way stops there (the
  sim's state is the run's; a new run has none of it).

**The bot** (`anchorFightMove`): in the Pull it shoots him from where it is, and while the Anchor's
ready and there's time to walk into its reach (and 0.3 s to spare) it goes in, and `anchorPress`
throws it as he's in reach (as it already did for a guard-down boss). It anchored every Pull it
reached in every sim (careful 195 of 195, reacting 186, hard 40, GOD 20); with `ANCHOR=never` none.
`simulate-run.ts` says "pull anchored" or "pull free" on the fight line, and with `TICKS=1` the
arrival's ticks.

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`, the archivist):

| Bot (seeds)             | H2b                                                                                     | H4                                                                                                                |
| ----------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `GOD=1` (20)            | 20 wins, **5:34** (4:46-6:35); phases 64, 55, 121, 71 s, the chase 30.5 s               | 20 wins, **5:47** (5:04-6:22); phases 64, 55, **131**, 74 s, the chase 30.5 s; every Pull anchored                |
| Careful (200)           | **22%** (2 die in phase 2, 3 in the chase of 198 there, 146 in 3, 5 in 4)               | **21%** (42; 2 die in phase 2, 3 in the chase of 198 there (1 fell), 147 in 3, 6 in 4); 195 of 195 Pulls anchored |
| Reacting, `REACT=0.25`  | **4 of 300, 1.3%** (91 die in phase 2, 23 in the chase of 209 there, 168 in 3, 14 in 4) | **4 of 300, 1.3%** (91 in phase 2, 23 in the chase (16 fell), 179 in 3, 3 in 4); 186 of 186 anchored              |
| `ANCHOR=never` (30)     | **0** (1 dies in phase 2, 1 in the chase, 20 in 3, 8 in 4)                              | **0** (1 in phase 2, 1 in the chase, 20 in 3, 8 in 4); 28 Pulls, none anchored                                    |
| Careful, `HARD=1` (100) | **1** (1 in phase 1, 50 in phase 2, 9 in the chase of 49 there, 39 in 3)                | **2** (1 in phase 1, 50 in phase 2, 9 in the chase (4 fell), 37 in 3, 1 in 4); 40 of 40 anchored                  |

Phases 1, 2 and the chase are H2b's to the seed (nothing before the portal changed). Phase 3 is 10 s
longer for GOD (131 s, 121 s): the cut-scene's 5.6 s and a 10 s anchored Pull, less what double
damage for 10 s takes off the rest (about 1,300 of his hitpoints at the bot's ~130 a second). The fight's 13 s
longer, 5:47, inside 4:30-6:00 (one seed's 6:22 over). The careful bot's 21% is H2b's 22% within
the 200 seeds' ±2.9; nothing needed retuning. The double damage didn't push careful over 25%: it
shortens phase 3 by less than the arrival adds to it, and phase 3's deaths are its Unleash and
Siphon later on, not its first seconds. The reacting bot holds at 1.3%, a few of its phase 4 deaths
now phase 3's; hard at 2% (≤3%).

**Phone** (`frameProbe` at 844 × 390, the phone's camera, 30 frames): the Guardian falling 38.5k,
the crash 42.3k, **the explosion 47.6k to 50.9k** (4339's 2.1k and the root fire's 1.2k on the
Guardian's 2.3k), him out of his portal 51k, **the Pull 44.7k**, anchored 45.9k (with the camera's 0.3 lean); his arm growing with the
Blade still in the wreck 60.1k, **the Sundering right after 60.4k to 66.9k** (two runs) (the seams' collapse
in view with the Heart, the camera on you 3.6 from him). All under 69k; the Sundering's the
tightest moment of phase 3 now, as close to the Heart as the shots put you (H3's 53.5k for phase 3's
threshold was a different moment and spot).

**Tick** (`Sim.step`, GOD, 20 runs): the arrival (the cut-scene, the Pull and the Sundering till his
form, ~1,000 ticks a run) 0.15 ms on average, its worst 2.9 ms (the explosion's effects and the
Sundering's floor actions); the whole fight 0.17 ms on average, p99 0.56 ms, its worst 86 ms 5 s in
as his intro ends, as before.

**Deviations**:

- **"No shortcut" made a shortcut**: 16.4 has the anchored Pull's first Unleash come "with the full
  3 s"; nothing shortened it before, so not anchoring now costs that: his first Unleash after an
  unanchored Pull warns 2.2 s. The rest of his Unleashes are 3 s.
- **The cut-scene's 5.6 s**, the arrival in 16.1 "~8 s": inside the 5-7 s asked. The Pull and the
  Sundering after it make ~19 s from the flash to his first swing (anchored, 23 s).
- **The explosion's centre is 4339** (the void chain's), not 4261-4265, which are there but don't
  read on their own (above).
- **The crash doesn't crack the ring round the Heart** (16.1): a cracked tile is weaker to the
  floor's rules (its fragile fall, a second rend), which would change phase 3; the floor's bursts
  and the debris stand for it.
- **He doesn't walk with a walk**: his reaching form has none (14839 idle as he moves, under a
  second, about 2.4 tiles at 2.8 a second), as phase 2's.
- The Blade's crash and the Guardian's are one fall: the Blade's the Vault's prop, not the Blade
  enemy (an enemy would be aimed at, charged and lash him).

**Rough spots**:

- The explosion is brief (0.6 s of shards) next to the Guardian's slow collapse (its death's last
  2.4 s); the Guardian simply isn't drawn at 3 s, the shards' end covering it.
- On desktop at the default zoom the Heart sits in the screen's upper third through the cut-scene
  (the camera leans 0.75 of the way); on a phone it's in the middle.
- Two toasts at the crash: the crash's line and the phase's "Unbound".
- The Pull's reach (14837) reads as a reach more than a heave; nothing in the cache is him pulling.
- The Sundering at 60-67k on a phone with you near him: the closest to the budget in the fight.

**For H5**:

- The fight's 5:47 for GOD now, the chase and the arrival in it; to bring it to ~5:30, phase 3's
  bar is the place (it's 131 s), or the Pull's 6 s.
- The Pull's numbers are in `VAULT_ARRIVAL` (6 s, bind 4, quick 2.2); the bot always anchors it, so
  the quick Unleash only shows in `ANCHOR=never` runs (0 wins either way). A bot that anchors only
  sometimes would show what it's worth.
- Phase 3 is the careful bot's (147 of its 158 deaths) as it was in H2b; the Pull didn't move it.

### 16.12 H5, as built (2026-12-02)

The last step: tuning, polish, a phone's headroom and a full set of shots. H4's list, item by item:

- **Fight time.** His hitpoints are set phase by phase now (`OCELLUS_PHASE_HITPOINTS`), each
  phase's end and each turn within one (the pair of charges 60% into phase 1, the second hand 68%
  into phase 2, Unleash an eighteenth into phase 3) worked out from them, so a phase can be
  shortened without moving the others. Phases 2 and 3 are where the bots die and stay as step 11
  set them (7,750 and 11,160); **phase 1 is 30% shorter (5,425) and phase 4 20% (3,472)**: 27,807
  in all (31,000). Phase 3's bar, the one H4 pointed to, was tried first, with every phase a tenth
  less (28,000): GOD 5:31 with two seeds over 6:00 (6:04, 6:08), the careful bot 21.5%. Phases 1
  and 4 shorter: **GOD 5:20 (4:45-5:44)**, every seed in 4:30-6:00, and the careful bot 24%. The
  Pull's 6 s is as it was (the bot always anchors it, so it's 10 s a run; it isn't where the
  spread is). The thresholds are fractions still (0.805, 0.526, 0.125); the tests read them from
  the phases rather than 0.75, 0.5 and 0.14.
- **Earth.** It wasn't the ring. Nearly all of what hit the careful bot in phase 1 (41 of 49
  phase 1 hits in a 25-seed trace) was an Earth thrown while the Guardian's beam was over the
  floor: the bot, clear of the beam's line, stood still (`lineDodge`'s "clear: stay") through the
  Earth's 0.9 s, H2b's beam-keeping. **A bot fix**: clear of the line but still in something else's
  way, it finds a spot clear of both (`ocellusDanger` without the fired beam, then `clearSpot`).
  Earth's damage, rate, radius and flight are as they were (a radius of 1.1 moved it 12.6 to 11.8,
  so it was never the circle). Earth a run: careful **12.6 → 3.6**, reacting 19.8 → 11.4, hard
  29.9 → 8.3. A person isn't held by the beam as the bot was, so this is the sims catching up with
  a person, not phase 1 made easier.
- **Floating props.** The Archive's four braziers and the Rift's four aren't the map's locs now:
  they're the floor's (`FloorDef.riders`, `FloorRiderDef`), drawn by `FloorView.drawRiders`, each
  tied to the floor's tile beside it (the slice's in from it on the diagonal; the Rift's island's
  corner, as they stand over the void off the bends). They rattle with that tile's warning, tip
  over and fall as it goes (or as the slice's own collapse is seen to start), fading, and come back
  with it; **their light goes out as they fall** (`LightingDef` lights' `rides`). The Vault's
  ruins are left standing: they're the Archive's pillars, four tiles up and six down into the void,
  pillar tiles the floor never drops, and read as columns from below. The Vault's islands' shelves
  and braziers stand on their scenery tiles, which don't fall either. The map's grid hash is
  re-pinned (eight braziers fewer in its locs).
- **The lash.** Its discharge (4305) is drawn bigger (`charge.lash.fit`, 1.1 tiles), and the lash
  is now **a line along the floor** from the Blade to him: a jagged violet bolt, white at its
  heart, crackling as it fades over 1.4 s (`Sim.lashes`, drawn by `BossFightView.drawLashes` on the
  overlay, so no triangles).
- **Chase polish.** The debris's shadow is **a soft shadow** (`GroundPatternDef.shadow: "soft"`,
  `GameView.drawSoftShadow`): five discs one in another, darkest in the middle and fading out a
  third past its reach, growing and deepening as it comes, with only a faint rim where it hits:
  no outlined circle. The Tombs' and the Leviathan's shadows are as they were. **The portals** (his
  way out of the Archive, the Rift's end and his portal in the Vault, `Portal.shown`) are drawn 1.9
  times their size. **Hard's islands shake 1.6 s** (1.4), the junctions a third longer still
  (2.08 s).
- **Arrival polish.** The explosion **bursts twice more** as the wreck goes (`explode.again`):
  4339 wider (4.6 tiles) with the root fire at 2.85 s, and smaller (2.8) at 3.3 s, a shake each, so
  its shards run 2.4 to 3.9 s and cover the Guardian's going at 3 s. **One toast at the crash**:
  its line is the phase's own (`bossStage` with the crash's message; Unbound's on the bar), no
  separate notice.
- **Phone headroom.** The Sundering peaked at 66.9k (H4) because the four straights' real
  collapse pieces were in view together. Now the straights go **0.6 s apart** round the Heart
  (`SUNDERING_ROUND`, 0.4), a falling piece is drawn **0.25 s** after its tiles go (`piecesFall`,
  0.6), the floor's collapse draws **two blocks at once** near you (`collapse.most`, 4) with **the
  light chunk as rubble** (`chunks[0]`, 824 triangles, for the heavy 2.6k one): **62.8k at the
  Sundering's worst**. The pieces were most of it (23k of 59k at its peak, from hiding them); the
  lower Archive spaced wider (every 9) saved nothing at the peak and was put back. The last band
  now starts 4.1 s into the 7.4 s threshold (3.5 s before), so it's gone at 7.1 s, still inside it
  (0.8 apart scanned at 61.5k but left the last band falling 0.3 s after he's free; 0.65 isn't a
  whole number of ticks).
- **Prettier.** `docs/design/justiciar-zachariah.md` and `src/util/MathUtil.ts` fail Prettier on
  main too (they're main's, unchanged on this branch): left as they are.
- **The quick Unleash** after an unanchored Pull (2.2 s): as H4 built it.

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`, the archivist):

| Bot (seeds)             | H4                                                                          | H5                                                                                                                 |
| ----------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `GOD=1` (20)            | 20 wins, 5:47 (5:04-6:22); phases 64, 55, 131, 74 s, the chase 30.5 s       | 20 wins, **5:20** (4:45-5:44); phases 51, 54, 130, 61 s, the chase 31.1 s; every Pull anchored                     |
| Careful (200)           | 21% (2 die in phase 2, 3 in the chase (1 fell), 147 in 3, 6 in 4)           | **24%** (48; 1 dies in phase 2, 2 in the chase of 199 there (1 fell), 148 in 3, 1 in 4); 197 of 199 Pulls anchored |
| Reacting, `REACT=0.25`  | 4 of 300, 1.3% (91 in phase 2, 23 in the chase (16 fell), 179 in 3, 3 in 4) | **7 of 300, 2.3%** (63 in phase 2, 31 in the chase of 237 there (19 fell), 193 in 3, 6 in 4)                       |
| `ANCHOR=never` (30)     | 0 (1 in phase 2, 1 in the chase, 20 in 3, 8 in 4)                           | **0** (1 in phase 2, 1 in the chase (fell), 21 in 3, 7 in 4); no Pull anchored                                     |
| Careful, `HARD=1` (100) | 2 (1 in phase 1, 50 in phase 2, 9 in the chase (4 fell), 37 in 3, 1 in 4)   | **2, 2%** (28 in phase 2, 6 in the chase of 72 there (none fell), 64 in 3); hard 1.45 times his hitpoints          |

Every bot is in its band: GOD every seed inside 4:30-6:00 (mean 5:20, in 5:15-5:30), careful 24%
(15-25%), reacting 2.3% (1-3%), `ANCHOR=never` none, hard careful 2% (≤3%). What the shorter
phases 1 and 4 and the bot fix did: fewer die in phase 2 (reacting 91 → 63, hard 50 → 28), the
Earth that wore them down in phase 1 gone, so more reach phase 3, where they die as before
(careful 147 → 148, reacting 179 → 193). Phase 3 is as long as H4's (130 s for GOD, 131); phase
1 is 51 s (64), phase 4 61 s (74).

**Hard mode** needed its own lever: the bot fix took hard's Earth from 29.9 a run to 8.6 and its
phase 2 deaths from 50 to 17, so hard careful went 2% → **9%** at H4's numbers. Tried at 100
seeds each: hits 1.65 times (H4: 1.5) 4%, 1.8 times 3%, **1.45 times his hitpoints** (H4: 1.3) 1%:
kept, as it gives hard mode the same hitpoints he had before phases 1 and 4 were cut (40,320,
40,300).

The sims ran with the straights 0.65 s apart (the final 0.6 came after, for whole ticks); 0.4,
0.65 and 0.8 gave the careful and the reacting bot the same runs to the seed. Rerun on the final
code: careful the same to the seed, hard 2 wins (65 → 64 dying in phase 3): the table's hard row is
the final code's. Its fight is 5:56 and 6:34 for its wins.

**The chase alone** (the bot running it from phase 2's end, phases 1 and 2 skipped, 50
hitpoints: `CHASE_BENCH`, a patch to the sims' copy of `simulate-run.ts`, not in the branch):

| Bot (100 seeds)        | H3 (H4 the same)            | H5                                               |
| ---------------------- | --------------------------- | ------------------------------------------------ |
| Careful                | 99 through (1 fell), 33.6 s | **100 through**, 31.2 s (27.8-35.0), 4.9 hp lost |
| Careful, `HARD=1`      | 96 (4 fell), 31.9 s         | **100 through**, 29.8 s (27.7-33.2), 7.7 hp lost |
| Reacting, `REACT=0.25` | 94 (6 fell), 36.9 s         | **92 (8 fell)**, 34.6 s (30.9-39.4)              |
| Reacting, `HARD=1`     | 70 (30 fell), 34.9 s        | **83 (17 fell)**, 33.0 s (29.7-36.4)             |

Hard's 1.6 s islands (1.4) took the careful bot's falls on hard from 4 in 100 to none and the
reacting bot's from 30 to 17; normal's islands are as they were (its 8 against H3's 6 is the
seeds' spread; the chase itself is unchanged there). In the whole-fight sims the chase took the
careful bot twice in 199 (1 fell), the reacting bot 31 times in 237 (19 fell), hard 6 in 72 (none
fell).

**Phone** (`frameProbe` at 844 × 390, the phone's camera, 30 frames; the Sundering scanned every
0.2 s, 8 frames each):

| Moment                                                 | H5 (H4 or before)                |
| ------------------------------------------------------ | -------------------------------- |
| The Archive: the intro                                 | 44.6k                            |
| The beam's lock line, firing, through him              | 46.3k, 47.3k, 46.6k (50.8-51.6k) |
| Mushrooms                                              | 48.5k                            |
| The pair of Rending Charges from him                   | 53.2k (52.9k)                    |
| The Blade falling onto the Guardian                    | 49.7k (51.5k)                    |
| Vines, Thrash                                          | 51.3k, 46.4k (55.6k, 50.6k)      |
| A collapse's warning, its fall                         | 50.1k, 54.1k (60.1k)             |
| The beam firing as a piece falls, with Thrash          | 47.1k (57.2k)                    |
| The lash                                               | 44.1k (50.3k)                    |
| A slice falling with its brazier                       | 38.7k                            |
| The Archive half gone                                  | 30.8k (51.8k)                    |
| His portal out of the Archive                          | 33.7k (52.8-54.5k)               |
| The Rift with debris, an island falling, its busiest   | 26.6k, 31.1k, 31.1k (40.2k)      |
| The end portal                                         | 18.4k (21.1k)                    |
| The Guardian falling, the crash                        | 38.5k, 42.3k (38.5k, 42.3k)      |
| The explosion, its second and third bursts             | 47.6k, 53.1k, 53.3k (47.6-50.9k) |
| The Pull, anchored                                     | 46.6k (45.9k)                    |
| His arm growing, taking the Blade                      | 56.0k (60.1k)                    |
| **The Sundering** (scanned every 0.2 s)                | **48.5k to 62.8k** (60.4-66.9k)  |
| Phase 3 after it, steady; his first swing at your side | 60.5k; 66.3k to 67.5k            |
| Phase 4                                                | 43.6k                            |
| The win (his death, the floor coming back)             | 53.2k                            |

All under 69k. The Sundering's 62.8k is under 63k with little to spare: from hiding parts at its
worst, the big pieces in view are 23k of it and the floor round you, broken (its tiles' edges
beside the holes), holds phase 3 at ~60.5k from the moment it's done, so there's little left to
take. What reaches furthest now is phase 3's first swing right after, him at your side (66-67.5k
in five of nine scans), not the Sundering. Several H4 figures were other moments and spots (the
Archive's from H2/H2b, with the camera elsewhere), so lower numbers there aren't all H5's doing.

**Tick** (`Sim.step`, GOD, 20 runs): through the fight 0.16 ms on average (each run 0.15 to
0.21), p99 0.6 ms; the arrival (cut-scene, Pull, Sundering) 0.15 ms, its worst 2.5 ms; the worst
tick 68.9 ms in the first run (its warm-up; the other 19 runs' worst 20.5 to 27 ms), not placed
this time (H3 and H4 found it as his intro ends). A rider costs nothing in the sim; a lash is one
entry kept 3 s.

**What's left**:

- The careful bot is near the top of its band (24%, ±3 at 200 seeds), the bot fix having given
  back what phase 1's Earth took. Hard mode's 1.45 wants a person's playtest more than another sim.
- The Sundering's 62.8k leaves little margin under 63k; phase 3's first swing beside you right
  after reaches 66-67.5k.
- The riders are the braziers only: the Vault's islands' shelves and braziers stand on tiles that
  don't fall, and its ruins are columns from below by design.
- 4305's spots are still small on a phone; the floor line is what reads.
- The win's shot is his death's rebuild, not the results screen.

### 16.13 H6, the first playtest (2026-12-02)

Dynny's first playtest, four points:

1. "A lot of Ocellus animations are broken, he gets disfigured."
2. "The visuals of the sword attacks are just colored indicators, is it possible to use the void
   effect from Ocellus final phase from the main game as these effects?"
3. "There is unwalkable area around the corners of the center area, especially the corner purple
   tiles."
4. "For the escape sequence, don't make the platforms symmetrical, add randomness. The tiles
   should be falling immediately as a wave instead of one full platform at a time."

**1. His animations.** Every seq of his is skeletal, and each of his forms is a skeleton of its
own (the cache: the Keeper's and the Hooded Figure's models are skeleton 2742, the reaching
form's 2743, the Blade in his root arm's 2744; probe `plans/ocellus/h6/seqbases.ts`). The
reaching form (16675, phase 2, the chase and his arrival in the Vault) was baked with the
Keeper's cast (14806), expend (14810) and teleports (14812, 14813), skeleton 2742's: played on
2743's bones they moved the wrong ones, and he came apart. That's every Earth, Rift Volley,
Discharge and Keeper's Step of phase 2 (a seq-less attack plays his `attackSeq`, the cast), the
lash's stun, the chase's exit, every teleport between perches and his Parting Volley, and his
step out of his portal in the Vault. The Keeper's form also had his death (14872, 2744's), only
seen on a dev kill. Nothing was wrong in the bake or the skeletal animator: every seq rendered on
its own skeleton is whole (`shots-build-h6/anim-03-keeper-ok`, `anim-04-unbound-ok`).

Fixed in the content: each form bakes only its own skeleton's seqs (`OCELLUS_SKELETONS`,
`OCELLUS_SEQ_SKELETONS` in `content/ocellus.ts`), and a move a form hasn't got plays its idle
(`ActorModel.getAnimOr`, `GameView.drawEnemy`: a boss with `lookSeqs` falls back to its form's
idle, not to whatever was baked first). The real fight's phase 2 has him stand over the Blade; his
reaching form has only its idle (14839) and its two reaches (14837, 14878), so in phase 2 and the
chase he stands, the spot animations (his casts, 4266/4267's teleport) carrying the moves. Tests:
`content/ocellusForms.test.ts` (each form's baked seqs are its skeleton's; each phase's idle and
walk baked on its form) and, with the cache, `scripts/cache/ocellus-skeletons.ts` (the table is
the cache's). Before/after: `anim-01-reaching-before` (the five on 16675), `anim-02-reaching-after`.

**2. The Blade's void.** What the real fight's final phase looks like is the void coming up
through the floor: black, starred, rimmed in his purple. In the cache that's the void pool loc
(62701, `TFA_OCELLUS_VOID_DEGEN_BOMB`, "Void": a black hole in the floor with a purple rim, 180
triangles, on its own loop, 14891), the void degeneration pools (62702 to 62705, "Debris" and
"Cracks", `VOID_DEGEN_AOE`: 4323's model, 1,206 triangles, and the debris's 2k), the phase 4
deflect floors (4349 to 4372, `DEFLECT_ARENA_*`: a 12 by 12 starfield of void with a purple-rimmed
square in it, 2.1k to 2.8k triangles seen, by quarter turns), the void chain's explosion (4339,
2.1k) and the arena collapse's burst (4331, 824). All were looked at in the game
(`plans/ocellus/h6/viewer.mjs`, `viewer2.mjs`). The deflect floors are the look but come in 12 by 12
squares that can't be cut to a wedge or a strip, and 4335 (the big shadow slash) is 3,193 again;
the void pool is the look in a tile's worth, cheap enough to lay many of, and fits any shape. So:

- **Each Blade swing lays the void over what it'll hit** (`BossAttackDef.voids`,
  `BossFightView.drawWindupVoids`, `windupVoidSpots`): void pools across Shadow Slash's wedge (in
  rings out from him, every 1.2 tiles: 4 of them), down Cleave's strip (every 1.5: 6) and the Beam's
  (every 1.7: 9), each fitted to 1.9 or 2 tiles' reach (its black about a tile round), growing from
  half their size to all of it over the windup and shrinking away 0.45 s after it lands. Every
  pool's middle is inside the hitbox, and together they cover it end to end
  (`client/windupVoids.test.ts`). The red's gone: only a faint violet edge and a faint dark fill are
  left, so the shape still reads where a pool's edge doesn't meet the next (`GameView.drawFilling`'s
  `faint`, `BossFightView.drawCone`). What they did as they land is kept: Slash's small lightning
  (4337), Cleave's lightning down its strip (4338), the Beam's impact down its strip (4293), and
  Slash's void cracks (4323) where it struck.
- **The void comes up through the Vault's floor wherever it's about to go** (`FloorDef.voids`,
  `BossFightView.drawFloorVoids`): a pool on every other tile of the Vault's that's warned to fall
  (each a little off its tile's middle and a size of its own, growing over its warning), the six
  nearest you; where they are, the collapse's crack locs aren't drawn (the two together took an
  Unleash's quadrant past a phone's budget, below). So the Sundering's
  seams, an Unleash's quadrant, Obliteration and the phase 4 rings all show the void taking them,
  and the Rift's wave (item 4) too; the Archive's floor (phases 1 and 2, the Guardian's havoc) is
  as it was.
- Not changed: the Void Chains (already the real 4340 and 4339) and his void bolt's line (a
  projectile's, not the Blade's floor).

**3. The Heart's corners.** The walkable grid measured in the game
(`plans/ocellus/h6/collision.mjs`: the hero put on each tile round the Heart and walked 0.3 s each
of eight ways, the sim's own grid and floor, drawn over the screenshot): the Heart's dais stood
three quarters of a tile over the plateau, its stairs a ramp each side, and its four corners (the
rose's purple tiles, `spoke` chars) a landing at the stairs' middle height. A landing was a ledge
(0.375, past the floor's 0.2 step) above the plateau on its two outer sides, so it couldn't be
stepped onto from the floor round the Heart, and the tiles beside it couldn't cut across it: four
pockets that look like the floor and block (`collision-01-vault-before`: yellow rings, red ledges).
Nothing draws a ledge's face, so there was no telling. The dais is **a fifth of a tile up** now
(0.95, the north quadrants' height), a tenth a step (stairs and landings at 0.85), so nothing round
the Heart is a ledge (`collision-02-vault-after`: only the ruins' pillars block, as they should).
The phase 3 and 4 floor rules are untouched: the stairs and landings are the same tiles in the same
groups, the seams still fall in the Sundering, a quadrant still reaches the Heart by its corner of
the stair ring, the disc is the same tiles. The Archive (`collision-03-archive`): no blocked tile
that's drawn as floor (its rim's tiles block outwards only, over the void). Test: the floor drawn
within 6 of the Heart is walked on, no ledges and every way out of every tile (`Ocellus.test.ts`,
"the map"); it fails on H5's dais. The map's grid hash didn't change (the dais is the floor's).

**4. The Rift.** Laid afresh every run (`scaperune/maps/ocellusRift.ts` `layRift`, from random
numbers of its own off the run's seed: `FloorDef.carve`, `ArenaFloor.carve`, `Sim` `CARVE_SEED`;
the same seed, the same Rift, so sims and replays repeat). The map's floor there is the whole box
(45 by 68, one character, `RIFT_CHAR`), of which the run keeps its way's tiles before anything's
drawn or walked; the rest are never floor (off the grid, out of every group). The start (where you
come out of his portal) and the end (his portal at its south edge) are 5 by 5 and where they
always were; between them, every run:

- the first fork 8 to 12 east of the start, its meeting 22 to 29 east and 16 to 23 south of that,
  the second fork and its meeting as far again south and west, each a junction island (5 across,
  uneven);
- each fork's **long way round** by a bend past its corner (north-east or south-west of the line
  between fork and meeting at the first; north-west or south-east at the second, by a coin each),
  its **short way across** bowed the other way off the line;
- along each way, **islands of every size** (an ellipse 3 to 5 across with a lobe off it; the short
  ways' 2.4 to 4) every 4.6 to 7.2 tiles (3.4 to 5.2 on a short way), each **offset** up to 1.2 off
  the way's line (1.8 on a short way), joined by **necks** of the gap's rocks 2 or 3 across on the
  trunk and the long ways and 1 to 3 on a short way (one in four a single rock: a hero, 0.7
  across, has to be lined up to get down it), their length what's left between the islands;
- kept to: inside the box; a short way never within a tile of anything else but near its fork,
  bend or meeting (so the ways are seen to part); the walk by the short ways 92 to 110 tiles (as a
  person walks it, 8-way), the long ways 8 to 18 more. A layout that breaks a rule is laid again
  (3.5 tries on average, at most 23 in 1,000 seeds; never none).

The islands are the Archive's stone, lighter and darker by turns, the short ways the rose's purple,
the necks rock; the four braziers stand off the start's and the end's outer corners (they ride
those tiles, `FloorDef.riders`). The map's grid hash is re-pinned: the Rift's whole box is floor
now. `FloorView` keys its void-round-the-floor (`layVoid`) on the run's layout, not the floor's
def, as each run's differs.

**The wave** (`BossChaseDef.wave`, `Sim.stepChaseWave`, `chaseFront`, `chaseFrontTick`,
`chaseFalls`): from the start's back (its tiles farthest from his first perch) **a second in**, the
front runs along the way as it's walked, **3.1 tiles a second, quicker by 0.035 each second to 3.7**
(hard mode 3.35 to 3.85; the Archivist's 4). Each tile shakes **0.6 s** before the front gets to it,
then falls for good, the nearest the start first: a wave of tiles going one by one, behind you from
the first second. How far along the way each tile is (`chase.from`) is the walk to it as a person
walks it (8-way) **along the trunk and the long ways**, and a short way's tiles from where it leaves
its fork: so the wave goes round each fork's long way, both ways at once, and reaches the meeting
when it's come the long way round. Measured straight (the wave across the short way first) it
reached each meeting first and cut off whoever took the long way: the careful bot fell in 15 of 40
chases, most of them on a long way. Now the long way round is the wave's own pace (safe, and the
long way), and a short way across gains you the difference (narrow, offset, twice the debris). The
tiles' own warning (violet edges, a shake) and their tumble as they go, and **the void coming up
through them as they shake** (item 2's floor voids: a pool on every other one, the six nearest you),
are what's drawn of it.

**The tile you step on no longer falls under you** (the step-on fall's dropped): with the wave
a few tiles behind from the first second, a fall where you stand only cut short the time the wave
gives you, and twice over (an island you'd crossed went 2 s after you stepped on it whether the
wave was near or not); without it the wave is the one clock, and standing still is still death a
second or two later. Debris still falls ahead (twice as often on a short way, never on a fork,
bend or meeting), his Parting Volley still comes back from his perches (this run's forks and
meetings and the end), and **the Anchor holds the way 2.5 tiles round it 4 s** against the wave
(what's shaking there stops, cracked; the wave goes on round it), then each tile there shakes its
0.6 s and goes.

**The bot** (`bossReads.ts` `chaseMove`): the same timed way to the portal over the way's tiles,
each reached with time to spare before the wave's (or debris's) fall there (`Sim.chaseFalls`),
the long way round on half the runs while it's safe; it throws the Anchor when there's no way on
and the tile it's on is going. New: it **keeps heading for the tile it was heading for** while
that's still its way a few tiles on (a quarter of a second late, it turned back and forth at an
uneven neck as its plan changed under it, and the wave closed on it on the spot). **Debris** is
never laid where the way on past it would mean going back into the wave (`chaseWayOn` now times
each tile at a walk, 3.6 a second, against when it falls): on a short way's single-rock neck the
only other way on was back round its long way, already going.

**Phone** (`frameProbe` at 844 × 390, the phone's camera, 30 frames; each moment H5's build
(`plans/ocellus/h6/shots-void.mjs` on H5's code) and H6's, the same script):

| Moment                                                                     | H5                  | H6                  |
| -------------------------------------------------------------------------- | ------------------- | ------------------- |
| The Sundering, the seams going (the void up through them)                  | 59.0k               | 58.5k               |
| His first Blade swing after it, at your side                               | 59.0k (a bolt)      | 60.5k (Slash)       |
| Shadow Slash winding up, beside you                                        | 64.3k               | 61.9k               |
| Shadow Slash as it lands (the tight spot)                                  | 67.1k               | 63.3k               |
| Cleave winding up; as it lands                                             | 59.9k; 65.4k        | 59.5k; 65.0k        |
| Unleash, the quadrant you're on going                                      | 68.9k               | **68.6k**           |
| Phase 4: the Beam; the chains; a ring going                                | 37.2k; 37.9k; 50.4k | 38.1k; 37.9k; 47.9k |
| The Rift: the wave behind you, its void up through the shaking tiles       | (18.4k to 40.2k)    | 31.9k               |
| The Rift's busiest (scanned every 0.5 s through a run); the Anchor holding | (40.2k); (27.9k)    | 38.4k; 18.7k        |

The pools are 180 triangles each: Slash's four 0.7k, Cleave's six 1.1k, the Beam's nine 1.6k, the
floor's six 1.1k. As first built, a dozen of the floor's on an Unleash's quadrant took it to
**71.0k** (H5's 68.9k there was already the tightest moment of phase 3): they're six now, the
nearest, a little bigger, and where they are the collapse's crack locs (1.2k each, two blocks at
once) aren't drawn, so the Unleash is 68.6k, under H5's own. H5's tight spot (his first swing after
the Sundering, 66-67.5k) is 63.3k at Slash's landing in these runs (the moments differ run to run by
a few thousand; nothing of H6 adds to it but Slash's four pools).

**Tick** (`Sim.step`, GOD, 20 runs, `TICKS=1`, which now times the chase's run too): through the
fight 0.167 ms on average, p99 0.56 ms (H5 0.16, 0.6); **the chase 0.20 ms on average** (27,609
ticks), p99 0.44 to 0.65 ms a run, its worst **8.9 ms** once a chase as it begins (the way's walk
from the start's back, twice, over its ~600 tiles; H3's worst 3 to 5.6 ms); the fight's worst 72.7
ms in the first run, its warm-up, as H5's. The layout's laid as the run's sim is made (3.5 tries
on average), not in a tick. A floor void pool is drawn, never simulated.

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`, the archivist):

| Bot (seeds)             | H5                                                                             | H6                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `GOD=1` (20)            | 20 wins, 5:20 (4:45-5:44); phases 51, 54, 130, 61 s, the chase 31.1 s          | 20 wins, **5:22 (4:55-5:50)**, every seed in 4:30-6:00; phases 51, 54, 133, 61 s, **the chase 30.6 s**             |
| Careful (200)           | 24% (1 dies in phase 2, 2 in the chase (1 fell), 148 in 3, 1 in 4)             | **77%** (1 in phase 2, **none in the chase** of 199 there, 43 in 3, 2 in 4); 5.8 s ahead of the wave at the portal |
| Reacting, `REACT=0.25`  | 2.3% (63 in phase 2, 31 in the chase of 237 there (19 fell), 193 in 3, 6 in 4) | **4.3%** (63 in phase 2, **45 in the chase** of 237 there (28 fell), 156 in 3, 23 in 4)                            |
| `ANCHOR=never` (30)     | 0 (1 in phase 2, 1 in the chase (fell), 21 in 3, 7 in 4)                       | **0** (1 in phase 2, none in the chase, 18 in 3, 11 in 4)                                                          |
| Careful, `HARD=1` (100) | 2% (28 in phase 2, 6 in the chase of 72 there (none fell), 64 in 3)            | **12%** (28 in phase 2, 6 in the chase of 72 there (none fell), 52 in 3, 2 in 4); its wins 6:08 (5:15-6:42)        |

Phases 1 and 2 are H5's to the seed (nothing before the portal changed: the same deaths there for
every bot). **The chase**: GOD's 30.6 s (31.1), inside 30-35 s with his portal and the flash; no
careful bot falls or dies there (H5: 2); the reacting bot loses 45 of its 237 (H5 31), 28 falling.
**Phase 3**: much easier for every bot that kites (below). `ANCHOR=never` still never wins (the
Anchor is still phase 4).

**The chase alone** (`CHASE_BENCH`, the bot running it from phase 2's end, 100 seeds, 50
hitpoints, no shop upgrades: 4 tiles a second; time from his threshold to the Vault):

| Bot (100 seeds)        | H5                                           | H6                                               |
| ---------------------- | -------------------------------------------- | ------------------------------------------------ |
| Careful                | 100 through, 31.2 s (27.8-35.0), 4.9 hp lost | **100 through**, 30.7 s (26.0-35.8), 5.1 hp lost |
| Careful, `HARD=1`      | 100 through, 29.8 s (27.7-33.2), 7.7 hp lost | **100 through**, 30.1 s (25.5-34.1), 8.4 hp lost |
| Reacting, `REACT=0.25` | 92 (8 fell), 34.6 s (30.9-39.4)              | **87 (13 fell)**, 33.9 s (29.6-37.2)             |
| Reacting, `HARD=1`     | 83 (17 fell), 33.0 s (29.7-36.4)             | **86 (14 fell)**, 32.6 s (28.7-35.5)             |

Every layout's different (100 seeds, 100 Rifts), and the careful bot gets through every one with the
wave 5 to 6 s behind it. How it got there (careful/reacting through, 40 to 100 seeds each): the wave
measured straight across the short ways, 25 of 40 and 9 of 40 (it cut off the long ways at their
meetings); along the long ways, with debris's way on timed against the wave, 100 of 100 and 74 of
100; with the bot holding its heading and the trunk's and long ways' necks never a single rock, 100
and 87, as built. A slower wave (2.8 or 2.9 to 3.3 or 3.6 a second, a second and a half in) didn't
help the reacting bot (73 and 85 of 100): what's left is it wobbling, a quarter of a second late, at
a short way's single rock.

**What the corners were doing to phase 3.** The careful bot's phase 3 was H5's tuning: 148 of 200
died there, mostly to Shadow Slash and Cleave (15 and 11 hitpoints a run). Those were the invisible
corners: it kited him round the Heart, and at its corners the landing's ledges stopped it dead or
turned it, and he caught it. On H6's walkable Heart it kites him round for good and his swings
hardly land (Slash 1.3, Cleave 1.8 a run): careful **77%**. The same seeds on H6 with H5's dais
put back (`H6_DAIS=old`, everything else H6's): **28%** (60 seeds), Slash 15 a run again. So H5's
balance in phase 3 stood on the bug Dynny found. What else was tried, careful, 60 seeds each (H6
otherwise):

| Change                                                                                 | Careful wins  |
| -------------------------------------------------------------------------------------- | ------------- |
| H5's dais back (the corners' invisible ledges)                                         | 28%           |
| Only the corners mended (the landings at the plateau's height, the dais 0.75 up as H5) | 63%           |
| His walk 3.5, 3.8, 4 tiles a second (3)                                                | 77%, 75%, 82% |
| Phase 3's tempo 0.75 (0.85)                                                            | 75%           |
| Shadow Slash's reach 3.6 (3.2); and his walk 3.5                                       | 77%; 78%      |
| Void Bolt 9 (6) and Slash 13 (9)                                                       | 72%           |
| Soul Siphon every 8 s (12); and twice as likely                                        | 78%; 78%      |
| Phase 3's hitpoints 1.3 times (fight 5:43, to 6:16)                                    | 70%           |
| His hitpoints 1.2 times, bolt 9, Slash 13, Siphon every 10 s                           | 77%           |

None of the numbers moves it: a careful player who can walk round the Heart dodges every swing
there is, however fast or far it reaches, and phase 3's unavoidable damage (the Siphon) is half
given back. Getting phase 3 back to 15-25% for a careful player wants something new in it (a
reason not to circle the Heart, or damage that can't be stepped out of), which is a design call,
not a number: **left for Dynny** (see below). No phase 3 number was changed.

**Deviations**:

- **His reaching form doesn't move in phase 2 and the chase**: the cast, expend and teleport seqs
  were the Keeper's skeleton's, so he stands (his idle) for them, as the real fight's phase 2 has
  him; the spot animations carry each move. Nothing in the cache is his reaching form casting.
- **The void is the void pool loc, not the deflect floors or the big shadow slash**: the 12 by 12
  deflect floors can't be cut to a wedge or a strip, and 4335 is 3.2k triangles; the pool is 180
  and fits any shape. The floor's void is the six pools nearest you, not every warned tile's.
- **The Heart's dais is a fifth of a tile up, not three quarters**: every step round it a tenth, so
  nothing there is a ledge. Its stairs are still drawn and still ramps.
- **The step-on fall is gone from the Rift**: the wave is the one clock (above).
- **The wave measures the way round the long ways**, not the shortest walk: so it can't cut a long
  way off at its meeting. A short way is the quicker way, not the wave's.
- **The trunk's and long ways' necks are 2 or 3 rocks across, the short ways' 1 to 3**: single
  rocks only where the risk is meant (a late bot wobbled at them; a person has to line up).
- **The Rift's braziers stand off the start and the end** (they were off the bends, which move
  now).
- **Phase 3 is much easier for the bots than H5** and nothing was retuned for it (above).

**What's left**:

- **Phase 3's difficulty, for Dynny**: careful 77% (15-25% aimed at), hard
  12% (≤3%), reacting 4.3% (1-3%), all from the corners mended. Ideas:
  something that stops a player circling the Heart (his Unleash or the void taking the plateau
  ring for a time, the Blade's void pools lingering where they struck), or damage that can't be
  stepped out of; or the corners put back as visibly blocked (the chokes 5.3 meant: "a quadrant
  reaches the Heart by its two stairs and its landing"), at H5's 28%.
- The reacting bot falls in the chase more than H5's (87 through of 100,
  H5 92): a quarter of a second late it still dithers at a short way's single-rock neck; a
  person lines up.
- The floor's void pools on an Unleash's quadrant, the tightest moment of phase 3 on a phone, are
  68.6k (H5 68.9k): little margin under 69k.
- His void bolt's line is still a coloured line (a projectile's, not the Blade's floor).

### 16.14 H7, the Guardian's wreckage (2026-12-02)

**Dynny's choice, option A.** H6 mended the Heart's corners and phase 3 became far too easy
(careful 77%, aimed at 15-25%). The way back is the Guardian's wreckage: rubble you can see, lying
on the Heart's corners as chokepoints, landing as part of H4's crash and explosion.

**The heaps.** The Archive's rubble, heaps of the Guardian's own grey-green mossy stone (the
cache's "Rubble", 62826 and 62828, 2 by 2, 252 and 270 triangles; `OCELLUS_RUBBLE`). Looked at
first and left: the cache's own wreck of the Guardian (62800, "Archive Guardian", its skull, roots
and a hand) is 5 by 5 and 2.2k, the whole Heart; 62829 (375) and the 3 by 3 heap (62830, 514) were
most of the wreckage's cost on a phone, so the 3 by 3 heaps are the 2 by 2 models stretched. On
each of the Heart's four corners, as the north-east's (mirrored onto the others, `RUBBLE_HEAPS`):

- a **3 by 3 heap** from 3 to 5 tiles east and north of the Heart's middle tile: over the purple
  landing between the stairs (H5's invisible ledge), the plateau's corner beside it and the
  slice's;
- a **2 by 2 heap** from 6 to 7, out along the diagonal, corner to corner with it.

Together a wall along each diagonal from the stairs' corner to 8 tiles out. Each quadrant is split
near him into two halves: the way between them is over the Heart's edge, by him, or out round the
far heap's end, so circling him tight is blocked and you commit to a side. Each quadrant still
reaches the Heart by both its stairs, each half by the lane beside the heaps (a tile wide between
the near heap and the fallen seam), and nothing's cut off (tested, and the bots' stuck time went
down: careful 19.8 s a run in H6, 15.5 s).

**How it lands and falls.** At the explosion (2.4 s into the arrival) the eight heaps are thrown out
of the blast from 2 tiles over the Guardian's middle, each 0.55 s on an arc 2.5 tiles high, 0.03 s
apart, tumbling and growing to their size, all down by 3.16 s: the Guardian's gone at 3 s and he
steps out of his portal at 3.2 s (`BossArrivalDef.explode.rubble`, `FloorDef.rubble`,
`Sim.throwRubble`; dev's Next phase lays them at once). They lie there through phase 3. A heap goes
with **the first of its tiles to go**, rattling through its warning, tipping over and falling away
as the floor's riders do (`FloorView.drawRubble`), and is back with the last of them, never onto
anyone (it waits till they're off). **The Sundering takes none** (the seams run between the
corners); an Unleash takes its quadrant's two heaps, and they're back with it; **Obliteration takes
them all** (each has a tile past phase 4's disc, 5.5 out), so phase 4's disc is as it was. Nothing
floats: a heap's tile that stayed is walked on as soon as it's gone, and one that went is a hole
(`ArenaGrid.dropTile` no longer skips a tile because a run's object stands on it).

**What blocks is exactly what's drawn.** Each heap's footprint is a box of whole tiles, and that's
what blocks (`Sim.rubbleBoxes`, the grid's run objects, `ArenaGrid.setObjects`, which the cold's
braziers used alone till now). The model's fitted to it exactly: its extent as the game bakes it
(`OCELLUS_RUBBLE`, checked against the cache by `scripts/cache/ocellus-rubble.ts`) stretched to the
footprint and turned (`client/rubble.ts`), drawn 1.8 times taller than the cache has it (a third of
a tile of rubble didn't read as in the way from the game's camera). The tiles under a heap are drawn
scorched, a warm dark tint (a slice's tiles, which the slice draws, get a plate of the floor's tile
stretched over them), so its edge is the scorch's edge. `collision-vault-rubble.png` has the grid
walked tile by tile over the game: the cyan boxes are the footprints and the drawn heaps, solid, and
nothing else round the Heart blocks.

**Bolts and his void pass over it.** It's low rubble, and a bolt of yours stopping on a heap, or
his not reaching you behind one, would read as a miss: the boxes block walking, not shots (no
projectile-blocker flag, not a floor pillar). His Void Rift and Siphon are never thrown onto a
heap, nor your soul fragment flung there (`groupSpot`, `tearSoul`).

**His pathing, and a finding.** In phase 3 **he never leaves the Heart's middle**. His body's 1.5
round; once the Sundering drops the seams, the Heart's edge is a tile from the holes on either
side and there's nowhere off its middle 3 by 3 he fits (`TRACE=1`: he's within a tile of the middle
all phase 3, in H6 as in H5). So "kiting him round the Heart" was always circling him at range, and
that's why H6's walk speeds (to 4) moved nothing. None of the rubble is within his reach there (from
wherever his middle can be, the nearest heap's corner is 2.1 off, past his 1.5), and his walk in
the arrival is laid straight. **His place in the Pull moved in**: beside the wreck 2.2 from the middle (2.8 till now:
his side was over the south-west heap), 0.6 more of a walk for the Anchor's bind (the bot anchored
every Pull it reached still). Letting him walk off the Heart would want a smaller body for walking,
a design change of its own: not done.

**The bot** (`bossReads.ts`): the floor it'll stand on keeps its radius off a heap (a spot that close
is one it'd be pushed off), so its straight walks and pockets never run through one; its walk over
the floor (BFS) went round solid tiles already; and circling him, a heap ahead turns it back the
other way round rather than standing against it.

**Tuning.** The layout first (careful, seeds 1 to 60, H6 on the same seeds 77%), then phase 3's
numbers with the wall:

| Layout, numbers                                                    | Careful         | Reacting     |
| ------------------------------------------------------------------ | --------------- | ------------ |
| No rubble (H7's bot and Pull)                                      | 83%             |              |
| A 2 by 2 on each corner (3 to 4 out)                               | 72%             | 3.3% (60)    |
| A 3 by 3 on each corner (3 to 5)                                   | 62%             |              |
| Two 2 by 2s on each diagonal (3 to 4, 5 to 6)                      | 55%             |              |
| 3 by 3: Cleave 3 wide; 16 damage; the Siphon gives back a quarter  | 48; 62; 63%     |              |
| 3 by 3, phase 3's hitpoints 1.2 times (its wins 5:29)              | 40%             |              |
| **The wall**: the 3 by 3 and a 2 by 2 past it on each diagonal     | 52%             | 2% (100)     |
| The wall, Cleave 3 wide; and phase 3's tempo 0.75                  | 35%; 23%        | -; 0% (100)  |
| The wall, Cleave 3 wide, tempo 0.8; Cleave 2.5, tempo 0.75         | 30%; 33%        | 0%; 0% (100) |
| The wall, tempo 0.75                                               | 32%             | 2% (100)     |
| and (100 seeds): phase 3 1.1 times; Bolt 8; Bolt 9; both 1.1 and 7 | 33; 28; 28; 28% | -; 1%; 1%    |
| and tempo 0.7; Bolt 8 and Cleave 2.5                               | 36%; 27%        | -; 0%        |

A wider Cleave was the one number that bit, and it took the reacting bot to none: the lanes by the
heaps are where a quarter of a second late can't get off a wider strip. The tempo (0.85 to 0.75) did
the most to the careful bot without touching the reacting one, and the Void Bolt (6 to 8) a little
more: as built, **the wall, phase 3's tempo 0.75 and the Void Bolt 8**. The rest is noise at these
seed counts (100 seeds is ±4.5).

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`, the archivist):

| Bot (seeds)             | H6                                                                              | H7                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `GOD=1` (20)            | 20 wins, 5:22 (4:55-5:50); phases 51, 54, 133, 61 s, the chase 30.6 s           | 20 wins, **5:18 (4:52-5:40)**, every seed in 4:30-6:00; phases 51, 54, 130, 60 s, the chase 30.6 s           |
| Careful (200)           | 77% (1 dies in phase 2, none in the chase, 43 in 3, 2 in 4)                     | **27%** (54; 1 in phase 2, none in the chase of 199 there, 137 in 3, 8 in 4); every Pull it reached anchored |
| Reacting, `REACT=0.25`  | 4.3% (63 in phase 2, 45 in the chase of 237 there (28 fell), 156 in 3, 23 in 4) | **0.7%**, 2 of 300 (63 in phase 2, 45 in the chase (28 fell), 186 in 3, 4 in 4)                              |
| `ANCHOR=never` (30)     | 0 (1 in phase 2, none in the chase, 18 in 3, 11 in 4)                           | **0** (1 in phase 2, none in the chase, 28 in 3, 1 in 4)                                                     |
| Careful, `HARD=1` (100) | 12% (28 in phase 2, 6 in the chase of 72 there (none fell), 52 in 3, 2 in 4)    | **0** (28 in phase 2, 6 in the chase (none fell), 66 in 3)                                                   |

Phases 1, 2 and the chase are H6's to the seed (nothing before the arrival changed: the same deaths
there for every bot). Phase 3 is where it's all moved: the careful bot's deaths there 43 → 137, its
damage from the Void Bolt 6.3 a run → 19.3 and from Cleave 1.8 → 6.4, Shadow Slash under one (the
wall keeps it off his side of the Heart). GOD's fight is 4 s shorter (his tempo: more swings
missed, his guard down more). **The careful bot is 2 over its band's top (27%, ±3.1 at 200 seeds)
and the reacting bot just under its bottom (0.7%)**: the two bots are further apart than the bands,
and every lever tried that took the careful bot lower took the reacting one to none. Hard mode's
careful bot no longer wins (its 1.45 times his hitpoints was set when phase 3 was H5's, and it's ≤3%
as asked; a person's playtest is the better judge of it now).

**Phone** (`frameProbe` at 844 × 390, the phone's camera, 30 frames). The heaps cost **1.6k to 2.2k**
wherever phase 3 is seen (measured with and without them at the same moment, `phone-cost.mjs`). For
room: the floor's collapse draws one block at a time near you (two), the void's pools on warned floor
are the four nearest (six), its drift is sparser, and the tiles under a heap are drawn as their tops.
H6's moments, the same script (`shots-void.mjs`), H6's build and H7's:

| Moment                                      | H6                  | H7                  |
| ------------------------------------------- | ------------------- | ------------------- |
| The Sundering, the seams going              | 58.5k               | 55.0k               |
| His first swing after it, at your side      | 60.5k               | 61.5k               |
| Shadow Slash winding up; as it lands        | 61.9k; 63.3k        | 66.4k; 69.2k        |
| Cleave winding up; as it lands              | 59.5k; 65.0k        | 62.2k; 67.5k        |
| **Unleash, the quadrant you're on going**   | **68.6k**           | **69.3k**           |
| Phase 4: the Beam; the chains; a ring going | 38.1k; 37.9k; 47.9k | 39.3k; 37.5k; 47.6k |

and the wreckage's own (`shots-h7.mjs`): the explosion throwing it 49.1k to 53.4k, landed 56.4k, the
Pull 48.5k, phase 3 steady beside a heap 60.3k, the Sundering scanned 55.0k to 60.0k, an Unleash's
heaps falling with it 60.8k to 61.6k. **The tight spots are just over 69k**: Slash landing and the
Unleash at 69.2-69.3k on H6's spots, and on the north-east corner looking north over both north
quadrants, Slash landing 69.8k and an Unleash 70.9k. That view was over before the wreckage (72.5k
without it at an Unleash there in the cost probe's run): it's the heaviest of the Vault, not the
heaps'. The same moment varies by a few thousand run to run (Slash landing on H6's spot was 64.9k
and 69.2k in two H7 runs).

**Tick** (`Sim.step`, GOD, 20 runs, `TICKS=1`): through the fight 0.160 ms on average, p99 0.46 ms
(H6 0.167, 0.56); the arrival 0.140 ms, its worst 2.0 ms; the chase 0.194 ms, its worst 8.7 ms as it
begins (as H6); the worst tick 71.6 ms in the first run (its warm-up, as H6). A heap costs the sim a
check of its tiles a tick (`stepRubble`), and the grid's objects are set again only when one comes or
goes.

**Deviations**:

- **A wall along each diagonal, not a heap on each corner**: a heap over each corner's landing
  (what H5's ledges blocked) took the careful bot from 83% to 72%, a 3 by 3 to 62%. The bot sees
  the heaps and goes round them as H5's never could round an unseen ledge (it walked into those
  and stood), so the wreckage has to be more than H5's four tiles to be a chokepoint.
- **Phase 3's numbers moved too**: tempo 0.85 → 0.75, the Void Bolt 6 → 8. Cleave, Slash, his
  hitpoints, the Siphon are as they were.
- **His Pull spot** is 2.2 from the Heart's middle (2.8): it was over a heap.
- **He doesn't walk in phase 3**, as before H7 (above): the rubble's for the player.
- The 3 by 3 heaps are the 2 by 2 models stretched (the cache's 3 by 3 is twice the triangles).
- **Room on a phone for it** (phone, below): the floor's collapse draws **one block at a time** near
  you (two), the void's pools on warned floor are **the four nearest** (six), the tiles under a heap are
  drawn as their tops alone (the heap hides their sides), and the void's drift
  is one to every 6 by 6 (5). The lower Archive spaced wider (9 by 9) saved nothing, as in H5, and
  is as it was.

**What's left**:

- The careful bot at 27% and the reacting at 0.7%, each just past its band; a person's playtest of
  the wall is the better guide now (a person reads a heap as a heap; the bot reads it exactly).
- Hard mode's careful bot never wins now (≤3% asked; its 1.45 was tuned when phase 3 was H5's).
- On a phone, phase 3's tightest moments are just over 69k (69.2-69.3k on H6's spots, 69.8-70.9k
  on the north-east corner looking north, a view that was over before the heaps): the next thing
  to take is in the slices' collapse pieces at an Unleash, not the heaps.
- The bot's kiting drive in the shots script stood still on a phone (its kiting shots are the
  desktop's).
- He stands on the Heart through phase 3 (his body doesn't fit off it once the seams fall). A walking
  Ocellus would make the wall a chase round heaps, and would want his walking body smaller.

### 16.15 H8, the trim pass (2026-12-03)

H8 was to be a trim (the phone back under budget, hard mode, the bands), and became Dynny's second
playtest first: five things he saw, done before the tuning since they change it.

**The Blade's hand and ring, in its void** (Dynny: "the circling sword animation in p2 is still just
colorful boxes. So is the outward wave attack"). Phase 2's Hand, the Discharge and the Guardian's
Thrash (the same ring) were a pink strip and a pink band on the overlay. Now they're the void
phase 3's swings got in H6 (`BossAttackDef.voids` on them, the void pool 62701): the Hand's pools
laid along its line every 0.9 tile, its notch left out, turning with it every frame
(`BossFightView.drawHandVoids`, `handVoidSpots`); the ring's round it every 0.8 tile at its radius
as it goes out, none in its gaps (`drawDischargeVoids`, `ringVoidSpots`), only those within 14 tiles
of you (a whole ring at the rim is a hundred). A faint purple edge stays on the overlay, the strip
and the band themselves only a dark tint. What's drawn is what's hit: each pool's middle is on the
line or the ring, as wide as it hits (1.2 and 1, the pools 1.2 and 1 across, no wider than the
hit plus the Archivist's 0.4), and none in a gap (`windupVoids.test.ts`). The big shadow slash
(4335, 3.2k) was left, as in H6. On a phone, phase 2 with them: the Hand 46.1k, a Discharge going
out 50.3k and at its widest 52.2k, a Thrash 49.7k (H7 43.8k with neither).

**A gap between the heaps** (Dynny: "there should also be a gap between the 2 rubbles"). The far
2 by 2 on each corner was corner to corner with the 3 by 3 (6 to 7 out), and the two read as one.
It's 8 to 9 out now (`RUBBLE_HEAPS`), two tiles clear of the near heap either way (`RUBBLE_GAP`):
a way through the wall you walk across the diagonal. What blocks is still what's drawn; nothing's
cut off within 10 of the Heart (the test went from 6 to 10 to take in the far heaps); you walk
through each corner's gap both ways (a new test).

**The chase's wave on your heels** (Dynny: "after few seconds you don't even see the floor
collapsing anymore and it's no longer a threat. It needs to be so if the player stops, they'll
fail"). At its own pace (3.1 to 3.7 tiles a second, your 4) the wave fell out of sight behind you
in a few seconds. Now it's **pulled up behind you**: never more than `wave.behind` (4) tiles along
the way behind the hero furthest on (`Sim.chasePull`, `BossChase.pulled`, what it's been pulled in
every later reckoning of it, `chaseFront` and `chaseFrontTick`), so it's always on the screen,
shaking two tiles behind you, and standing still a second and a little is a fall (4 tiles at 3.7 a
second, 1.1 s; tested). How far on you are is your tile's measure, or less where a tile of the
way just ahead of you (nearer the portal, within 3) measures less (`Sim.chaseLead`): round a bend
or across an island's width the 8-way measure from the start isn't the walk on, and pulled by your
own tile the wave took the way just ahead of you. The Anchor holds as before.
**The bot**: it reckons the wave's reach only 16 tiles of its walk ahead (`CHASE_HORIZON`): past
that it's pulled along behind it and can't be told, and hard mode's 3.85 a second caught its
reckoned 3.8 at the far end of a long way, so it found no way on and stood still. And with no
way on in time and nothing to wait for, it now runs on over what's standing (`CHASE_ANYWAY`)
rather than standing still, where the wave's sure to take it.

**He faces the Blade in the Pull, and pulls once** (Dynny: "he needs to be facing the sword
instead of always facing the player. It should also not spam the animation"). Through the Pull he
was turned to you every tick (stepEnemies' "at the player" for a boss that isn't stunned), and his
pull (14837) was put back to walking 30 ticks in by the "back to walking once an attack's played"
rule and started again the next tick by the Pull's own step: over again every 0.62 s, hit or not,
anchored or not. Now in the Pull he's turned to the wreck the whole time (`Sim.pulling`), and that
rule leaves the Pull's seq alone: it plays once from the Pull's start and holds its last frame
(tested anchored and not, hit every 7 ticks, you walking round him). The rest of his long seqs
were checked the same way (a fight through every phase, any seq restarting within 60 ticks with no
new windup): only the chase's teleport out, which is a teleport each time.

**Sound** (Dynny: "there's no sound effects on any of the attacks, neither for Ocellus or the
guardian"). The client plays a boss attack's `windupSound` and `sound` as it's begun and lands and
`hitSound` as it hurts (`GameSounds`, the `bossAttack` and `playerHit` events), and they did play
(a browser log through the fight on H7's code: buffers loaded, the context running), but there
were almost none: of his 26 attacks 9 had a sound (the charges, Keeper's Step, the three threshold
seqs, Slash, Cleave, Unleash, the Chains and the Beam), the Guardian's none, and the arrival's and
the chase's few weren't loaded at all (`getGameSoundIds` never listed an arrival or a chase). What
was heard was the floor: ToA's rocks (6572), 385 times in a 30 s chase. Now every attack has its
tell and its hit from the real fight's own sounds (RuneLite's SoundEffectID names, TFA*OCELLUS*_,
TFA*AG*_, TFA*ARCHIVE_GUARDIAN*\*; `OCELLUS_SOUNDS`, `GUARDIAN_SOUNDS`):

| Attack / event                                                                         | Tell (`windupSound`)                                         | Hit (`sound`, or `hitSound`)                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Earth                                                                                  | 12518 P1_MAGIC_PROJECTILE_LAUNCH                             | 12503 P1_EXHUME_GREEN_SQUARE_IMPACT                                                                                                                                                                                                          |
| Water                                                                                  | 12520 P1_RANGED_PROJECTILE_LAUNCH                            | 12519 P1_RANGED_PROJECTILE                                                                                                                                                                                                                   |
| Keeper's Step                                                                          | 12523 P1_TELE_OUT_ARM_ACROSS_BODY (as before)                | 12522 P1_TELE_IN_WHOOSH                                                                                                                                                                                                                      |
| Rending Charge(s)                                                                      | 12501 P1_CHARGE_ARM_RAISE_MAGIC_02 (as before)               | 12549 P3_UNLEASH_SWORD_STAB (as before)                                                                                                                                                                                                      |
| The seal (the bridge falling)                                                          |                                                              | 12618 ROCK_FALL_01                                                                                                                                                                                                                           |
| The Hand                                                                               | 12639 VOID_SPIN_PREP (as each hand starts)                   | 12573 P3_VOID_SPIN_CIRCLE (`hitSound`, as it hurts)                                                                                                                                                                                          |
| Rift Volley                                                                            | 12536 P3_BLACK_HOLE_SPAWN                                    | 12517 P1_MAGIC_PROJECTILE_02                                                                                                                                                                                                                 |
| Discharge                                                                              | 12531 P2_SWIRLY_PINK_ORBS                                    | 12547 P3_UNLEASH_PULSE                                                                                                                                                                                                                       |
| Shadow Slash                                                                           | 12597 PHASE3_MELEE_SLASH_PREP                                | 12600 PHASE3_MELEE_SLASH_WHOOSH (as before)                                                                                                                                                                                                  |
| Cleave                                                                                 | 12603 PHASE3_MELEE_SUPERIOR_SLASH_PREP (its sound till now)  | 12599 PHASE3_MELEE_SLASH_SUPERIOR_WHOOSH                                                                                                                                                                                                     |
| Void Bolt                                                                              | 12537 P3_BLACK_ORB_SPAWN                                     | 12633 UNLEASH_PHASE3_BLACK_PROJECTILE                                                                                                                                                                                                        |
| Unleash                                                                                | 12613 PHASE3_UNLEASH_RISE (as before)                        | 12635 UNLEASH_PHASE3_IMPACT_FLOOR_CRACK_02 (as before)                                                                                                                                                                                       |
| Soul Siphon                                                                            | 12624 SOUL_FRAGMENT_SPAWN                                    | 12621 SOUL_FRAGMENT_ENLARGE_P1                                                                                                                                                                                                               |
| Void Rift, Siphon, Augmenter                                                           | 12643, 12644 VOIDFLARE_SPAWN; 12538 P3_BLACK_VOID_BOMB_SPAWN | 12642 VOIDFLARE_DETONATE_EXPLODE, 12543 P3_SELF_HEAL_OCELLUS, 12643; the Rift's burst 12642; shot down 12620 SOUL_FRAGMENT_DESPAWN                                                                                                           |
| Void Chains                                                                            | 12638 VOID_CHAIN_WARN                                        | 12637 VOID_CHAIN (12535 borrowed till now)                                                                                                                                                                                                   |
| The Beam                                                                               | 12610 PHASE3_SWORD_GLOW                                      | 12631 UNLEAH_SWORD_GROUND_IMPACT (as before)                                                                                                                                                                                                 |
| Hyper Beam (Guardian)                                                                  | 12164 TFA_AG_ENRAGED_CHARGE_UP                               | 12165 TFA_AG_ENRAGED_FIRE_BEAM                                                                                                                                                                                                               |
| Mushrooms (Guardian)                                                                   | 12205 TFA_AG_SPECIAL_ATTACK_PREP                             | 12207 TFA_AG_SPECIAL_PROJECTILES (as they land)                                                                                                                                                                                              |
| Vines (Guardian)                                                                       | 12177 TFA_AG_RANGE_ATTACK_VINES_DIG                          | 12178 TFA_AG_RANGE_ATTACK_VINES_FLOOR_IMPACT (as they land)                                                                                                                                                                                  |
| Thrash (Guardian)                                                                      | 12174 TFA_AG_MELEE_WHOOSH_PREP                               | 12171 TFA_AG_MELEE_SLAM_IMPACT (as the ring goes out)                                                                                                                                                                                        |
| Rift Debris, Parting Volley (the chase)                                                | ; 12518                                                      | 12618 ROCK_FALL_01 (as it lands); 12517                                                                                                                                                                                                      |
| The Blade pinning the Guardian                                                         |                                                              | 12544 P3_SWORD_HITS_GROUND_IMPACT                                                                                                                                                                                                            |
| The lash                                                                               |                                                              | 12552 P3_VFX_MELEE_HYBRID_MAGIC_CRACKLE                                                                                                                                                                                                      |
| The Guardian's crash in the Vault, explosion, two bursts                               |                                                              | 12220 TFA_ARCHIVE_GUARDIAN_DEATH_LAND; 12612 PHASE3_SYNTH_EXPLOSION, 12588 and 12589 PHASE3_EXPLOSION_SWEETNER_01, \_02 (its explosion was 12549 till now, the charge's; PHASE3_EXPLOSION_01 on, 12827 to 12830, aren't in the game's cache) |
| The Pull                                                                               |                                                              | 12535 P2_TO_P3_REMOVE_SWORD_FROM_GROUND                                                                                                                                                                                                      |
| The floor going (the collapse, the Sundering, an Unleash's quadrant, the chase's wave) |                                                              | 12618 ROCK_FALL_01, once every 0.35 s at most (`FloorDef.drop.soundGap`)                                                                                                                                                                     |
| Thresholds, the teleports, the Anchor, his death                                       | as before: 12575, 12534, 12613; 12523; 12505; 12580          |                                                                                                                                                                                                                                              |

Where nothing of his own windup lands it, the sound's played as it lands: the Guardian's marks
and the chase's debris (`GroundHazard.landSound`), the Guardian's ring as it goes out, a hand as it
starts; and the arrival's crash, bursts and Pull, the Blade's pin and the lash (new `sound`s on
them, `Sim.attackSound`: the same sound once a tick at most, however many things make it). Every
id of the fight's is in `getGameSoundIds` (the arrival's and the chase's added) and decodes
(`sounds.ts info`). A test has every one of his and the Guardian's attacks with a sound, and each
loaded.

**Phone.** H7 left phase 3's Shadow Slash landing at 69.2k and the Unleash at 69.3k on H6's spots,
and the north-east corner looking north at 69.8k and 70.9k. Where it went, by the caller of every
draw (a tally of `ActorRenderer.draw` and the GL draws by stack, `h8/tally.mjs`), the NE Unleash:
the slices' pieces 19.9k, **a hole's edge (the tile again under itself, four slabs deep) 14.3k**,
him 9.6k, the floor's tiles 5.1k, you 3.4k, the lower Archive 3.2k, the warned tiles' glow 2.1k,
the heaps 1.6k, and 7.2k in the map's own transparent pass (only from that corner looking north;
not pinned down to a loc, and left). The slices' pieces were 18.9k with or without an Unleash: not where the moment's
cost was. The edges were: a tile beside a hole drew its four layers whichever side the hole was.
Now **a hole's edge is drawn only on a side the camera can see** (`FloorView.besideHole` with the
camera's place, `viewFrom`: a side facing away from it, the north side looking north and the far
side east or west, is behind the tile, never seen; a tile with only those is drawn as its top), and
**the Archive's edges are three slabs deep** (`FloorDef.edgeLayers`; the fourth, near black, was
lost against the void). The edges at the NE Unleash 14.3k → ~6k; phase 3 steady on that corner
60.3k → 50.6k. Nothing of the void's effects or the heaps changed.

**The bands, with all that in.** Dynny's five changed the balance first: careful 27% → **41%**
(200 seeds), reacting 0.7% → 1.0% (3 of 300, 75 of 237 falling in the chase, its wave on their
heels: H7 28). Nearly all of careful's rise is the heaps' gap (seeds 1 to 100: H7 28 wins, H8
without the gap, far heap back at 6 out, 33; with a gap of one tile 38; with the two-tile gap 45):
round the corner by the gap is a way round him the wall had shut. Then phase 3's numbers, careful
at 100 seeds unless said (±4.5):

| Phase 3                                                | Careful                           |
| ------------------------------------------------------ | --------------------------------- |
| H8 as above (the gap, the chase, H7's numbers)         | 41% (200)                         |
| tempo 0.75 → 0.7; Void Bolt 8 → 10; both               | 40; 42; 35%                       |
| his hitpoints 1.15; 1.3                                | 35; 19% (1.3 is a 6:15 fight)     |
| Soul Siphon every 12 s → 10; it takes 0.6 of you (0.5) | 31; 38%                           |
| both of those, the Siphon 0.6 and hitpoints 1.2        | 19%                               |
| tempo 0.7, Bolt 10, hitpoints 1.2                      | 27%                               |
| Cleave 2.5 wide, hitpoints 1.15                        | 21%                               |
| Siphon every 10 s, hitpoints 1.15                      | 30.5% (200)                       |
| Siphon every 10 s, hitpoints 1.2, tempo 0.7, Bolt 10   | 21.5% (200)                       |
| **Siphon every 9 s, hitpoints 1.1**                    | **21.5% (200)**, reacting 0 (300) |

The Soul Siphon is the lever that bites the careful bot as it lingers: it's undodgeable, half of
you torn out to fetch, and the longer a careful player lasts the more of them there are to fetch
(54 a run of careful's ~150 damage, the most of anything); every 9 s, not 12, and phase 3 a tenth
longer (12,276): 21.5%. The fight went to 5:30 for GOD with a seed at 6:07, so phase 1 is a tenth
shorter (4,883) and phase 4 15% (2,951), and with them, as built, **careful 25.0%** (200), at its
band's top. The reacting bot never got its 1% back with any of these (H8 as built 0.3%, 1 of
300), as H7 found of a wider Cleave: it dies in phase 3 before the Siphon's count tells. Its
deaths that looked unfair were looked at: the chase's (51 to 75 of ~250 reaching it fell; 23 to
27 in 100 in the chase alone) are the new wave's, a bot a step late dithering at a bend with a
wave on its heels, so the bot now runs on rather than standing (above), and that's as far as the
wave can be eased without being the threat Dynny asked for; phase 2's 44 to 63 are the Hand at the
rim, as H5 to H7 left them. **The careful bot is in its band and the reacting bot isn't, after
about 2.5 hours of sims**: the closest pair either side was H8 before this tuning (careful 41%,
reacting 1.0%) and as built (25.0%, 0.3%); the careful bot's band was kept.

**Hard mode.** Its hitpoints 1.45 times (H5's, when phase 3 was easier) never let the careful bot
win from H7 on. At 100 seeds: 1.45 with Dynny's five in and H7's numbers 0%; with phase 3 as built, 1.4
**2%** and 1.35 4%; 1.3 6% (before phases 1 and 4 were cut). As
built **1.4** (`maps.ts`), 2 in 100.

| Moment (phone, 844 × 390, 30 frames)                                            | H7 (this pass's re-run)              | H8                         |
| ------------------------------------------------------------------------------- | ------------------------------------ | -------------------------- |
| H6's spots: the Sundering                                                       | 55.0k                                | 54.1k                      |
| His first swing at your side                                                    | 61.1k                                | 52.5k                      |
| Shadow Slash winding up; landing                                                | 60.8k; 63.6k (69.2k in H7's own run) | 52.2k; 55.0k               |
| Cleave winding up; landing                                                      | 62.1k; 67.5k                         | 51.8k; 57.3k               |
| **Unleash, your quadrant going**                                                | **69.3k**                            | **60.6k**                  |
| Phase 4: the Beam; the chains; a ring                                           | 37.9k; 37.7k; 47.3k                  | 33.5k; 33.4k; 43.0k        |
| North-east corner looking north: phase 3 steady; kiting                         | 60.3k; 58.0k                         | 50.6k; 49.1k               |
| NE: Slash winding up; landing                                                   | 67.9k; **69.8k**                     | 58.8k; 60.6k               |
| NE: Cleave winding up; landing                                                  | 62.5k; 68.1k                         | 54.1k; 59.7k               |
| **NE: Unleash; its heaps falling (scanned)**                                    | **70.9k**; 61.6k                     | **62.5k**; 52.8k           |
| NE: the explosion throwing the heaps; landed; the Pull                          | 49.1-53.4k; 56.4k; 48.5k             | 48.7-52.9k; 55.9k; 48.1k   |
| NE: the Sundering (scanned)                                                     | 61.8k                                | 57.7k                      |
| Phase 2 (the Archive): the Hand; a Discharge going out, at its widest; a Thrash | 43.8k                                | 46.1k; 50.3k, 52.2k; 49.7k |

Every phase 3 and 4 moment is 62.5k or under, the heaviest the NE Unleash, 6.5k under the budget.
The same moments measured twice on H8's final code came out within 0.4k of each other (the
sim's seeded, the probes frozen on the same ticks; the table has the higher of the two); H7's own run of H6's Slash landing was 69.2k against
this pass's re-run 63.6k, the spread H7 saw (an impact spot, 6.5k, on the frame or not).

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`, the archivist; hard at its 1.4):

| Bot (seeds)                  | H7                                                                       | H8                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `GOD=1` (20)                 | 20 wins, 5:18 (4:52-5:40); phases 51, 54, 130, 60 s, the chase 30.6 s    | 20 wins, **5:21 (4:52-5:47)**, every seed in 4:30-6:00; phases 45, 61, 140, 54 s, the chase 28.1 s |
| Careful (200)                | 27% (1 dies in phase 2, none in the chase, 137 in 3, 8 in 4)             | **25.0%** (3 in phase 2, none in the chase of 197 there, 138 in 3, 9 in 4)                         |
| Reacting, `REACT=0.25` (300) | 0.7% (63 in phase 2, 45 in the chase of 237 (28 fell), 186 in 3, 4 in 4) | **0.3%**, 1 (44 in phase 2, 60 in the chase of 256 (55 fell), 194 in 3, 1 in 4)                    |
| `ANCHOR=never` (30)          | 0 (1 in phase 2, none in the chase, 28 in 3, 1 in 4)                     | **0** (25 in 3, 5 in 4)                                                                            |
| Careful, `HARD=1` (100)      | 0 (28 in phase 2, 6 in the chase (none fell), 66 in 3)                   | **2%** (24 in phase 2, 4 in the chase of 76 (none fell), 70 in 3)                                  |

**The chase alone** (from phase 2's end, phases 1 and 2 skipped, full hitpoints: `CHASE_BENCH`,
a patch to the sims' copy):

| Bot (100 seeds)        | H7                           | H8                       |
| ---------------------- | ---------------------------- | ------------------------ |
| Careful                | 100 through, 30.7 s          | **100 through**, 27.8 s  |
| Careful, `HARD=1`      | 100 through, 30.1 s          | **100 through**, 27.7 s  |
| Reacting, `REACT=0.25` | 87 through (13 fell), 33.9 s | **73 (27 fell)**, 30.6 s |
| Reacting, `HARD=1`     | 86 (14 fell), 32.6 s         | **72 (28 fell)**, 30.0 s |

With the wave on their heels the careful bot's still always through, and quicker (it can't dawdle);
the reacting bot falls about twice as often, at the bends, a step late (the bot's own dithering,
which a person wouldn't, as the chase's test says; with the wave 5 behind, 77 of 100, and at 4
before the bot ran on, 68 and 62 on hard).

**Tick** (`Sim.step`, GOD, 20 runs, `TICKS=1`): through the fight 0.228 ms on average (H7 0.160),
the arrival 0.19 (0.14), the chase 0.30 (0.19), the worst 85.8 ms in the first run's warm-up: all of
it a third up, the arrival as much as the rest, which nothing of H8's touches, so it's the machine
(the sims ran beside the phone probes' dev server this time); what H8 adds a tick is the wave's
pull (a 7 by 7 look round each hero in the chase) and a sound's once-a-tick check.

**Deviations**:

- **The reacting bot's band isn't met** (0.3%, aimed at 1-3%); the careful bot's is (25.0%). See
  the bands, above.
- The wave's lag is **4 tiles**, the low end of "4-5" (5 gave the reacting bot 77 of 100 in the
  chase alone to 73 at 4: within the noise; 4 makes a stop of a second and a little a fall).
- **Phases 1 and 4 are shorter again** (4,883 and 2,951), to keep the fight inside 6:00 with phase
  3 a tenth longer.
- The hand's pools stop a tile or two short of its line's end, out over the Archive's raised rim,
  which hides them; there only its faint edge shows what it hits (not looked into further).
- The north-east view's map transparent pass (7.2k, only from that corner looking north) wasn't
  pinned down; it didn't need to be.
- Sound: the explosion's own ids (PHASE3_EXPLOSION_01 on) aren't in the game's cache, so it's the
  synth explosion and the two sweeteners; the browser log didn't catch a hand hitting (the bot
  was GOD), the lash or an Unleash landing in its windows, but they're on the same paths as the
  rest that it did.

**Shots** (`~/assistant/plans/ocellus/shots-build-h8/`): `p2-{hand,discharge,discharge-far,thrash}-
{before,after,final}` and their `-phone` ones (the Blade's void in phase 2); `rubble-{ne,sw}-corner-
{before,after}` (the gap); `chase-run-{3,7,12,18}s-{before,after}` (the wave, 4 behind you, against
7 to 10 before); `pull-pull-{0.5,2,4}s-{before,after}` (his yaw and seq held through it in the
log); `phone-ne-{unleash,slash-lands,cleave-lands,phase3-steady}-after`, `phone-h6spot-{unleash,
slash-lands}-{before,after}` (the moments that were over).

**What's left**:

- The reacting bot at 0.3%: any lever that took the careful bot back into its band took it lower,
  as in H7; a person's playtest of the new chase and the Siphon's pace is the better guide.
- The chase alone: the reacting bot through 73 in 100 (87 in H7): the wave on your heels is
  meant to bite; whether it's too much for a person a step late is Dynny's to say.
- The hand's last tile or two, over the rim, show only its edge (the rim hides the pools).
- Phone: everything's 62.5k or under; the NE view's 7.2k of map transparency is still there if more
  room's wanted.

### 16.16 H9, Ascension made to bite (2026-12-03)

A playtest of phase 4: "the final phase is really easy. All you have to do is keep running in
circles and activating anchor on cooldown to win." The sims agreed: of H8's careful runs that got
to phase 4, 85% won it (50 of 59), and it killed 9 of 200. He hung still over the Heart's middle,
the Void Chains crashed on the tile you were on (so a run round the disc was never there when one
landed), the Beam was a sidestep, and the Anchor thrown from anywhere on the disc was within 5 of
the point under him: a drag-down cost nothing. Three changes, each with its tell and its hit:

**1. The chains lead your way** (`GroundPatternDef` spots `"tile"` `lead`, `Sim.leadTile`). Every
other crash of a chain (the second, fourth and sixth) is led: while you're running (1.5 tiles a
second or more), its mark goes on the tile your way takes you to as it lands, read off your trail
(your pace over the last quarter second, and how fast you're turning against the quarter before:
round the disc, it's on the loop, not off the edge of it), no more than 4.5 tiles from you, on
floor that's standing and not shaking (the farthest such tile back along your way), at least a
tile on from your own. Stood still, or with nowhere to put it, it's your tile as before. Same
mark (4340 circling there), same 1.2 s, same crash (4339) and sounds (VOID_CHAIN_WARN, VOID_CHAIN).
A loop at a run walks into it; stopping, turning back or cutting across is the answer. 1-2 tiles
ahead, as first asked, would be behind a runner when it landed (4 tiles a second, 1.2 s): it's
where you'd be, which is what makes a fixed loop meet it. Tests: a run round the Heart 3 out gets
six marks, the unled on its tile, the led 1 to 4.5 + a half tile ahead, all on standing floor
with the full 1.2 s, and is caught by at least two of the three led and none of the rest; the
same run turning back a reaction after each led one's shown is caught by none.

**2. He drifts while he's up** (`lift.drift`, `Sim.stepLift`, `driftTo`, `driftHolds`). From his
threshold's end he floats 1 tile a second round the disc, away from you: towards the point 3 out
from the Heart's middle (or 2.25, or 1.5) of twelve round it that's farthest from you (a little
for being further out), chosen again every 3 s, going round the middle along the arc (straight
across, he'd pass over the middle, in reach from anywhere on the disc), never over floor that
isn't standing and staying 2 tiles every way round him (so never over the void, and never over a
ring that's shaking; as the rings take the disc in he's kept nearer the Heart, and with only the
Heart's middle left, back over it). Not while he winds up the Beam (it's from under him). The
Anchor drags him down from within 5 of the point under him, as before, which is now somewhere
across the disc from your loop: you have to go and get under him. Where he's dragged down is where
he's grounded; he drifts on from there once he's back up. Up, he's over your head: he no longer
shoves you off the floor under him (`keepOffPlayer`). The point under him is drawn: his shadow
(dark discs with a faint pale rim, `BossFightView.drawLifted`) and, while he's up, the drag-down's
5-tile reach round it, a faint violet ring, brighter violet with the Anchor ready, the Anchor's
green with it ready and you in it. The ring the void last took still comes back on a drag-down;
his Soul Siphon's fragment still goes to the far side of the disc from you and drifts to him
wherever he is. Tests: drifting, he's never more than his pace a tick, never over floor that's
gone, over shaking floor only as the last of the Heart goes (his ascension), off the middle to the
far side (3 out, on average more than 4 from you), back over the Heart at the end; the Anchor 5.4
from him (but within 5 of the Heart's middle) does nothing, 4.6 from him drags him down where he is.

**3. Dragged down, he hits back** (`lift.land`, `Sim.landShock`, the attack "Void Shockwave"). As
he lands he drives the Blade into the floor (his unleash's end, 14861, the Blade's discharge on
him, 4305) and a shockwave goes out from where he is: shown on the floor 1 s (its way and its gaps,
as phase 2's Discharge, `drawDischarges`), then a ring 1 thick at 6 tiles a second to 9 out (the
disc's edge from anywhere he can be), its void pools (62701) every 0.8 tile round it and none in
its three gaps, 35 degrees each, you halfway between two (`windupVoids.test.ts`: what's drawn is
what's hit), the void's burst under him (4300) as it goes. 10 damage. Tell PHASE3_DEFLECT_FALL
(12584, him falling), hit PHASE3_DEFLECT_FALL_SWORD_STAB (12587, the Blade into the floor). 3 tiles
out, a reaction and 2.5 tiles round into a gap is 0.87 s, against 1 s and the ring's tenth of a
second more out to you (tested). The bot reads it from where it goes out (`bossReads`
`dischargeDanger`, which took every ring from the arena's middle). Tests: one ring, from where he
landed, shown 1 s, three gaps, you halfway between; stood still it hits, a reaction and a walk
into the nearest gap and it passes.

Every new blow has its tell and hit from the real fight's sounds (`ocellusForms.test.ts`, each
loaded).

**The numbers.** Phase 4 is 3,400 hitpoints (H8 2,951; 3,920 before H8): some of H8's cut
given back, as far as the GOD bot's 6:00 allows. The shockwave's 12, its gaps 35 degrees, a chain
led every other crash, his drift 1 tile a second. What was tried, careful bot (phase 3 as H8 left
it; "reached" is reached phase 4, and won it):

| Careful (seeds)                                                                   | Wins       | Reached phase 4, won       |
| --------------------------------------------------------------------------------- | ---------- | -------------------------- |
| H8 as shipped (200)                                                               | 25.0%      | 59, 50 (85%)               |
| H9's first cut: drift straight across the disc, ring 10 with 40-degree gaps (100) | 31%        | 33, 31 (94%)               |
| that, phase 4 3,920 (100)                                                         | 25%        | 30, 25 (83%)               |
| that, every crash led (100)                                                       | 27%        | 30, 27 (90%)               |
| that, drift 1.5 a second, ring 12 (100)                                           | 23%        | 30, 23 (77%)               |
| drift round the arc, as built, H8's 2,951 (100; then 200)                         | 26%; 23.5% | 33, 26 (79%); 59, 47 (80%) |
| arc, 3,920, every crash led, drift 1.5, ring 12 (100)                             | 26%        | 30, 26 (87%)               |
| arc, 3,920, drift 1.2, ring 12 (100)                                              | 27%        | 30, 27 (90%)               |
| arc, 3,400 (200)                                                                  | 25.0%      | 59, 50 (85%)               |
| arc, 3,400, ring 14 (200)                                                         | 24.5%      | 59, 49 (83%)               |
| arc, 3,400, ring 12, gaps 30 degrees (200)                                        | 17.5%      | 59, 35 (59%)               |
| **as built: arc, 3,400, ring 12, gaps 35 degrees (200)**                          | **23.0%**  | **59, 46 (78%)**           |

The careful bot reacts on the tick, so a telegraph alone hardly ever catches it: what moved it was
how he drifts (straight across, he passed over the middle and was in reach from anywhere: 94%;
round the arc, 80%) and how hard the shockwave's gaps are to get into. Its hitpoints, the ring's
damage and leading every crash were within the noise. A gap of 30 degrees is still
fair for a person (from halfway between two at 3 tiles, 0.66 s of walk and a reaction, against
1.1 s), but the bot keeps 0.45 of a tile clear of anything as it goes, and in a 30-degree gap at 3
tiles out there's no room for that: part of that 59% is the bot's caution, so 35.

**Phone** (844 x 390, 30 frames, budget 69k):

| Moment (phone, 844 x 390, 30 frames)                           | H8 (its doc; this pass's re-run of H8) | H9    |
| -------------------------------------------------------------- | -------------------------------------- | ----- |
| Phase 4's opening, 3 s in (H9: drifting off the middle)        | (32.4k)                                | 32.2k |
| Drifted to the disc's far side, his reach ring round the point |                                        | 32.6k |
| A led chain ahead of you, running round the Heart              |                                        | 50.5k |
| The shockwave shown                                            |                                        | 50.5k |
| The shockwave going out                                        |                                        | 41.6k |
| The Beam                                                       | 33.5k (33.8k)                          | 34.8k |
| The chains                                                     | 33.4k (33.4k)                          | 45.0k |
| A ring shaking                                                 | 43.0k (45.6k)                          | 41.2k |

The heaviest is 50.5k, 18.5k under the budget (H9's two runs, the higher of each; the led chain
45.6k in the second, run round 2.2 out, not 3). What's new costs little: the shadow and the reach
ring are the overlay's, no triangles; the shockwave's pools are phase 2's ring's (a hundred and
eighty triangles each, only those within 14 of you); his burst (4300) and the Blade's discharge on
him (4305) are a few hundred. The chains and the led chain are up on H8's because the probes come
later in the phase now (after the drift's and the shockwave's), with a ring shaking: its falling
debris (14935, 4346's) is 10 to 12k of them (`h9/break-after.log`), as in H8's own ring moment.
On a phone, with him on the far side of the disc from you and lifted 2.5, his model can be under
the boss bar at the top of the screen; his shadow and reach ring are what show where he is then.

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`, the archivist; hard at its 1.4):

| Bot (seeds)                  | H8                                                                                        | H9                                                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `GOD=1` (20)                 | 20 wins, 5:21 (4:52-5:47); phase 4 54 s                                                   | 20 wins, **5:23 (4:51-5:49)**, every seed in 4:30-6:00; phases 45, 58, 140, 59 s, the chase 28.1 s |
| Careful (200)                | 25.0% (3 die in phase 2, none in the chase, 138 in 3, 9 in 4); phase 4 won 50 of 59 (85%) | **23.0%** (4 in phase 2, none in the chase, 137 in 3, 13 in 4); **phase 4 won 46 of 59 (78%)**     |
| Reacting, `REACT=0.25` (300) | 0.3%, 1 (44 in phase 2, 60 in the chase (55 fell), 194 in 3, 1 in 4)                      | **0%** (50 in phase 2, 56 in the chase (48 fell), 193 in 3, 1 in 4)                                |
| `ANCHOR=never` (30)          | 0 (25 in 3, 5 in 4)                                                                       | **0** (26 in 3, 4 in 4)                                                                            |
| Careful, `HARD=1` (100)      | 2% (24 in phase 2, 4 in the chase, 70 in 3)                                               | **1%** (22 in phase 2, 3 in the chase, 74 in 3; the one that got to phase 4 won it)                |

Phases 1 to 3 are as H8 left them, so the careful bot's deaths before phase 4 are the same within
a run or two (phase 4's hitpoints move the others' shares a little). Phase 4 now kills: 13 of the
59 that get there (22%) against 9 (15%), the band's 60-80% won. The reacting bot gets to phase 4
twice in 300, in H8 and H9 alike (H8's one winner was one of those two; H9's two died, one in phase
4): phase 4 can't move it, and its 1-3% isn't met, as in H8 (0.3%), where phase 3 and the chase
are what kill it. Hard mode's 1 in 100 is H8's 2 within the noise; its bot reaches phase 4 once.
The sims took about 2.5 hours, much of it beside the shots and the checks.

**Shots** (`~/assistant/plans/ocellus/shots-build-h9/`): `p4-opening-{before,after}` (H8's phase 4 three
seconds in, him over the Heart; H9's, him drifting north, his shadow's pale rim and the reach ring
round the point under him) and `-far` ones at the H8 shots' zoom, `p4-drift-off-centre` (him at
the disc's north-west, you at its south, the reach ring not reaching you), `p4-led-chain` (running
round the Heart, the led chain's mark a quarter of the way round ahead of you, the last unled one
behind), `p4-shockwave-shown` (its way and its three gaps on the floor, you halfway between two),
`p4-shockwave-out` (its void ring going out with its gaps), `p4-beam`, `p4-chains`, `p4-ring`, and
`phone-` ones of the opening, the drift, the led chain and the shockwave.

**What's left**:

- The careful bot's phase 4 is at the top of its band (78%), and it got there through the
  shockwave's gaps (35 degrees) more than anything; a person a step late will find the led chains
  and the drift harder than the bot does (it never runs a loop), which the playtest should say.
- The reacting bot: 0 of 300 (H8 1); phase 4 touches 2 of its 300 runs.
- On a phone, with him across the disc from you, his model can be off the top of the screen under
  the boss bar; the shadow and reach ring show where he is. A camera that leans towards him in
  phase 4 would fix it, if wanted.
- A led chain's mark is the chains' own (4340), small as it starts; at the far zoom it's easy to
  miss ahead of you. Its warning is the same 1.2 s.

### 16.17 H10, the Soul Siphon's fragment always where you can walk (2026-12-04)

A playtester: "The green soul orb can spawn in a quadrant that has fallen, making it pretty
impossible to get. Make it so it always spawns in a quadrant where the player can still walk."

**What it was.** A probe beside the sims (each tick of a fragment's life: is there floor the player
can walk to now, through open gates, within its reach; and where it was flung) over 60 careful runs
and 20 GOD ones, on H9's code:

- **Its drift home, not where it's flung.** It's flung to the farthest standing floor from you,
  which is an island nine times in ten (368 of 407). It then drifted straight at him: off the
  island's edge and across the void between the island and its quadrant, 4 to 6 tiles of it, out of
  reach for a second or more for 344 of those 368 (94 of 102 in the GOD runs). With that quadrant
  unleashed, the whole way back was over the void where it had been: up to 10 tiles from any floor,
  12 s of its life. That's the orb "in a quadrant that has fallen".
- **A quadrant falling under one that's landed** (an Unleash begun after it landed): 2 of 407. It
  sat on the shaking quadrant, then over the void.
- **Where it's flung was never the fault.** No fragment was flung to floor that was shaking, gone or
  cut off from you: the target was already standing, not shaking (`isStanding`) and an island only
  through its open gate. (The probe's four "unreachable" ones were you mid-fall, put back on the
  floor, not the fragment.) Phase 4 had none at all (33 fragments): the disc is one piece, and he's
  over it.

**What it does now** (`Sim.tearSoul`, `stepFragments`, `driftFragment`):

- **Flung** to the farthest tile from you, as before, of the floor that's standing and not shaking,
  that you can walk to from where you stand now (a flood fill over the floor that's there, no walls,
  pillars or rubble, never up or down a ledge, through open gates: `heroFloor`), and that's on his
  way back (`fragmentField`, below). In phase 4, not on the ring the void takes next if it's to
  start shaking within the flight and 3 s more (`ringSoon`, `FRAGMENT_CATCH_SECONDS`); if that
  leaves nothing (the Heart's own ring, the last), anywhere that stands. Nowhere at all, it isn't
  torn out (you on stones a Cleave's cut off for their 8 s, say).
- **Drifting home** it keeps to floor: a flood fill from the floor under him over tiles that stand,
  aren't shaking and have nothing solid on them, through open gates (`fragmentField`; a tenth of a
  millisecond, so worked out every 10 ticks, `FRAGMENT_FIELD_TICKS`, while the tile under the
  fragment is read every tick). Straight at him when the line's all over that floor (as before, in
  the open); otherwise along the shortest way round, heading for the farthest of the next 8 tiles on
  it it can go straight to. From an island it goes to the gate's mouth and through it, as you would.
  At 1.5 tiles a second still.
- **Its floor going under it** (an Unleash, a ring, a shattered stone, a cracked tile), it's flung
  again, in its arc, to the nearest tile of that floor you can walk to (a second's flight for 6
  tiles or more, a third of one for a tile). It can't be caught in flight, as before.

This is the simplest thing that guarantees it: it's only ever over floor that's on a walked way to
him, and the player can walk anywhere he can be reached from.

**After** (the same probe): every fragment flung to floor you can walk to, none ever over the void
(0 of 564 in 80 runs, against 361 of 407 careful and 102 of 125 GOD on H9's), none landing out of
reach. The few still out of reach for a moment are you, not it: stood on stones a Cleave's shattered
round you, cut off for their 8 s.

Tests (`Ocellus.test.ts`, "the Soul Siphon's fragment, always where you can walk to it"): with the
north-east unleashed, siphons from up to fifteen spots all flung to standing, unshaking floor you
can walk to, and with the south-west shaking under you, not there; a fragment landed on the
north-east as it's unleashed (him across the Heart) is flung on, never over shaking or fallen floor,
and once it falls you can walk to it; flung to an island, it comes back through the gate over floor
all the way; in phase 4 with a ring gone, it's on what's left, and inside the next ring when that's
to shake 2 s on; and a sweep of six seeds played by the careful bot (him attacking, a siphon every 3
s on top), about 160 fragments (over 30 in phase 4) and over 1,000 s of their lives, each flung to
floor you can walk to and each tick of its life fetchable from where you stand (unless you're the
one cut off). Four of the five fail on H9's code; the first (where it's flung) passes there too, as
the probe found.

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`, the archivist):

| Bot (seeds)                  | H9                                                                                         | H10                                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `GOD=1` (20)                 | 20 wins, 5:23 (4:51-5:49); tick 0.166 ms, p99 0.53                                         | 20 wins, **5:22 (4:49-5:50)**; tick 0.172 ms, p99 0.45                                         |
| Careful (200)                | 23.0% (4 die in phase 2, none in the chase, 137 in 3, 13 in 4); phase 4 won 46 of 59 (78%) | **21.0%** (4 in phase 2, none in the chase, 142 in 3, 12 in 4); **phase 4 won 42 of 54 (78%)** |
| Reacting, `REACT=0.25` (300) | 0% (50 in phase 2, 56 in the chase (48 fell), 193 in 3, 1 in 4)                            | **0%** (50 in phase 2, 56 in the chase (48 fell), 192 in 3, 2 in 4)                            |
| `ANCHOR=never` (30)          | 0 (26 in 3, 4 in 4)                                                                        | **0** (28 in 3, 2 in 4)                                                                        |
| Careful, `HARD=1`            | 1% of 100 (22 in phase 2, 3 in the chase, 74 in 3), hard's hitpoints 1.4                   | 4.5% of 200 at 1.4; **2.5% of 200 at 1.45** (54 in phase 2, 9 in the chase, 130 in 3, 2 in 4)  |

The careful bot fetches far more of its fragments: 505 of 1,050 (48%) against H9's 365 of 1,162
(31%), since none is out of reach over the void now. That barely moves it (23.0% to 21.0%, within
the noise and in its band): what kills it in phase 3 is the rest of his kit, and a fragment it
fetches gives back only half. Normal mode's numbers are left alone. Hard mode's careful bot, though,
went from 1% to 4.5% (9 of 200), over its 1-3%: its hitpoints go back to **1.45 times** (H5's,
`maps.ts`), 2.5% of 200 (5). The tick's cost is H9's within the machine's noise: the way back is a
tenth of a millisecond to work out (a flood fill over the floor's 11,616 tiles' worth), so it's
worked out every 10 ticks, not every one (0.199 ms mean, p99 0.92, with it every tick).

**Shots** (`~/assistant/plans/ocellus/shots-build-h10/`): `quadrant-shaking-{before,after}`: him
across the Heart in the south-west, a fragment landed on the north-east as he unleashes it, 1.6 s
into its 3 s; on H9's it sits on the shaking quadrant (to go over the void with it), on H10's it's
been flung onto the Heart's corner. (`island-way-after` was taken but the island's off the frame at
that zoom.)

**What's left**:

- A fragment flung to an island now comes back through its gate, so it's longer on the floor between
  you and him; with a gate on the way, it can be caught at the mouth as it comes out. If the
  island's meant to be a harder fetch than that, a faster drift from islands is a knob.
- With nowhere to fling it that you can walk to (you on stones a Cleave's cut off, 8 s), he doesn't
  tear it out: the siphon's spent for nothing. It should be rare (it wasn't counted), but it is a
  small safe spot.

### 16.18 H11, the Soul Siphon's fragment on your quadrant, and a fetch that heals (2026-12-04)

The designer: "For example, top right quadrant and bottom left quadrant are gone and the orb spawns
top left quadrant while you're standing in bottom right quadrant, making it impossible to grab the
soul orb without taking massive damage. Can you make it so it spawns always on the quadrant you're
standing on in phase 3? Also make it so it heals you more HP than it took, giving you a way to heal
up slightly during the fight if you play correctly."

**What it was.** H10 flung it to the farthest floor from you that you could walk to, anywhere. With
the north-east and south-west gone and you on the south-east, that's the north-west's far rim (or
the south-east's island when it's farther): the only way there is across the Heart, past him.

**What it does now** (`Sim.tearSoul`, `BossAttackDef.siphon.home`):

- **Phase 3: on the quadrant you're on**, the farthest tile of it from you that you can walk to
  without leaving it (a flood fill from you over that quadrant's floor alone: `heroFloor`'s
  `within`), standing, not shaking, and on his way back (`fragmentField`), as H10's. So you still
  have to go and get it, but never off your quadrant.
- **On the Heart, a stepping stone (or a seam's last tiles)**: the nearest quadrant that has
  somewhere to put it, by steps on foot from you (`heroFloor`), and the farthest of it from you.
- **On an island**: that island (the farthest of it from you), since it's where you are and its
  only way out is the gate you came in by; it then drifts home through the gate, as H10's. A
  quadrant would mean leaving the island for it, and you're already leaving it in 6 s (it's
  devoured); the island keeps the fetch short.
- **Your quadrant (or island) shaking**, an Unleash on it or the island being devoured: the nearest
  quadrant standing and not shaking, on foot, the farthest of it from you. Not skipping the siphon:
  that would make standing on a quadrant he's unleashing a safe spot from it, and you're leaving it
  anyway, so the fragment's where you go next.
- **Nowhere** (every quadrant shaking, or you on stones a Cleave's cut off, 8 s): it isn't torn
  out, as H10.
- **Phase 4 as it was**: the disc's far side from you (`home.phases` is `[3]`).
- **Its drift home is H10's** (along the floor to him). Checked with a probe beside the sims (below):
  a fragment that drifts out of the quadrant it landed on does so only on the last of its way to him
  on the Heart (he's on the Heart every time it happens), and once in about 1,700 within 4 s of
  landing: there's no spot it reaches that needs crossing past him before you could have caught
  it, so it isn't held in the quadrant. What does take it off your quadrant early is H10's re-fling: an
  Unleash on your quadrant (the one it's on now) throws it to the nearest floor you can walk to,
  usually the Heart's edge beside him (below).
- **Catching it heals 1.25 times what it took** (`siphon.back` 1.25, from 0.5), never past your
  hitpoints (`Sim.heal`). What it took is what came off you (`damagePlayer`'s result, through
  armour, no hard-mode or `healScale` scaling either way), so on hard it's the same 1.25. There's
  no heal hitsplat in the game: the hitpoints bar shows it, and it's counted in `healed`. Reaching
  him, he heals ten times what it held, as before.

Tests (`Ocellus.test.ts`, "the Soul Siphon's fragment, on the quadrant you're on (phase 3)"): the
designer's case (north-east and south-west unleashed, him on the north-west, you at up to twelve spots
of the south-east: it's on the south-east, walked to without leaving it, never on the Heart, within
1.5 tiles of the farthest of it from you); on each quadrant standing, that one; on the Heart's
corner tiles and on stones, the quadrant nearest on foot (and with two gone, one of the two left);
on an island, that island, and once it's being devoured under you, the nearest quadrant through the
gate; your quadrant shaking to an Unleash (with all four up, and with the north-east gone), the
nearest other on foot; every quadrant shaking, nothing torn out; and phase 4, the disc's far side,
across the Heart. All but phase 4's fail on H10's code (phase 4's passes on both, as it should).
Phase 3's fetch test now checks 1.25 times what it took back when hurt, and the top when whole, and
`healed` counting what it really gave. H10's island test now stands on the island to get the
fragment flung there. H10's five reachability tests pass unchanged otherwise.

**Sims** (`MAP=ocellus META=max ARMOURY=max DODGE=1`, the archivist). "Main" is H10 as released
(0.40.0) re-run beside it: main's other changes since H10's runs moved the careful bot a little.

| Bot (seeds)                  | H10 (16.17)               | Main, re-run                                                    | H11                                                                               |
| ---------------------------- | ------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `GOD=1` (20)                 | 20 wins, 5:22 (4:49-5:50) |                                                                 | 20 wins, **5:17 (4:40-5:48)**; tick 0.183 ms, p99 0.73                            |
| Careful (200)                | 21.0%                     | 17.5% (2 in phase 2, 1 in the chase, 148 in 3, 14 in 4)         | **47.5%** (2 in phase 2, 1 in the chase, 92 in 3, 10 in 4); phase 4 won 95 of 105 |
| Reacting, `REACT=0.25` (300) | 0%                        | 0% (49 in phase 2, 73 in the chase (63 fell), 172 in 3, 6 in 4) | **1.0%** (49 in phase 2, 73 in the chase (63 fell), 154 in 3, 21 in 4)            |
| `ANCHOR=never` (30)          | 0 (28 in 3, 2 in 4)       |                                                                 | **0** (25 in 3, 5 in 4)                                                           |
| Careful, `HARD=1` (200)      | 2.5% at 1.45              |                                                                 | 7.5% at 1.45; 4.0% at **1.6**; 5.5% at 1.7                                        |

Fragments caught (the sims' count): careful 1,015 of 1,567 (65%) against main's 512 of 1,102 (46%);
reacting 605 of 762 (79%) against 287 of 418 (69%); GOD 137 of 216 (63%) against H10's 105 of 230.
In phase 3 alone the careful bot catches 931 of 1,412 (66%); phase 4's are as before (84 of 155).

This is the easier fight the designer asked for: a fetched fragment's a quarter up on you, and it's
on your own floor, so the careful bot, whose deaths were phase 3's attrition, more than doubles its
wins. Normal mode isn't tuned back. Hard mode's careful bot went to 7.5%, over its 1-3%: its
hitpoints went to 1.6 (4.0%, 8 in 200) and 1.7 (5.5%), and stay at **1.6** (`maps.ts`), the nearer
of the two; neither try reached the band (two at most). More hitpoints mostly add phase 2 deaths
(49, 47, 64) and leave phase 3's about where they were, so they're a blunt lever here.

**The probe** (beside the sims: each fragment's group where it lands against yours, whether and when
it leaves that group, and how it ends):

- 87% land on the quadrant you're on (1,224 of 1,412, careful); the rest you were on a stone (168)
  or the Heart (20), and they're on the nearest quadrant.
- **Drifting out of it**: in the never, hard and reacting runs (1,663 phase 3 fragments), 236
  drift off the quadrant they landed on before they're caught or lost, every one with him on the
  Heart, and one of them within 4 s of landing: it's the last of its way to him, not a way round
  past him.
- **Re-flung** by an Unleash: a third of phase 3's (461 of 1,412, careful), every one off a
  quadrant shaking with him on the Heart. He unleashes the quadrant you're on, which is now the one
  it's on, and H10's re-fling throws it to the nearest floor you can walk to, mostly the Heart's
  edge by him. About half of those are still caught (127 of 264 hard, 156 of 247 reacting); 59 of
  the careful bot's were lost within 2 s of being re-flung (none lands within 3 tiles of him the first time).

**Shots** (`~/assistant/plans/ocellus/shots-orb-quadrant/`), the designer's case: the north-east
and south-west gone, him on the north-west, you on the south-east 10 tiles out, the camera on the
Heart. `orb-flying-*` mid-flight, `orb-landed-*` 0.3 s after it lands: on H10's it's on the
north-west's far edge behind him (`-before`); now on the south-east's far corner from you
(`-after`).

**What's left**:

- An Unleash right after a Siphon throws the fragment off your quadrant to the Heart's edge, often
  beside him. If that should stay a fair fetch too, the re-fling in phase 3 could go to the nearest
  standing quadrant (the home rule again) instead of the nearest floor.
- Hard mode's careful bot sits at 4.0% at 1.6 times his hitpoints, a point over its band; more
  hitpoints buy little. If it should be 1-3%, a lever in phase 3 (the hard mode's Siphon cooldown,
  or its `back`) is likelier to bite than hitpoints.

### 16.19 A tenth more, for 0.40.1 (2026-12-05)

The developer, releasing H11 as 0.40.1: catching the fragment heals **1.1 times** what it took
(`siphon.back` 1.1, from H11's 1.25), still never past your hitpoints. Everything else is H11's.
The same flags and seeds as 16.18 (`MAP=ocellus META=max ARMOURY=max DODGE=1`, the archivist):

| Bot (seeds)                  | Main (0.40.0)                 | H11, 1.25                | **0.40.1, 1.1**                      |
| ---------------------------- | ----------------------------- | ------------------------ | ------------------------------------ |
| Careful (200)                | 17.5% (148 die in 3, 14 in 4) | 47.5% (92 in 3, 10 in 4) | **41.5%** (97 in 3, 17 in 4)         |
| Reacting, `REACT=0.25` (300) | 0% (172 in 3, 6 in 4)         | 1.0% (154 in 3, 21 in 4) | **0.7%** (161 in 3, 15 in 4)         |
| Careful, `HARD=1` at 1.6     |                               | 4.0%                     | **4.0%** (47 in 2, 125 in 3, 6 in 4) |

Fragments caught: careful 984 of 1,535 (64%), hard 471 of 727, reacting 571 of 722. The smaller
heal costs the careful bot about six wins in a hundred, spread over phases 3 and 4 (it reaches
4 with less). Hard mode's hitpoints stay 1.6: the careful bot's 4.0% is what H11 had, a point
over its band.

### 16.20 Co-op (2026-12-16)

Ocellus is open to a party now (no more `fight.solo`). There's one of him, as a scripted entrance
gets no copies, and everyone plays the Archivist, each with an Anchor of their own: each holds and
binds as one alone does, and each player's cooldown and last anchor are theirs. Every player is
moved to each place (the Rift, the Vault) side by side, on floor. In the Rift, a player whose
floor falls is down, not the run lost: the rest run on, the first through the portal takes
everyone, and the downed can be revived in the Vault. The run's lost to the Rift only when
everyone's fallen. An artefact's boon is its taker's (the Lantern's warnings are everyone's, as
everyone sees them), and the others' row of them says whose it is; the Blade's hands hit whoever's in reach; an unleash goes for the quadrant
most of the party stands on, and waits while anyone's out on an island; an island two stand on
goes once.

**The numbers.** Co-op's usual (each player past the first adding 1.1 of his hitpoints and a tenth
to his hits) left a party of bots winning half as often again as one alone: he can only be after
one of them, and the rest fight on when one falls. More of his hits (0.3) evened a party of two
but left four far behind, as every hit counts for each of them. So it's mostly hitpoints:
`MapDef.party` is `{ bossHp: 2.4, damage: 0.15 }`. `MAP=ocellus META=max ARMOURY=max DODGE=1`, the
archivist, 200 seeds each (the bots never revive one another):

| Party (`PARTY=`) | Careful, `REACT=0`         | Reacting, `REACT=0.25` |
| ---------------- | -------------------------- | ---------------------- |
| Alone            | 41.5%, a win's fight 318 s | 1.0%                   |
| 2, co-op's usual | 62% (100 seeds), 285 s     | 17% (100 seeds)        |
| 4, co-op's usual | 61% (100 seeds), 309 s     | 16% (100 seeds)        |
| 2, 1.8 and 0.3   | 50.0%, 341 s               | 0.5%                   |
| 4, 1.8 and 0.3   | 29.5%, 417 s               | 0%                     |
| **2, 2.4, 0.15** | **50.0%**, 390 s           | **2.5%**               |
| **4, 2.4, 0.15** | **43.5%**, 512 s           | **0%**                 |

A party's fight is longer than one alone's (the bots shoot less of it while they dodge, and a
downed one isn't brought back); a party of two still wins a little more often. `PARTY_HP` and
`PARTY_DAMAGE` in `simulate-run.ts` try other numbers.
