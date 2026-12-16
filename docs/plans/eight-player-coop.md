# Co-op for up to 8 players

Backlog item 9 (Dan's idea, 2026-12-16): raise co-op from 4 players to 8, with monsters adjusted for
the bigger party. Plan and sims first, no game code yet. Branch `plan/eight-player-coop` (from
release-0.43.0), worktree `~/Code/Run-Escape-coop8`.

## What caps it at 4 today

| Where                                    | What                                                                                                                                                     |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content/coop.ts`                        | `MAX_PARTY = 4`; `getPartyScale` clamps to it; `bossCopies` on hard is one per player                                                                    |
| `server/coop-relay.mjs`                  | Its own `MAX_PARTY = 4` (joins, room list, `heroIdsOf` check on a run's start)                                                                           |
| `server/cloudflare/`                     | The same relay on Cloudflare: needs the same limit                                                                                                       |
| `client/coop/protocol.ts`                | `isGameStart(game, maxParty)` turns down more heroes                                                                                                     |
| `content/balance.ts`, `weaponBalance.ts` | `partySize` typed `1 \| 2 \| 3 \| 4`                                                                                                                     |
| `ui/CoopScreen.tsx`                      | Lobby slots (`MAX_PARTY - members`), teammate cards; phone layout too                                                                                    |
| `core/Sim.ts`                            | Things that grow with each hero: puzzle crowds (`crowd.most * heroes`), icefiends, bats, Crondis's goal, Akkha's move; `MAX_ENEMIES = 400` live monsters |
| Relay limits                             | Host down traffic `MAX_HOST_BYTES_PER_SECOND` 64 KB/s: every frame carries every player's input                                                          |

## Scaling today

Each player past the first adds a fixed amount (`getPartyScale`):

| Per extra player             | 4 players | 8 players, same formula |
| ---------------------------- | --------- | ----------------------- |
| Crowd +0.35                  | 2.05×     | 3.45×                   |
| Monster HP +0.5              | 2.5×      | 4.5×                    |
| Boss HP +1.1                 | 4.3×      | 8.7×                    |
| Damage +0.1                  | 1.3×      | 1.7×                    |
| XP per bone −0.12            | 0.64×     | 0.16×                   |
| Ordinary caskets 1/(1+0.45n) | 0.43×     | 0.24×                   |

The crowd also hits `MAX_ENEMIES` (400) at big parties; when it does, `partyXp` makes each bone worth
more to make up for it (Sim.ts, `bigger`), so XP doesn't collapse as the table suggests.

## Sims

`simulate-run.ts`, PARTY=n, META=max ARMOURY=max, warrior/wizard/ranger × 3 seeds (9 runs a row). The
bot plays each player on its own, no teamwork. A sim-only hook in `coop.ts` (`COOP_MAX`, `COOP_CURVE`
env, local, never to be committed) let parties past 4 run with other curves.

**Today's formula, straight on to 8:**

| map       | party | wins | secs    | level    | kills | kills/player | first down s |
| --------- | ----- | ---- | ------- | -------- | ----- | ------------ | ------------ |
| barrows   | 1     | 9/9  | 931     | 46.7     | 6363  | 6363         | –            |
| barrows   | 2     | 7/9  | 887     | 47.6     | 7770  | 3885         | 704          |
| barrows   | 4     | 9/9  | 954     | 50.9     | 12268 | 3067         | 707          |
| barrows   | 6     | 5/9  | 961     | 50.6     | 15228 | 2538         | 611          |
| barrows   | 8     | 8/9  | 953     | 48.4     | 17770 | 2221         | 661          |
| lumbridge | 1     | 7/9  | 979     | 46.3     | 6739  | 6739         | –            |
| lumbridge | 2     | 8/9  | 961     | 49.8     | 9399  | 4699         | –            |
| lumbridge | 4     | 8/9  | 966     | 52.2     | 13938 | 3485         | 944          |
| lumbridge | 6     | 4/9  | 992     | 52.9     | 17884 | 2981         | 961          |
| lumbridge | 8     | 3/9  | 1000    | 46.4     | 17310 | 2164         | 798          |
| morytania | 1     | 0/9  | 697     | 37.9     | 4007  | 4007         | –            |
| morytania | 2     | 0/9  | 809     | 43.0     | 7331  | 3665         | 729          |
| morytania | 4     | 0/9  | 793     | 43.9     | 10479 | 2620         | 625          |
| morytania | 6     | 0/9  | 668     | 38.0     | 7985  | 1331         | 449          |
| morytania | 8     | 0/9  | **359** | **18.3** | 2890  | 361          | 203          |

On a harder map, 8 wipes in 6 minutes at level 18. Lumbridge wins fall to 3/9.

**A: each player past 4 counts half** (`FULL_AT 4, TAIL 0.5`: 8 players scale as 6 do today):

| map       | party | wins | secs | level | kills | first down s |
| --------- | ----- | ---- | ---- | ----- | ----- | ------------ |
| barrows   | 6     | 8/9  | 934  | 53.1  | 15780 | 813          |
| barrows   | 8     | 9/9  | 963  | 54.0  | 17422 | 778          |
| lumbridge | 6     | 7/9  | 985  | 53.3  | 16185 | 937          |
| lumbridge | 8     | 6/9  | 993  | 53.8  | 18795 | 966          |
| morytania | 6     | 0/9  | 777  | 43.0  | 9953  | 568          |
| morytania | 8     | 0/9  | 846  | 45.4  | 13028 | 531          |

8 players now play about like 4: Morytania 846 s / level 45 (4 players: 793 s / 43.9), Barrows 9/9,
Lumbridge 6/9 (4 players 8/9; 3 seeds, noisy).

**B: A, plus XP per bone as 1/(1 + 0.1875n)** (the same 0.64× at 4, gentler past it): levels a few
higher (8 players 56 at Barrows and Lumbridge), wins about the same as A, Lumbridge 2 players 5/9
(was 8/9). No clear gain over A for a change that also moves 2–3 players.

## Options for the scaling

- **A (recommended):** keep today's numbers for 1–4 exactly (no balance change for anyone playing
  now), and count each player past 4 as half. One small change in `getPartyScale`.
- B: A plus a new XP curve. Changes 2–3 players too, for no clear gain in the sims.
- C: a whole new curve (e.g. square root of players). Rebalances every party size.

## Still to look at

- Hard mode's one boss copy per player: 8 copies on hard. Cap at 4, or 2 + half the rest?
- Per-hero crowds in raids and puzzles (`crowd.most * heroes`, icefiends, bats): 8× may be too many.
- `MAX_ENEMIES` 400: 8 heroes hit it early; more enemies cost every player's frame (phones).
- Network: frame size and the host's 64 KB/s with 8 inputs; lockstep stalls with more players on
  more connections (one slow player holds everyone). Needs a real 8-browser test.
- Lobby and HUD with 8: room slots, teammate cards, overlay beside the name, the phone layout.
- Revive rules, Prayer cape chance, casket coins with 8.
- Sims with more seeds, raids (ToB, CoX, Tombs with `simulate-tombs.ts PARTY=`) and hard mode.

## Log

- 2026-12-16: caps listed; sims of today's formula to 8, A and B. A recommended. Waiting on Dan.
- 2026-12-16: Dan chose **A** (1–4 unchanged, each player past 4 counts half).
- 2026-12-16: hard mode bosses: Dan chose **one copy per player, up to 8** (rule unchanged; sim hard with 8 and check frame cost).
- 2026-12-16: raid/puzzle crowds (CoX crowds, icefiends, bats, Crondis): Dan chose **the same rule as A** (count 4 + half of each past 4; 8 players = 6).
- 2026-12-16: monster cap: Dan chose **raise it for 5+ players** (value to pick from sims' tick cost, TICKS=1, and a phone frame check; try 500 and 600).
- 2026-12-16: Dan: monster cap of 1000 for 8 players worth trying — "that's the point, more players is harder". Sim 1000 vs 600 vs 400 (tick cost + play), then phone frame check.

## Monster cap: 400 vs 600 vs 1000 (real code, 2026-12-16)

`PARTY=6/8`, META=max ARMOURY=max, 3 maps × 3 adventurers × 3 seeds, `TICKS=1` (this desktop, Node).

| cap at 8 | barrows 8 | lumbridge 8 | morytania 8 | level (avg of maps) | most enemies avg / max | tick mean / p99 |
| -------- | --------- | ----------- | ----------- | ------------------- | ---------------------- | --------------- |
| 400      | 9/9       | 6/9         | 846 s       | 51                  | 519 / 815              | 0.88 / 2.60 ms  |
| 600      | 9/9       | 6/9         | 799 s       | 48                  | 580 / 919              | 1.11 / 3.41 ms  |
| 1000     | 8/9       | 3/9         | 804 s       | 47                  | 574 / 910              | 0.89 / 2.64 ms  |

(4 players, for reference: 0.65–0.73 ms mean.) The cap rarely binds on normal waves: at 8 the crowd wants about
550–600, and bosses' summons and events go past it anyway. So 1000 costs little more per tick here; it bites in
endless's later rounds and hard mode. Higher cap = harder (lower levels, as each bone's worth less when the crowd
isn't capped). **Kept at 1000** (`MORE_ENEMIES_PER_PLAYER = 150`), as Dan wanted. Risk: drawing up to 1000 on a
phone in late endless; check `frameProbe` there.

## 8 players in real browsers (2026-12-16)

Headless Chrome, 8 tabs on the dev server's relay, driven over the DevTools protocol (a scratch script:
openCoop, createRoom, joinRoom, ready, start, then each tab wanders with `coopRun.setMove`). Lumbridge.

- Room filled to 8/8, started, 3 minutes played: **0 desyncs**; every guest within 5 ticks of the host
  throughout; level ups waited on and auto-decided as they should.
- Traffic: the host sends about 2 KB/s (25 messages/s) and each guest 0.1 KB/s; well under the relay's
  `MAX_HOST_BYTES_PER_SECOND` (64 KB/s).
- Only console errors: `main_file_cache.idx16`/`idx23` 404 (this machine's cache download, not this change).
- Desktop 1280×720: lobby fits 8 with room to spare; 7 teammate frames fit down the left.
- Phone (844×390 and 667×375, touch): 7 full frames ran into the weapon slots, so a party past four gets
  small frames on a phone (`ui-party-many` in `Mobile.css`: name and thin bar, half-width border). Now
  clear of the slots on both sizes. Phone lobby: 8/8, the member list scrolls (as it already could).
- Not tried: real phones, real separate machines/networks, a slow player holding up lockstep.

## Hard mode and raids, 4 vs 8 (final code, 2026-12-16)

META=max ARMOURY=max, 3 adventurers × 3 seeds, `TICKS=1`.

|                  | party | wins | secs  | level | tick mean / p99 | most enemies avg / max |
| ---------------- | ----- | ---- | ----- | ----- | --------------- | ---------------------- |
| Barrows `HARD=1` | 4     | 2/9  | 778   | 44.2  | 0.40 / 1.06 ms  | 383 / 480              |
| Barrows `HARD=1` | 8     | 2/9  | 791   | 43.2  | 0.68 / 1.75 ms  | 685 / 1083             |
| ToB `DODGE=1`    | 4     | 0/9  | 1810  | 33.2  | 0.12 / 0.88 ms  | 188 / 290              |
| ToB `DODGE=1`    | 8     | 0/9  | 1737  | 31.9  | 0.22 / 1.37 ms  | 236 / 278              |
| CoX              | 4     | 0/9  | 670\* | 21.2  | 0.21 / 1.04 ms  | 96 / 101               |
| CoX              | 8     | 0/9  | 293   | 18.7  | 0.44 / 1.93 ms  | 158 / 267              |

\* one 4-player run timed out at 60 min in the Jewelled crabs; every other CoX run, 4 or 8, wiped at the first
boss at 4:13–5:43. Hard mode's 8 boss copies and the 1000 cap play and cost about as 4 do. Tombs not simmed
(`simulate-tombs.ts PARTY=8` still to run).
