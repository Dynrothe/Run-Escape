# The player-owned house

Written 2026-12-24. The brief: a house players can customise, that others can visit, with a real
reason to spend coins on it, as something to do with spare gold. The rest is ours to tune. The data
(`content/house.ts`, `houseRooms.ts`, `houseFurniture.ts`) is the truth, and this records the
why. How it's built is in `docs/DEVELOPMENT.md`, The player-owned house.

## 1. The problem it solves

A late map's run banks about a thousand coins. Skills top out at about half a million for the
dearest page (only that page is held back), and the Wardrobe and the Armoury end too, so a long
save has coins and nothing to want. The house is a sink with three speeds:

- **Something for everyone early on**: the deed costs what an early run or two banks, and the first
  rooms and furniture cost hundreds.
- **Something to save for**: rooms, building styles, land and the best of each piece of furniture
  run into the hundreds of thousands. A house with everything in it costs over ten million.
- **Something that never ends**: feasts are paid for again and again, and so is a rest at someone
  else's house.

## 2. What it is

A house you walk round, built from OSRS's own house: the cache has every room as an 8 by 8 tile
template, in every building style, and every piece of furniture that goes in them. We build the
player's plan out of those, live, as map squares of its own, the way the client builds the real one.

- **The plan**: up to 7 by 7 rooms on a plot. The plot starts at 3 by 3, and land's bought in two
  steps. One floor only: the game draws a single plane.
- **Rooms** are bought and kept. They can be moved, turned and put away for free, so nothing bought
  is ever lost and rearranging is part of the fun, not a cost. Most can be had once, and a garden
  more often.
- **Furniture** goes on any tile of any room or garden, turned as you like (section 3). A piece that's
  put away is kept, and goes down again for nothing.
- **Building styles** change every wall, door and window, and **the land** is the country it stands
  in: Rimmington, or the desert, the snow and so on. One that's bought can be gone back to.
- **Everything's tried out first**: a piece in hand stands in the house as it would, a room stands on
  its square with its furniture, a style, a place or more land changes the house as it would, and a
  bar asks for the coins. Building is done from a panel beside the house, so you can walk about in it
  meanwhile.
- **Few steps to anything**: the panel opens on what goes with the room you're in, a piece is one press
  from being in hand, and what's in the house is dragged where it's wanted. The panel only chooses,
  and one bar under the house has every button for what's chosen.
- **Doors** open where two rooms' doors meet, and are walled up everywhere else. A room no door
  leads to is allowed, and the plan says so.

## 3. Furniture anywhere

Rooms first had OSRS's own spaces for furniture, a list of pieces to each. The maintainer asked for
any piece on any tile instead, turned as you like, with rooms keeping their walls and doors.

- **Any piece in any room, whatever rooms you have.** A throne in the kitchen is the point, and it
  needs no throne room. Rooms sold their own kinds at first (a stove once you'd a kitchen), and the
  maintainer took that off. So a room is bought for its shape, its walls and doors, the space in it
  (36 pieces) and the furniture it can come with, and a comfort costs only its own piece.
- **Each one's paid for.** Ten chairs cost ten times one, which is what makes a full house a sink.
- **A comfort counts once**, by the best there is of it in the house, wherever it stands. A second
  altar is for looks.
- **Rooms come empty or furnished.** Furnished is the room as OSRS lays it out, piece by piece, to
  change from there, so nobody has to begin with an empty floor.
- **There's always a way through.** Furniture can't cut a room's doorways off from each other, and a
  fence can't leave a room with no way to it. Otherwise a visitor could be shut out by a table.
- **Walls snap, floors stretch.** What hangs goes to the nearest wall. Rugs, floors, fences and
  hedges are dragged out to a size, and paid for by the tile.
- **A house holds only so much**: 36 pieces to a room, 480 in all, and so much to draw, by triangles.
  A phone has to draw a stranger's house, and nine rooms of nothing but the heaviest pieces were
  half a million triangles. Every room furnished as it comes is a third of the limit.
- **Walls by the tile** were left for later. The save and the code keep a room's furniture by its
  tiles and say how each piece is laid, so walls could be one more thing laid along a tile's edge,
  with today's houses reading as they do.

## 4. Reasons to invest

1. **Comforts.** Some furniture does something: an altar, a rejuvenation pool, a combat ring, a
   lectern. Each gives a small bonus on every run, in three grades. A house has one to three in use at
   once by its rank, so it's a choice of which, and the total stays a small part of what Skills give.
   None gives coins. They're off in the weekly Vault and the Forgotten Four, which are the same for
   everyone, or keep records.
2. **Feasts.** With a stove and a dining table, a meal can be laid for coins: a bonus for the next
   three runs. A better stove, better dishes. A run given up in its first minute doesn't use one up.
3. **Showing off.** Boss displays, mounted heads, capes and trophies can only be bought by someone
   who's done the deed. The pets you've found walk about in the menagerie, and you're at home
   yourself, in your Wardrobe outfit, when someone visits.
4. **Somewhere to be.** The furniture opens the game's screens where it makes sense: the wardrobe,
   the Collection log, the Monster diary, the cards, and the portals and maps to the next run. You
   come back to where you stood.
5. **Guests.** Whoever visits can rest at one of your comforts, for coins, and part of that is
   yours if your house is on the list. So a house worth visiting pays something back, but never
   what it cost, and more coins leave the game than change hands.
6. **Rank.** What a house is worth is the price of all that's in it, put away or not, worked out from
   what's owned rather than kept. It gives the house a rank, from a cottage to a castle, that every
   visitor sees.

## 5. Visiting

- **House code**: a house packs into a line of text (`core/houseCode.ts`), with its owner's
  adventurer, outfit and pets. It goes in a link (`?house=`) or a message, and needs no server. The
  desktop and Android apps, whose page is only there for them, give the code alone.
- **The list**: houses their owners have opened to visitors, the most visited and a few neighbours
  picked at random, kept by the cloud-save Worker (`server/cloud-saves/houses.mjs`). A build with no
  Worker has no list, and one that doesn't answer says so. It's opt-in, and closing takes the house
  off it for good: opened again, it's listed as a new one.
- **Show houses**: a few of our own, always there, so there's somewhere to visit and rest with no
  server and nobody else playing. Nothing here is co-op only.

A code comes from a stranger, so it's read strictly: unknown rooms and pieces are dropped, sizes are
capped, and nothing in it is text the owner typed. Houses are named from lists of words, so there's
nothing to moderate.

## 6. Resting

One rest a day, at a visited house, borrows one of its comforts for the next three runs, on top of
your own. It costs 250 coins, and the owner of a house on the list gets 100 of it. At most 20 guests
a day count, so a busy house earns up to 2,000 coins a day.

Nobody needs a house of their own to visit and rest, which is how a player sees what one's worth
before buying the deed.

## 7. What's kept and where

- `SaveData.house` is optional, so old saves need no step. It's cleaned as it loads
  (`cleanHouse` in `core/house.ts`).
- Rooms and pieces are kept by id in the save, and by number in a code (`wire`, and the places of a
  piece's kind and of the piece in its kind's list). **Those numbers and orders are for good**: add at the end, never reorder.
- The list keeps the code, a hash of the owner's key and counts. No names, no addresses. The Worker
  only ever counts guests up, and the save keeps how many it's been paid for, so a tip is paid once
  and a lost answer loses nothing. A closed house's code goes at once, and its count half a year
  later.

## 8. What was left out

- Upstairs and dungeons: one plane is drawn. The hall's stairs aren't built.
- Typed names and guest books: they'd need moderating.
- Coins sent from player to player: coins live in each player's own save, so a gift can't be
  checked. The tip is a fixed amount the Worker counts, with a daily cap.
- A house party, with a co-op room walking round the host's house together: it'd need a run of its
  own over the relay. In a room, each player can visit houses and their own on their own.
- Selling. Nothing bought is lost, so there's nothing to get back, and a sink that pays out isn't one.

## 9. What it does to a run

The bot's warriors, wizards and rangers, with every shop upgrade and the whole Armoury but on the
last line. The best house is `HOUSE=max` (`scripts/game/simulate-run.ts`): the combat ring, the
throne and the pool in use, a lectern borrowed, and the best feast.

| Runs                           | No house                  | The best house             |
| ------------------------------ | ------------------------- | -------------------------- |
| Barrows, 57 runs each          | 52 wins, 7,108 kills      | 52 wins, 7,305 kills       |
| Barrows on hard, 24 runs each  | 6 wins, 12.5 min          | 10 wins, 13.2 min          |
| Barrows on hard, co-op, 15     | 4 wins                    | 11 wins                    |
| Lumbridge, a new save, 12 each | 0 wins, level 23, 7.6 min | 0 wins, level 30, 10.2 min |

So it does nothing much for a run that's already won, and helps where a run's close. Hard mode in
co-op gains the most, as everyone in the party brings their own. If that proves too much,
`HOUSE_COMFORTS`' max hitpoints (the pool) and `HOUSE_FEASTS`' are the ones to bring down first.
