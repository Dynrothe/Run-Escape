# Cloud saves on Cloudflare D1

A small Worker keeps a copy of a player's save against a **sync code**, so they can carry it to
another browser, the desktop app or a phone. There's no login and nothing personal: the code is
the account. The game makes one when a player turns on cloud save, shows it to copy, and the
player types it in on the other device. The Worker keeps only the code's SHA-256.

The local save stays the main copy. The game uploads at save points (a run's results, leaving
Skills or the Armoury, an import, leaving the tab), only when the progress has changed, and two
minutes apart at least, except on leaving the tab, which sends at once. A game whose build has no
cloud-save URL, or that can't reach it, doesn't offer cloud save at all.

The same Worker keeps the list of **houses open to visitors** (Houses, below), which needs no sync
code.

## Set up the Worker

It's set up like the run collector (`server/analytics/README.md`), with the same Wrangler, as a
third Worker, `run-escape-cloud-saves`, with its own database. It can share the account with the
relay and the collector.

1. **Install and log in**, from the repository, if you haven't for the relay or the collector:

    ```sh
    cd server/cloudflare
    bun install --frozen-lockfile
    bun run wrangler login
    ```

2. **Say where the game is.** In `server/cloud-saves/wrangler.toml`, add the web game's origin to
   `ALLOWED_ORIGINS` (comma-separated). The desktop app's (`https://run-escape.invalid`) and the
   Android app's (both `https://appassets.androidplatform.net`, its origin before the GeckoView
   port, and `http://127.0.0.1:47893`, its origin after) are already there. If another Worker on
   your account already uses rate limit namespaces `11503` to `11506`, pick others.

3. **Create and deploy it**, the first time only:

    ```sh
    bun run saves:setup
    ```

    It prints the Worker's address, `https://run-escape-cloud-saves.<subdomain>.workers.dev`.

4. **Point the game at it.** Build the web game with
   `VITE_CLOUD_SAVE_URL=https://<the Worker's address>`. For releases, set the repository variable
   `CLOUD_SAVE_URL` (Settings, Secrets and variables, Actions) to the same address. The desktop
   and Android apps only let the game reach it from the release that added it: an older app keeps
   working, without cloud save.

**After a change** to the Worker or a new migration, run `bun run saves:deploy`. Migrations must
add to the schema rather than change it, since the running Worker uses it until the deploy
finishes. `worker.mjs` may export only functions: workerd reads every name it exports as an
entrypoint, and won't start a Worker that exports a number or a RegExp. Constants and the save's
checks are in `schema.mjs`.

**Locally**, run `bun run saves:dev`, which serves the Worker on port 8791 with a local database.
Put the dev game's origin in `server/cloud-saves/.dev.vars`:

```sh
ALLOWED_ORIGINS=http://localhost:5173
```

and start the game with `VITE_CLOUD_SAVE_URL=http://localhost:8791 bun run start`.

## How it works

| Method and path            | Needs the code | Does                                                                                                                |
| -------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/health`           | no             | `{service: "run-escape-cloud-saves"}`, so the game knows it's up, and `houses: true` while the list of houses is on |
| `POST /v1/account`         | no             | a new sync code: `{code}`                                                                                           |
| `DELETE /v1/account`       | yes            | marks the code deleted: `{deleted, restorableUntil}`                                                                |
| `POST /v1/account/restore` | yes            | undoes that while it's kept: `{restored}`                                                                           |
| `POST /v1/account/code`    | yes            | a new code for the same saves, the old one retired: `{code}`                                                        |
| `GET /v1/save/meta`        | yes            | `{revision, summary, updatedAt}`, or `{revision: 0}` for none                                                       |
| `GET /v1/save`             | yes            | the same, and `save`: the text as it was sent                                                                       |
| `PUT /v1/save`             | yes            | `{baseRevision, save, force?}` → `{revision, updatedAt}`, or 409                                                    |

The code goes in `Authorization: Bearer <code>`, in any case, with or without its dashes.

- **Revisions.** Each upload says which revision it was based on, and goes in only on top of it,
  in the same transaction as pruning old versions. Another device having got there first is a
  409 with `reason: "stale"` and the cloud save's revision and summary, and the game asks the
  player which to keep.
- **The newer-game rule.** An upload from an older game than the one that wrote the cloud's save
  (its `version` or `gameVersion`) is a 409 with `reason: "newer"`: an older game has dropped
  the ids it doesn't know. `force: true` writes it anyway, when the player chooses to, as
  `saveOverNewer` does for the local save.
- **Deleting is undoable for a week.** Anyone with a code can delete it, so a code that's leaked
  mustn't be able to wipe every version at once. `DELETE` only marks the code deleted
  (`accounts.deleted_at`). Its saves stay untouched for `DELETED_RETENTION_DAYS` (7), and
  meanwhile every request with the code but `POST /v1/account/restore` gets a 410 with
  `restorableUntil`, which restore undoes. The daily job then removes the code and its saves.
- **A new code shuts out a leaked one.** Deleting can't, since whoever has the code can restore
  it. `POST /v1/account/code` gives the same saves a new code and retires the old one, which
  then gets a 401 everywhere. The player's other devices need the new one typed in.
- **Backups.** `KEEP_VERSIONS` (6) are kept per code: the save and five before it. So is the last
  version of each of the last `KEEP_DAYS` (7) UTC days, however many uploads came after it, so a
  flood of uploads can push out the newest few but not yesterday's. Both go in the same
  transaction as each upload. There's no restore in the game yet. To give a player an older one
  back, find their account by the code's hash and read the row, from `server/cloudflare`:

    ```sh
    bun run wrangler d1 execute DB --remote -c ../cloud-saves/wrangler.toml --command \
      "SELECT revision, summary, created_at FROM saves WHERE account_id = (SELECT id FROM accounts WHERE code_hash = '<sha256 of the code, no dashes, upper case>')"
    ```

## Houses

A player who opens their house to visitors has its **house code** put on a list, which other
players' games show on the House screen's Visit tab. A house code is what a house can be shared by
without a server too (`src/game/core/houseCode.ts`): the rooms, the furniture, the adventurer
standing in it and the pets, and a name made of two words from the game's own lists. There's no
text in it that a player typed.

| Method and path       | Needs the house's key | Does                                                            |
| --------------------- | --------------------- | --------------------------------------------------------------- |
| `GET /v1/houses`      | no                    | `{popular, neighbours}`: up to 12 of each, `{id, code, guests}` |
| `GET /v1/house`       | yes                   | `{id, guests}`, 404 when there's none, 410 when it was closed   |
| `PUT /v1/house`       | yes                   | `{code}`: puts the house up, or changes it: `{id, guests}`      |
| `DELETE /v1/house`    | yes                   | takes it down: `{closed, guests}`                               |
| `POST /v1/house/rest` | no                    | `{id}`: a guest rested there: `{counted}`                       |

- **The key** is random, made by the game and kept in the save (`house.listed`), and sent as
  `Authorization: Bearer <key>`. The Worker keeps only its SHA-256, and the `id` the list shows
  is cut from that, so the list gives nobody's key away.
- **Guests only count up.** The game pays the owner for the guests since it last asked, and keeps
  how many it's paid for in the save, so a reply that's lost pays the next time and none pays twice.
- **A closed house stays closed.** Its code goes, and its count of guests is kept for
  `HOUSE_KEPT_DAYS` (180), so closing can be asked for again when the answer's lost, and an older
  copy of its owner's save (another device's, a restored file) is told 410 rather than putting it
  up again. Opening a house again is always under a new key.
- **What it can't check:** that a code is a house. It checks its length and letters, and the game
  leaves out any code on the list that doesn't read as one. Nor can it check a guest: rests are
  bounded by address and by house (below), not proved. What a false one can win is
  `MAX_GUESTS_PER_HOUSE_PER_DAY` tips a day for one house, less than a run's coins.
- **Turning it off:** `HOUSES = "off"` in `wrangler.toml`, and deploy. The game then doesn't offer
  it; houses' codes and links still work, as they need no server.

## What it accepts

The Worker can't run the game's own save loading: `migrateSave` drops ids it doesn't know, so a
Worker left behind a release would strip new content out of saves. It checks the shape only, as
the run collector does: a JSON object of at most 128 KB, with a whole-number `version`, an
`x.y.z` `gameVersion`, and `runs` and `coins` as numbers, as every save has had. It stores the
text as it came, gzipped, and never migrates it; the game migrates a save when it downloads it.

Gzipped, a save may be 32 KB at most (`MAX_STORED_BYTES`). One with everything in the game, a
full house and every record is about 15 KB (65 KB of text), and most are a few, but text that
won't compress is turned away, so the database can't be filled with junk, or used to keep
anything but saves.

The summary it shows the game is read from the plain fields: `runs`, `victories`, `totalCoins`,
the maps with a victory, and `gameVersion`.

## Privacy and limits

- **Stored:** a random account id, the code's SHA-256, each save version with its summary, and
  when; for each code, its uploads today and the last day it was used. No names, emails or IP
  addresses; the address is only used for rate limiting.
- **Codes nobody uses go.** A code with no save after a week goes, and one unused for
  `INACTIVE_DAYS` (25) goes with its saves, though each device keeps its own save. Using a code
  (any request with it, such as the game's check when it starts) is noted at most once a day.
- **Lost codes can't be recovered**, as there's nothing else to know a player by. The game keeps
  its file export, and shows the code again in Settings on any device that has it.
- **Rate limits:** every request per address (60 a minute); new codes, deletes, restores and new
  codes for old ones per address (1 a minute, between them); houses put up or changed (1 a minute)
  and rests (1 a minute) per address, on counts of their own; uploads per code (6 a minute) and
  per address, whatever the code (3 a minute).
- **Daily caps:** `MAX_SAVES_PER_DAY` (5,000), `MAX_ACCOUNTS_PER_DAY` (2,000) and
  `MAX_ACCOUNT_CHANGES_PER_DAY` (2,000 deletes, restores and new codes for old ones, each a write
  to a code's row) bound what the whole Worker writes; past them, the game is told to try again
  later and keeps its save locally. Each is above what one address can send in a day at its rate
  limit (4,320 uploads, 1,440 new codes or changes), so no one address can use them up for
  everyone; it takes several working together. Each code also has its own,
  `MAX_UPLOADS_PER_CODE_PER_DAY` (300): the game sends one every 2 minutes at most.
- **Houses' caps:** `MAX_HOUSES_PER_DAY` (2,000 put up or changed), `MAX_HOUSE_GUESTS_PER_DAY`
  (2,000 rests) and, for each house, `MAX_GUESTS_PER_HOUSE_PER_DAY` (20). A house its owner's game
  hasn't sent for `HOUSE_DAYS` (30) is off the list until it's sent again, with its guests kept
  for `HOUSE_KEPT_DAYS` (180); the game sends it when its House screen's
  next opened.
- **The origin check isn't a lock.** CORS keeps other websites' pages from using the Worker in a
  visitor's browser, and a new code needs an allowed `Origin`, but anything but a browser can
  send any `Origin`, and Android's is every app's that uses `WebViewAssetLoader`. The code is
  what protects a save; the limits and caps are what bound a stranger.
- **What a leaked house key can do:** change what the list says of that house, or close it. It's in
  the save, so in an exported one too. Nothing else goes by it, and opening the house again makes
  a new one.
- **Deleting:** Settings in the game deletes the code. Its saves are kept for a week, for the code
  to restore, then removed with it.
- **What a leaked code can do:** read the save, write over it, delete or restore it, until the
  player gets a new code. Each day's last version is kept for a week, so the most a flood of
  uploads can lose is that day's progress, and the owner can give a player an earlier version
  back (Backups, above).

## Budget

D1's daily writes and storage are per account, so on the Free plan this shares them with the run
collector. A save costs about 4 rows written (its row, the day's count, its code's count, and
the oldest version deleted), a new code about 3, and a delete, restore or new code for an old
one about 3 (the code's row, its index, the day's count). The default caps come to about 32,000
rows a day at most, and each code used that day writes one more (when it was last used), which
leaves the collector's share of the 100,000. Houses add about 14,000 rows a day at the very most
(a house put up or changed is about 4, with its index, and a rest about 3), and take under 4 KB
each, most of them under 1. Most saves gzip to a few KB, one with
everything in the game to about 15, and none may pass 32 KB. A code keeps 6 versions, and up to 7 more for the days before, so 30 to
65 KB for a real one: around 8,000 to 16,000 codes in D1 Free's 500 MB a database. On Workers
Paid, these are far past what saves need; on Free, lower `KEEP_VERSIONS` or `KEEP_DAYS` before
raising the caps.

A daily job removes codes deleted over a week ago, codes nobody's used (above), houses not sent for
a month, and the day counts from before yesterday. Daily, not hourly: what it removes is counted in days, and each run
reads the codes table through.
