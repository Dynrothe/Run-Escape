# Developing Run Escape

How the code is laid out, the tools that come with it, how to host a build, and the desktop app.
The [README](../README.md) covers getting it running.

**If the dev server fails with `Yallist is not a constructor`**, delete `node_modules` and run
`bun install --frozen-lockfile`. Stale nested dependencies from older installs can make Babel
load an incompatible `lru-cache` and `yallist`.

## Hosting

```
bun run build
bun run slim-cache
```

writes the game to `dist/`, with a slim copy of the cache in `dist/caches/`: only what the game
reads, about 22 MB instead of 227 MB. Put what's in `dist/` on a web server, at the site's root or
in a folder (asset paths are relative, so https://example.com/game/ works):

```
index.html
build.json
game-files.json
assets/
caches/caches.json
caches/chunks/<sha256>.bin
```

`bun run slim-cache` loads everything the game loads (every model it bakes, an icon for every
item, each map's arena and the map squares around it) with the game's own loaders and keeps the
groups they read. It writes them in chunks (`src/rs/cache/ChunkedCache.ts`), each a range of
archive ids from one index, named after the first 32 hex digits of its sha256, and lists them in
`caches.json` with the build they're for (from `dist/build.json`, which the build writes). Then
it loads it all again from the chunks and fails if anything is missing. **Run it after every
build**: `bun run build` empties `dist/`. `bun run preview` serves the build with its slim cache,
to try it before uploading. The full cache works too, if you'd rather host that, and the map viewer
(`?viewer=1`) needs it.

Most of the full cache is one big file (`main_file_cache.dat2`), which `src/rs/cache/CacheFiles.ts`
downloads in parts kept in the Cache API. A download that's cut off resumes with
`Range: bytes=<offset>-<MAX_SAFE_INTEGER>`, and the `Last-Modified` its parts came with as
`If-Range`. A server that ignores Range sends the whole file, and the download starts again from
0%, which a phone on a slow or cut-off connection may never get past. `bun run serve`, the
desktop app and the dev and preview server's `/caches` (`vite.config.ts`) all answer Range with
206, with the end clamped; only the last checks `If-Range`. A part only counts if it starts where
the one before it ended and is from the same copy of the file, and the last bytes are kept as a
part too. Once the whole file's in hand it's kept, and only then are the parts dropped, so a page
reloaded while a phone's still writing it (or out of room) is put together from the parts: its
resume asks past the end, and a 416 with the parts' length means every part was there.

`bun run download-caches` (`scripts/download-caches.cjs`) writes OpenRS2's ZIP to disk as it
arrives, in a `.download-*` folder in the cache's own folder, and unzips the cache's files from
there one at a time (`yauzl`), so neither the ZIP nor the cache's big data file has to fit in
memory: it needs room for the ZIP beside the cache while it runs. The folder goes when it's done
or fails, and one a stopped run left goes on the next. There's no resuming: a retry downloads the
whole ZIP again. `info.json` is written last, so a cache folder without one isn't finished.
`CACHE_DOWNLOAD_TIMEOUT_MS` times only the waits for the network, not for the disk. The slim
cache's build still holds the full cache in each worker: on a small machine use `SLIM_WORKERS=1`,
or build elsewhere and host the finished `dist/`.

`scripts/cache/slim-plan.ts` resolves the content into plain units: each map's region, batches of
bakes, of item icons and of monster chatheads, and the textures, sounds and sprites. Worker threads, each holding the
full cache, load them with `slim-load.ts`. Each unit gets loaders of its own, and its reads include
what making them read, so what it reads doesn't depend on what ran before it in that worker: a warm
model cache would hide a group an earlier unit read, and a map would keep an earlier map's
ScapeRune squares. A player-owned house is in no list of maps, so `slim-house.ts` builds sample
houses, a unit for each building style, with every room, piece and land between them. The one
exception is the config type loaders made from an archive, which take
a while to make and read nothing after: a worker makes those once, and every unit gets the reads
that made them. Before anything's published, the chunks in the out dir are read back, and every
group has to come out of them as it went in; the check then loads it all from those same chunks.
Item icons come from the content tables `getContentObjIds` walks, by any key ending `objId` or
`objIds`: a new table of icons goes on its list, or it's blank only once deployed (Last Recall's
was). `slim-load.test.ts` fails on an item any content file names that has neither an icon nor a
bake.

A checked run is kept in `caches/slim/`, and the next one reuses it if nothing it's made from has
changed. esbuild traces the runtime imports of `slim-cache.ts`, `slim-cache-worker.ts` and
`slim-cache-boot.mjs` without running them: their files and what esbuild makes of them count, with
`tsconfig.json`, `bun.lock` (all of it, so any change to the packages counts), the dependency and
runtime settings in `package.json`, `DEV_MAPS`, and the full cache's `info.json`, `keys.json` and
file sizes. UI, CSS, tests and tools the pipeline doesn't import don't count, nor the package's
version or scripts. A new worker entry point, or a file it reads other than by importing it, has to
be added to `hashSlimInputs`. If tracing fails, it warns and loads it all, keeping nothing. A
reused cache still has its chunks' hashes checked and gets the current build, but it isn't loaded
again, so a release never reuses one (below). Chunks are written under a temporary name and
renamed into place (tried again for a few seconds while Windows holds the new file), so one that
stopped partway leaves no broken chunk behind. tsx's loader doesn't reach worker threads by
itself, so each starts from `slim-cache-boot.mjs`, which registers it.

When something it's made from has changed, `caches/slim/units.json` still has what each unit read
last time, fingerprinted with the unit's inputs and the workers' code, configuration and full
cache. Only units without a match are loaded from the full cache, so a content change loads again
only the units whose inputs it changes. Bakes and icons are batched by a hash of their keys, not
their places in the content, so adding a weapon or an enemy changes only the batch or two it lands
in. The workers import ScapeRune's recipes by address, so esbuild doesn't trace them into every
unit: instead each map with a recipe carries the recipes' own fingerprint, and changing a recipe,
or the waves and bosses one imports, loads only those maps again. A change to a shared loader, a
package or the full cache loads every unit again.

**Every unit still loads again from the finished slim cache**, so reuse saves loading from the full
cache, not the check. What each unit read in the check is what's kept for the next run: with
nothing missing it's the same as from the full one, and it's checked unit by unit, so a read list
that came up short last time (from a change the fingerprints don't cover) isn't kept. If the check
finds something missing, or a unit fails on it, and units were reused, it loads those units again
from the full cache and checks once more, rather than stop. `units.json` is one file, written whole, with a checksum for
each read list, and has only the current plan's units. A damaged entry, or file, is reported and
loaded again.

The release workflow keeps only `caches/slim/units.json` from one release to the next (in GitHub's
cache, keyed by the full cache's name and the commit, restoring the newest earlier one), never the
run's `slim.json`. So a release loads from the full cache only the units that changed, and never
reuses a whole run: its slim cache is always loaded again and checked. The builder's fingerprints
decide what's reused, not the key. A new `slim-units-v1-` in the key starts it afresh.

- `SLIM_WORKERS=n`: how many worker threads, each with its own copy of the full cache. The cores
  less one, up to 4, unless it's set.
- `SLIM_CHECK=0`: skips loading it all again from the slim cache, for trying things locally. The
  chunks are still read back and compared group by group. Leave the check on for anything players
  get. An unchecked run keeps nothing for reuse.
- `SLIM_REUSE=0`: loads it all, reusing neither the last run nor its units.

- **The same cache and content give the same chunks**, byte for byte, on any machine, and the
  same name in `caches.json`. A chunk's range is fixed by `CHUNK_SPANS`, not by what's in it, so
  a change to a group renames only its own chunk, and a player who's played before downloads only
  that one. Changing a span renames that index's chunks.
- **The browser** keeps the chunks in the Cache API, in `cache-chunks`, under their addresses.
  `fetchChunks` reads and checks the stored ones six at a time and hands each missing or damaged
  one straight to its downloads, six at a time apart from the checks, so a download never holds
  them up. It checks each download against its name, and after loading drops the ones
  `caches.json` doesn't list. Progress counts only what's downloaded, so it starts once every
  stored chunk's been checked and the total's known.
- **A cache made for another build** would stop partway through loading, on a group it hasn't
  got, so the game checks `caches.json`'s build against its own before it starts. On a mismatch it
  reloads the page once, as the page may be an old copy, and then says what's wrong rather than
  loading. That's what a server with an old `caches.json` and a new build shows: run
  `bun run slim-cache` again.

The chunks and `assets/` are named after what's in them, so they can be kept for good. Everything
else changes under the same name, so it has to be checked with the server each time:

| Path                                      | `Cache-Control`                       |
| ----------------------------------------- | ------------------------------------- |
| `assets/*`, `caches/chunks/*.bin`         | `public, max-age=31536000, immutable` |
| Everything else, `caches/caches.json` too | `no-cache`                            |

`bun run serve` sends these. The game asks for `caches.json` with `no-cache` and its build in the
query, so a browser or CDN that keeps it anyway can't give a new page an old one. Upload the
chunks before `caches.json` and `index.html`, and if you can, leave the old chunks there for a
while, so a page that started loading before the upload can finish. `slim-cache` takes the ones
the new `caches.json` doesn't list out of `dist/`, so that means uploading without deleting what
isn't in `dist/` (no `rsync --delete`), and clearing them out later.

The server has to send two more headers with the page. The game shares the cache with its workers
in a SharedArrayBuffer, which browsers only allow on a cross-origin isolated page; without them
the game says so instead of loading:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

With nginx, for a game at the site's root (`add_header` in a `location` replaces the ones outside
it, so each has all three):

```
location / {
    add_header Cross-Origin-Opener-Policy same-origin always;
    add_header Cross-Origin-Embedder-Policy require-corp always;
    add_header Cache-Control no-cache always;
}
location ~ ^/(assets|caches/chunks)/ {
    add_header Cross-Origin-Opener-Policy same-origin always;
    add_header Cross-Origin-Embedder-Policy require-corp always;
    add_header Cache-Control "public, max-age=31536000, immutable" always;
}
```

With Apache, in an `.htaccess` beside `index.html` (needs mod_headers):

```
Header set Cross-Origin-Opener-Policy "same-origin"
Header set Cross-Origin-Embedder-Policy "require-corp"
Header set Cache-Control "no-cache"
<If "%{REQUEST_URI} =~ m#/(assets|caches/chunks)/#">
    Header set Cache-Control "public, max-age=31536000, immutable"
</If>
```

It needs HTTPS (or localhost) for the browser's cache storage, and a folder's address with its
trailing slash (`/game/`, not `/game`), or the relative paths point at the parent folder.

### GitHub Pages

Pages only serves files: it can't send the two headers above, or choose `Cache-Control`. A build
made with `VITE_COI_SERVICE_WORKER=1` makes up for the headers with a service worker,
`coi-serviceworker.js` beside `index.html` (`src/coi-serviceworker.js`, put there by
`coiServiceWorkerPlugin` in `vite.config.ts`), which adds them to every answer from the site.
`src/crossOriginIsolation.ts` registers it before anything's drawn, and loads the page again
under it; on later visits the page is under it from the start. A page loaded past it (a hard
reload) loads again too. One the worker still can't isolate loads again only once (a mark in
`sessionStorage`), then shows the game's own message, as does a browser with no service workers
(Firefox's private windows). Other builds have neither the worker nor the code that registers it,
and a page that's isolated already (the apps, a server that sends the headers) never registers it.

`.github/workflows/pages.yml` builds the site with its slim cache, as the release does, and
publishes it. It only runs by hand. To set it up:

1. In the repository's Settings, Pages, set Source to GitHub Actions. On GitHub's free plan, Pages
   needs a public repository.
2. Run it from Actions, Pages, Run workflow, on `main`. The `github-pages` environment only lets
   the default branch deploy unless you add others in its settings.
3. It builds with the release's repository variables (`COOP_URL`, `RUN_ANALYTICS_URL`,
   `CLOUD_SAVE_URL`). The Cloudflare relay lets in any site, but the cloud saves' and the run
   collector's Workers only let in their `ALLOWED_ORIGINS`: add `https://<owner>.github.io` to
   both and deploy them, or cloud save and Share run stats fail on the Pages site.

What's different from a server of your own:

- **Its address** is `https://<owner>.github.io/<repository>/`. Saves belong to the origin, so
  they don't come over from another site (players export and import them), and every Pages
  project of the same owner shares that origin's storage.
- **Every file is sent with `max-age=600`.** For up to 10 minutes after a deploy, a browser can
  have the old `index.html` and the new `caches.json`: the game reloads once and then says what's
  wrong (above). The chunks can't be marked as kept for good, but the game keeps them in the
  Cache API itself.
- **A deploy replaces the whole site**, old chunks and all, so a page that was still loading them
  stops partway. Loading it again gets the new ones.
- **A site can be at most 1 GB.** The slim build is far under that. The map viewer
  (`?viewer=1`) needs the full cache, which this doesn't publish.
- **The cache is Jagex's.** Published this way, it's served by GitHub, under GitHub's terms.

### Co-op relay

The simplest way to host everything: `bun run serve` (`node server/serve.mjs`, no packages) serves
`dist/` with the headers above on `PORT` (8080), and runs the co-op relay in the same process.
Multiplayer is on unless it's turned off (`bun run serve:singleplayer`, `MULTIPLAYER=off` or
`--no-multiplayer`), and either way the game only offers it when a relay answers: it asks once,
in the background, as it starts, and hides Multiplayer if nothing says yes within 4 seconds.
Run `bun run build` first. If `dist/caches` is missing, the server uses the full cache in `caches/`
so you can try the build locally (http://localhost:8080). For HTTPS, use a proxy like Caddy
(`caddy reverse-proxy --from game.example.com --to localhost:8080`).

The relay is light. In a load test at the game's own rates (host frames 25 times a second, guests'
moves about 4), a room of four was about 5.3 KB/s of messages and 109 of them a second, around
12 KB/s on the wire with TCP's own overhead, or about 40 MB an hour. 100 rooms (400 players, and 50
more browsing the room list) took at most 13% of one core and 64 MB. A small VPS runs it easily;
serving the game itself (about 26 MB for each new player) is the bigger cost.

Co-op needs the relay in [server/coop-relay.mjs](../server/coop-relay.mjs): plain Node 20 with no
packages, so copy it with `server/name-gen.mjs` (where players' and rooms' names come from),
`server/client-ip.mjs`, `server/coop-checks.mjs` and `server/coop-chat.mjs` to the server and run
it.

```
PORT=8787 node server/coop-relay.mjs
```

The game looks for it at `coop` beside the page (`wss://example.com/game/coop` for a game at
`/game/`), so proxy that path to it. With nginx:

```
location /game/coop {
    proxy_pass http://127.0.0.1:8787/coop;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 120s;
}
```

With Apache 2.4.47 or newer (`a2enmod proxy proxy_http`), which adds `X-Forwarded-For` itself:

```
ProxyPass "/game/coop" "http://127.0.0.1:8787/coop" upgrade=websocket
```

The relay limits each address (see below), so behind a proxy, where every player looks like the
proxy, tell it what's in front with `PROXY` (or `--proxy=` after `bun run serve`). It's off
(`none`) unless it's set:

| `PROXY`        | For                                                                            | Whose word it takes for a player's address                                                                                       |
| -------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| unset (`none`) | nothing in front, or a LAN                                                     | nobody's: the connection's own                                                                                                   |
| `local`        | Caddy, nginx or a container in front, on the same machine or a private network | that proxy's: the last address in its `X-Forwarded-For`, which it adds itself (Caddy does by default, nginx with the line above) |
| `cloudflare`   | Cloudflare in front, with or without a local proxy behind it                   | Cloudflare's `CF-Connecting-IP`, only from Cloudflare's own addresses (and a local proxy's, as `local`)                          |

**Only your proxy should be able to reach the relay.** `local` (and `cloudflare`, for the proxy
behind it) believes `X-Forwarded-For` from any address on the machine or a private network, so
anyone else who can connect from one could say they're anyone and get round the limits. Set
`HOST=127.0.0.1` on the standalone relay or `serve.mjs`, with the proxy on the same machine. In
Docker, leave `HOST` alone inside the container and publish the port on the host's loopback
(`-p 127.0.0.1:8080:8080`): Docker's own proxy hands on connections from anywhere as if they came
from its private network.

The relay takes 800 connections in all, so give it room with `LimitNOFILE` if you raise that. A
connection in no room that's done nothing but ping, or ask for the same page of rooms again, for
10 minutes is closed: a tab left open on the list. The game closes its own after 9 minutes out of
a room with nothing done (`LOBBY_IDLE_MS`, a minute early so its own message is the one shown), and a room left alone for half an hour is closed too.

Headers from anyone else are ignored, so they can't be made up to get round the limits. Behind a
proxy with `PROXY` unset, the relay says so once. `TRUSTED_PROXIES` (`"10.1.2.3,10.9.0.0/16"`)
adds proxies elsewhere. With `cloudflare`, the relay fetches Cloudflare's addresses from
`https://api.cloudflare.com/client/v4/ips` when it starts and again each day, so there's no list
in the code to go out of date. Until the first fetch comes back (or if it fails, which it says and
then tries again a minute later), players look like Cloudflare to the limits; a failed refresh
keeps the last list. `CLOUDFLARE_IPS` gives the list instead, and then nothing's fetched.

Players' flags (see Co-op below) come from Cloudflare too: with `cloudflare`, the relay takes its
`CF-IPCountry` header, from Cloudflare's addresses only, as with `CF-Connecting-IP`. Cloudflare
adds it while IP Geolocation is on (Network, in the dashboard). Behind anything else the relay
can't tell where anyone is, and nobody gets a flag.

Its limits, at the top of `server/coop-relay.mjs`:

| What                          | Limit                                                                                                      |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Rooms on the relay            | 500, or `MULTIPLAYER_MAX_ROOMS`; past that, making one says they're all taken (and the menu shows it)      |
| Connections from one address  | 16 (a household or LAN party behind one address), and 128 from one IPv6 /48                                |
| Rooms hosted from one address | 4, and 16 from one IPv6 /48                                                                                |
| Rooms made from one address   | 10 a minute                                                                                                |
| Rooms joined from one address | 12 a minute (joining and leaving are each a room update for everyone in it)                                |
| Wrong room codes              | 20 a minute from one address, and 80 from its IPv6 /48, then it has to wait                                |
| A room with nothing happening | closed after 30 minutes (pings, looking at the list, chat, and players' own updates and names don't count) |
| A room hearing how it is      | at most once each 250 ms, with the latest, however often it changes                                        |
| What a host sends its room    | 64 KB/s (a run's start and frames), saving up to 256 KB; a host past it is dropped                         |
| A guest's input for the host  | 1 KB each and 60 a second; past that it goes no further                                                    |
| A player's own update         | 40 KB, or it's ignored                                                                                     |
| A player's loadout            | 16 KB, or it's dropped                                                                                     |
| A chat line                   | 2 KB and 200 characters; 3 at once, then one each 2 seconds, on each connection; past that it's dropped    |
| A message                     | 256 KB, in 16 pieces at most, and UTF-8; nested 16 deep at most, apart from the host's frames              |
| One connection                | 400 frames a second (empty ones and pings included) and 512 KB a second, or it's dropped                   |
| Waiting to go out to one      | 1 MB: a connection that stops reading is dropped                                                           |

An IPv6 address counts by its /64, which is what one home or server gets, and its /48 has looser
limits of its own: one person can easily have all of a /48's /64s, but a mobile provider can put
many homes in one, so nothing is refused for a /48 that one of its homes alone would get. A kicked
player can't rejoin that room from the same address (their /64). A room update carries
everyone's loadout to everyone, so the relay encodes it once and sends it at most each 250 ms
however fast the room changes. The host's frames, nearly all of what comes through, go on as they
came without the depth check: the relay never encodes them again, which is what a deep message
would break. A message that isn't a JSON object is ignored. One that isn't UTF-8, is too deep or
makes the relay throw drops that connection, never the relay, and a request whose path isn't a URL
is a 400. `serve.mjs` turns away WebSocket upgrades to any other path rather than leaving them
open, and answers `Range` with 206, as the cache's download resumes with one.

A room of four is about 12 KB/s through the relay, both ways, and about 0.15% of a core: 500 rooms
is around 50 Mbit/s and three quarters of one core. Set `MULTIPLAYER_MAX_ROOMS` (or
`--max-rooms=`) to what the server's bandwidth and CPU can take. The relay passes the game's own
messages on as they came rather than decoding and encoding them again, so what's left of its CPU is
mostly Node writing to sockets.

Or build with `VITE_COOP_URL=wss://relay.example.com/coop bun run build` to point it anywhere
else. `bun run start` and `bun run preview` run a relay of their own at `/coop`
(`bun run start:singleplayer`, or `MULTIPLAYER=off`, without). The `:singleplayer` scripts set
`MULTIPLAYER=off` themselves, over any value already set.

**On Cloudflare instead.** [server/cloudflare/](../server/cloudflare/README.md) is the same relay
as a Cloudflare Worker with Durable Objects: a lobby for the rooms list and names, and each room its
own object, started near its host, so a run's traffic doesn't cross the world to one server. There's
no server to run, and it's at a `workers.dev` address with no domain needed. Its README has the
setup, from `wrangler login` to the build, and what it costs. The game works with either relay.

#### Optional multiplayer metrics

A server that hosts the game (`bun run serve`, or the standalone relay) serves multiplayer metrics
by default, on a separate listener bound only to `127.0.0.1`, port 8788. The endpoint serves
Prometheus text format 0.0.4 with `HELP` and `TYPE` metadata. Read it from the server itself:

```sh
bun run serve
curl http://127.0.0.1:8788/coop/metrics
```

In PowerShell:

```powershell
bun run serve
# From another terminal:
(Invoke-WebRequest http://127.0.0.1:8788/coop/metrics).Content
```

Set `MULTIPLAYER_METRICS=off` (or `false`, `0`, `no`) and restart to turn the metrics listener off
(`$env:MULTIPLAYER_METRICS = "off"` in PowerShell); `on`, `true`, `1` or `yes` turn it on. Any other
value, an empty one included, is the same as none, like `MULTIPLAYER`. The dev server and
`bun run preview` only run the listener when it's set to `on`: nobody scrapes a dev server, and two
checkouts would fight over the port. If the standalone relay uses `MULTIPLAYER_PATH`, the metrics
path is that path plus `/metrics`. Multiplayer must be running for metrics to be available. Set
`MULTIPLAYER_METRICS_PORT` to another port (1–65535) if needed, for example when running several
relays on one machine. If that port is occupied, the server logs an error and co-op keeps running
without metrics; they are never moved to the public listener. The metrics listener closes with the
relay.

The metrics are:

- Player gauges: `coop_players_connected`, split into `coop_players_browsing` (no room),
  `coop_players_lobby` and `coop_players_in_run`. These count WebSocket connections, so multiple tabs
  count separately; single-player games aren't counted.
- Room gauges: `coop_rooms`, split into `coop_rooms_lobby` and `coop_rooms_in_run`, and separately
  into `coop_rooms_public` and `coop_rooms_private`. Public rooms include full and started rooms.
- Counters since startup: `coop_connections_total` (accepted connections), `coop_rooms_created_total`
  and `coop_runs_started_total`.
- Peak gauges since startup: `coop_players_connected_peak` and `coop_rooms_peak`.
- Uptime gauge: `coop_uptime_seconds`.
- Configured limit gauges: `coop_connections_limit` and `coop_rooms_limit`.

For example, part of the response looks like this:

```text
# HELP coop_players_connected Currently connected player sockets.
# TYPE coop_players_connected gauge
coop_players_connected 4
```

For Prometheus running on the same machine (and in the same network namespace if using containers),
add this job to its `scrape_configs`:

```yaml
scrape_configs:
    - job_name: run_escape
      scrape_interval: 15s
      metrics_path: /coop/metrics
      static_configs:
          - targets: ["127.0.0.1:8788"]
```

Adjust the target port or metrics path if you changed the settings above. Samples have no labels
or explicit timestamps; Prometheus supplies scrape timestamps.

Counts are in memory and reset on restart. Each GET reads the existing rooms once; totals and peaks
update only on connections, room creation and run starts. There is no background sampling, extra
package, disk write or per-message tracking. Responses aren't cached. Refresh the URL for a live snapshot;
if using a monitor, polling every 15–30 seconds is plenty for these counts.

The public game/relay port always returns 404 for `/coop/metrics`, even for requests coming through
a local reverse proxy. Keep port 8788 out of public proxy routes and container port publishing;
run the request on the server (inside its container if applicable), or use an SSH tunnel. `HOST`
only controls the game/relay listener and cannot make metrics listen publicly.
Metrics contain aggregate numbers only, with no player names, addresses or room codes. The public
`/coop` availability response contains only `{"coop":true}`, so it doesn't expose aggregate counts.

**Run analytics** are separate from relay health metrics. Solo and co-op hosts can submit anonymous
end-of-run stats to a Cloudflare D1 collector, regardless of relay, when the build has
`VITE_RUN_ANALYTICS_URL`. Players can turn it off with Share run stats in Settings, which only
shows in a build that has a collector or crash reports (below). A co-op relay set up for it also sends a row of its own for
a run its checks flag, whatever that setting says (and the setting's text says so). See the
[collector setup, daily analytics and leaderboard](../server/analytics/README.md). To look
through an export of its database offline, run `node server/analytics/viewer/serve.mjs` and drop
the file on the page.

**Crash reports** go to Sentry from a website build with `VITE_SENTRY_DSN` (`src/errorReporting.ts`;
setup in the README): uncaught errors, unhandled rejections and the two startup failures, tagged
with the build ID. Without the DSN the SDK isn't in the bundle. They're for the website only: the
desktop and Android apps follow its build, so it skips their origins (`GAME_ORIGIN`, and both the
Android app's `https://appassets.androidplatform.net` before the GeckoView port and its
`http://127.0.0.1:47893` after it), which their policies wouldn't let reach Sentry anyway. A new
origin for either app needs adding there. Share run stats turned off sends none: `beforeSend`
reads the setting for each report, and the setting's text says so in a build that has them.

## Android

The Android app (`android/`) is a GeckoView browser around the same web build and slim cache as
the desktop app, packed into the APK. It never needs the website to start, so solo play works in
airplane mode, first launch included, and co-op uses the relay when there's a connection. It needs
no system WebView at all - GeckoView bundles its own engine, which is the whole point: a device
whose Android System WebView is missing, outdated, or not Google-certified (a custom ROM, a
handheld like a Retroid Pocket) plays exactly the same as any other. Building it needs Java 21,
Android SDK Platform 37 and Build-Tools 37.0.0. Before it opens the game it checks cross-origin
isolation, WebGL 2, shared memory with a worker and the worker's access to the bundled cache, and
a failed check shows a retry screen rather than a blank game.

### Serving the game

`LoopbackServer.java` is a small HTTP server bound to `127.0.0.1` on one fixed port
(`PREFERRED_PORT`, 47893), and GeckoView loads the game from there. The port is the origin, and
the origin is where a player's localStorage (their save, and everything else) lives: it must never
change, so `bind()` never falls back to a neighbour port if 47893 is taken - it fails loudly and
the caller shows the retry screen instead. It also checks every request's `Host` header (against
DNS rebinding from a browser elsewhere on the device) and gates its `/__native/*` endpoints
behind a token randomised per launch and put in the page it serves. That keeps out web pages, which
can't read `index.html` across origins, but not other apps on the phone, which can open the port
and read it as GeckoView does. So nothing there trusts the token alone: a file picker opens only
while the game is in front, the player chooses every file it reads or writes, and the migrated
settings are served only on the one launch that puts them in place. Connections are capped
(`MAX_CONNECTIONS`), and a body over `MAX_BODY_BYTES`, or one past `MAX_BODIES_BYTES` held at once
(an export's body is held until it's written), is answered and its connection closed, never read.

### Building an APK

A playable debug build, from a build and its slim cache:

```sh
bun install --frozen-lockfile
bun run download-caches
VITE_COOP_URL=wss://relay.example.com/coop bun run build
bun run slim-cache
bun run tsx scripts/android/prepare-game.ts --dist dist
cd android
./gradlew test assembleDebug -PcoopUrl=wss://relay.example.com/coop
```

The APKs are in `android/app/build/outputs/apk/debug/`: `app-universal-debug.apk` for any phone,
and one for each kind of chip (ABI), which GeckoView's engine is built for, as releases have.
Without `prepare-game.ts` the app still
compiles, as it does in pull requests' checks, but says its game files are missing. They go in
`android/app/src/main/assets/game/`, which Git ignores; the script puts them together in
`android/app/build/` first, so a run that's stopped partway leaves nothing Gradle would pack.

`prepare-game.ts <release directory>` instead takes a release's `game-manifest.json`, checks its
version and the sha256 of `game-<version>.zip`, and unpacks that. Both forms check the slim cache
as `desktop/release-files.ts` does: one cache, made for this build (`build.json`), with every
chunk it lists.

### Online and offline play

The web build and the app each need the relay, the run collector and the cloud-save Worker, and
they must match: the build as `VITE_COOP_URL`, `VITE_RUN_ANALYTICS_URL` and `VITE_CLOUD_SAVE_URL`,
the app as `-PcoopUrl`, `-PrunAnalyticsUrl` and `-PcloudSaveUrl` (the `COOP_URL`,
`RUN_ANALYTICS_URL` and `CLOUD_SAVE_URL` repository variables in the workflows). Empty means solo
only, no run stats, or no cloud save, as on desktop. Android, desktop and the website share rooms
only on the same game build.

The game runs at `http://127.0.0.1:47893/` (see Serving the game above), answered inside the app.
Before the GeckoView port it was `https://appassets.androidplatform.net/assets/game/index.html`;
`LegacySaveMigrator.java` carries a player's old data across the one time it matters (see below).
**Never change the current address or the application ID, `io.jere.run_escape`**: Android players'
saves belong to them. `RelayPolicy.java` lets out what the desktop app does, and nothing else: the
relay, the collector's one URL, and the cloud-save Worker's `/v1/`. GeckoView has no request hook
and ignores `networkSecurityConfig`, so what enforces this is the Content-Security-Policy header
`LoopbackServer` sends on every response: `connect-src` for the addresses above (plus `blob:`,
which Gecko does not count as `'self'`), only `'self'`, `blob:` and `data:` for images, fonts,
media and frames, and `script-src` with `'wasm-unsafe-eval'` and `'unsafe-eval'` because the game's
bundle needs both (measured on a device). A policy limits addresses, not methods, so the desktop
app's limits on those have no match here. Inline scripts the server adds itself carry a fresh
per-request nonce; there is no `unsafe-inline`.

Shared memory needs cross-origin isolation, which COOP and COEP response headers give directly to
GeckoView, the same way `desktop/gameServer.ts` gives them to Electron's Chromium. (`androidx.webkit`
stays a dependency for `GamePathHandler`'s own `WebViewAssetLoader.PathHandler` utilities, which
have no GeckoView equivalent, not for `CROSS_ORIGIN_ISOLATED_ALLOWLIST`, which GeckoView doesn't
have or need.)

The activity takes every configuration change itself (split screen, a fold, dark mode, a keyboard),
since starting it over reloads the page and would end a run. It tells GeckoView when it's in front
(`setFocused`, from `onPause` and `onResume`) and on screen (`setActive`, from `onStop` and
`onStart`), as the WebView build's `onPause` and `onResume` did: a page that loses focus pauses
its run, and a hidden one stops drawing and its music. GeckoView draws nothing for a `<select>`
(the Collection log's and the Monster diary's on a phone), so `onChoicePrompt` shows its choices.

**Saves.** A browser page can't write a file wherever the player picks, so the app puts
`NativeDownloads` in the page (a `<script>` shim `LoopbackServer.injectNativeBridge` splices into
`index.html`, backed by `fetch()` to its own `/__native/export`), and `saveFile.ts` hands it the
file's name and text instead. The app asks the player where to keep it, and keeps the text in its
cache folder until then, in case Android stops the app while the picker's open. Once it's written,
the app answers the page with `saved`, which is how the title's export reminder knows the file was
kept and not cancelled; a page Android started over meanwhile isn't told. Import goes the same
way (`/__native/import`): GeckoView's own file-picker integration can't actually read what a SAF
document picker hands back (it fails on any `content://` URI, `NS_ERROR_FILE_UNRECOGNIZED_PATH`,
confirmed against both Android's Downloads provider's URI and this app's own `FileProvider` URI
alike), so the app shows its own picker, reads the file through `ContentResolver`, and hands the
text and the real file's name back over the bridge - `saveFile.ts`'s `importFromApp()` is
undefined on every other platform, so desktop and web keep using a plain `<input type=file>`.
The picked file is read off the UI thread, and one over `MAX_IMPORT_BYTES` comes back empty, which
the game reports as not a save; a save over `MAX_SAVE_BYTES` isn't exported, as before the port.
Neither export nor import goes round the game's own save checks. Saves in the app and in a browser
are separate, and Export and Import carry one across. Uninstalling the app or clearing its storage
loses its save.

`LegacySaveMigrator.java` runs once, in the background, on the first launch after the WebView
build: it reads every `rune-survivors-*`/`run-escape-*` key (the save, but also the cloud-save
link, display and audio settings, language, and dismissed notices) out of the old origin's
localStorage through a temporary real `android.webkit.WebView`, and a script `LoopbackServer` puts
first in the real game page puts them in place the next time it loads. It fetches them
synchronously, before the game's own scripts run, so the game reads them rather than a fresh save
it would then write over them. The save goes in where the new origin has none or only an untouched
one (no runs, as cloud save takes the cloud's then), and with it every other key the new origin
doesn't have. With progress on both, neither is written over: the old save is kept under the game's
unreadable-saves key, where Settings lists it to export, keeping as many as the game keeps
(`UNREADABLE_KEPT` in `save.ts` and `LegacySaveMigrator.java`), and none of its other keys come.
Its cloud link above all: beside the other save, cloud save would upload that one over the old
save's cloud copy. Two rules keep a real save safe while this happens: `MainActivity` doesn't call
`loadGame()` until the migration has answered or timed out, and the data is only cleared once the
page reports back (`/__native/migrate`), ten seconds after putting it in place so that it's on disk
first. A page that goes before then has marked it done in the new origin
(`rune-survivors-android-migrated`), so the next launch only reports back, and undoes nothing the
game did in between (a save, a cloud link removed).

### GitHub builds and releases

`.github/workflows/android.yml` compiles the app and runs its tests on pull requests, without the
cache or any secrets. Run it by hand with **playable** for a debug APK with the game in it, as an
Actions artifact; its **coop_url** overrides `COOP_URL`. Each run's debug APK has the runner's own
debug key, so installing a later one may mean uninstalling the earlier: export the save first.

Releases build the APK too once it's set up, from the same game zip as the Windows app, signed with
a key kept as repository secrets. Make the key once, and keep it safe: a release signed with another
key can't update an installed app, so players would have to uninstall it, losing their save.

```sh
keytool -genkeypair -v -keystore run-escape-release.jks -alias run-escape -keyalg RSA \
    -keysize 4096 -validity 10000
base64 -w0 run-escape-release.jks | gh secret set ANDROID_KEYSTORE_BASE64
gh secret set ANDROID_KEYSTORE_PASSWORD   # asks for it
gh secret set ANDROID_KEY_ALIAS --body run-escape
gh secret set ANDROID_KEY_PASSWORD        # the same password: a .jks from keytool has one
gh variable set ANDROID_RELEASE_ENABLED --body true
```

Keep the `.jks` and its password somewhere other than this computer, and out of the repository
(`.gitignore` has `*.jks`). With `ANDROID_RELEASE_ENABLED` set, the release's `android` job checks
and unpacks the desktop game zip, builds the APK, and signs and checks it with
`scripts/android/sign-apk.py`; the release then carries `Run-Escape-<version>-android.apk`, for any
phone, and a smaller `Run-Escape-<version>-android-<abi>.apk` for each of `arm64-v8a`,
`armeabi-v7a` and `x86_64` (the `splits` in `app/build.gradle`). Apps before 0.41.0 download only
the one for any phone, by that name, and check nothing about the chip, so never rename it or leave
a chip out of it: they'd offer an APK that never installs at every launch. If that job fails, there's no release at all, rather than one without the APK. Without the variable,
releases are as they were. To sign a local build, set `ANDROID_KEYSTORE_PATH` and the other three
as environment variables.

**Updates from GitHub.** The APK is only published on this repository's releases, never in an app
store. `AppUpdater.java` checks the public GitHub releases API once when the app opens, off the UI
thread, without delaying the game. `UpdateRelease.java` selects a newer stable release's APK for
the phone's chip (the first of `Build.SUPPORTED_ABIS` the release has one for), or else the one for
any phone; a draft, prerelease, missing APK, offline connection or failed check leaves the
installed game running without an error dialog. There is no token or extra update menu.

The player chooses Download update. Android's DownloadManager handles progress and cancellation
in its notification and keeps downloading if the app closes. The app remembers the download ID
and checks it on returning, validates the APK's size, package, version and minimum Android version,
then asks whether to install it now or later: installing closes the game, and a download often
ends mid-run, so the installer is never opened without asking. It hands the APK to Android's
installer through a FileProvider limited to the app's download folder. Android verifies the
signature and asks for install consent; the first update may need Allow from this source in
settings. Declining or a failed download leaves the current version installed. These native
requests don't change the bundled game's `RelayPolicy` or Content-Security-Policy.

What it remembers between launches, and what that leads to, is `UpdatePlan.java`'s, tested
without a device. Later on the offer, or cancelling the download, puts that version off for a
while (`SNOOZE_MS`). A downloaded APK whose install was put off is offered again on the next
launch, not downloaded again. A newer release replaces a download that's waiting, and one whose
version is installed is removed. An APK that can't be installed (its minimum Android version, or
the wrong package or version) is never offered again, so a phone doesn't download it on every
launch, though a newer release is offered. The activity made again by Try again or Reopen is the
same visit: it doesn't check again.

The About menu still links to releases for manual downloads. Older copies need a manual install
of an APK with the updater first. Install over the old app: uninstalling deletes its save.
Android players need the current game build to join its co-op rooms.

For releases this changes nothing, but a few things matter more now. Every release has to be
signed with the same key, or every in-app update fails at Android's installer. The app only reads
GitHub's latest release, so a release without the APK offers nothing, and an older patch marked as
latest hides the newer one. The first update anyone gets in the app is from the release after the
one that brought the updater, so try the whole flow on a phone before that: build this code signed
with the release key, with a lower version in `package.json`, on a phone without the app, and it's
offered the current release. A debug build can't finish: its key differs, so the installer refuses.

The version name is `package.json`'s, and the version code is made from it (0.27.0 is 270000), plus
`-PandroidRevision=1` to `9` to rebuild one game version. A version code can never go down: Android
won't install an older APK over a newer one.
The startup check compares game versions; an Android-only rebuild of the same game version still
needs a manual install from releases.

### Following the website on Android

The APK's game is a release's, and the website is often on a later build, which co-op won't put
together (Co-op, Versions). So, as on Windows (Following the website), an app built with
`-PgameSiteUrl` (the `GAME_SITE_URL` repository variable in the release's `android` job; pull
requests' and playable debug builds go without, so they play their own build) keeps to the
website's build. Without it, nothing below happens, except that what an app built with it left in
`filesDir/site` is cleared.

1. **Each time the activity's made** (opening the app, Restart game once a build's ready, Try
   again, Reopen), `MainActivity` picks the game to serve before the page loads: `SiteGames.pick`
   takes the build `filesDir/site/current` names if it's whole and no older than the APK's
   version. Whole (`readInstall`) means its marker, `verified.json`, is for that build, and every
   file the marker lists, and every chunk its `caches/caches.json` lists that the APK hasn't, is
   there at its size: a lost write or a full disk doesn't leave a broken game in front (their
   sha256s were checked as they were written). Otherwise it's the APK's game. `GamePathHandler`
   serves `/assets/game/` from that folder (AndroidX's `InternalStoragePathHandler`, which keeps
   paths inside it), a cache chunk the folder hasn't from the APK (a chunk's named after its
   bytes, so it's the same one), and everything else under `/assets/` from the APK, so **the
   address is the same either way**, and saves stay where they are.
2. **Then, off the UI thread** (`SiteUpdater`, at background priority, on one worker for the whole
   app, so a new activity's update waits for the last one's to stop), `SiteGames.update` clears
   every other build in `site/` and reads the website's `game-files.json` and
   `caches/caches.json`: https only, no redirects, nothing cached, lists capped in size.
   `SiteFiles.java` checks them as `desktop/siteFiles.ts` does: build ids, versions, sha256s,
   sizes, paths that stay inside the game and aren't the cache or the marker, no two files
   differing only in case, and a slim cache made for the same build. Both run the cases in
   `desktop/siteFiles.cases.json`, so a new check's cases go there rather than in one side's tests.
3. `whyNotFollow` refuses a build that needs a newer app than this one (`minAndroid`, below), one
   made with other relay, run collector or cloud-save addresses than the app's (`RelayPolicy` would
   block them), and, **unlike Windows**, one older than the APK's own version: a newer APK the
   player installed isn't undone by a website that hasn't caught up, and its save stays writable.
   The same version from another commit is followed, both ways. `minLauncher` is the Windows
   launcher's, so the app doesn't look at it.
4. If the APK's game is that build (`build.json`), `current` goes, and the next start plays the
   APK's. If the folder in use is that build, nothing happens. Otherwise it's put together in
   `site/.partial`: the marker first, then files the APK's game or the folder in use list with the
   same sha256 (their `game-files.json`, or the marker) are copied, chunks by name, chunks the APK
   has are left out (step 1 serves them), and the rest are downloaded a few at a time. Every file,
   copied or downloaded, has to be exactly its listed size and sha256 (a chunk's name is its
   sha256's start), and is synced to the disk; a bad copy is downloaded instead, and a bad
   download stops it all. Then `caches.json` is written, the folder's renamed to `site/<build>`
   and checked as step 1 would, and `current` is replaced in one rename.
5. **Downloads wait for Wi-Fi.** On a metered network (mobile data, or a phone that can't say), the
   copies are made and nothing's downloaded, and a phone moving onto mobile data stops after the
   files it's on. A build bigger than an APK could be, or one that would leave the phone without
   room to spare, isn't started (`MAX_BUILD_BYTES`, `KEEP_FREE_BYTES`).
6. **What's done is kept.** A failure, mobile data or a cancel (a closing activity cuts its
   connections and waits for its downloads to stop) leaves `.partial`, and the next try at the
   same list keeps every file there that's still its size and sha256. One for another list is
   thrown away.
7. **It plays from the next time the game starts over**, never mid-run: once another build's
   ready, a toast says so and the menu's Restart game becomes "Restart on the latest version",
   which makes the activity again rather than reloading the page. Opening the app, Try again and
   Reopen pick it up too. The old folder, still being served, stays until then.

Offline, on a website without `game-files.json`, or with anything unexpected, it's logged
(`SiteUpdater` in logcat) and the app plays what it has. As on Windows, whoever can upload to the
website can ship code to the app's players. An installed build holds the game's scripts and the
chunks the APK hasn't, mostly the scripts, since the cache's chunks rarely change. `AppUpdater`
still offers new APKs as before, and a newer APK plays its own game until the website's past it.

**`minAndroid`**, in `game-files.json`, is `MIN_ANDROID_APP` in `desktop/version.ts`: the oldest
Android app that can play that build, by its version. An older app plays its APK's game instead.
Raise it when the game needs something from the app that apps already out there don't have, such
as an address `RelayPolicy.java` lets out or a message the page sends the app, and deploy such a
build to the website only after its APK's released. Players on older apps then play their own
release, and co-op only with players on it, until they install the new APK.

Everything that needs no device is in `SiteFiles.java`, `SiteGames.java` and `LimitedText.java`,
tested in `SiteFilesTest`, `SiteGamesTest` and `LimitedTextTest` (an install from a fake website,
what's copied and downloaded, bad and missing files, resuming, mobile data, free space,
cancelling, picking and clearing folders). `SiteUpdater` and `GamePathHandler` are only tried on
a phone.

**Google's developer verification** applies outside app stores too. Certified Android phones are
starting to refuse new installs and updates of apps whose developer hasn't registered with Google:
from 30 September 2026 in Brazil, Indonesia, Singapore and Thailand, and everywhere in 2027, as
reported in 2026 (check Google's own page for where it stands). Players can still install an
unregistered APK with ADB, or a slow opt-in in developer options. Registering, in the Android
Developer Console, takes the application ID and the release key's certificate, so make the key
first.

## Desktop

**Co-op on desktop.** The app answers every https request itself, so it only reaches a relay built
into it. Set the `COOP_URL` repository variable (Settings, Secrets and variables, Actions) to
`wss://example.com/coop`, and the release workflow builds it into the game and the launcher. It
has to be `wss://`. The app lets out only that relay, POSTs to that one collector URL if the
`RUN_ANALYTICS_URL` variable is set, and requests to the cloud-save Worker's `/v1/` if
`CLOUD_SAVE_URL` is (an https origin, `isCloudSaveRequest` in `src/util/cloudSaveUrl.ts`):
`protocol.handle` in `main.ts` answers every other https
request itself, and WebSockets are kept to the relay by the `Content-Security-Policy` header
`gameServer.ts` sends (`connect-src`). Without `COOP_URL` there's no Multiplayer.

The launcher only gets it in a new download, so players on an older one keep playing without
Multiplayer until they fetch the new zip. Don't raise `minLauncher` for this: the game still runs.
Desktop and web players share rooms only on the same build. A launcher with `GAME_SITE_URL` keeps
to the website's (Following the website); without it, a release goes out as soon as its build
does (Releases), so deploy the website from the same commit straight after.

The Windows app is a zip: `Run Escape.exe`, the Electron runtime and the game, so it plays offline
the first time it's opened. There's no installer. Unzip it anywhere and run it. It lives in
`desktop/`, apart from the game, which doesn't know it's in an app.

The Linux app is the same app as a single AppImage (`linux` in `electron-builder.yml`), x64 only:
made executable, it runs from anywhere, with saves and game updates in `~/.config/Run Escape`
(`app.getPath("appData")`). The release workflow builds it on Ubuntu (`build-linux`, under
Releases).

```
bun run build && bun run slim-cache
bun run desktop             # the app, on this build, with no update check
bun run desktop:dist        # everything a release carries, in release/
bun run desktop:dist:linux  # the same with the AppImage in place of the Windows zip (on Linux)
```

`desktop:dist` stops if `dist/caches` isn't the slim cache made for this build. It needs Node
22.12 or later (Electron does), and Electron's binary downloads the first time it's run. Dev runs
keep their saves in a `Run Escape Dev` folder, so they can't touch a real one.

| File                   | What it does                                                      |
| ---------------------- | ----------------------------------------------------------------- |
| `main.ts`              | Windows, security settings, the order things happen at launch     |
| `gameServer.ts`        | Serves a game folder at `GAME_ORIGIN`, with the headers and Range |
| `gameUpdate.ts`        | Checks for, downloads, verifies and installs game updates         |
| `gameFiles.ts`         | The plain logic: versions, picking a folder, zip paths, manifests |
| `releaseSource.ts`     | The only place that says where updates come from                  |
| `siteFiles.ts`         | The website's `game-files.json`: reading, writing, `whyNotFollow` |
| `siteUpdate.ts`        | Gets the website's build, and chooses it or a release at launch   |
| `version.ts`           | `LAUNCHER_VERSION`                                                |
| `release-files.ts`     | Makes the game zips, chunks, manifest and the changelog's notes   |
| `electron-builder.yml` | What goes in the launcher's zip                                   |

### Where things are kept

Saves and updates are under the user data folder, `%APPDATA%\Run Escape`, never beside the exe, so
they outlast the zip's folder being moved or deleted, and a new launcher zip finds them.

**Three things decide where saves are, and changing any of them loses every player's save:**
`GAME_ORIGIN` in `gameServer.ts`, the user data folder's name, and `GAME_PARTITION`, all but the
first in `main.ts`. They don't depend on the game's version, or on which folder the game's served
from.

The saves on a website and in the app are separate, as they're different origins. The Settings
screen's export and import carry one across.

### How the game's served

Nothing listens on a port. `gameServer.ts` answers the game's requests inside the app, at
`https://run-escape.invalid`, by intercepting `https` in the game's session. That looks odd, and
it's on purpose:

- **It can't be a custom scheme.** `app://` gets cross-origin isolation and `fetch`, but the Cache
  API's `put()` refuses anything but http(s) with `Request scheme 'app' is unsupported`, and the
  game keeps its cache with `put()`.
- `.invalid` can never resolve, so a request that somehow got out wouldn't reach anyone.
- Every answer needs the COOP and COEP headers, workers included, and a `.wasm` or `.js` needs the
  right type.
- `CacheFiles.ts` (a full cache, not the slim one's chunks) resumes with
  `Range: bytes=<offset>-<MAX_SAFE_INTEGER>` (see Hosting). `gameServer.ts` clamps the end and
  answers 206, with a `Content-Length` of what's left.

Interception only works reliably for one session per process, so don't add a second.

### Game updates

The launcher updates the game's files by itself, not the launcher. At launch:

1. It asks GitHub's API for the latest published release of Dynrothe/Run-Escape, with no token and
   a 5 second limit. Drafts aren't returned, so players have a release once it's published.
2. If the release's `game-manifest.json` has a newer version than the game it has, it shows a small
   window, downloads `game-<version>.zip`, checks its sha256, extracts it to a temporary folder and
   renames that to `game/<version>` in the user data folder. Then it removes older ones. When it
   can, it downloads less (below).
3. It plays the newest game folder it can run: an update, or the bundled files if those are newer,
   as they are after unzipping a newer launcher. A launcher built with `GAME_SITE_URL` plays the
   website's build when it can, and takes a release only when it can't (Following the website).

Offline, rate limited (GitHub allows 60 requests an hour per address), a bad download, a skipped
update: the game starts anyway with what it has, and `launcher.log` in the user data folder says
why. The old game stays until the rename, so nothing partway through can break it. A folder only
counts if it has the `verified.json` that's written just before that rename. The sha256 catches a
damaged download, not a bad release: the manifest comes from the same place as the zip, so anyone
who can publish a release can ship code to players.

Downloads start only from this repository's release URLs, over https. GitHub then redirects to
`release-assets.githubusercontent.com`, so redirects are checked one by one, which is why this uses
Node's `fetch`: Electron's `net.fetch` fails on `redirect: "manual"`. That means it doesn't use
Windows' proxy settings, so behind a proxy a player just gets no updates. A zip's entries are all
checked before any is written, by `unsafeOriginalName`, as JSZip tidies `../` out of `name`. The
website's build comes only from under `GAME_SITE_URL`, with no redirects (Following the website).

A release also carries the game in two parts: `game-<version>-lite.zip`, the game zip without
`caches/chunks/`, and each of the slim cache's chunks as `cache-<chunk>.bin`. The manifest lists
them (`lite`, with its sha256 and size, and `chunks`). A launcher that knows them copies the chunks
the game it's playing already has, each checked against its name, and downloads the lite zip and
only the chunks that changed, a few at a time, each checked too. When those are more than half of
the chunks' bytes (a game from before chunks has none to copy), it downloads the whole zip instead,
as one download is quicker than many. If any part of a split update fails, short of the player
cancelling, it downloads the whole zip after all, and the launcher's log says why. Launchers from
before this ignore both and download the whole zip, so it didn't need a new `LAUNCHER_VERSION`.
Either way, a game whose `caches.json` lists a chunk it hasn't got isn't installed.

The game's Cache API copy of the chunks is under `GAME_ORIGIN`, which never changes, so after an
update the game reads the chunks it had from there, and drops the ones it no longer needs.

### Following the website

A release's game and the website's can be different builds, and co-op only puts players on the
same build together (Co-op, Versions). So a launcher built with `GAME_SITE_URL` (a repository
variable, like `COOP_URL`: `https://example.com/game/`) plays the website's build instead of
the latest release, whatever its version. At launch:

1. It reads the website's `game-files.json` and `caches/caches.json`, with a short time limit and no
   redirects. `game-files.json` is written by every `bun run build` (`siteFilesPlugin` in
   `vite.config.ts`): the build id, its version and `minLauncher`, the relay, run collector and
   cloud-save addresses it was built with, and every file but the slim cache's, with its sha256.
   The chunks are in `caches.json`, which has to be for the same build. The release check (Game
   updates) starts at the same time, so a website that doesn't answer costs only its own time
   limit, and the release is only taken if the website's build can't be (`updateForLaunch`).
2. `whyNotFollow` refuses a build needing a newer launcher, or one built with other addresses than
   the launcher's: the app only lets out its own, so that build would lose co-op or cloud saves.
3. If the bundled game or an installed folder is that build already (its `build.json`), it plays
   that. Otherwise it downloads the build into `site/<build>` in the user data folder: files the
   game it's playing has (by sha256, whatever they're called) and chunks it has are copied, the
   rest are downloaded a few at a time, each checked. Nothing's played until all of it's there.
   Either way it notes the build in `site-build.json`, so that offline it plays that one, not a
   build of the same version left in `site/` (one whose removal failed, say).
4. It's served from `GAME_ORIGIN` like any other game folder, so saves, settings and the game's
   copy of the cache stay where they are.

If the website can't be reached, or has no `game-files.json` yet, or can't be followed, it takes the
release instead, and offline it plays the newest it has (`pickGameFolder`: on the same
version, the website's build wins). Only the website's build in use is kept. Skip for now, or
closing the small window, skips both: a skipped download of the website's build doesn't become a
download of the release.

It follows the website back too: a website rolled back to an older build gets the app on it. If
that's an older version, a save the newer one wrote is only read, not written, until the website
moves on (Saves).
Whoever can upload to the website can ship code to the app's players, as a release can.

**Upload the whole of `dist/`** after `bun run build` and `bun run slim-cache`, `build.json` and
`game-files.json` included. A launcher that finds a file that isn't what the list says, mid-upload
say, takes the release as it would with the website down (so a newer release is downloaded and
played, on another build than the website's), and tries the website again next launch.

Launchers from before this only take releases, so players need the new launcher's zip once. The
Android app does the same from its next APK, from the next time the game starts over rather than
straight away, and on Wi-Fi only (Android, Following the website on Android). It has its own
`minAndroid`, there.

### When the launcher has to change

`LAUNCHER_VERSION` in `desktop/version.ts` isn't the game's version. A release's manifest gives it
as `minLauncher`. **Raise it only when the game can't run on launchers already out there**, like
when it needs a newer Electron, or a change to how the game's served. Then old launchers keep the
game they have, and show a message with a button to the release page, so every player has to
download the new zip by hand. Changing `desktop/` without raising it is fine: new downloads get the
new launcher, and existing players keep working.

### Releases

`.github/workflows/release.yml` runs on every push to `main`, and stops straight away unless
`package.json`'s version has no release yet, drafts included. So a merge that doesn't change the
version does nothing, and neither does one while a draft for this version is waiting (left by a
publish cut off mid-upload, or made by hand). The Actions tab's Run workflow button
(`workflow_dispatch`) does the same but rebuilds a waiting draft and publishes it, and it only
appears once the workflow's on `main`.

The actions it uses are pinned to commits, with the version in a comment beside each. Dependabot
(`.github/dependabot.yml`) opens a pull request when one has a new release, so don't move them by
hand.

It builds on Windows, with the OSRS cache kept between runs by `actions/cache` under
`GAME_CACHE_NAME`. The release is tagged `v<version>`, with notes from that version's section of
`CHANGELOG.md`, and carries `Run-Escape-<version>-win-x64.zip`,
`Run-Escape-<version>-linux-x64.AppImage`, `game-<version>.zip`,
`game-<version>-lite.zip`, a `cache-<chunk>.bin` for each chunk and `game-manifest.json`, and
`Run-Escape-<version>-android.apk` and an APK for each kind of chip once Android releases are set
up (see
[GitHub builds and releases](#github-builds-and-releases)). The chunks bury the Windows zip and
the APK in the asset list, and GitHub can't group or reorder assets, so the notes start with a link
to the zip, the AppImage, and the APK when it's built. The notes are written before anything's
uploaded, so the `publish` job links the names it uploads: a renamed file fails the upload rather
than leaving a dead link.

The AppImage comes from `build-linux`, on Ubuntu beside the Windows job: the same steps (tests
included) from the same commit, so its game has the same build id, then `desktop:dist:linux`. It
uploads only the AppImage: the game zips, chunks and manifest are the Windows job's. The release
waits for both, so a failed Linux build means no release at all, as a failed Windows one does.
electron-builder names an AppImage's arch `x86_64`, so `electron-builder.yml` writes `x64` into
its name itself.
**The `publish` job publishes the release, and players get it from then on**: the Windows and
Linux apps and the Android app take it the next time they open, unless they keep to the website
(Following the website). `gh` uploads the files to a draft and publishes that once they're all up,
and deletes the draft if an upload fails, so a release is never out missing files. The tag only
exists once it's published. Co-op rooms only take players on the host's build, so until the
website is deployed from the same commit, app and website players can't play together: deploy it
as soon as the workflow's done. A version needs its own section in `CHANGELOG.md`, or the build
fails.

The app isn't signed, so Windows shows a SmartScreen warning the first time it's run (More info,
then Run anyway). Unzip it first: running it from inside the zip fails.

## Code

```
src/game/
  content/  enemies, weapons, passives, items (gear, utility, caskets), armoury (what each piece
            of gear upgrades into), power-ups and thralls, random events, characters, shop, maps
            (arena, spawn, difficulty) and their waves: plain data with cache ids; unlocks
            (what each map's tasks bring in); quests (what each asks for and pays); combatTasks
            (Combat Achievements: tasks, tiers, coins and rewards); hard (hard
            mode's numbers); raids (a raid's rooms, points, supply chest, teleporters) and theatre
            (the Theatre of Blood's bosses)
    fun/    the fun maps (endless, random bosses) and their players: outfits, chat, shots
  core/     the game in plain TypeScript (no DOM), tested with vitest
    Sim.ts            fixed 20ms tick: movement, enemies, spawning, weapons, pickups, power-ups,
                      levels
    BulletPool.ts     a boss's bullets, in flat arrays: hundreds at once, no allocation in the tick
    world/            ArenaGrid (collision + heights), Collision (circle vs tiles and walls),
                      FlowField (Dijkstra from the player, how hundreds of enemies find a way),
                      FlightGrid (the terrain walls that stop what flies: blocked floor that
                      isn't liquid, and solid clumps too big to be a tree). A grid works out
                      once, as it's made, which steps out of each tile are allowed (`Steps`,
                      for flow fields and straight walks). Sim makes the FlightGrid with the
                      map when anything on it flies (`hasFliers` in content/maps.ts), since
                      making it takes a while
    SpatialHash.ts    enemies (and piles of remains) by cell, for what's near: flat arrays over
                      the arena, kept from tick to tick. It goes by middles, so an attack
                      that hits what it touches uses Sim's queryTouching, which also looks
                      at the few big enemies (radius over 1) out of the cells it searched
    lockstep.ts       co-op's frame events, applying them, and the check that copies agree
    fmath.ts          trigonometry that every browser works out the same, for co-op
    Upgrades.ts       level up choices
    Loot.ts           what's in a casket, the inventory
    CombatTracker.ts  follows a solo run's Combat Achievements from outside the sim: it reads the
                      sim and each tick's events, and never writes to them; says where each task
                      has got (under way, done, or failed and why) for the HUD and pause menu
    save.ts           versioned save with migrations, shop, unlocks (maps, and the adventurers
                      and items earned by tasks), the gear found and the Armoury's upgrades,
                      quests (and the kills and caskets they count), and LocalSaveStore (the
                      save in localStorage: see Saves)
  scaperune/ maps that aren't in OSRS: a seeded generator, recipes, prefabs cut from the real world.
            Dev-only but for the recipes in maps/shippedMaps.ts, with a temporary Map generator
            button on the dev server's title screen. Its CLAUDE.md is the guide to making one
  client/   GameClient (run flow, camera, input), GameView (3D actors + 2D overlay),
            BossFightView (a phased boss's ground marks, bullets and entrance),
            GameAssets (what gets baked), GameStore (state for the React UI, and the HUD's
            numbers apart from it), SaveLock (one tab saves at a time), DamageMeter (each
            weapon's damage a second for the HUD's damage panel), Minimap
    coop/     CoopLobby (the relay connection and the room), CoopRun (a run's lockstep, host or
              guest), protocol (the messages)
  render/   GameWebGLRenderer (the map viewer's renderer with the game's passes), CameraRig
  ui/       React screens and HUD, ChestModal (the casket opening), EventModal (a random event's
            offer), ItemIcon (an item's model, an interface sprite, or a loc's model from
            above), useSpriteFrame (a sprite's frame at its own size), CentredIcon (an icon cut
            down to what's drawn and set in the middle of a square, so a column of different
            icons lines up: the casket's comparison), DescriptionButton
            (hover, focus and hold descriptions), LoadoutCatalogue (the Armoury's Weapons and
            Passives tabs), CountryFlag (a co-op player's flag), SoundOrb (the sound's on or
            off), RsCheckbox (a checkbox drawn as the client's: its sprites on a real
            checkbox, `CHECKBOX_SPRITES`), CoopScreen (the rooms, the lobby, the party in a run),
            CoopChat (co-op's chat, in the room and in a run),
            formatCompact (short numbers like 9.5K and 1.2B, for the damage panel)
  client/GameTouch.ts, ui/TouchControls.tsx, ui/Mobile.css   touch screens (see Touch screens)
  client/GamePad.ts, ui/PadHint.tsx                          controllers (see Controllers)
server/     coop-relay.mjs: co-op's rooms, and passes each run's frames between its players
  coop-checks.mjs  both relays' checks on a run's frames
  coop-chat.mjs    both relays' chat: what a line can be, and how often
  cloudflare/  the same relay on Cloudflare Durable Objects, each room near its host (README.md)
src/mapviewer/webgl/actor/   actor renderer: baked animation frames drawn anywhere in the world,
                             any number of them, one multi-draw per segment and pass (without
                             multi draw, one instanced draw per frame of an animation)
src/mapviewer/worker/        RegionDataLoader (collision and heights for the whole arena in one
                             scene build), ItemIconLoader (inventory icons drawn like the client),
                             NpcHeadLoader (a monster's chathead, fitted to its picture)
                             SoundLoader (sound effects synthesized off the main thread),
                             SpriteDataLoader (interface sprites, like hitsplats)
src/rs/audio/               the client's sound effect synth: instruments, envelopes, filters
src/rs/model/player/         player models from identity kits and worn items
```

### Results screens

A finished run's results are `ClassicResults` (`ui/results/ClassicResults.tsx`); `ResultModal` in `ui/GameUi.tsx` shows it. The screen takes the shared `{ ui, client }` `ScreenProps`, and uses `ResultNotices`, `resultUnlocks` and `ResultButtons` (`ui/results/shared.tsx`, with the raid chest and the Tombs' board) so unlocks and Retry/Back behave as before.

The classic screen has up to three tabs (`TabBar`, `ui/TabBar.tsx`): Summary, the player's stats
beside the run's totals and bosses; Combat, `CombatBreakdown` (`ui/CombatBreakdown.tsx`) for the
player whose page it is; and Unlocks, only when the run unlocked something. `resultUnlocks` gives
its lines, the yellow ones (records, Act II's extras won, maps, adventurers, items, the Collection
log's and the Armoury's new entries, quests and Combat Achievements), and the tab shows how many
(`TabDef.count`) with the Collection log's book for its icon (`TabDef.objId`), so it isn't missed.
Over the tabs, `ResultNotices` keeps the party line, the Tombs' board, the raid chest and the grey
notes on what didn't count or came to nothing.

The open tab's page (`.ui-result-page`) is what scrolls, between the notices and the buttons, so
the buttons stay in view. Everything else in the panel keeps its height, and the rule that does
that has to leave the page out: a phone's panel clips what doesn't fit (`Mobile.css`), so a page
kept whole pushed the buttons out of reach after a win with a few notices. On a phone the page
keeps a few rows; when what's over the tabs doesn't leave room for them, the whole panel scrolls
instead. A quest's or task's coins sit on the middle of the line without making it taller, so the
Unlocks page has padding at either end for the coins that stand out of its first and last lines.

The pause menu's Combat tab is `CombatReport`, in the same file as `CombatBreakdown`, a fight report
laid out for it alone (totals as tiles, damage mix bar, ranking, bestiary); the two read the same
`CombatView`. Co-op's pause menu has a Party tab: the host's kick buttons, then Party stats, each
player's results so far behind the results' arrows (`PlayerStatsNav` and `PlayerStatsTable` in
`ui/PlayerStats.tsx`, shared with `ClassicResults`) over their `CombatBreakdown`. It reads
`GameClient.getPartyStats` once a second while it's open, as the Combat tab reads its view, not
through the HUD's numbers. Its DPS is the results' average over each source's active time, not the
damage meter's recent window.
The monsters killed are shown as their chatheads: `EnemyHead` (`ui/EnemyHead.tsx`) gives
`NpcHead` (`ui/ItemIcon.tsx`) the monster's NPC and its framing, `iconCache` asks for it, and
`NpcHeadLoader` draws it in a worker from the NPC's head models (its body for an NPC with none),
fitted by where the faces land. A monster drawn as a player (the fun maps') has no head. New
monsters need nothing: `slim-plan.ts` loads every enemy's head, framed as the game frames it.

Each monster's framing is in `content/portraits.json`, by enemy id, holding only what differs
from the game's own fit (`content/portraitConfig.ts`): the chathead, the whole body or one of the
NPC's models (`model`), posed by a sequence (`seqId`, `tick`), mirrored (`mirror`, the model
alone, seen by the same camera), and the camera turned (`yaw`, `pitch`), zoomed (`zoom`) and
moved (`offsetX`, `offsetY`, in the picture's pixels). The offsets and zoom are in view space, so
zooming never moves the picture, pitched or not. They were set by eye with the editor on the
`feat/portrait-editor` branch (`?portraits` there). A framing that picks a body, a model or a
sequence uses more of the cache, so deploy it with a new slim cache.

The pause menu's tabs are Loadout, Combat, then Quests when there are any and Party in co-op
(`PauseModal`; Quests has the Combat Achievements a solo run follows under its quests, in
`PauseQuests`), and its Collection log and settings are buttons at the bottom, beside Give up and
Resume, each one's page replacing the open tab (`PAUSE_BUTTON_PAGES`; the button goes back to the
tab it came from, through the other's page too). Those four buttons are one
kind (`.ui-pause-action`): as wide as each other, an icon beside each name (`PAUSE_TAB_SPRITES`,
the Collection log's item), two by two on a phone. The menu opens on the tab it was left on, and
each tab keeps how far it was scrolled (`lastPauseTab` and `lastPauseScroll`, module state: this
page's, not saved). The window is a dialog (`useDialog`, modal
except in co-op, whose run goes on behind it), and Give up asks first (`useConfirm`), offering
Restart beside it in a solo run (`GameClient.restartRun`: the run's given up and banked as Give
up banks it, then started again from its beginning; a fight of the Forgotten Four's is retried
as the results' Retry this fight, so the try counts). The Loadout
lists the hero's active effects (`HudView`'s `buffs`) and, on a map with blessings, those in place
of passives (`×level`); the Combat tab ends with the run's recent messages (`UiSnapshot.toastLog`);
the settings page (`PauseSettings` in `GameUi.tsx`, styled as `.ui-ps`) is in sections, each under
a `.ui-ps-heading` with the client's Settings icon for it (`SETTINGS_SECTION_SPRITES`, in
`getGameSpriteIds` for the slim cache), and every setting is a card whose edge follows its toggle
(`--ui-state-*`, the quests' red and green: use those for an on, off or under-way colour). A new
setting goes in the section it belongs to; one with a toggle gets its edge by itself (`:has`). The
title's Settings panel (`SettingsPanel`, `.ui-settings-cards`) is laid out the same way, with the
same `SettingsSection`s, and adds what only it has: the save first (its export, cloud save and
unreadable saves), the menu's camera and screen shake under Display, Share run stats under the run
and Co-op flag under Co-op. A setting in both goes in the same section in each. A volume's slider
(`VolumeSetting`, its sums in `ui/volume.ts`) moves in whole percents and, with Shift held, a tenth
of the pointer's way, to a tenth of a percent (GameAudio takes any level from 0 to 1). A language's
flag is its `LANGS` entry's `country`, from co-op's `FLAG_FRAMES`. A weapon's stat cells
keep their English (`SlotStatView.english`) so their icons show in any language. The panel has one fixed height for every tab
(`.ui-pause`), and the open page scrolls inside it. The Quests tab (`ui/PauseQuests.tsx`) is a card
a quest: its icon is an item from `content/questIcons.ts` (a new quest needs an entry, a test
checks, and `slim-plan.ts` keeps it), and a kill quest wears the Slayer skull
(`SLAYER_SPRITE_ID`), with its enemies' names in the tooltip (`QuestTrackView.enemyIds`). The
icon and the reward square sit on the client's stone slot (`STONE_SLOT_SPRITE` through `useStoneSlot`, drawn at its own
size and used as a `border-image`, so it's in `getGameSpriteIds`), and the reward square shows
the coins (`QuestTrackView.coins`) or, with `unlockObjId` set, that item and "Unlock" (no quest
sets it yet). The Loadout's worn equipment slots use it too. A
weapon's Damage line wears its kind of damage as its icon (`SlotView.kinds`, from
`getWeaponDamageKinds` in `weapons.ts`: its style, then poison for venom and burn for burning
ground, the extras after the name), the same icons as the Combat tab. The Loadout (`ui/PauseLoadout.tsx` and `.css`)
has weapon and passive cards on the left (with free slots, and a weapon's evolution:
`SlotView.evolution`) with the hero's stats under them, and at the right every gear slot with the
active effects under it (one column on a narrow window: cards, equipment, effects, stats).
What only the menu shows (a slot's `kinds`, `examine`, `form`, `statLines` and breakdowns, worn
gear's `lineBreakdowns`, `statRows`) is built only while it's open: `updateHud`'s `details`,
and the HUD under a run, rebuilt every `HUD_INTERVAL_MS`, goes without.
The stat rows are `HudView.statRows`, made by `getStatRows` (`client/LoadoutViews.ts`): a new stat
needs a group there (a test checks that all are in one). The tooltips on those numbers are
`BreakdownView`s (`client/BreakdownViews.ts`), and their `about` (`content/statLore.ts`) is what the
number means, how it's worked out, where more comes from (read off `PASSIVES`, `CASKET_GEAR`,
`UTILITY` and `SHOP_UPGRADES`) and how far past its base it is. A new stat needs its words in
`STAT_LORE` there (a test checks), and a new weapon stat label one in `WEAPON_LORE`; both land in
`locales/en/gen.json` through the extractor, in English only. A weapon that can evolve shows the
passive it still needs beside its square (`EvolutionBadge`).

Every section of the pause menu's pages starts with the same strip, `.ui-loadout-heading` (a name and,
at the right, a count): use it for any new section, and don't box the section. The Loadout draws
the equipment screen's Weapon and Ammo squares locked (`LOCKED_GEAR_SLOTS`), and the hero's revives
(`HudView.revives`, `getRevivesView`: the ring's and, in co-op, what teammates can still do, with
the teammates they've revived; none left is the red last stand). The Combat tab's tiles carry what armour
and Lil'viathan's bubble blocked (`Hero.damageBlocked`, only written, never read by play) and the
revives (the last stand says it means no revives left); its weapon ranking gives the top two a medal (`rankMedalCount`: only the best with four, the top three past four) and the worst a
plank in place of its number, the star and the plank with a joke each in their tooltip (`combat.rank.*`, one picked when the tab opens), and each tile a tooltip of what it counts (`combat.tip.*`) (`CombatReport`), and each weapon's row has the tooltip its Loadout square has, with its
evolution's recipe when the player knows it (`DamageView.about`, from `getWeaponAbout` in
`LoadoutViews.ts`, filled only for the pause menu: the results' rows go without). A weapon's Damage tooltip ends with its real hit (`getRealDamageLines`, from `Sim.weaponDamageFactors`,
which reads the same factors `getEffectiveLevel` and `damageEnemy` multiply by: keep them together),
and each line wears the icons of what gives it (`BreakdownLine.icons`, from `StatSource.iconObjId` and
`iconSpriteId`, which `Sim.getStatSources` fills in: a source with no icon shows none).
Recent messages are `PauseChat`: `GameStore.toast` keeps each with the
run's clock and who said it (`toastSource`, set per sim event in `GameClient.handleEvents` from
`EVENT_TOAST_SOURCES`, and `player:<name>` for a teammate's).

Every number on the Loadout can have a tooltip that says how it got its size (`BreakdownTip`,
`ui/BreakdownTip.tsx`, on the mouse over, a focus or a tap), made of a `BreakdownView` (`GameStore.ts`):
parts, each in the colour of the rarity it was taken at. `client/BreakdownViews.ts` builds them: a
weapon's stats from `weaponStatSteps` (`content/weaponStats.ts`: level 1's value and each level's
change) with the damage bonus the picks' rarities gave, a passive's picks, worn gear's base and
upgrades, and each of the hero's stats from `Sim.getStatSources`. It and `updateStats` both go
through `Sim.eachStatPart`, so a new part of the stats goes there and its tooltip comes with it. The rarity of every pick is written by `Sim.apply` into
`Hero.upgradeQualities`, by weapon and passive id; it's only written, so it's in no hash. A
starting weapon's levels, and a weapon an evolution made, have none (uncoloured). What heals on a
hit says when too: `getHealChanceLines` (the amulet's chance, its `BLOOD_FURY_HEAL` and its
once-a-second roll, for the stat and the piece) and `getLifestealStat` (a weapon's `lifesteal`), so
a new way to heal on a hit needs a line there.

The pause panel keeps its buttons (Give up, Collection log, Settings, Resume) in view: it's a flex column whose
page (`.ui-pause-page`) takes the room left and scrolls inside it, never shorter than a minimum
that shows the main items. Only a window shorter than the title, tabs and that minimum scrolls the
whole panel. The Loadout tightens to the room its page has: `useFit` (in `PauseLoadout.tsx`) draws
it at the roomiest and, while its page still scrolls, tries a tighter one (smaller icons, then the
gear as a grid of squares, then the empty slots left out); what still doesn't fit scrolls in the
page, and nothing is scaled down. It starts again from the roomiest when the window or what's in it
changes. Empty slots (`EmptyCard`, an empty gear row) show a dashed square, what the slot is and
where one comes from. An evolution is `EvolutionBadge`: a square with what it makes and a count of how
many of what it takes are there, and `RecipePanel` as its tooltip (`BreakdownTip`'s `content`),
laid out as a make menu is; only weapons have one, not passives. A `BreakdownLine` whose parts
say what they're of (`BreakdownPart.label`, "Level 7") or that has several is a list, a row for each
level up and never joined up (an endless run has a pick for every level, hundreds): the lines scroll
under the head with the mouse wheel, the arrow keys or a finger. The Loadout marks an evolved
weapon (`SlotView.evolved`: a violet frame and a star) and a finished item (last level, no
evolution, not endless: `.ui-loadout-card-final`, all CSS: the glowing edge, the bracketed corners
(`.ui-loadout-corners`), the embers, the MAX badge (`MaxBadge`, a plate) and `Glow`, motes of light
over the icon). The mouse over an item's icon shows `ExamineTip`: its name, an examine text from
`content/examine.ts` (`WEAPON_EXAMINE`, `PASSIVE_EXAMINE`: a test needs one for every weapon and
passive, of four lines at most; they're in `locales/en/items.json` as `.examine`, and the extractor
writes them), and where it stands (`SlotView.form`, from `getWeaponForm` and `getLevellingForm`:
best form, ready to evolve, can evolve, evolution not unlocked yet, or still levelling). A weapon that circles the hero (`orbitObjIds`) has `SlotView.orbit`, the runes
now in the circle, and `SlotIcon` draws them all in one icon (the HUD's slots too). An item in a
square can't leave it: icons are sized to fit and the squares clip.

### Damage by type, kills by monster

Each `Hero` keeps its damage by kind (`damageByKind`) and kills by enemy id (`killsByEnemy`), for
the Combat tabs; `getRunStats` copies them, and `RunStatsViews` turns them into `DamageKindView`s
and `KillView`s. `Sim.damageKind` decides a hit's kind as it lands in `damageEnemy`, from the
damage source: a weapon's by its style (`getWeaponStyle`), venom (`damageEnemy`'s `poison`) as
`poison` and a weapon's burning ground (`stepFires` sets `burning`) as `burn`, even though both
still count as their weapon's damage by source. Then `recoil`, `powerUp` (the cannon, thralls),
`item` (a utility item, like chinchompas), `arena` (`ability:` and `court`, the fight's button and
its arena turned on the boss) and `other` for the rest (an enemy's blast catching its own pack, a
floor's burns, Het's beam). The kinds, their names and their cache icons are in
`content/damageKinds.ts`; a new kind needs its `combat.kind.<kind>` and `.desc` keys in `ui.json`.
Kills by enemy count a boss's co-op copies once, as `enemyKills` does.

A loc blocks only the ground its model stands on (below about waist height, from
`RegionDataLoader`), where that opens no way that couldn't be walked before. `ArenaGrid` shrinks a
loc that stands on its own to it, a signpost to its post. Locs that share a tile, like the God
Wars entrance rock and its base, are a stack, and shrink together to the ground they all stand on,
on the sides of their tiles that face open ground. Either way the open ground round them has to be
one piece, walls counted, so nobody gets round the end of a fence. A loc with no model to go by
keeps its tiles, as does a stack with one, or with one that draws nothing; so do a stack's tiles
with walls or blocked floor on them, or another blocker beside them.

Empty worn-equipment slots use the cache's equipment silhouettes (`GEAR_SLOTS.iconSpriteId` in
`content/items.ts`), drawn by `ItemIcon` given a `spriteId` and no item. They are in
`client/GameAssets.ts`'s `getGameSpriteIds`, so `scripts/cache/sprites.ts check` and the
deployment's slim cache cover them too. Equipped slots still show their item's model; small phones
still hide the gear row.

The sound has an orb like the client's, at the minimap's upper left where the client's hitpoints
orb is (under the pause button on a touch screen, which has that place), and at the title
screen's top right (`ui/SoundOrb.tsx`): the client's orb frame and an orb's fill, the Music tab's
harp in its circle, and cloud save's "no" sign over that while the sound's off
(`SOUND_ORB_SPRITES` in `content/titleIcons.ts`, in `getGameSpriteIds` too). The frame's wider
than an item icon, so it's drawn at its own size by `ui/useSpriteFrame.ts`, as a flag is,
rather than by `ItemIcon`. The harp (33x36) is taller than the orb, and no smaller music
sprite turned up in the cache, so it's drawn smaller, pixelated to keep its strings. Its plate
has M for the keyboard (`KeyHint`), and nothing on a touch screen or a controller, which have no
key for it. On the title it comes after the menu in the page, so Tab reaches Singleplayer first.
Pressing it turns the sound off or on. In a run, M and the orb say which way it went in a toast
that replaces the last one; the sound setting doesn't, as it shows that itself
(`GameClient.toggleMute`'s `announce`).

Changes to the map viewer itself are small: the game subclasses its WebGL renderer, a few decoders
learned the rev 241 and 242 opcodes, the map loader can take extra map squares as plain data
(`src/rs/map/CustomMapFileLoader.ts`, from ScapeRune), `src/rs/config/loctype/LocOverrides.ts`
gives a ScapeRune map a loc a different model or size, and two bugs were fixed (floor collision missing on the edge of every
map square, and a resize during loading leaving the 3D view in a corner). `?viewer=1` still loads
map squares its own way (see below).

Karamja's blocking Jungle plants (`JUNGLE_PLANTS`) and the Barrows' swamp Plants (`BARROWS_PLANTS`)
have low wooden bases, made from the cache's Tree stump (loc 1354, model 1635), to tell them from
passable foliage: Karamja's loc 1398 even shares its model with a "Plant" (loc 1390) you can walk
through. The Jungle plants get one wherever they stand. The Barrows' Plants are generic, standing
all over the world (Kourend, Varlamore, Lumbridge, Slepe beside it on the Theatre of Blood's map),
so they only get one in the Barrows arena's squares. The Wilderness arena's blocking Skeleton and
Bones locs get the same bases, sized to the bones even when they span several tiles.
`src/mapviewer/webgl/loc/SceneryBarriers.ts` adds them to the static render list in `SdMapDataLoader`,
not to the scene or cache definitions: collision, pathfinding and the minimap stay unchanged. It
copies the stump model, scales it to sit under the scenery (at most a tile wide for plants), keeps
one copy for each size in a map square, and fits each to the terrain. A plant still blocks out to
its leaves, past the base. Locs with `clipType` 0 get none, and animated or transforming locs
never reach the list (`getSceneLocs` keeps them as entities). Without the
stump model it logs an error and draws no bases, rather than failing the map square. Keep this
decoration separate from `RegionDataLoader`'s footprints and `LocOverrides`. The slim cache's map
pass runs the same loader, so it collects the stump model by itself.

Braziers drawn by the game (`ColdRule`, including Frozen remixes) also need collision outside the
map's scenery. `Sim.syncBrazierCollision` gives `ArenaGrid.setObjects` their footprints, including
fractional tile positions. This run-local layer blocks walking and pathfinding, not projectiles,
and co-op's movement prediction reads the same grid. It is cleared before a new run places its
remixes, and while the braziers are hidden in the Shadow Realm. Returning restores them and moves
anyone on one (but a ghost or a flier) to free ground. The map's own collision and fallen floor
stay separate. The simulation bot targets open ground beside a brazier, not its blocked middle.

The main thread and every worker decode the cache's tables for themselves, so they're kept small:
an index's reference table is decoded the first time something reads the index, into flat arrays
(`ReferenceTable`); a group's files stay in one array (`Archive`), so a file's data can be part of
a bigger buffer (mind its `byteOffset`); and `MapViewer`'s loaders are made the first time they're
used. The game's main thread only needs the textures, the seqs of animated scenery and the map
index, plus the locs when a ScapeRune recipe runs.

### Boss fights as data

A boss's fight is in its `BossDef` and `BossAttackDef`, with no boss named in `Sim.ts`. The Nightmare
(`content/nightmare.ts`) is built from these, and any boss can use them:

- `BossDef.intro`: the player's safe, the screen goes dark, what's left runs for the map's edge and
  is gone, and the boss rises. `alone` stops the waves until it's dead. `atMiddle` rises it at the
  middle of the map's `bossArena` with the players stood `distance` south of it (Phosani's), and
  `holds` roots them until it's over: `Sim.introHolds`, which the movement rules and co-op's
  prediction take like a hold. A boss's cooldown doesn't run while it rises, so the grace after an
  entrance is set as it rises: a second, or none after `holds`.
- `BossDef.phases`: a shield, then totems in the corners, then a blast for a share of its hitpoints.
  Only the shield takes hits, in `damageEnemy`. Totems are enemies that can't die: their hitpoints
  are the charge they still need, and `shieldEnd` is `Infinity` while they can't be hit, which keeps
  weapons off them. With the shield down the boss is off them the same way, and a projectile flies
  on through it with no blocked splat (`stepProjectiles`), so nothing of the player's registers
  on it until the totems have blasted.
- Attack kinds `pattern` (rings, spirals, aimed spreads), `ground` (marks that land, or stay armed;
  a `ring` of marks is round the boss unless `around: "player"`, as Phosani's claw on the player
  has), `quarters`, `surge` and `mark`, and `phases` on an attack for when it's used.
- The bullet hell's own tools (Phosani's Nightmare): `chain` uses an attack again straight after,
  with its own windup, a lane or spots picked afresh each time; `toMiddle` leaps the boss to the
  arena's middle as it begins (a `quarters` attack's lines cross there, placed where it will
  stand), with its `leash.jump` if it has one, the windup then running from when it's up
  (`leapToMiddle` returns the spot and the jump's ticks, and `stepLeap` goes on to the windup's
  animation), and the view flashes the quarters that will hurt red for a second as the flowers
  first appear (`flashQuarters`, a colour overlay); `QuartersDef.during` has
  it stand among its flowers using only those attacks at its own interval; a `pattern`'s `gap`
  leaves a way through a ring that turns with it, and `track` re-aims a spread's every volley.
- More of them, from the bullet hells she's modelled on: `gapAt` puts a ring's gap on the player or
  away from them (Hush's ring with the gap at Isaac); `mirror` fires each volley again mirrored
  about the aim, so the two turn opposite ways (a sweep's arms open like scissors, a spiral winds
  against itself, as Doremy's do); `speedUp` quickens each volley so rings catch each other up
  (Sparen's stacks); `around` fires a ring in from a circle round the player (Doremy's Ochre
  Confusion); and `follow` on an attack names the one that comes delay seconds after it's fired,
  through whatever's in the air (Rumia's slow rings and then an aimed volley). `summon.distance`
  puts summons in a ring that far out, and with `summon.thrown` they fly out of the boss to spots
  that far off in random directions (`Enemy.flung`, drawn in an arc by the view), shielded until
  they land. An enemy with `hatches` is gone after its seconds with its `into` out where it stood
  unless it's killed first (counted from landing, when thrown), `objId` draws it as an item's
  model with nothing to animate (Phosani's eggs are the Parasitic egg, baked as an `obj` under the
  enemy's key), `healthBar` keeps its bar over it from the start, and `solid` has the player give
  way instead of pushing it (as what can't move already did). A boss faces down its lane from the
  moment a `surge` is picked until the charge is done, and totems face the arena's middle plus
  `totems.yawOffset`, since The Nightmare's totem model has its scroll three-quarters of the way
  round from its yaw (the crowd code leaves their yaw alone). A ground attack's `grab` plays its
  `middleSpotAnim` out in full where each mark lands (an `Effect` with `fitRadius`, which the view
  scales to), instead of the faint warning just vanishing: the warning is a frame of the hands up
  (`GRAB_WARNING_TICK`) held still at `GRAB_WARNING_ALPHA`, as wide as the mark (`fit` 1), kept
  until the real hands have risen into sight (`grab.up.from`), and the mark only hurts from then
  until they sink (`up.to`), so what's drawn is what's hit; Phosani's marks are 0.75 tiles, near the
  real fight's one-tile hands, with more to a ring. The mark stays up for the grab's seconds (`GroundHazard.grabEnd`)
  and hurts each hero once who steps in meanwhile (`hit`), and the boss's `channelEnd` runs to
  the end of the animation, so a chain's next round waits for the hands. `leash.jump` has a leashing boss play a down
  animation where it is and an up one where it lands (`BossState.leap`), doing nothing else
  meanwhile, and never between a `chain`'s links or before a `follow` (a charge ends at the far
  edge and its next lane is picked from there; a leash then had her sink, come up by the player
  and snap back to the lane). A bullet is drawn no smaller than its hit radius, whatever its
  `scale`, so a miss that looks like one is one. The view shows a surge's lane for its first second only, and a grab mark is its hands
  alone (no outer model), faint until it lands. The Nightmare's NPC ids are
  several models on two skeletons: her real absorb (8604) and pit rising (8610) are on the other
  one (npc 9431's) and tear her usual model apart, so `nightmare.ts` uses her summon for the
  absorb and 8594 for a charge's wind-up, with 8607 and 8609 (npc 9432's) as her sink and rise.
  `scripts/cache/find-npc-seqs.ts` lists what each id's skeleton can play. `hintArrow` on an enemy has `BossFightView` draw the cache's
  hint arrow sprite (`HINT_ARROW_SPRITE`, `headicons_hint`) bobbing over it, or an arrow at the
  screen's edge when it's off the screen, as the totems get.
- `Sim.bossArena` is the square all this goes by: `MapDef.bossArena`, or the whole map. Nothing's
  sized by hand, so she fights on any square.
- **Arena fights** (Justiciar Zachariah, `content/zachariah.ts`): a boss whose room is the weapon.
  `MapDef.features` (`ArenaFeatures`, world tiles) is what its attacks read off the map: a
  `checker` of cells, `pillars`, bolt `rows` with their statues, `knights`, `fires`, a `dais`,
  `rise` (where an `atMiddle` boss rises instead of the square's middle) and statue groups. A
  recipe exports them map-local, and `moveFeatures` (`core/arena.ts`, plain arithmetic the sim
  and the view share) takes them to the world. Each piece is a field with nothing changing
  without it:
    - `BossPhasesDef` without `totems` goes by hitpoints: `phases[i].until` (an even split
      unset), a `threshold` pause (`stage: "hp"`, `passThreshold`, `stepThreshold`) and death at
      none; `status` and `message` per phase, `ambients` (more timers, ground marks or cycles too),
      `confine: false` to let the player off the `bossArena` (and `Sim.confinedToArena`, which
      co-op's prediction reads).
    - Swings: `line` (a strip the way it faced; `line.track` turns it after the player for the
      start of its windup, `Sim.trackLine`, and the view draws it from `BossWindup.dirX` each
      frame, so it follows), `cover` (spares whoever's in a pillar's
      shadow from where it's cast, `inShadow`; the view lights the arena and draws the shadows'
      soft outlines, `shadowOutline`, the same shapes; with `outside` its feet are safe too, and a
      `radius` short of the arena is as far as it sees, the view's wash stopping there: Duke
      Sucellus's gaze, whose columns are all in front of him). Blasts: `square`. Projectiles: `wave` (through everyone, once
      each), `boomerang` (out and back, once each way), `from: "knights"`, `onHit` (drag, bind with
      `player.frozen`, and the boss's next attack; `Hero.drag`), `lookId` (drawn as an NPC).
      Patterns: shape `rows`, `delay`, and `pillars`, which cuts a straight bullet's life where it
      meets one as it's fired, so a bullet in the air costs nothing more. Ground: the `checker`
      spot shape (square hazards, `GroundHazard.half`) and `alpha`. `cycle`: a rhythm of the
      map's fires (`cycleStage`), as an ambient.
    - A map can't play a placed loc's animation on demand (a map square bakes each loc with its
      own animation), so the statues an attack animates are drawn by the fight and left out of
      the map (`Placer.standIn`, which `owlsCourt.ts` uses): `statues` names the loc and its animations, the
      sim's `statueSeq` events say when each starts, and `BossFightView.drawStatues` draws them
      still until then. A loc bake takes `seqs` for that (`getStatueModelKey`).
    - `BossDef.look` gives the shared fight screen its own colours (`edge` and `vignette` can be
      `null`), and `lean` has the camera lean towards the boss. A raid's boss rooms don't lean
      that way: the camera moves north only as far as keeps the boss and its overhead prayer below
      the boss bar, and not at all for a boss more than `RAID_LEAN_MAX` tiles' lean off
      (`GameClient.getRaidRoomLean`). `MapDef.fight.strikeReach` keeps a
      strike to its targets within that reach, and the boss bar says when it's out of it. An aura
      ignores it: there it's only the ring, the boss bar's "Out of reach!" and the bot's spacing,
      so keep it the aura's radius. `MapDef.fight.stats` adds to the fight's adventurer's stats
      (the Awakened Whisperer's: `auraArea`, Shadow Burst wider, to reach her from outside her
      lash).
    - Fighting back: `BossDef.guard` drops the boss's guard for an attack's `opens` seconds when
      it misses everyone (a swing, a wave or boomerang, a surge that crossed, `stepSurge`)
      (`dropGuard`: `BossState.exposedEnd`, every hit doubled in `damageEnemy`, a reach-limited
      strike fired at once), and stuns it (`stunEnd`: `stepBoss` does nothing, the stars over
      it) when its arena's attack with `turns` catches it (`boltsOnBosses`, `landHazard`,
      `stepThrough`) or a `line.dash` lunge ends in a pillar (`BossState.dash`, `stepDash`), with
      its sounds as it drops; after a stun, `stunGrace` seconds when nothing stuns it
      (`BossState.stunGraceEnd`). The view tints a boss whose guard's down gold. A phased boss
      with `barPerPhase` shows each phase as a full bar (`getPhaseBarFraction` in `GameClient`).
    - A boss attack's `strikeAt` times its animation to land with it: held on its first frame
      (the blow drawn back) until it's that far from landing (`BossWindup.seqTick`,
      `Sim.playWindup`). Players held for an entrance with `BossIntroDef.faces` face the boss
      (`Sim.introFacing`, the movement rules' `faces`).
    - A checker's cells can hurt only within the circle drawn on them (`GroundPatternDef.round`),
      and a `boomerang` with `toEdge` flies to where its line leaves the `bossArena`
      (`Sim.throwReach`, `boxExit`), which the view's line uses too. A boss fight's HUD and
      touch screen have no item bar. Results played on your own, a boss fight's or any other's,
      have a button to go again (`GameClient.retry`).
    - `MapDef.fight.ability` (`FightAbilityDef`) is the fight's own button, and `TombsDef.ability`
      the raid's (`Sim.ability` reads either; in the Tombs it lands on the path's boss, or the
      Wardens' second- and third-phase Warden, and `damageShare` hits for a share of its
      hitpoints with no bonuses, so it scales with the raid level and the party): `Sim.useAbility`,
      through co-op's actions (`CoopAction` `ability`), on Space, a pad's bottom face button in a
      run (`RUN_KEYS`), and `ui/AbilityButton.tsx` on the HUD and the touch screen. A press that
      can't go off yet is held a moment (`Hero.abilityHeldUntil`, `stepHeldAbilities`), and
      `openReach` is its reach while the boss's guard is down. Its damage
      is `ability:<id>` for the run's stats; what the arena did to its boss is `court`. It
      lands on the boss on the bar, or with two final bosses up (the Scarab Mages) on either
      (`abilityBosses`): one with its guard down first, then the nearer (`abilityTarget`).
      `guide` has the button coach (the Tombs' and their quest's): a hint early in a fight, until
      it's first used, and a pulsing ring with a tag while the guard's down.
    - A fight on a map of two worlds (the Awakened Whisperer's, `MapDef.rule` a `RealmRuleDef`
      with no souls of its own, `souls.count` 0, so no portal): `FightAbilityDef.turn`
      (Blackstone) turns the party at the rule's turn of the tick (`fireTurn`, then
      `turnWithAbility` from `stepRule`), every hero's button waiting its cooldown, and coming out
      into the city it hits the boss in reach (`abilityTarget`). `EnemyDef.hurtIn` keeps a boss
      of both worlds out of reach in the other (`damageEnemy` shows it blocked); `caughtIn`
      catches a soul only in one world; `BossAttackDef.world` is begun only while the party's in
      that world and finds no one once it's gone into the other (with `opens`, the guard drops);
      `BossDef.siphon` stuns the boss when the last of its siphon's souls (`siphonLeft`, both
      worlds) is caught with none of them reaching it (`siphonSoulGone`, `BossState.siphonLost`).
    - A fight under the cold (the Awakened Duke's, `MapDef.rule` a `ColdRuleDef` with
      `braziers.stayLit`, so they don't all go out as the boss is up from the start):
      `FightAbilityDef.kindle` (Kindle) is taken only beside a brazier (`kindleBrazier`), lights it
      at once for its full burn (`ColdRule.kindle`), and one that was out or guttering, within
      `flare` of the boss, hits it (`fireKindle`). `BossAttackDef.rule.snuff` on a `cover` swing
      puts out every lit brazier the boss can see (`ColdRule.snuffSeen`, `behindPillar` from where
      it gazes), and `rule.chills` adds cold to whoever it hits (`bossHit`). The camera can lean
      a set share of the way to a boss, up to a set distance (`BossLookDef.lean` as an object),
      to frame one that never moves at the end of a small room.
    - A fight in the dark on another map's ground (the Awakened Leviathan's, on the Scar's recipe
      through `MapRecipe.fights`, with its own `lighting`): `ArenaFeatures.wreckage` stands as
      debris from the start and never goes (`Sim.debris` entries with `wreck`; `glows` ones are
      fires, drawn unlit and lit by the map's `lights`, and neither block nor hide). A `cover`
      swing reads the debris and the wreck as pillars too (`Sim.coverPillars`, each
      `DEBRIS_COVER` across), and with `smashes` the debris (not the wreck) that hid someone goes
      as it lands (`smashDebris`); `coverWash` gives its windup a wash of its own for the shadows to
      show against. `FightAbilityDef.stun` stuns the boss it lands on (`dropGuard`, its
      `stunGrace` holding). `EnemyDef.light.phases` puts a boss's own light out in its other
      phases (`lightInPhase` in `stepLights`), so only what the players carry lights it then, and
      `BossLookDef.darkGlow` draws a faint glow on it meanwhile that weapons don't aim by.
    - A spell a boss channels (`BossAttackDef.channel`) drops its guard from its windup's start
      till it's cast (`dropGuard` in `startBossAttack`), and for a summon with `walkTo` while
      its walkers walk in (`stepWalkers` holds `exposedEnd` up). The fight's button landing on
      it meanwhile breaks it (`breakChannel`, from `fireAbility`): the windup, chain and follow
      are dropped, or the walkers vanish with no blast, and its guard's down `stagger` seconds
      from then, with a `bossGuard` event whose `cause` ends in ` (broken)` (the sim counts
      those) and `broken` on screen. A swing with `outside` hits only beyond that many tiles
      from the boss: `GameView` draws the shelter green and the storm's edge closing in red
      (`STORM_EDGE`), and the bot heads for the shelter first (`shelter` in `bossReads.ts`).
    - `ImpactDef` (`BossAttackDef.impact`, `guard.stuck`, `leash.jump.land`, `intro.land`,
      `FightAbilityDef.impact`) puts spot animations where a blow lands, scaled to `fit` and
      each played out once (`Effect.once`; a trail's laid along its way, turned with
      `Effect.yaw`), and a `bossImpact` event that `GameClient` shakes the camera by (off with
      the Screen shake setting, `DisplaySettings.screenShake`, and by default for reduced
      motion) and `GameView` flashes the screen by, faintly.
    - Two bosses fought together (the Scarab Mages, `content/cursedSands.ts`): both are
      `finalBoss` events, so the run's won when both are down, and the second's event can be
      later with `inArena` (`RunEventDef`: it turns up inside the `bossArena`, 4 to 9 tiles
      from the player, `spawnBosses`). The first's intro mustn't have `alone`: `aloneWith`
      stops every event till it's dead. `BossDef.enrage.partner` enrages a boss when one of its
      partners dies (`enragePartners`, from `killEnemy`), at its own `tempo`
      (`BossState.furyTempo`, in place of `ENRAGED_INTERVAL`); an attack with `enraged` and
      `phases: [1]` is how a phased boss gets its later attacks early that way; with `last`, only
      once every one of its partners is dead (the Vanguards). Three in a raid room are its boss
      and `RaidRoomDef.others`, all bosses, so the room's cleared once they're all down; they
      burrow and change places together (`BossDef.burrows`, `Sim.stepBurrow`) and are kept level
      (`BossDef.balance`, `stepBalance`), both kept by the first of them alive. A
      `BossAttackDef.tether` (kind `tether`, used as it lands or as an ambient) is a beam from the
      boss to the nearest living partner for `seconds`: `Sim.tethers` (`BossTether`, cleared with
      the rest of a boss's attacks), read each tick between where the two are (`tetherEnds`), it
      hurts each hero within `width / 2` of it once an `interval` after `warn` (`stepTethers`,
      `segmentDistanceSq` in `core/arena.ts`, `Hero.tetherHitTick`), and `GameView.drawTether`
      lays its `spotAnim` along it a tile apart, faint until it's armed. A pattern ambient with
      `origin: "target"` bursts from where the nearest player stood as it began, so a ground
      ambient on the player and that pattern on the same timer make marks that burst outwards.
      One can echo the other's lunge (`EnemyDef.echoes` on a boss, below): the elder copies
      the first's Crossfire, so two strips come from two ways at once.
    - A ground attack's `trail` spots (the Champion of Scabaras) land on where the player it's
      after stood `ago` seconds back: each hero keeps the last `TRAIL_SECONDS` of where they stood
      (`Hero.trail`, a ring by tick written in `stepPlayer`), read in `markGround`; where
      nothing's kept for that tick (they weren't stepped, or it's further back), it's on them.
      It's sim state like any other, so co-op's copies agree, and nothing reads it without the
      attack. An ordeal's `opener` (`BossOrdealDef`, `BossState.ordeal.opener`) is used once
      as it begins, before its `attacks`: the Champion's nests, laid all at once rather than
      coming among them as Xarpus's do. As an exhumes ends, each still up shows its
      `healSpotAnim` going to the boss.
    - An enemy that copies a boss's lunges (`EnemyDef.echoes`, an `EchoDef`: the Menaphite
      Akh's shadow): as that boss starts one of the named line swings (`startBossAttack`), each
      living enemy with `echoes` that isn't busy (nor, for a boss echoing its partner, winding
      up, channelling, kneeling, stunned or in the air: `isBusyBoss`) starts its own copy
      (`startEchoes`): the
      boss's attack under the echo's `name`, `damage`, `seq` and `impact`, with no `opens`,
      `chain` or `follow`, from where it stands at the hero nearest it, over the boss's windup
      plus `later`, the nearest a hero first up to `most`. It's a `BossWindup` on the enemy
      (`Enemy.echo`), stepped in place of its walking and shooting (`stepEcho`: `trackLine` as
      the boss's, then the strip through `forEachHeroInReach` and `inStrip`, the trail, and a
      dash down `line.dash` as `Enemy.echoDash`, with the rest of its impact where it stops).
      The view draws it as the boss's strip (`drawBossWindups` reads `Enemy.echo` too), and the
      echo's `seq` is baked with the enemy's model (`GameAssets.getEnemyBakes`), so it must be
      one its rig can play. Name only a phase's attacks to keep it to that phase. The bot reads
      every strip winding up (`lungeStrips`), and with two or more steps to the nearest spot
      none reaches (`sharedPocket`); with one it steps across it as before.
    - A fight on a floor that falls (Ocellus's, `content/archiveHeart.ts`, the floor laid in
      pieces: the platform and four islands). `ArenaFloor` keeps a floor from being cut into more
      pieces than it's in (`splits`, by counting them), not from being in more than one, so a floor
      laid with islands still lets tiles go. A tile can be `cracked`: it falls on a fragile tile's
      shorter warning, and it's whole again once it's fallen and back. `ArenaFloor.hold` keeps
      what's within a radius of a point from falling till a tick (it cracks instead, and what was
      going there is kept, cracked); `rend` cracks a whole tile and drops a cracked one. A blast's
      `floorAt: "landing"` does its `floor` action as it lands, at each spot (his earth's
      `dropUnder`), and its `flight` is how long its `spotAnim`'s seen flying in. A ground
      attack's `spokes` spots are strips out from the boss, evenly round from `offset` degrees, to
      the floor's edge inside the `bossArena` (`spokeLength`), each a `GroundHazard` with a `strip`
      hit as `inStrip`, landing `then` seconds after the rest; `rends` rends the tiles under each
      strip's line (`rendAlong`). Its marks are one `cast`, so `opens` drops the guard only once
      the last of them has landed with none catching anyone (`castsHit`), and `missSeq` plays as
      a miss drops it. `whileHp` keeps an attack to above or below a share of the boss's
      hitpoints within a phase, `windupSpotAnim` shows on it through a windup, a teleport's `rim`
      takes it to a ring round the arena's middle, as far round from where it stood as it can be
      while near to far from the player, with `arriveSeq`, and a `toMiddle` attack doesn't jump
      on the spot when the boss is there already (`TO_MIDDLE_THERE`). A boss fought by its
      hitpoints begins its first phase with that phase's `opener` too (his seal: the bridge
      falls). `FightAbilityDef.anchor` is a button thrown down where the hero stands, boss near
      or not (`fireAnchor`, `Sim.anchors`): its loc stands for `seconds` with the floor held round
      it, and the boss within `reach` (`openReach` with its guard down) is stunned with its guard
      down, as `stun` does, through `stunGrace`. `BossFightView` draws the anchor, its chain to the
      boss it caught and the ring it holds, a spoke's cracks laid down it lit violet (the crack
      model is the Archive's own tiles breaking, lost on them unlit), and `FloorView` a cracked
      tile as a fragile one near giving way. `guideText` gives the button's hint its own words.
      The bot's read is `anchorFightMove` and `anchorPress` (`bossReads.ts`); `ANCHOR=never` is
      `SMITE=0`.
    - Portals (Ocellus's phase 2, `core/portals.ts`, `Sim.portals`): pairs of mouths, each a line
      across the way it faces (`PortalMouthDef`). A map's `ArenaFeatures.gates` are open in the
      phases that say `gates` (shut while the floor behind `b`, its `island`, is gone); a
      `BossAttackDef.rift` opens a pair as its attack begins, one behind the boss and its twin
      beside the player, shut `seconds` after it lands. A hero pressing into a mouth from just in
      front of it comes out of the twin (`heroThroughPortal`: untouchable a moment, and that
      portal won't take them again for 1.5 s); a hero's bolt or a boss's bullet crossing one comes
      out of the twin turned with it, once (`boltThroughPortal`, `bulletsThroughPortals`,
      `BulletPool.through`). A rift's one way for bolts, into the twin, and a bolt fired from in
      front of the twin at its boss is aimed into it (`Projectile.via`), coming out behind the
      boss for `behindDamage`. A pattern with `origin: "rift"` fires out of the twin. Co-op's
      movement prediction doesn't know portals: the fight's solo.
    - A phase of a boss on its hitpoints can have its own form (`phases[i].look`, an index into
      `EnemyDef.looks`, with `lookSeqs` saying what each look bakes), its own changes to the
      threshold into it (`phases[i].threshold`), an enemy standing at the arena's middle through it
      (`stands`: Ocellus's Blade, an `EnemyDef.charge` that's charged, not hurt, by hits and more
      by the boss's own bullets, and full throws its boss off, `stepCharges`), hands that turn
      about the middle all the time (`hands`, each a `BossAttackDef.hand`: a line with a moving
      notch, `Sim.hands`, `onHand`), and islands it devours (`devours`: a floor group a hero stays
      on too long drops whole, `FloorActionDef` drop `whole`). `BossAttackDef.discharge` is a ring
      out from the middle as it lands, with gaps where the hands are and evenly round
      (`Sim.discharges`). `enterPhase` does a phase's changes as it begins. `BossFightView` draws
      the portals (a gate's `spotAnim`, a rift's tinted), the hands' strips and the discharge's
      warning and ring; the HUD's boss bar has the charge's bar under it (`BossView.fight.charge`).
      The bot's read is `bladeFightMove` and `handPlan` (`bossReads.ts`); `GATES=never` never takes
      a gate.
    - Ocellus's phases 3 and 4. A phase can start walking (`walk`, tiles a second), take its new
      form partway through its threshold (`threshold.form`, playing `formSeq`), act on the floor as
      it begins (`threshold.floor`, its `delay`s kept) and take so many of its `devours` groups at
      once (`threshold.devour`). `BossAttackDef.unleash` takes the floor group its target stands on
      (`startUnleash`: the tiles doomed from the start, `ArenaFloor.doom`), unless an anchor stands
      on it during the windup (`windup.anchored`: `ArenaFloor.spare` cracks it instead), dropping
      with it whatever it cuts off from the middle (`ArenaFloor.cutOff`); `attackOpen` keeps it to
      `most` a phase and never below `keep`, nor while its target's on an island. `siphon` tears a
      share of the target's hitpoints into a `SoulFragment` (`Sim.fragments`) flung to the farthest
      standing floor of its groups (an island only through an open gate), drifting back to the
      boss: caught, it heals its hero (`back` of what it held); reaching the boss, the boss (to
      its phase's top, `phaseTop`). A line swing's `shatters` drops a group's tiles under its strip, a cone swing's
      `scars` leaves lingering round marks across its wedge, `spaced` keeps a group of attacks so
      many seconds apart, and a summon's `thrown.onGroups` lands it on a group no hero's on.
      `EnemyDef.siphons` beams to its summoner, healing it unless a hero's across the beam
      (`stepSiphonBeams`), and `bursts.shootable` makes a flare one to shoot down. A phase's
      `rings` drop all but a disc as it begins (from the edge in, for good, `ArenaFloor.lost`) and
      then a ring at a time on a clock (`stepVoidRings`); the last is the middle's, and the run's
      lost (`ascend`, `Sim.endCause`, the results' "ui.result.ascension"). Its `lift` has the boss
      up over the middle (`BossState.lift`, `isLifted`, `liftHeight` for the view), taking `share`
      of each hit, dragged down by an anchor within `reach` (`dragDown`: guard down, the last
      ring back, `ringBack`). `BossDef.fallRebuild` brings the floor back from the middle out as a
      final boss falls (stepped through the fall). A ground mark's `tile` spot is the middle of the
      player's tile, and `rends` on a round mark rends the tile under it. The bot's reads are in
      `anchorFightMove`: `escapeFloor` and `walkVia` (a walk over floor that's still there),
      `fetchFragment`, `voidStand`, and the drag-down in `anchorPress`; `TRACE=1` prints where the
      bot and its boss are every 2 s.
    - Ocellus's islands and the rest. `ArenaFeatures.artefacts` stands `ArenaArtefactDef`s on the
      floor (`Sim.artefacts`, each standing, taken or lost): walked onto, one's the hero's
      (`Hero.artefacts`) with its `ArtefactBoon`, and one whose floor goes is lost to the boss,
      healing it `heal` of its hitpoints (`stepArtefacts`); `threshold.devour` takes the groups
      with one still on them first. The boons are read where they act: `warn` in
      `startBossAttack`, `spare` in `damagePlayer`, `shots` in `fireMissiles` (`empowerShot`),
      `chain` in `abilityReach` and `fireAnchor`. The HUD's row beside the fight's button is
      `AbilityView.artefacts` (`ArtefactRow`), and `BossFightView` draws them and the ring round a
      standing one. A phase's `music` is crossfaded to as it begins (`GameAudio.playMusic`'s
      `fade`), its `threshold.sound` plays at its threshold, and `rings.hardEvery` is its clock
      on hard mode. `BossAttackDef.hard` is an attack only hard mode has, and `EnemyDef.quickens`
      a summon that, while up, shortens its boss's time between attacks (the Void Augmenter).
      `BossIntroDef.before` puts a name on screen first, as what the boss seems. `FloorDef.below`
      scatters locs far under a floor, drawn only near a hole (`FloorView.drawBelow`: the lower
      Archive). `MapDef.fight.weaponDamage` scales its adventurer's weapons there, so a fight tuned
      to a weapon keeps its numbers when the weapon's made stronger for other runs (the Ascension
      crossbows, its reward). `Sim.devNextPhase` is `?devtools`' Next phase button. The bot crosses
      to an island for its artefact (`artefactTrip`), stands on a quadrant whose island's gone
      while he can still unleash (`spareQuadrants`, in `clearSpot`'s score), and walks the long
      way round to him over the floor (`walkVia`) when no straight walk reaches.
    - A chase between a boss's phases (`phases[i].chase`, a `BossChaseDef`: Ocellus's Rift,
      before Unbound). At the last phase's threshold `passThreshold` starts it (`startChase`)
      rather than the next phase (`nextPhase`): the boss is held there (its `pauseEnd` far off,
      `shieldEnd` too, so its hazard actor, hands and collapse stand still and nothing hurts it),
      steps through its portal (`exit`; its portals are its rift's look, `Portal.shown`, taking
      nothing through), and the heroes are moved to the chase's place in a flash
      (`runChase`, `moveToPlace`). `Sim.chase` (`BossChase`) steps each tick (`stepChase`): each of
      its islands (floor groups) falls `shake` seconds after a hero first stands on it, or on the
      timer behind them (`behind`), for good (`ArenaFloor.doom`); an anchor thrown on one holds it
      (`chaseAnchor`, `ArenaFloor.spare`); debris falls ahead, a ground mark with a `shadow`, and
      the tile it lands on goes (`stepChaseDebris`), never where it'd leave no way on past it
      (`chaseWayOn`: the tile and those beside it gone); the boss stands at its `perches` and
      throws its `volley` (`stepChaseBoss`; `stepBoss` only lands its windup meanwhile), unseen
      while it teleports (`Enemy.dropIn` far off: nothing pushes or moves what's unseen). A hero
      on floor that falls is lost (`lostToChase`, `Sim.endCause` "rift", the results'
      "ui.result.rift"); one at its portal ends it (`chaseOut`'s white flash, then `endChase`
      into the next phase's threshold, in its own place). The HUD's bar reads the chase's
      `status`. `?devtools`' Next phase goes through a chase at once (`devEndChase`). The bot's
      read is `chaseMove` (a timed way over the islands: off each before it falls, beside debris
      only once it's gone, across his bolts with time to spare) and `chasePress` (the anchor when
      there's no way on); `simulate-run.ts` counts the chase apart from the phases.
    - A phase's way in (`phases[i].arrival`, a `BossArrivalDef`: Ocellus's arrival in the Vault
      and the Pull, after the chase). `nextPhase` begins the phase (its index, so the HUD names
      it) but runs `startArrival` instead of its threshold: the fight moved to the phase's place,
      the heroes frozen there, the boss unseen (`dropIn` far off), held (`pauseEnd` and
      `shieldEnd` far off). `Sim.arrival` (`BossArrival`) steps each tick (`stepArrival`): its
      props fall out of the sky (`Sim.dropProp`: a prop that acts, `MapPropDef.unseen` till it's
      posed, falling from `height` tiles up; `hideProp` once it's gone), the crash (its pose,
      fire, shake, and the phase's `bossStage`, so its music starts there, not at the
      threshold), the explosion, the boss out of its portal and walking to the wreck. Nothing
      hurts the heroes through the cut-scene (`damagePlayer`), the fight's button doesn't go
      (`fireAbility`), and `stepBoss` does nothing of the boss's (`arriving`). Then the pull: its
      guard down (`dropGuard`), `pauseEnd` cleared so hits land; an anchor that binds it then
      (`fireAnchor`, `anchorPull`) makes the pull `bind` seconds longer, stunned through, and
      without one its phase's first unleash is wound up in `quick` seconds (`BossPhase.quickUnleash`,
      `startBossAttack`). At its end `beginPhase` (the threshold half of `nextPhase`) runs, once,
      and the pulled prop is hidden as the boss's new look comes. The client leans the camera
      to the place's middle through the cut-scene (`getIntroPan`). `?devtools`' Next phase skips
      it (`devEndArrival`); the bot shoots it through the pull and goes in to anchor it
      (`anchorFightMove`).
    - A boss's hazard actor (`BossDef.hazardActor`, `BossHazardActorDef`: Ocellus's Archive
      Guardian, `Sim.hazardActor`, `stepHazardActor`) acts from where its prop is, on clocks of its
      own. Its `keepsOff` keeps its boss that far from it wherever he's put (`keepOffHazardActor`,
      each tick and as the floor re-places him). Its `beam` attack follows the nearest hero, holds
      (its strip a warning only), then plays the cache's own beam (`spotAnim`, its frame
      `fireFrame` as it fires, turned down the line), and what it hurts is what's drawn of it over
      the floor: `sweep`, the stretch `[tail, front]` of the line by ticks after it fires
      (`beamStretch`, `stepHazardBeam`), nothing stopping it, its boss in it hit too. A stood
      enemy's `charge.lash` lashes out to its boss where he stands (`lashFrom`) instead of putting
      him beside it and throwing him (`flingOff`). The bot steps off the beam's line sideways as it
      follows, holds and fires (`lineDodge`, `beamLive`), and first puts the boss in its way when it
      can in time (`lineUpHim`).
- A map's `music` names an OSRS track, and its recording (from the OSRS Wiki) goes in
  `src/media/music` as the name in lower case with underscores: `the_bane_of_ashihama.ogg` for
  Phosani's Nightmare. `GameClient` finds the files with a glob, so a track can be named before
  its recording is in: the map is silent until it is, and nothing breaks. A phased boss's phase
  can change it (`BossPhasesDef.phases[i].music`, crossfaded).
- `MapDef.fight` makes a map one fight (Phosani's Nightmare, `content/phosani.ts`): no waves, its
  final boss event at 0, and the adventurer's starting weapon at `weaponLevel` from the first tick,
  with nothing in the fight dropping anything (`dropLoot` keeps only the collection log's
  trophies there). Phosani's is built from her data alone: her sweep
  is a one-bullet `spread` that `turn`s each volley, and her husks are a `scatter` summon of
  enemies with `holds`, which pin the player once they arrive (`holdPlayer`).
- What makes a bullet hell hard, all defaulting to how The Nightmare plays: `BossDef.bulletGrace`
  is the seconds after one of its bullets hits before another can (`stepBullets`; a second unless
  set, Phosani's 0.3). A pattern's `channel` is how long the boss stands still for it instead of
  until its last volley, so the next attack comes through it (`startPattern` keeps the later
  `channelEnd`; Phosani's rings and spirals get 0.5 from the loop at the end of `phosani.ts`, her
  aimed spreads none). A pattern's `burst` fires `count` volleys and then pauses `pause` seconds
  (`stepEmitters`), so a fast sweep's arm is short solid pieces with holes between them that a
  player can run through; `patternSeconds` counts the pauses in how long the boss stands for it. `BossPhasesDef.phases[i].ambient` names a pattern attack of its (weight 0,
  `phases: []`, like an opener) begun again every `interval` seconds on the phase's own timer
  (`BossPhase.ambientNext`) in `stepPhase`, under whatever else it does, through holds and
  cooldowns, with no channel, and not while it's under the ground (`leap`) or its sleepwalkers
  walk (`BossState.walkers`, outside a finale: the ambient's emitters are dropped and it begins
  again the moment they're done, so a player up by it shooting them has nothing to step
  through). `BossDef.fallSeconds` on a final boss plays its death that long before the victory
  screen, all of it (the view cuts other deaths at `MAX_DEATH_ANIM_TICKS`, and `corpseTicks` keeps
  the body that long), with the run standing still (`Sim.falling`, from `Sim.victoryAt`): only
  the clock goes on, nothing moves or lands, no level up, casket or visitor opens, and the client
  draws everything where it is. The tick after the fall, a final lair is beaten and what the fight
  left goes (`clearBossAttacks`, the Wardens' phantoms). The run's time is to the fall (`endRun`'s
  `at`), and a last player falling in the same tick wins at once, with no fall played.
  Phosani's is her death's 5.4 seconds. `tempo` multiplies
  the boss's interval and its pattern attacks' windups (only those: the big hits keep their
  warnings) in `startBossAttack`, and `speed` its walk, applied as each phase begins. `finale`
  keeps the boss up for `seconds` after the last blast as a stage of its own (`stage: "finale"`,
  untouchable like the totems stage, the HUD's bar the time left): it opens with `opener`, keeps
  to `attacks` at `interval` like the flowers' `during` (`keepsTo`), doesn't wait for its
  sleepwalkers (`stepWalkers` doesn't stop it), runs the finale's own `ambient` (one pattern, its
  `delay` not read), and `stepPhase` kills it when the time's up. A boss fought by its hitpoints
  (no totems) gets one too: at none it's held at 1 behind `shieldEnd` instead of dying
  (`lastStand`, from `damageEnemy`; both go through `startFinale`), with `shout` over it, and its
  guard can't drop meanwhile (the Menaphite Akh's last stand). `Hero.damageByAttack` is what each
  boss attack did to that player, by name: `sim.damageByAttack` in the console, and the balance
  bot's `boss attacks that hit` line, for tuning a fight.
- The Theatre of Blood's bosses (`content/theatre.ts`) add: patterns `wall` (a row with a gap
  somewhere new each volley) and `closing` (a ring round the player, coming in), ground marks that
  `lingers` and hurt while you stand in them, and `safe` marks a projectile spares you in;
  `EnemyDef.protects` (a share of ranged or magic weapons' damage); `BossDef.naps` (the Bloat: up
  and guarded, then down and open, then a stomp); and for a raid's expert mode `EnemyDef.onlyStyle`,
  `BossDef.colours`, `BossDef.stare`, `EnemyDef.expertAs`, `BossAttackDef.expert` and
  `EnemyShotDef.expertKeep` (how close a shooter comes: the blue Nylocas, into a magic aura) and
  `EnemyDef.expertOwnStyle` (a wave Nylocas's own style does more, as the other two do nothing).

The curse is applied to the input in `stepPlayer`, so keys and the touch stick go the same way.

Her animations are picked by eye, as `classify-npc-seqs.ts` can't tell them apart: she floats in all
of them, so none ends lying down. `find-npc-seqs.ts` scans every sequence and now runs out of the
2.4 GB a heavy job gets; `classify-npc-seqs.ts` with a band of ids is what got them.

### A hero of their own (the Battle for Varrock)

Justiciar Zachariah is the player on the Battle for Varrock (`content/justiciarKit.ts`), a fun map
with `fun.explore`: no waves, an empty boss pool (`firstAt: Infinity`), no random events
(`stepRandomEvents`), nothing hurts (`damagePlayer`), and no item bar. Its pieces are fields any
adventurer can have:

- **`CharacterDef.npcLook`**: the hero's drawn as an NPC (`GameView.drawHeroNpc`): its idle and
  walk, its abilities' animations (held on their first frame until they're due, then played out,
  on the move too), and `swingSeq` for a weapon's swing, a player animation it hasn't got. It's
  baked as the map that has everyone play it is travelled to (`GameAssets.loadHeroLook`, like a
  pet's), and the slim cache keeps it with the pets (`getHeroLookRequests`). Its sim is a
  player's: the same radius and movement, so `scale` keeps it near a player's size.
- **`CharacterDef.abilities`** (`HeroAbilityDef`): buttons of the hero's own, in place of a fight's
  one. `Sim.useAbility(slot)` goes to `useKitAbility`, which goes off where the hero faces with
  or without anything to hit: `lunge` (a dash down a strip, `KIT_DASH_SPEED`), `wave` (a spot
  animation flying along the ground), `square`, `checker` (cells of the world's grid of the colour
  the hero isn't on, marked from the press) and `gaze` (all round). Each lands `windup` seconds
  after the press (`KitCast`, `stepKit`), hits each enemy once, and `freeze` holds them. Its
  cooldowns are the hero's (`Hero.kitReadyTicks`, `kitSecondsLeft`). Co-op's `ability` action
  carries the slot as `index` (`cleanAction`; the relay's `actionKey` too), and a fight's own
  button still has none. Keys: Space and 1 to 4 (the item keys, as an explore map has no items),
  a pad's bottom button and its four shoulders, and on a touch screen `KitButtons`, the first
  big in the items' corner and the others round it. The HUD's `HudNumbers.abilities` are their
  charge.
    - From the press to its strike the hero's rooted (`Sim.isCasting`: `stepPlayer` and co-op's
      prediction take it as frozen), facing the way it goes. A lunge's dash after its windup
      moves them by itself, and the floor's rising slabs don't hurt them on the way
      (`Sim.isLunging`), so it's a way through Yama's ripples and lanes.
    - A `gaze` can't see through the map: `core/gazeSight.ts` takes every wall and object that
      stops a shot (the cache's projectile-blocking collision flags) within its reach as
      segments, and the sim spares what's hidden behind one (`hiddenFrom`, the enemy's middle).
      The view lights it from the same segments, per frame: `client/GazeLight.ts`'s shadow map
      (how far the light gets in each of 1024 directions) shades a blue-white light added to the
      light map (`LightMap.add`'s `shade`), soft over 0.35 tiles either side of each edge and half
      on the line the sim uses, with the map's ambient dimmed as it winds up
      (`SceneLights.updateGaze`). It's drawn on a lit map only (`MapDef.lighting`). Zachariah's
      boss fight's gaze is unchanged: its arena's pillars (`BossAttackDef.cover`, `inShadow`).
- **`MapDef.blessings`** (`BlessingsDef`, `content/blessings.ts`): a map with no items, and a
  blessing for each level instead, Saradomin's in Varrock. Each level up offers every hero
  `BLESSING_CHOICES` (three) to choose from in the `levelUp` state, in place of picks
  (`Sim.rollBlessings`, `blessing` choices, which `describeChoice` and the level up screen show
  with the map's `BlessingsDef`): none twice, by weight on the run's `rng` (so co-op's copies
  agree), never past a blessing's `max`, and the `fallback` beside them once fewer are left, as
  often as it comes. A reroll rolls three more and a skip passes them up; banishes don't reach
  them. The one taken (`Sim.bless`) adds its `stats` times how often it's been had
  (`updateStats`), a level to the
  starting weapon (`weaponLevel`), a weapon or a level of it once it's held (`weapon`: the
  staff's Saradomin Strike, Zilyana's Armadyl crossbow), a share of the hitpoints back (`heal`)
  and changes to the hero's buttons (`kit`, for the abilities it names or all of them).
  `Sim.kitAbility(slot)` is a button as blessed (`blessAbility`), and `useKitAbility`, the HUD's
  buttons and the bot all go
  by it; a wave's `fan` throws more waves either side (`BLESSED_FAN_ANGLE`, `KitCast.fanned`,
  silent). Nothing gives an item there: `dropLoot` drops bones, coins and food (its chance the
  map's `BlessingsDef.food`, over `FOOD_DROP_CHANCE`), never a casket or a power-up, `dropCasketOfTier` drops nothing, and visitors who'd give one stay away
  (`givesItems`, for a blessed map with random events). The HUD has the weapon and a row of
  blessings for passives, gear and the bag (`client/BlessingViews.ts`), the pause menu lists
  them, and taking one plays the `blessing` event, with the map's `spotAnim` and `sound`, which
  `getSpotAnimIds` and `getGameSoundIds` collect. Blessings' icons are items, which the slim
  cache keeps from `ALL_MAPS` as it does any `iconObjId`. The bot takes them in the order of
  `BLESSING_RANK` in `src/game/dev/autoPick.ts`.
- **`WeaponDef.heavy`**: blows that land heavy, the Saradomin sword's (a sweep's or a slash's,
  in `meleeHits`). A swing that hits shakes the camera once (a `bossImpact` event, so the
  Screen shake setting turns it off), plays `hit` if there is one (an `ImpactSpotDef`) on the
  first `HEAVY_HIT_SPOTS` it hits, and staggers the rest of what it hits for `stagger` seconds,
  longer with `meleeKnockback`: `Enemy.staggered` holds an enemy from walking and striking, as
  `frozen` does, but its knockback still carries it. Bosses and stationary enemies don't
  stagger. `getSpotAnimIds` collects `hit`. The `meleeSpeed` stat speeds melee weapons only,
  on top of the sets' speed (`Sim.weaponSpeed`, capped with the rest in `cooldownTicks`):
  Saradomin bracers give it, and a Saradomin platebody `meleeKnockback`.
- **Slashes and sweeps** (`Sim.fireSlash`, `fireSweep`): a slash hits its strip (`SLASH_WIDTH`)
  and everything under its swoosh (`SLASH_ARC`, as `GameView.drawSlashes` draws it), each side
  once, so what's right beside the player takes both. A `WeaponDef.stab` hits only its strip.
  A sweep hits each enemy once across its arcs, and what's touching the player whichever way it
  goes. Both go by `Sim.inMeleeArc` (big enemies by their edge), and cut roots where they hit.
- **Props and an opening cinematic**: Yama sitting on his throne is a prop (`MapDef.props`),
  as a loc can't play a skeletal animation, and the map opens with a cinematic
  (`fun/varrockOpening.ts`) in which he stands in for it. Both are in Props and opening
  cinematics, below.
- An explore map with no waves (`isPeaceful` in `content/maps.ts`) has a HUD of the minimap,
  the hitpoints and the hero's buttons: no level, clock, kills, coins, round, damage panel, quests
  or bag (`Hud` in `ui/GameUi.tsx`). With waves (the Battle for Varrock's hordes,
  `content/varrockHordes.ts`) it's a run as any, with the run's HUD, still with no clock to end
  it, no boss pool and no random events.
- **`MapDef.levelXp`** (`LevelXpDef`): levels past `from` need more experience than anywhere
  else, more for each, up to `times` as much from level `to` on (`stretchedXp` in `core/xp.ts`,
  for `Sim.xpForLevel` and `levelForXp`, which counts up from the run's level). Varrock's
  (`VARROCK_LEVEL_XP`) keeps its first few as they are: with nothing but blessings, a hero who
  got none in the first minutes didn't live through them, in the bot's hands, even with the
  buttons' old cooldowns. After that a blessing's worth more than a pick, and the hordes are
  twice the crowd.
- **`MapDef.burns`**: scenery that burns whoever walks into it. The worker marks every tile of a
  placed loc in `locs` (`RegionDataInput.burnLocs`, `RegionData.burnTiles`, from
  `getArenaRegion`), `ArenaGrid.burnsAt` reads it, and `Sim.stepBurningScenery` takes `share`
  of a hero's hitpoints at once and every `every` seconds while they're in it, through armour
  and with no grace (`BURN_SOURCE`, `Hero.burnNext`). Enemies walk through unharmed. Varrock's
  fires, and its dead, are walkable copies of the cache's (`getWalkableLoc` in
  `rs/config/loctype/LocOverrides.ts`), so they block nothing. The bot walks round them
  (`firesToAvoid`, and `blastDodge` steps it out of one in a fight).
- **`MapDef.lairs`** (`LairDef`): bosses asleep on a map to walk round, one fought at a time
  (`Sim.lair`): Yama on his throne (`content/yama.ts`, `docs/design/yama.md`) and his generals,
  Xarth and K'ril Tsutsaroth (`content/xarth.ts`, `content/kril.ts`,
  `docs/design/varrock-generals.md`). `Sim.stepLair` wakes one when a hero's in it: the map's floor
  (`MapDef.floor`), or its own `area` (a box, with `rows` for a shape: the Exchange's pad).
  `wakeLair` drops every tile beside a way out (`findLairExits`, `ArenaGrid.dropTile`, kept in
  `Lair.sealed` and drawn as fire by `GameView.drawLairSeal`; a seal's `spacing` draws a flame only
  every so many tiles, for a long rim on a phone, while every tile stays sealed), and the boss's
  intro plays, rising at `at` (`Sim.riseSpot`, which the intro's camera pan goes by too). What's
  about runs straight away from `at` (`sendOff` with `from`, to `SCATTER_REACH` tiles off), not
  to the map's nearest edge as off a lair, which on a city that goes on round its arena sent
  everything north. Beaten, the seal lifts
  (`liftSeal`) with the `victory` notice and the `shout`, each hero still up gets `heals.share`
  of their hitpoints back with its `spotAnim` (`healOnVictory`: a general's, all of them, with
  the blessings' bolt), its pools go out (a pool that
  `spreads` would burn on for good), and any lair `empowered` by it is from
  then on (`Lair.empowered`: its hitpoints, damage and tempo times its own, and its
  `BossAttackDef.empowered` attacks usable). A `final` lair's boss wins the run, endless or not.
  One that `requires` others is sealed from the start (`Lair.locked`) until they're beaten, and
  with `requires.unsealing` (`LairUnsealingDef`, the palace's in `fun/palaceUnsealed.ts`) a
  cinematic plays first, on the sim's clock from `Lair.unsealTick` as an opening is: everyone's
  held and unhurt (`Sim.unsealing`, `introHolds`), what's about is sent off and nothing spawns,
  the seal lifts `liftAt` seconds in (`unsealLiftTick`), its flames going out one by one from
  `from` in a puff of `seal.smoke`, and it opens with the `requires.message` once it's over
  (`unsealEndTick`). `GameClient.startLairOpening` plays it and pins the squares it flies over; a
  solo skip lifts it at once (`skipLairOpening`). `MapDef.objectives` (`MapObjectiveDef`) puts a
  line of what the map wants at the top of the HUD, the first whose lairs aren't all beaten, with
  how many are (`getObjectiveView`). It's up for six seconds (`MapObjective` in `GameUi.tsx`,
  fading in and out): as the HUD comes up after a cinematic, as a boss's bar goes, and as it
  changes (keyed by its text and count). On a
  map with nothing coming (`isPeaceful`), hits land only while one's fought (`damagePlayer`), and
  no wave comes while one's on (`stepDirector`). Nor does the waves' clock run: `Sim.heldTicks`
  counts the ticks a lair's woken, fought or unsealed, and `mapSeconds` (the waves, events and
  enemies' toughness) and `clockSeconds` (the HUD's timer) leave them out, so the hordes take up
  where they were. `seconds` is still the run's whole time. A death in one ends the run, as any death does,
  and a retry (as any solo run has) on a map whose only lair is open from the start
  starts the hero at its `start` (`getRetryLair`, `GameClient.startRun`'s `atLair`), so
  it wakes on the first tick; with more than one (the Battle for Varrock's), it starts the map over. `MapPropDef.lair` ties a prop
  to its lair: hidden once its boss is up, or swapped for `awake` (Yama's empty throne). `LairDef.opening` (`LairOpeningDef`, Yama's in `fun/yamaWakes.ts`) is a cinematic as it
  wakes, before its intro. Stepping onto the floor then puts the lair in `waking` (`Lair.wakeTick`),
  which holds every player where they stand, turned to `at` (`Sim.introHolds`, `introFacing`), with
  nothing sealed and nothing hurting; `introAt` seconds later (`Lair.introTick`) `wakeLair` seals it
  and the intro starts. `GameClient.startLairOpening` plays the cinematic as it sees `waking`, once
  per wake, on the sim's clock (`CinematicPlayer.onSim`, `advanceTo`: it never holds the run), so
  every co-op player sees it in step. Its first shot can be `{ player: true }`, setting off from the
  run's camera (or its first few, to hold there a moment, as the unsealing does while a general
  falls), and its last comes during the intro, whose camera pan it hands back to. A skip ends
  it for that player; solo, `Sim.skipLairOpening` brings the intro on at the next tick. A run that
  starts on the floor (a retry) has no opening (`Sim.lairOpens`). A cast member standing in for a
  prop shows it again once they're `gone` (Yama, gone from his throne). `getMapCinematics` (`content/maps.ts`) gives a
  map's cinematics, this, an unsealing's, a fight part's and `MapDef.cinematic`, for baking their cast and collecting their spot
  animations and sounds. His fight's own pieces are fields any boss can have:
    - `BossDef.home` keeps it within so many tiles of where it rose.
    - `BossAttackDef.meteor` is a swing drawn as something falling from `height` tiles onto where
      the player stood (`BossFightView.drawMeteors`, `meteorFallen`), its shadow growing under it,
      and the scene dimmed to `dark` (`Sim.dimTo`). The swing's radius is what it hits. The
      attack's `light` glows where it'll land: on the burnt floor, its shadow alone didn't show.
      `breaksAt` is where its spot animation starts to break up: it falls on the frames before,
      slowed to the windup, and `Sim.shatterMeteor` plays the rest where it ends, landed or
      stopped in the sky, as an effect started that far back. Left looping, Yama's (3271) burst
      halfway down and came round whole again.
    - `BossAttackDef.interruptedBy` lets a hero's button (a `HeroAbilityDef`, by id) stop the
      attack by landing on the boss during its windup (`interruptBoss`). `broken` plays where it
      would have landed, the boss is stunned, and its guard's down for `open` seconds.
    - `BossDef.critical` puts an attack on a clock of its own (`timeCritical`,
      `BossState.criticalAt`). It comes first at a share of the boss's hitpoints and at every
      phase change, then every so many seconds. It's put off while no hero's button that stops it
      is ready within `ready` seconds, so it can always be answered.
    - `BossDef.gazeWard`: outside an interrupt, the gaze does nothing to it. Cast at it, pillars
      rise between them (`Sim.wardPillars`, `stepWardPillars`, `BossFightView.drawWardPillars`).
      They're grid pillars (`ArenaGrid.dropTile` with `pillar`, so `isPillar`), and so real
      occluders for the gaze's sight and light. It says one of its `shouts`. Cast from within
      `tooClose.reach` of its edge, where no pillar could come up between them, it drops what it
      was winding up and does `tooClose.attack` instead (`Sim.swatGaze`: Yama's Swat), saying
      one of its own shouts. Not while it's stunned, kneeling or calling down what the gaze
      stops: the meteor's answer works at any range.
    - `BossAttackDef.push` knocks whoever it hits straight away from the boss, as far as open
      ground goes (`Sim.pushFrom`, a `Hero.drag`), and out of a cast of their own.
    - `BossAttackDef.floorAt: "boss"` aims its floor action at the boss (a ripple from his stomp).
      `ImpactSpotDef.height` lifts an impact's spot off the ground (the meteor breaking in the sky).
    - `EnemyDef.bursts` is his Voidflare: a summon nothing hurts (`damageEnemy` blocks it, and
      `nearestEnemies` and the kit's aims pass it by) that bursts (`Sim.burst`) when its fuse
      runs out (`Enemy.burstTick`), or on touching a hero once it's `arm` seconds old, hurting
      whoever's in its radius and starting its floor action where it is (the `plus` pattern).
      `shatter` is the way to beat it: `kitHit` sends the hero's buttons to `flareHit`, where
      `frozenBy` holds it (its fuse waits a tick for each it's held) and `shatteredBy` breaks a
      held one, dropping the game's food for `heal`. The square aims at a flare first
      (`nearestFlare`). `summon.toward` brings summons out on the boss's side towards the hero
      it's after, so a flare comes from his hands rather than behind him.
    - The balance bot plays it with the hero's own buttons (`kitPlan` in `scripts/game/botSteer.ts`).
      `GAZE=never` and `GAZE=waste` check that the meteor is fair. With `LAIR=<id>` it farms the
      hordes for `FARM` seconds, kept out of every lair (`lairsToAvoid`), then fights that lair,
      `EMPOWERED=1` as if its rival fell first; Yama's generals are beaten for him.
      His generals' pieces are any boss's too:
    - `LairDef.pillars` stand from the run's start, solid (`raisePillars`), and are the cover for
      its boss's `cover` attacks (`Sim.coverPillars`, the gaze's shadows too). One that spares
      someone from a `crumbles` attack comes down (`crumbleShelter`), and all of them at
      `crumbleAt`. `BossFightView.drawLairPillars` draws the loc, sinking as it goes.
    - A debuff's `burn` (`Sim.stepBurns`) hits that many hitpoints a second for each stack,
      through armour (`BURN_SOURCE`).
    - A pool's `spreads` lights another a step off every so often, inside the fight, up to `most`
      of its kind (`spreadPools`). `dousedBy` names a hero's button that puts it out where its
      wave passes or its square lands (`dousePools`).
    - `walkTo.heals`: each walker that gets there heals the boss that share of its hitpoints.
    - `BossDef.pact`: it takes `taken` of each hit while any of those enemies is up
      (`pactShare`), K'ril's bodyguards.
    - `BossAttackDef.breakable`: hit for `share` of its hitpoints during the windup, it's
      interrupted as `interruptedBy` is (`BossWindup.taken`). `heal` heals the boss that share
      as it lands.

### Collection log rewards

- **`TrophyDef`** (`content/trophies.ts`): its `id` is stored in `SaveData.trophies`, so never
  rename one players may have. `TrophySource.enemy` rolls on a loot-bearing kill of that enemy on
  `mapId` and `turkey` when a Cooked turkey is carved, each till the run has found it; `boss`
  rolls on that boss's kill; and `map` is given only on a win, with `requiresBoss` checked against
  the run's `bossesKilled` and `hard` keeping it to hard mode. A `quest` source is given when the
  quest is recorded, and on loading a save that had already done it.
- **`PetDef`** (`content/pets.ts`): a pet's `id` is its trophy's, and its follower NPC is the
  cache's variant marked as a follower, with its own idle and walk animations. The pet can be
  taken out once its trophy is found.
- **The log's screen** (`ui/CollectionLogScreen.tsx`) is laid out as OSRS's: tabs, entries and
  a page of items. `getLogEntries` (`content/collectionLog.ts`) builds it from the save as it is,
  with nothing of its own saved. Each `REWARD_MAPS` map is an entry, filed by `getMapTab`: a raid
  (`RAID_MAPS`; the Tombs have no `MapDef.raid`) under Raids, a seasonal map under Minigames, a
  boss fight or an act's map under Bosses. Clues is the casket gear (`SaveData.foundGear`) by
  rarity, and Other the evolutions, but for gear and evolutions brought in on a map that isn't
  out (`isMapOut`). A tab with no entries isn't shown. Names and sentences come in the player's
  language. An item's `key` is unique in the whole log, and the title's total counts every item:
  two finds can share a name, as a casket's Justiciar faceguard isn't the Theatre's trophy. The
  items scroll between the entry's head and the description of the one pointed at, so that's
  always in view. Narrower than 600px, or on a phone held upright (the rotate notice's own
  query), the entries are a dropdown, and the log is the one screen the rotate notice leaves
  readable there (`GameUi.tsx`).
- **The log in a run**: a page of the pause menu, from its Collection log button, as the settings
  are (`CollectionLogScreen`'s `inRun`): the same log without its window or X
  (`.ui-log-in-pause`), filling the page, which holds it rather than scrolling it whole
  (`.ui-pause-page-log`), as the log scrolls its own entries and items. It's only the UI's, with
  nothing in the client or the store: a solo run stays paused, and a co-op run goes on behind it
  as behind any of the menu's pages, in reach. Escape and P resume, and a pad's Start presses
  Resume, as on the menu's other pages. A co-op level up or casket takes the menu away a moment,
  the log with it, and the menu opens again on the log (`lastPauseTab`), where it was left
  (`LogPlace`, kept by `RunScreen`). The log is a `memo`, so the menu drawing again as a co-op
  run goes on doesn't redraw it.
- **What the run's found**: marked New in the log in a run (`LogItem.thisRun`).
  `GameClient.getRunLogSaves` gives the save and a copy with the run's result banked on it as it
  stands, by the same `bankRun` that `finishRun` banks the run with, and `getRunLogEntries`
  marks what only the copy has, shown as the run leaves it (an invader's first kill, counted).
  Everything else is as it's saved, the entries' counts and tallies too. These finds count in
  the title's total, as the run keeps them however it ends in the game (a death, a win, giving
  up, a co-op disconnect), but closing the game mid-run records nothing, so they go with it.
  It's worked out as the log opens: a co-op find made while it's open shows the next time.

### Cards

The title's Cards tile: an album and the Card shop. Cards do nothing in a run except in Card
collection only runs. Packs are bought with platinum tokens (`SaveData.platinum`), a currency of
their own that runs earn beside their coins; coins never buy packs, and no real money is ever
involved.

- **Platinum tokens** (`PLATINUM_PER_KILL`, `PLATINUM_PER_BOSS`, `PLATINUM_WIN` in
  `content/cards.ts`): the sim adds them up as kills and bosses come (`Sim.platinum`), each at the
  run's `coinScale` of the moment, so endless runs earn them at coins' reduced rate
  (`ENDLESS_COINS`, less again in later rounds) and hard mode and invocations at coins' raised one.
  On top of that, `Sim.platinumBoost`: twice in every run, endless too (`PLATINUM_BOOST`), and
  three times that in a Card collection only run (`PLATINUM_CARDS_ONLY`, any hero with
  `cardCaps`; the whole room or none in co-op). A win adds its share at the end, and
  `RunResult.platinum` is the whole. In co-op it's the party's, the same on every copy as coins
  are, and `recordRun` adds it to each player's own save. The HUD shows the run's so far beside
  its coins (`HudNumbers.platinum`), and the results' Run totals beside the coins banked. The icon
  is the Platinum token item.

- **Cards are made from content** (`ALL_CARDS` in `content/cards.ts`): one for each weapon, passive,
  reward casket gear (`CASKET_GEAR`) and trophy, its picture that thing's item icon. Their ids
  (`weapon:<id>`, `gear:<id>` and so on) are kept in the save, so the ids they're made from must
  never be renamed, as they already mustn't be. A card from a map that isn't out (`isCardOut`) is
  left out of packs and the album, but a save keeps it.
- **Versions** (`cardVersions`): a card comes in each rarity from its own up to Very rare. A
  weapon's, a passive's and gear's own rarity is the game's; a trophy's goes by how hard it is to
  find (`trophyRarity`). `SaveData.cards` keeps the copies of each version: a card's own version
  under its id, the rarer ones as `<id>@<rarity>` (`versionKey`, `parseVersionKey`). The rarity is
  always written on the card, not only shown by its frame's colour.
- **Packs** (`PACKS`, `core/cards.ts`): each has a pool (`holds`), a price and odds by version; a
  kind of card each, the raids' finds, and any card but gear (two prices, two sets of odds): gear
  comes only from its own pack.
- **A player's pool** (`packPool`, `isCardUnlocked`): a pack only holds cards of what this player
  has unlocked, by the game's own rules, worked out from the save as it's opened: a weapon, passive
  or gear once its map task's done (`isAvailable` on `SaveData.unlockedItems`: the Keris partisan
  after the Kalphite Queen, the Sun one only with its jewel), an evolution once what it evolves from
  and the passive it takes are, a trophy once its map's open (`isMapUnlocked`). A pack with none
  can't be bought (`cantBuyCardPack`'s `"locked"`). Each shop offer shows its description, its last
  card's line where it has one (`lastCardRarities`) and what's collected of the unlocked cards and
  of all, with no odds lines: those are in its Preview.
- **Picking a card** (`packRoller`): first its version, rolled by the pack's odds (in a pack with
  odds for three rarities or more, the last card never rolls the commonest, `lastCardRarities`,
  which the shop says), so a pack's versions come out at its odds. Then a card of the pool that
  comes in that version (its own rarity no rarer), by its weight: `CARD_ITEM_WEIGHTS` for its item's
  rarity times `CARD_TIER_FACTORS` for its tier (`cardTier`: gear by how far up its Armoury line it
  is, `getArmouryDepth`; weapons 3 for an evolution or a raid's or boss fight's, 2 for a boss
  kill's, 1 for another map's, 0 from the start; passives 1 if a map brings them in;
  `CARD_TOP_ITEMS` always 3), times a pack's `rarer` for Rare and Very rare. Where no card of the
  pool comes in the version rolled (all its things rarer, as in the Raider's pack), it's the
  commonest rarity that has some. Then whether it's a foil (see Foils). All these knobs are in
  `content/cards.ts`. A bought pack opens at once.
- **Card collection only** (`core/cardRuns.ts`, `SaveData.cardsOnly`, the adventurer panel's Cards
  only tab): level ups offer only weapons and passives with a card, no rarer than the rarest version
  owned (`Upgrades.CardCaps`, `capQuality`); an evolution only with three cards, the weapon's, the
  passive's and what it becomes (`cardsAllowEvolution`, which `canEvolve`, the level up's hint and
  the HUD's evolution all go by); and a pick into another weapon (a godsword's hilt) only with its
  card, while that leaves two picks. With fewer, every usual pick comes back (`hiltChoices`), on
  purpose: a blade can't be held without a hilt, and a run shouldn't stall on one. A hilt taken
  that way has no card to cap it, so it levels at any quality, as in a normal run, and never
  evolves. A family shares its offer chance only among its members with a card (one godsword's
  card alone is offered as often as any weapon of its rarity). Reward
  caskets give only gear with a card (`rollCasketItem`'s `cards`): gear has one rarity, its card's
  own, so no version lowers it, and a rarity rolled with no carded gear gives one of its utility
  items (every rarity has some). So the best gear (`CARD_TOP_ITEMS`), the rarest pulls in a pack,
  comes from a Cards only casket only after a long grind: that's the trade the mode makes, kept on
  purpose, and the pack weights are where to change it. An item still has to be in the game as
  usual (`isAvailable`). The
  caps go into the run's setup (`SimOptions.cardCaps`, `HeroOptions.cardCaps`), so the run plays the
  same on every copy and from the same seed.
- **In co-op** the whole room is Cards only or none of it is: the host's tab decides
  (`Loadout.cardsOnly`, `roomPlaysCardsOnly`), and a guest's tabs show it without changing it
  (`GameClient.playsCardsOnlyHere`, `cardsSave`); never in the weekly Vault's room (`isVaultRoom`),
  whose loadouts carry no caps, and where everyone's tabs are locked on Adventurers and say why
  (`CardsOnlyTabs`' `locked`). Each player's
  own caps come in their loadout (`Loadout.cardCaps`), as their unlocked items do: a character for
  each card in `ALL_CARDS`' order (`encodeCardCaps`), which every copy shares as a room runs the
  host's build, read back by `decodeCardCaps`, for their own level ups and caskets. Each loadout is
  sent again when the host's tab or the host changes (`onRoomCardsOnlyChanged`), when a pack's
  opened, and a player who can't play it is un-readied. Who can't play it as their adventurer can't
  ready (`coopCardBlock`), and the lobby says why with what's needed; the host's Start wants
  everyone's caps, and the run keeps anyone's only with the host's `cardsOnly` and caps
  (`partyLoadouts`).
- **A weapon's metals** (`weaponTiers`): a weapon whose levels are items of their own, each run of
  levels with the same name (a scimitar's Bronze to Dragon, Fire spells' Strike to Wave, the
  shortbows' woods), has a card for each: its first is the weapon's own card, `weapon:<id>` as saves
  have always kept it, and the others `weapon:<id>.<n>`, n from 2 (`tierCardId`), each named and
  pictured as its item, each a version and a foil as any card. Up the metals they're rarer
  (`tierRarity`: the weapon's own rarity, then a step rarer for each quarter of the way up, the top
  one Very rare), so the better metals are the rarer pulls; they're unlocked with their weapon. In a
  Card collection only run a weapon is offered with its first card and levels up only to the last
  level of the highest metal whose card's owned (`cardLevelCap` in `Upgrades.ts`; the top one's lets
  it go on in endless), its quality capped by its first card as before; an evolution, which comes at
  the last level, so takes the top metal's card. A higher metal's card brings the lower ones never
  owned with it, a copy each at its own commonest version (`giveLowerTiers`, from a pack and on
  loading an older save), never a foil; the pack says what it brought (`PackCard.alsoUnlocks`).
- **Pets**: a Card collection only run takes along `SaveData.cardsOnlyPet`, picked on the run
  screen's pet row while the run will be one (`playsCardsOnly`), and only while its card's owned
  (`getRunPet`, `hasPetCard`); never `SaveData.pet` in its place, which still needs the real find
  for other runs. A card pet fights as the real one does. In co-op it's the loadout's `pet`, kept
  only if the player's caps (which carry pets' cards) have its card (`cleanLoadout`).
- **The tab** (the adventurer panel's Adventurers and Cards only, `CardsOnlyTabs`): picked on Cards
  only, a run is Cards only or doesn't start (`isCardRunBlocked`): not without the adventurer's
  starter cards (`getCardLock`, `isCardLocked`: their portrait is dimmed with a drawn padlock, its
  label telling a screen reader it's locked for Cards only, and still pickable) or while the
  collection can't fill a level up (`getCardRunShortfall`, where a weapon family's cards count once:
  with one godsword held, no other's offered). Short either way, their details' head
  has a small card button (the Cards tile's icon) beside the favourite's drawn star
  (`FavouriteStar`), opening what's needed. The Vault and the Gauntlet never play it, nor does a map
  whose level ups are blessings. Such a run counts as any other, and its results say it was one. A
  map won in one is kept in `SaveData.cardsOnlyWins` (`recordRun`, from `RunSummary.cardsOnly`, each
  co-op player's own): the map lists draw a little card beside its beaten tick (`CardsOnlyMark`),
  and its details say "Beaten in Cards only".
- **The screen** (`ui/CardsScreen.tsx`): its classes are `ui-cards-*` and `ui-tcg-*` (`ui-card` is
  the level up's), with the preview's `ui-pack-preview*`, `ui-pack-rates*` and `ui-info*`. The album
  has no side panel: a found card pressed opens big in a window of its own (`CardWindow`), with the
  versions owned. A card's face is the card generator's printed frame (`ui/cards/card-front-*.webp`,
  made from `src/media/run-escape-card-front-frame.png`, see `scripts/cards/`), with the name,
  picture, type line, text and footer laid over it where the generator prints them, in
  percentages of its plate, in the generator's font (RuneScape Plain 12, `OSRS Plain` in
  `src/index.css`, loaded with the game's other fonts) and rarity inks (`CARD_INKS` in
  `content/cards.ts`, which the generator prints with too). The name is a sheen of its rarity's
  ink, so rarity shows at a glance as well as in its word; the sheen needs `color-mix()`, so it's
  under `@supports`, and a browser without it draws the plain ink (a fallback declaration before
  it wouldn't do: one with a `var()` is only found wanting once it's computed, leaving the name's
  fill transparent). A name ending in brackets ("Sanguinesti staff (uncharged)") puts them on a
  smaller line under it, the rest on one line a size smaller (`ui-tcg-name-main`). The picture is
  the item drawn from its model at the card's size (`ItemIcon`'s `large`). A face-down card is a
  picture (`ui/cards/card-back-*.webp`, the large one where it's shown big), kept to its shape:
  `scripts/cards/make-back.ts` fits it to the front's plate, at the fronts' sizes, so a card
  has one outline face up and face down. In the album, a missing card's number is laid on its
  back's cloth, level with a face's, so it takes no room from the picture and every slot is a
  card tall (a row with a gap the same height as one without). A pack opens on a playmat that
  fills the screen (`PackWindow`): its cards in a deck, each press
  dealing the top one face up into the row with a turn (none with `prefers-reduced-motion`); the
  row is scaled to the mat's own room (`matLayout`, measured, as the UI can be drawn bigger than
  the window), not below a size its words can be read at where the height allows, and overlaps the
  cards where it's still too wide. On the last deal, the empty deck fades out while the row
  centres and grows into the space it leaves. Reduced motion skips both transitions. The mat's
  slots, dealt cards and deck are a small card's size,
  as `MAT_ROW_HEIGHT` is, so they change with `.ui-tcg-small`; its faces and backs use the large
  pictures (`large` on `CardFace` and `CardBack`), as the mat draws them up to 2.4 times their
  size. A dealt card pressed shows big in the same window.
- **A pack's preview** (`ui/PackPreview.tsx`, `core/cardOdds.ts`): the shop's Preview lists every
  card a pack can hold on tabs by rarity (and All, each with its count, the last one kept per pack
  for the session), each card with its chance to be in one pack for this save, or Locked with
  "Unlock in" and the map that unlocks it (`cardUnlockMap`). The info icon opens a small popover
  (`InfoPopover`: on a press, or hover and focus with a mouse; shut by a press outside, the icon or
  Escape, which `CardsScreen` handles first) with two tables, Item chance (the rarity of each card's
  item) and Quality chance (its version), then the share of packs with a Very rare item, each card's
  foil chance and two footnotes: how the figures are got (locked cards don't count) and an example
  from the pack's own figures (`versionChanceFor`). The figures are `PREVIEW_PACKS` packs rolled as
  a bought one is (`simulatePackOdds`), a chunk at a time so a phone doesn't stall, on a generator
  seeded by the pack and pool, and kept till the pool changes; a test holds them to `exactPackOdds`.
- **Foils** (`CARD_FOIL_CHANCE`, a pack's own `PackDef.foil`): each card from a pack can roll a foil
  after its card and version, on the same numbers. A foil's a copy of its version, so it counts for
  Cards only as any copy does, and `SaveData.cardFoils` keeps how many of those copies are foils, by
  the same keys (`getFoilCopies`, `getCardFoils`). They're only for show: the card generator's gold
  reflection, a band swept back and forth behind the item as the window's own background
  (`ui-tcg-art-holo`), with the name in the foil's gold, both moving where the card's big, on the
  mat or under a pointer, with twinkling sparkles where it's big or turned over on the mat but
  never in the album's grid, and neither moving with `prefers-reduced-motion`; screen readers hear
  "Foil". The album has a Foils tab and shows a card at its best foil when one's owned; a foil dealt
  from a pack flashes once and chimes. The Collection log's Cards tab counts them.
- **What Cards only needs** (`ui/CardNeeds.tsx`): the window the details' card button opens (and the
  co-op lobby's What's needed, beside why a player can't ready) goes by `getCardRunNeeds`, as the
  run's check does (`getCardRunShortfall`), so they agree; it lists only what's still missing, with
  the Card shop on its pack (`GameClient.openCardShop`).
- **The Collection log's Cards tab** (`getCardEntries` in `content/collectionLog.ts`): a set for
  each kind of card, then the raids' finds, each card at its rarest version owned, its slot ringed
  in that version's colour and the version said in words. Its entries count themselves: the log's
  title total leaves the tab out (`getLogTotal`), so it's the game's own finds, and the cards' own
  count (each card once) sits on the right of the title bar. A trophy first found in a Card
  collection only run is listed in `SaveData.cardsOnlyFinds` (`recordRun`, from the run's
  `RunSummary.cardsOnly` and its own `trophies`, each co-op player's own), and the log gives its
  slot a little drawn card and its description "First found in a Cards only run".
- **Loading** (`migrateCards`, from `migrateSave`): only versions of cards that exist, whole counts
  capped at `MAX_CARD_COPIES` and `MAX_CARD_PACKS`.

### Thanksgiving's Avian Assaulter

The Avian Assaulter is Thanksgiving Harvest's `seasonalCharacter` and `only` there, so everyone
plays them on that map, solo or in co-op, and they're in no roster. `CharacterDef.fixedOutfit`
keeps their outfit's slots showing over passive and casket gear, without changing its stats. Their
Rubber chicken is `pickOnly`: they start with it and can upgrade it, but it isn't offered to
others. `maxWeapons` leaves room only for it, and `noItems` gives no passive slots and no casket
item (caskets pay only coins). The map's `noLevelUpCoins` drops the coins from the level up's
fallback once the chicken's maxed, leaving the shark: `Sim.roll` filters them after
`rollChoices`, so the RNG goes as before. Endless never falls back, since the chicken levels on.
The chicken's `WeaponDef.bloodHeal` rolls its heal on every hit, and each upgrade adds to
`WeaponState.healGain` by the offer's rarity (`BLOOD_HEAL_GAIN` in `Sim.ts`); `bossDamage` adds damage against bosses for that weapon only. `damageAgainst` is the
adventurer's bonus against enemies with those tags, on that hero's own damage only.
`CharacterDef.overheadSpotAnim` is a looping effect over each hero, only for show: the Avian's is
the cache's stun birds, without a stun. It's in the base bake and slim cache with the other
adventurers' effects. `EnemyDef.minionAttacks` lets a summoned (non-boss) enemy fight with its
`boss` attacks, as the Enraged Dark Chickens' surge does; set its `enrage.at` to 0.

### Props and opening cinematics

- **`MapDef.props`** (`MapPropDef`): NPCs posed on a map as scenery, playing their own animation
  on the sim's clock, drawn by `GameView.drawProp` and never in the sim. For what a loc can't be,
  such as a person standing guard (Vardhelm's two knights at the keep's door) or someone playing
  a skeletal animation (Yama on his throne). They're baked as the map's travelled to
  (`GameAssets.loadProps`), each NPC once, with what every map plays on it, as the slim cache
  keeps them (with the pets): a model has one key, whichever map baked it. A prop that acts has
  an `id` and `poses` (each an animation, played once into its `then` or looped), and the sim
  says which it's in (`Sim.setPropPose`, `propPoses`): Ocellus's Archive Guardian. `place`
  draws it only while the fight's in that place of a map of several (`ArenaFeatures.places`).
- **`MapDef.cinematic`** (`CinematicDef`): an opening cinematic, played as a run starts on the
  map (`GameClient.enterRun`), not on a retry (`startRun(mapId, false)`). It's data: a `cast` of
  NPCs posed like props (`CinematicActorDef`; `prop` stands one in for a map prop while it plays,
  so a prop can act and go back to standing), `cues` at seconds in (a seq played once or looped,
  overhead chat, a spot animation on someone, a sound, gone), and the camera's `shots`, the last
  of which is `{ player: true }`, the run's own camera. `client/Cinematic.ts` works out
  everything from the def and a clock: the camera's a monotone cubic through the shots per
  channel (target, height, pitch, yaw, distance), so it never overshoots one, with `hold` easing
  to a stop, and turns the short way round from one shot's yaw to the next; `CinematicPlayer` is
  the clock, which `GameClient.updateCinematic` moves on (100 ms
  a frame at most) and plays the cues' sounds from. `client/CinematicView.ts` draws the cast,
  their spot animations (lit through `SPOT_LIGHTS` on a lit map), overhead chat and the bars,
  and `GameView` hides the props it stands in for. The cast is baked with the props
  (`getPropRequests`, so the slim cache keeps them), its spot animations and sounds with the
  game's. A lair's cinematic as its boss wakes (`LairDef.opening`) is one too, on the sim's
  clock: see `MapDef.lairs` above.
    - It's view only, on each player's own clock, and never in the sim or its hashes, so co-op
      can't fall out of step over it. Input's held while it plays: any key or controller button
      (`GameClient.pressKey`) or a click or tap on the run screen (`.ui-cinematic`) skips it, and
      does nothing else; the HUD and touch controls are hidden. A solo run doesn't step until the
      last shot begins (`CinematicPlayer.holdsRun`); in co-op the run goes on with the player
      standing still (`updateCoop` sends no movement).
    - Nothing pops in as it flies: `getCinematicSquares` follows the camera's path (every
      quarter second, rays through the screen's middle, corners and edges, wide enough for a
      phone, to the ground or the render distance, with a margin) for the map squares it will
      see, and `GameClient.preloadCinematic` pins them (`MapManager.setPinned`: loaded wherever
      the camera is, never unloaded) and keeps the loading screen up until they're in
      (`getPinnedProgress`, 45 s at most). A key, button, click or tap there skips the wait and
      the cinematic both. In co-op a guest tells the host it's loaded only then
      (`cinematicLoaded`), and the host doesn't step until its own are in, so the run starts with
      everyone watching (the host waits 20 s at most for a guest, as for its map). They're
      unpinned as it ends or is skipped, and stream as usual from there.
    - `CinematicActorDef.head` is where an actor's overhead chat sits, when the top of its model
      isn't its head (Yama's is his throne's back). `MapDef.spawnFacing` turns the player as the
      run starts (south if it's left out), to face the way the cinematic's camera ends looking.
    - **A phone has to draw every shot.** A camera low and level sees much further than the play
      camera, and a city costs far more than a phone's 69k triangles. Vardhelm's close shots look
      down at a pitch of 240 to 320, so the city beyond stays out of the picture, and its flight
      starts 14 tiles out over the city and pulls back to the play camera's 18 once past it. With
      those, its shots come to 19k to 65k at 844 by 390, but one at 93k, over ground the play
      camera sees at 94k. With its close shots near level, they were up to 309k.
    - To watch one on the dev server: `game.selectMap("scaperune_vardhelm"); game.startRun()`. To
      hold a frame, from the console: `game.cinematic.held = true; game.cinematic.seconds = 12`,
      then `await frameProbe.sample(5)` for its triangles. The page reloads if a source file
      changes, which ends it.
    - **Not only openings.** A fight in parts gives each part its own (`MapDef.stages`'
      `cinematic`), played in place of the map's as that part's run starts, and not on a retry
      (`getRunCinematic`; `getMapCinematics` lists every one a map has, for what bakes and loads
      them). Beneath Cursed Sands' four bosses each have an entrance
      (`scaperune/maps/cursedSandsEntrances.ts`): the boss stands where it rises and says its
      piece, and its stand-in goes as the run starts (the last shot's start), with the boss's own
      intro rising there, so it's never there twice.
    - **In the dark.** On a map with `lighting`, a cast member's `light` (`CinematicActorDef`) is
      on them while they're drawn, and a spot animation in `SPOT_LIGHTS` lights them while it
      plays (`CinematicView.getLights`, offered to `SceneLights` as `KIND_CINEMATIC`).

#### The shot editor

Shots are easier placed by eye than typed. `?director=<map id>` on the dev server (or
`game.direct()` mid-run, `game.direct("battle_for_varrock", 1)` from anywhere) starts a run on the
map and opens the shot editor (`client/CinematicDirector.ts`, its panel `ui/DirectorPanel.tsx`) on
one of its cinematics: its opening, a new one if it hasn't got one, or a lair's (the panel's list,
`getDirectorChoices`). The run never steps while it's open, nothing pauses it, and no run is
recorded: Exit leaves it for the title.

- The cinematic's held at the playhead (`CinematicPlayer.held`, so there's no skip hint), its cast,
  cues, bars and sounds just as they play. Play (Space) plays on from there; the timeline moves the
  playhead, shows the cues along its top (hover one for what it is) and the shots as diamonds, the
  run's camera as a square, which drag in time.
- Your own camera starts from wherever the path is: drag to turn it, right or Shift drag to move it,
  the wheel to zoom, WASD and Q E to fly (Shift faster), the arrows to turn. Enter adds a shot
  there at the playhead (or sets the shot already there, rounded to a tenth of a second), U sets
  the selected shot to it, H holds a shot, Delete takes one out (never the first, nor the run's
  camera at the end), R puts the camera back on the path and V hides the panel to see the frame as
  a player does. A shot added at the end pushes the run's camera 2 s on; a new shot's yaw is the
  way round nearest the one before, so the camera doesn't spin the long way.
- Copy code (or Show code) gives `seconds` and `shots` to paste over the def's own, or a whole
  `cinematic: { ... }` for a map without one, in world tiles: constants like `YX` come out as
  numbers. Prettier wraps the long lines. The cast and cues are left as they are in the file.
- The shots are kept as a draft in the browser (`run-escape-director-drafts` in localStorage, by
  map and cinematic) as they change, so a reload doesn't lose them, and come back the next time
  it's opened. Revert drops the draft for the file's shots; a draft that matches the file goes by
  itself.
- What the shots will see is pinned as they settle (`MapManager.setPinned`, a quarter second after
  the last change), so playing back doesn't wait on squares. A lair's opening plays on the editor's
  clock, not the sim's, so its boss doesn't rise: only the cast does what it does.
- It's a mouse and keyboard tool on the dev server, and never in a player's game.

#### Trailers

The shot editor's Trailer row records its cinematic to an MP4 in `trailers/` (gitignored):
`client/TrailerRecorder.ts` in the page, and `scripts/dev/trailer-server.ts` on the dev server at
`/__trailer`, which needs [ffmpeg](https://ffmpeg.org/) on the PATH, or `FFMPEG` set to it before
the server starts. From the console, `game.recordTrailer({ ... })` takes everything
`TrailerOptions` has: `width`, `height`, `fps`, `from` and `to` (seconds, which can go past the
end, the camera resting there), `live`, `warmup`, `sound`, `volume`, `music` and `name`.

- It's frame-exact, however slowly the frames draw. The renderer's own loop stops and each frame
  is drawn by hand (`Renderer.frameCallback`) on a clock of its own (`VirtualClock`, in place of
  `performance.now`), a frame's time apart, so actors' animations, hitsplats and the camera's shake
  keep time too. The game's loop and clock come back however it ends.
- Both canvases are drawn at the trailer's size, whatever the window's, by sizing them on the page
  and shrinking them to fit with a transform (the renderer and `Overlay` go by `offsetWidth`, which a
  transform doesn't change). The 3D canvas isn't kept once it's shown, so each frame's read back in
  the same task it's drawn in, with the overlay over it, and sent as raw RGBA to ffmpeg's stdin.
  Only the canvases are in it: no HUD, toasts or panel.
- Sounds aren't played while it records. `GameAudio.startRecording` keeps what's asked for, with its
  time (each sound's gap and the voice limit go by the trailer's clock), and the music as it
  changes. They're rendered after the frames (`renderRecording`, an `OfflineAudioContext`) at fixed
  levels, not the player's settings, and ffmpeg adds them, brought up to a video site's loudness.
- What the camera will see is loaded first, with real frames, before the clock's taken over.
- `live: true` lets the run play on behind the cinematic, the player stood still: no one's hurt
  enough to die, level ups take the first choice, caskets are taken and visitors sent off.
  `warmup` plays that many seconds unseen first, so there's a fight on when it starts.
- Escape or Cancel stops it, and nothing's kept. Headless, on a software renderer, a 1080p frame
  takes a second or so: a short `from` and `to` is enough to check it works.

### Raids

The Tombs of Amascut (on the Raids tab, behind its quest, Beneath Cursed Sands): its plan, and how
it was built, are in `docs/design/tombs-of-amascut.md`. Its map is `MapDef.tombs` (a Nexus with a
door to each path), and its invocations (`content/invocations.ts`) take hard mode's place there:
the sim's `hardScale` is their raid level's (`getRaidLevelScale`, `RAID_LEVEL_SCALE`), and `hard`
stays off.

`MapDef.raid` makes a map a raid: rooms in `content/raids.ts`, each with its waves, its boss and
where things are. `Sim.stepRaid` runs them: a room's waves until its boss is due, then the party's
moved into its boss room (`startRaidBoss`, `moveParty`), and once the boss is down the room's scored
(`scoreRaidRoom`), each player gets the supply chest (`openNextRaidShop`, an event offer paid in
raid points) and the next room starts. The last room's boss is the final boss, and its chest
(`openRaidChest`) goes on the result. Raid wins are kept by the save like a campaign map's; hard
opens after one, endless never does, and expert mode (`SimOptions.expert`, solo only for now) after
a hard one. Expert's chest gives one of Lil' Zik's looks each clear (`isEveryTimeTrophy`) till
they're all found. Every raid chest (the Theatre's, and the Tombs' `openTombsChest`) gives only
trophies the hero hasn't found (`Sim.hasTrophy`): found this run, or in the save
(`SimOptions.trophiesFound`, from `getTrophiesFoundForRuns`: the `isRaidChestTrophy` ones, and
a set's pieces a win gives one at a time, `isOnePerWinTrophy`, Christmas Eve's outfit). A
roll with nothing left isn't made, and `RaidChest.purpleLeft` says whether a purple was there to
find. A co-op player's go in their `Loadout` as `trophies` (the relays pass them as they are, and
`cleanLoadout` keeps only those), so every copy rolls each hero's chest the same way.
A hall's teleporter (`stepTeleporter`) asks before skipping to its boss,
`SimOptions.raidTeleports` times a raid, in the halls `SimOptions.raidPortals` says
(`getRaidPortals`: rooms whose boss the save has a kill of, in any form). The game draws the portal
(`raidTeleporter`), as it isn't in the map. A room runs on a clock of its own, from
`raidRoomStartTick` (what its waves and events go by), and its boss comes at `raidBossDueTick`: the
gap between its `RaidRoomDef.at` and the last room's later, or at once when the portal's taken. So a
quick kill or a portal never lengthens the next room, and a slow boss never shortens it. Enemies'
hitpoints and damage, and caskets, go by `paceSeconds`: where the room would be in the run with no
boss time before it, so a long fight doesn't make later rooms tougher either. A room's waves
(`roomWaves`) keep Lumbridge's pace for where it is in the raid. `NYLOCAS_HALL_CROWD` scales the
Nylocas hall's (spawn rate, the numbers alive and its ring), as most of its Nylocas shoot: it was
half until monsters' shots were held to a few at a hero (`CROWD_SHOTS_AT_ONCE`) and halved in a raid
(`RAID_CROWD_SHOT_DAMAGE`), and is 1, the pace's own, since. Raid bosses' hits are
lightened to match a faster `attackInterval` (`oftener` in `theatre.ts`), and their bullets can hit
again after `BULLET_GRACE` rather than a second. The Maiden, the first boss, is the exception: her
hits are scaled down by `MAIDEN_HIT_SCALE`, and her `bulletGrace` is a full second. Every one has an
attack for whoever's within `CLOSE_REACH` (a swing round it, or a `slam`: a ground mark under it),
and `oftener` gives those `CLOSE_WEIGHT`. Their patterns don't set `BulletPatternDef.from`, so
there's no safe spot on them. `CLOSE_REACH` is past the longest melee reach (the scythe's), and the
slams are as wide, so there's no ring round a still boss to hit it from untouched. Each has
something for a player keeping away too: a closing ring, a leap (`minRange`) or ground marks on
them. A closing ring stands where it formed for `RING_HOLD` (`BulletPatternDef.hold`, a bullet's
`wait` in `BulletPool`) before it comes in, hurting whoever walks into it meanwhile, and as long
on hard and expert. Only a closing ring can take a `hold` (a test checks). `closingRing` in
`theatre.ts` sets each ring's `interval` to its hold and time to close in plus `RING_REST`, so a
ring's next volley forms only once the last is in. The boss stands only for its `channel` (as long
as before), then attacks between the rings, but a boss with a ring that holds starts no other
such attack until its last ring is in (`ringsUntil` on its state, in `Sim.startPattern`). That
goes by the pattern's volleys and `interval`, so any ring with a `hold` needs an interval that
leaves it time to close in, whoever's it is (a test checks every boss's). It's checked only where
a boss picks its next attack, not for a chain, a follow or an opener. A nap that comes due while
the Bloat's swarm is still coming waits for its last ring to go out, so none come while he's
down, and meanwhile he fights on with nothing that fires more (`stepNap`). Each
boss has a mechanic of its own that makes the fight longer by making it harder, not by more
hitpoints: the Maiden's healers (`summonsAt` with `nylocas_matomenos_healer`), the Bloat's
naps, Nylocas Vasilias's colours on normal (`colours.offStyle`: the other styles do that share, with
the prayer on top for missiles and magic; its own gets through the prayer for `ownStyle`),
Sotetseg's `shadowRealm`, Xarpus's `exhumes` and Verzik's `yellows` (all run by `stepOrdeal`, an
exhumed by `stepExhumed`). The raid's six Nylocas are copies (`RAID_NYLOCAS`, `tob_` ids), slower
by `RAID_NYLOCAS_SPEED`, the green and blue ones shooting, so Morytania's play as they did;
`raidVersion` swaps them in for whatever a raid boss calls. A summon that doesn't fit `distance`
out (a wall) comes on nearer the boss, so the Maiden's healers all come. A room's speed points go
by its `par`, the seconds its fight's tuned to take (all of them within it, none by `SLOW_PAR`
times it). On expert, a weapon's targeting skips an enemy of
another style (`nearestEnemies` takes the weapon's style: thralls, the cannon and power-ups pass
none and go for any), and `wrongStyle` stops its hits and venom, a venom tick included once Vasilias
turns (needing all three styles is the design, as in OSRS); a ground spot with `awayFrom` falls back
to the walkable try furthest from the boss, never off the map; an ordeal waits while its boss's
expert projectile is in the air, the boss shielded meanwhile so the wait can't take it past a phase,
and throwing no more of expert's own; and a stare is shown `BossDef.stare.warning` before it turns
(`STARE_WARNING_SECONDS` unless set): the boss faces where it'll stare, and the notice names the
side. Armour takes at most `ARMOR_CAP` of their hits (`BossDef.armorCap`, looked up in
`damagePlayer`, so it holds for a stomp, a pool or a stare too; a ground mark keeps its boss's id
for once it's gone). On hard and expert, patterns fire `MapDef.hard.bullets` times their bullets
(`Sim.bulletScale`) with the space between them as wide: a ring's gap is an angle and keeps its
width, a wall's or closing ring's gap grows with the count, a spread fans out wider (up to its
`maxArc`, past which its bullets close up instead), and a ring or spiral with no gap keeps its
count. Their hitpoints (each room's `bossHp`) are tuned to players' clears, not the bot's: it often
dies to the Maiden. It makes for a closing ring's way out only
with `DODGE=1` (`cageGap`), so sim a change to the rings with that.

`?raidtest` (dev server only) gives each of a raid's rooms two minutes of waves and every level
up's pick at its max; `?raidtest=short` does only the first.

### A floor that fights back (prototype)

`MapDef.floor` (`FloorDef`) makes a rectangle of the floor move: slabs rise under the player in
waves, and tiles fall away. It's a prototype of the Wardens' third phase in the Tombs of Amascut, on
one dev map, `scaperune_wardens_floor` (Dev maps on the dev server: the real room, cut from the
cache by `scaperune/maps/wardensFloor.ts`, its script in `content/wardensFloor.ts`).

- `core/ArenaFloor.ts` runs the script: each pattern works out every tile's warning and rise (or
  fall) when it starts, into per-tile arrays the client draws from. `Sim.stepFloor` hurts whoever's
  middle is on a tile while its slab's up, and a tile that's fallen puts whoever was on it on the
  nearest tile that isn't going (`Hero.drag`, frozen meanwhile), hurt.
- A fallen tile is blocked floor on the grid (`ArenaGrid.dropTile`): `Steps` is worked out again
  round it and `ArenaGrid.version` goes up, so each hero's flow field is worked out again too.
  Flying enemies cross holes. Grids are kept between runs, so `ArenaFloor` puts every tile back as
  a run starts.
- `client/FloorView.ts` draws every tile as the rising slab's model (spotanim 2220) at rest, over the
  hidden floor, so each can move on its own and a fallen one opens onto the pit under it. The
  warnings are the tiles' own movement and the light under them: a tremor (rattling up off its
  bed and twisting) before a rise, the same tremor with a sag and a darkening before a fall, and
  under each such tile the floor's gold light (`FloorDef.glow`), which shows only through the
  seams the tremor opens and grows as the moment nears. It's the slab again just under the tile,
  drawn with a negative `flash`, which `actor.vert.glsl` takes as a glow in the tint's colour.
  The cache's rising slabs (2220 to 2223, seqs 9697 to 9700) are the rise itself, tipped three
  ways (2223 moves as 2221 does), and there's no tremor among them, so it's in code. Hits are a share of the player's hitpoints, so any
  adventurer can try it.
- What it throws up (`FloorDef.effects`) is drawn from the floor's arrays and the clock alone, with
  no state: dust as slabs rise, grit falling off a tile about to go, and chips and dust with a
  falling tile. Each is on a share of the tiles, to keep a phone's triangles down. A tile beside a
  hole has its thickness drawn under it (the slab again, lower and darker each time), so every
  hole, one tile or most of the floor, has the same cut edge going down into the dark. Under the
  floor (`FloorDef.under`) is one structure on a grid symmetric about the floor's middle: the
  Tombs' gold-banded pillars every six tiles both ways, beams between them, the engraved wall
  going down round the floor's edge, and a dim amber glow far below. Only what's within a few
  tiles of a hole is drawn.
  `FloorDef.shake` has the sim shake the camera (`bossImpact`) for a slab beside a player or a
  tile going near one, which Settings can turn off.
- The pit is terrain, so it moves under the floor as the camera does: the floor's tiles are a
  bridge (`TILE_BRIDGE` on level 1) nine tiles over a pit with no floor and nothing of the map's in it, and the
  player walks the deck (`ArenaGrid.getHeight`'s bridge heights).
- What else a floor can do is all optional on `FloorDef` (the map-making guide, "Floors that fight
  back"): tile effects (`Sim.stepFloorEffects`, and `PlayerMovement`'s `floor` rule for haste, slow
  and ice), tiles that rebuild, pressure plates and actions (`ArenaFloor.act`, `Sim.floorAct`,
  `BossAttackDef.floor`), phases, raised tiles and ramps (`ArenaGrid.addLedge`, `ArenaFloor.liftAt`,
  which `GameView` stands actors on), and pillars that stop shots and sight (`ArenaFloor.blocksSight`).
  The `lanes` pattern raises lanes through the player, down the floor, across it or both: where
  they cross, the lane down wins (Yama's shadow lanes). The `plus` pattern raises a tile and then
  `arm` tiles out from it each way, one step at a time (where a Voidflare bursts).
- **A floor over the ground** (`FloorDef.onGround`, the Battle for Varrock's palace) is laid a
  whisker over the map's own ground, with no pit. Nothing under it can show, so `FloorView` draws
  no light under its tiles and no cut edge beside what isn't floor. A tile is drawn as its top
  alone (`topOnly`) unless it's coming up, cued or trembling as well as at rest, since its sides
  are a whisker. Without that, Yama's patterns on its paving (110 triangles a tile whole, 38 as a
  top) took a phone from 57k to 101k. They now peak at about 60k, and `floorLint` counts it the
  same way.
- Two renderer pieces are the floor's. `ActorDrawOptions.early` draws an actor before the
  silhouettes (`ActorRenderer.renderEarly`), so the player shows through a floor's pillars and
  raised tiles as through walls. `ModelBakeRequest.topOnly` bakes a model's upward faces near its top
  alone: a tile at rest among others is drawn as that. `window.floorWholeTiles = true` (dev) draws
  them whole, to compare.
- The floor preview, `?floorpreview` on the dev server (`ui/FloorPreview.tsx`, checks in
  `core/floorLint.ts`), draws a floor flat and plays its script on a timeline.

### Pets

A pet (`content/pets.ts`) is a trophy with a follower NPC, taken along as `SaveData.pet`. The sim
never sees where one is: `client/PetFollowers.ts` walks each player's pet on the sim's ticks, from
`GameClient.update`, and `GameView` only draws it (on the menus, `GameClient.submitActors` stands
it beside the character). So a looks-only pet can't change a run, and co-op's copies agree without
it.

- **Fighting pets** (`PetDef.power`, Act II's Awakened fights' pets, Butch first) are the
  exception. The pet's id goes in as `SimOptions.pet` (solo) or `HeroOptions.pet` (each co-op
  player's, from their `Loadout.pet`, kept only if the game has that pet), and `Sim.stepPets`
  plays its power on the sim's ticks for that hero: Butch's leap onto the nearest enemy within
  `reach` every `every` seconds, a cleave where he lands scaled as power-ups' damage is
  (`pet:butch` in `damageBySource`). It emits `petLeap`, and `PetFollowers.leap` flies the
  follower there and walks it back. Not on a boss fight map (`MapDef.fight`). A run with a
  looks-only pet or none plays as before (`Vardorvis.test.ts`). The bot takes one with `PET=butch`.
  The Wisp's power is a `call` (`Sim.stepCallingPet`): every `every` seconds the bones and coins
  within `reach` of its hero are set `attracted` (as a magnet does), and every `soul` seconds that
  its hero's hurt, a heal of `heal` of their hitpoints lands `travel` seconds later
  (`Hero.petSoulTick`, `petSoulLands`), with the soul's glow on them. It emits nothing.
  Baron's is `gas` (`Sim.stepGasPet`): once `crowd` enemies are within `reach` of its hero, a cloud
  `size` tiles across lands round them for `seconds` (`Hero.petCloud`), slowing what's in it
  (`Enemy.slowed`, `slowPace`) and poisoning it (`envenom`, `pet:baron`), the Duke's gas spot
  animation kept up over it; then it sleeps `every` seconds. It emits `petGas`.
  Lil'viathan's is `bubble`: every `every` seconds without one, a bubble round its hero
  (`Hero.petBubble`, drawn as the Leviathan's magic orb round them by `GameView.drawPetBubble`).
  The next enemy's hit on them (`damagePlayer`, after Step between) takes up to `share` of their
  most hitpoints off it and pops it (`popBubble`), knocking back what's within `push` tiles as a
  weapon's knockback does, and the wait starts again. It emits `petBubble`.
  The Olmlet's is `crystals` (`Sim.stepCrystalPet`): once `crowd` enemies are within `reach` of
  its hero, `count` of the Olm's crystals (`spotAnim`) fall from `fall` tiles up over
  `fallSeconds` (`Effect.fall`, drawn by `GameView`) onto the enemy with the most of the rest
  round it, one on it and the rest `spread` tiles round it (`Hero.petCrystals`), each hitting what's
  within `radius` as they land (`pet:olmlet`); then it waits `every` seconds. It emits nothing.
- **Raid passives** (`PetDef.raid`, the Olmlet's and his forms'): a kind and an amount, for its
  hero in a raid alone (`map.raid` or `map.tombs`). `createHero` keeps the pet as `Hero.raidPet`
  only there, so nothing else reads it and a run off a raid plays as before. Each kind is read
  where its effect is: `bossDamage` in `damageEnemy`, `bossLifesteal` at its end, `bossGuard` in
  `damagePlayer`, `regen` in `stepPlayer`, `speed` as a stat part (`eachStatPart`, source
  `pet`), `points` through `petPoints` (the Theatre's and the Chambers' room scores, the Tombs'
  points). The Pet row says it (`PET_RAID_TEXT`). A pet's other forms are pets of their own with
  `look`: their name and icon, and the trophy that brings them (the Metamorphic dust's five).
  On a Card collection only run that trophy's card takes them along (`petCardId` in
  `core/cardRuns.ts`, co-op's loadout check too).

- **Where it goes:** just behind its player as they're drawn, which for a co-op guest's own hero
  is the predicted pose (`view.localPlayerPose`), ahead of the sim. It keeps clear of thralls, walks
  with the map's collision, and stands still when a wall keeps it from its spot, rather than
  walking on the spot. Past `PET_LEASH` it's put back beside its player, moved out from where they
  stand so it's never put in a wall.
- **Its speed** is its player's (`walkSpeed` in `core/PlayerMovement.ts`, sled and boots and all)
  and a bit more. `walkToward` there is the step it shares with thralls.
- **Co-op:** a player's pet goes in their `Loadout` as `pet`, which the relays pass on whole, so it
  needed no relay change. A pet id a game doesn't know is left out.
- **Baking:** most players haven't found one, so pets aren't in `getBaseRequests`.
  `GameAssets.getPet` bakes one the first time it's drawn, and `travelTo` bakes the party's with
  the map. `slim-cache.ts` keeps every one (`getPetRequests`).
- **The Pet row** (`PetRow`, under the adventurers) is one line on a phone held sideways, its name
  hidden and its tiles swiped, so the adventurers above it keep their room.
- **A new pet** needs a trophy that drops it and an entry in `PETS` with the follower NPC's id and
  animations. The cache has two NPCs for each pet: `scripts/cache/find-npcs.ts` marks the one
  that's the follower (it's the one with the Metamorphosis option). The other one looks different
  for some pets.

### An act's ending

An act (`content/acts.ts`) can have an ending (`ActDef.ending`): a title and a few lines of story,
told once every one of its slots' Awakened fights (`ActSlotDef.fightId`) is beaten, whichever was
last (`isActEnded`). As a win is banked (`GameClient`, after `recordRun`), `takeActEnding` returns
an act whose ending is due and marks it told in the save (`SaveData.actEndings`), and the store's
`actEnding` puts `ActEndingModal` over whatever's up, a line at a time (a click shows the rest).
Once the act's ended its middle card on the map screen says so and plays it again
(`GameClient.showActEnding`); the card fills in a pet's icon for each Awakened fight beaten. The
lines are in `world.json` (`act.<id>.ending.*`, from the extractor). What opens once the act's
ended (the Forgotten Four gauntlet, build order step 15) goes by `isActEnded` too.

### The Wardrobe

The Wardrobe (`ui/WardrobeScreen.tsx`, a tile on the title screen) is the player's look: a body
(body type A or B, a kit for each body part and the five body colours, as character creation
picks them) and an outfit, slot by slot, worn on every adventurer. It's looks only, like a pet:
the sim never sees it.

- **What's in it:** `content/cosmeticItems.ts` is generated from the cache by
  `scripts/cache/cosmetics.ts`: every item worn outside the weapon slot that both bodies can wear,
  one of each look (items with the same worn models and colours are one piece), with a rarity by
  its value in the cache (and the discontinued holiday rares made Very rare). The same script
  lists the kits character creation offers. Run it again after moving to a newer cache. A body
  always has a jaw: it's the chin and mouth (the hair kits have none), so there's no "none", and
  body type B's default is its clean-shaven one (296, the counterpart of type A's 14). Prices
  go by rarity, `COSMETIC_PRICES` in `content/wardrobe.ts`, except 3rd Age's dearer
  `THIRD_AGE_PRICE` (by name), paid from banked coins like the Armoury. An unlocked adventurer's own pieces are the player's for nothing
  (`getPieceAdventurer`): the script keeps an adventurer's id where an item shares its look.
  Collection log finds are never sold: `FOUND_PIECE_TROPHIES` in `content/wardrobe.ts` names the
  trophies whose pieces are worn once the trophy's in the save (`getPieceTrophy`): the trophy's
  own item if it's worn, and any others listed with it (what it makes in OSRS, as the hilt's
  defender, or other looks of it, as Masori (f) or the Chompy bird hat's). `ownsCosmetic` goes by
  the trophy alone for those, and `buyCosmetic` and loading a save's `cosmetics` refuse them. The
  Store still lists them, to try on, with where they're found in place of a price. A trophy
  that's a worn item belongs in the list, or the store sells it.
- **Saved** as `SaveData.cosmetics` (the pieces bought) and `SaveData.look` (a `WardrobeLook`).
  `cleanLook` drops what this game doesn't know, and for the save, pieces it can't wear.
  `SaveData.outfits` are outfits kept by name (`SavedOutfit`: the pieces and `overGear`, not the
  body), saved over one of the same name, cleaned by `cleanSavedOutfits`.
- **Worn:** `getCharacterAppearance(characterId, look)` puts the body on and the outfit over the
  adventurer's own pieces; a slot set to -1 shows the body. In a run (`getRunAppearance`) gear
  from passives and caskets goes over the outfit, unless `look.overGear` keeps it on top. The
  weapon slot is always the run's. Adventurers who look like someone (`wearsWardrobe`: a fixed
  outfit, or kits of their own) keep their look.
- **Trying on:** a piece picked in the store is shown on the menus' adventurer
  (`GameClient.previewLook`) until the Wardrobe's left. On the Appearance tab the adventurer
  stands in the body alone (`showBareBody`, `getBareAppearance`: nothing worn, no weapon) so
  what's changing can be seen. The Wardrobe holds the title camera still in front of the
  adventurer and turns them instead (`turnWardrobeModel`, the actor's yaw), with its arrows or
  by dragging the courtyard: `useDragToTurn` takes a press that lands on the game's canvas, as
  the screen lets everything but its panels through, so it needs no area of its own on any
  layout. Random (`randomBody`) is any kit and colour of either body.
- **Body colours:** `PlayerModelLoader` recolours as the client does, from its tables (not the
  cache's). Hair and tops have a second colour too (`BODY_COLOR_SOURCE_2`, the newer hairstyles'
  and beards' streaks, made in pink), recoloured by every choice, the first included: without
  it they come out pink. Skin is 4550, but a few worn models paint some of theirs a shade off,
  mostly where the item's other body has 4550, so it stayed the default skin whatever was
  picked (Dragon plateskirt (cr)'s legs on body type A). `STRAY_SKIN` lists them by model id, with
  their shade, and they're made 4550 as they load. It goes by model, not shade: 4544 is the
  Zombie helmet's face on body type B but the Camel mask's fur. A newer cache can bring more:
  compare each item's two models for faces that are 4550 on one body and as many of another
  colour on the other, and look for shades a step or two off 4550, then try the suspects on in
  green skin. Some are meant: the Odd spectacles' false nose, and fur, biscuit and wood.
- **The Customisable max cape** (`content/maxCape.ts`) is a Max cape item with no recolour of
  its own (13342) sold as a piece of its own, spliced into `COSMETICS` by hand. The cache's max
  capes are all one model recoloured, so its parts (`CAPE_PARTS`) are that model's face colours,
  grouped by where they are, and `CAPE_PRESETS` are the other max capes' colours for each part. `WardrobeLook.capeColours` (and a `SavedOutfit`'s) is a colour a part,
  OSRS's 16-bit HSL; `getCapeRecolors` turns it into pairs of from and to, keeping each shade's
  lightness apart from its part's main colour, and `applyCapeColours` puts them in
  `PlayerAppearance.recolors` for the cape slot, only while it's the cape worn (gear can go over
  it). `PlayerModelLoader` repaints that slot's worn model with them (`recolorAtOnce`: all at
  once, so a colour painted can't be painted again by the next pair, and nudged off the body's
  recolour sources, which the merged model is recoloured by after), and they're in the
  appearance's key, so each set of colours is its own bake. The picker (`CapeColours` in
  `ui/WardrobeScreen.tsx`) previews a slider at most every `PREVIEW_MS` and keeps the colours once
  it's been still for `KEEP_MS`, or as it closes, since a drag would otherwise bake a model a
  frame. It gives the client the colours alone (`GameClient.setCapeColours`,
  `previewCapeColours`), which go on the look worn by then: the click that closes the picker can
  have changed the outfit, and a whole look from before it would put the cape back on. Icons take
  the same pairs (`ItemIcon`'s `recolors`, through `ItemIconLoader` to
  `ObjModelLoader.getModel`, which keeps no model it repainted). `scripts/cache/check-items.ts`
  checks the parts' colours are in the model and the presets are what the max capes recolour to.
- **Co-op:** a player's look goes in their `Loadout` as `look`, which the relays pass on whole,
  so it needed no relay change; `beginCoopRun` cleans each hero's.
- **Slim cache:** `slim-plan.ts` bakes every piece and every kit on both bodies, a piece of each
  slot at once (shields one at a time, as a piece covering the shield slot would hide one), and
  every worn item and power-up look on body type B too. That's what lets a deployed game draw a
  body type B at all: before the Wardrobe, nothing in the game wore items' female models.

### The player-owned house

What it's for is in `docs/design/player-owned-house.md`, and what a player sees in `docs/GAMEPLAY.md`.

| File                                      | What                                                                    |
| ----------------------------------------- | ----------------------------------------------------------------------- |
| `content/house.ts`                        | Styles, lands, plots, ranks, comforts, feasts, names, what a rest costs |
| `content/houseFurniture.ts`               | Every kind of furniture: its pieces, where it goes, the rooms it suits  |
| `content/houseRooms.ts`                   | Every room, and what it's furnished with if it's bought that way        |
| `content/houseDetail.ts`                  | How much there is to draw of each piece (`check-house.ts --write`)      |
| `content/houseMap.ts`                     | Its `MapDef` (`HOUSE_MAP`) and the map squares it's built on            |
| `content/showHouses.ts`                   | Our own houses, always open to visitors                                 |
| `core/housePlacing.ts`                    | Where a piece can go in a room, how it turns, and the locs it's made of |
| `core/house.ts`                           | Buying, placing, comforts, feasts, rests, and loading a saved house     |
| `core/houseCode.ts`                       | A house as a line of text, and back                                     |
| `core/houseSamples.ts`                    | A house with every piece there is, for the tests and the slim cache     |
| `scaperune/house.ts`                      | Builds one as a map, from OSRS's own room templates                     |
| `client/HouseSession.ts`                  | A house being walked round: its squares, what's in reach, a try-out     |
| `client/HouseBuilder.ts`                  | The piece in hand: held, moved, turned, stretched, put down, undone     |
| `client/HousePointer.ts`                  | The mouse and fingers on the house while it's furnished                 |
| `client/HouseResidents.ts`                | The pets and the owner, for show only                                   |
| `client/HouseDirectory.ts`                | The list of open houses, and guests' tips                               |
| `server/cloud-saves/houses.mjs`           | The list's Worker side (`server/cloud-saves/README.md`, Houses)         |
| `ui/HouseScreen.tsx`, `ui/HouseVisit.tsx` | The House screen's tabs: your house, visiting, sharing yours            |
| `ui/HouseHud.tsx`                         | The HUD in a house                                                      |
| `ui/HouseBuild.tsx`                       | Building: the panel's tabs, and its House tab (name, style, land)       |
| `ui/HouseFurnish.tsx`                     | Its Furniture tab: the groups, what's in the room, and what's put away  |
| `ui/HouseRooms.tsx`                       | Its Rooms tab: the plan, a room's buttons, new rooms and more land      |
| `ui/HouseBar.tsx`                         | The bar under the house: whatever's in hand, tried out or picked        |
| `ui/HouseTiles.tsx`                       | A tile of the panel's lists                                             |

- **It's a map.** The cache has every room of OSRS's houses as an 8 by 8 tile template, in every
  building style (map squares 29 to 31 by 110 and 111, a style to each square and level), with a
  marker wherever OSRS has furniture, a door or a window. `buildHouse` cuts each room's, turns it,
  clears the markers, opens the doorways that meet and walls up the rest, and puts the player's
  furniture where they put it (`getRoomLocs`). The land
  is grown with no house on it, by the plot's size alone, and the house is set down in it, so that
  nothing moves as rooms do (`check-house.ts` checks). Its squares are its
  own, and are written again on each change: only those that came out different are loaded again,
  with their collision and the minimap (`GameClient.refreshHouse`).
- **Walking round it is a `Sim`** on `HOUSE_MAP`, with no waves, so moving, the camera, touch and
  controllers are a run's. `GameClient.house` says it's a house and not a run: nothing's banked,
  `ui.house` (a `HouseView`) is what its HUD shows, and keys go to `onHouseKey`. `HOUSE_MAP` isn't in
  `MAPS`.
- **Furniture goes anywhere.** A `PlacedPiece` is `[key, x, y, turn?, w?, h?]`: its south-west tile
  in its room **as the room is unturned**, so turning a room turns nothing in it (`turnPiece` gives
  it as the room stands). A turn is a quarter each, or an eighth with 4 added for what's square and
  stands free. Rugs, floors, fences and hedges are laid by the tile, `w` by `h`. `HousePlace` says
  how a kind goes: on the floor, on a wall, along a tile's edge, or as a garden's whole ground.
  `findPlacingProblem` is the one rule for what can stand where, and adding, moving, loading a save
  and reading a code all go by it.
- **There's always a way through.** A room's doorways have to reach each other round its furniture.
  A garden can be fenced on any side, but a fence that would leave a room with no way to it from the
  garden everyone arrives in is refused (`getCutOffRooms`). That has to come out the same in whatever
  order pieces are read back, so what a single room allows never goes by the rooms round it.
- **How much a house holds** is `MAX_ROOM_PIECES`, `MAX_HOUSE_PIECES` and `MAX_HOUSE_DETAIL`, which
  is triangles: a combat ring is 24 times a plain chair. A crammed house of ordinary furniture is about
  125k triangles on a phone, and the worst that can be made about 300k (it was 500k without it).
- **Building** is `HouseBuilder`'s. The piece in hand isn't in the house as it's built: `getGhosts`
  has `GameView.drawFurniture` draw it as an actor (`GameAssets.getFurniture`), with an outline, or red
  where it can't go, so nothing's built again until it's put down. The scene lights a loc once it's
  turned, so each of its turns is baked, or a piece would change colour as it's put down.
  `HousePointer` casts the mouse
  onto the ground (`castToLevel`), and a finger pushes the piece from wherever it's put. The keys and
  a controller step it by the tile (`PadMode` "build"). Undo is for the visit, and another change to
  the house (a room moved, land bought) clears it.
- **The panel's for choosing and the bar's for doing.** `HouseBuild` draws both. The panel is tiles:
  the group that goes with the room you're in first, and what a tile is in a line under them
  (`onInfo`), since a tile only has room for its icon and price. Everything that acts on one thing
  (Place, Turn, Swap, Buy, Undo) is on the bar, so it's always in the same place. Put a new action
  there and not in the panel. On a phone the panel goes while a piece is in hand.
- **Dragging** is the mouse's alone, in `HousePointer`: pressed on a piece and moved, it's in hand
  till the button's let go, and it stays in hand where it can't go. A finger picks a piece with a tap,
  and its drag pushes what's in hand. Z undoes, and Q and E go from room to room with nothing in hand
  (`BUILD_KEYS` in `GameClient.ts`). Escape gives up a try-out before it shuts the panel.
- **A room's turned to a doorway** as it's tried out or moved (`findFacing`, `moveRoom`), where one
  leads to its square, and the bar says so where none does. `turnRoom` is still the player's.
- **Its walls are cut back.** Each room brings its own, so most stand back to back with the next
  room's, and drawn whole they were most of a big house's triangles. `cutHiddenWalls` gives a wall
  whose back or ends are covered a derived loc (`getCutWall` in `LocOverrides.ts`): the same model
  with those faces clear (`hideWallFaces`), so what's left is lit just as it was. The three styles
  whose walls are a few plain faces aren't in `HOUSE_WALLS`. `ModelData.simplify` won't do here: it
  crumples brickwork.
- **What the checks can't see.** `check-house.ts` knows a piece's size, not its looks. A piece of
  several locs has them in its kind's order, which often isn't the cache's: a hedge's corner comes
  before its middle there, and a themed garden's path before its edges. Look at a new one in the
  browser, with a corner and an edge of it in view.
- **Everything's changed through `GameClient.changeHouse`**, with a function of `core/house.ts` that
  says whether it did it: it saves, builds the house again and sends a co-op room the new loadout.
  A room, style, place or plot that's being tried out is only a `HousePreview`, which `withPreview`
  puts in the plan that's drawn, and never in the save.
- **Its bonuses** are `getHouseStats(save)`, given to the run as `houseStats` (a hero's own in
  `SimOptions`), and none in the Vault or the gauntlet. In co-op they go in the `Loadout` as `house`,
  and `cleanLoadout` holds each to `HOUSE_BONUS_MAX`. `finishRun` uses up a feast and a rest
  (`useUpHouseRun`), but for a run under `HOUSE_RUN_SECONDS`. A sim takes
  `HOUSE=max`, or `HOUSE=ring:2,pool:1,stew`.
- **In the save** as `SaveData.house` and `houseRest`, both optional. `cleanHouse` mends whatever it
  loads. What a house is worth is worked out from what's owned, never kept.
- **House codes come from strangers.** `decodeHouse` checks everything and throws at nothing. They
  number rooms by `wire`, and kinds, pieces, styles, lands and names by their place in their list:
  **never reorder or take away from those lists**, or every link out there changes.
  `houseCode.test.ts` pins them. Furniture an older game doesn't know is left out and the rest kept,
  so read every field of a piece whether or not it's known. The longest is `MAX_HOUSE_CODE`, which
  the Worker has too (`HOUSE_CODE` in `schema.mjs`). No text in one is a player's own.
- **The list** (`HouseDirectory`) is there with `VITE_CLOUD_SAVE_URL`. The save keeps the house's key
  and how many guests it's been paid for (`house.listed`). The Worker only counts up, and the game
  banks the difference, so a lost answer costs nobody anything. The key's in the save before the
  house is sent, and stays there, `closing`, till the Worker's said it's closed, so none is left on
  the list with no owner. It writes nothing in a tab that isn't saving.
- **To try the list on your own machine**, run the cloud-save Worker (`server/cloud-saves/README.md`)
  with `ALLOWED_ORIGINS` as the dev server's address, and put its address in `.env.local`.
- **Icons** of furniture are its own model, drawn standing (`ItemIcon` with `locId` and `standing`).

### What gets drawn

A map square is 64 tiles a side and the camera sees a small part of one, so the game's squares are
baked into cells of 8 tiles (32 without `WEBGL_multi_draw`, where each one is a real draw call).
`CullGrid` gives each cell a bounding box of what's really in it: terrain goes in by tile, merged
models by triangle, and instanced models and animated locs by where they stand. Anything wider
than a cell gets a box of its own, so it can't stretch its cell's box over the rest. A frame tests
the boxes against the camera's frustum and leaves the rest out of the multi draw with a count of
0: `gl_DrawID` picks a draw's data, so the list has to stay in order. This holds at any camera
angle, because a box holds everything in it, whatever's looking at it. `SdMapLoaderInput.cullCellSize`
turns it on; those squares have no LOD or interact draws, which the viewer needs and the game
doesn't. The boxes follow what `main.vert.glsl` does to a vertex (`CullGrid.addInstance`), so a change
to where the shader puts things needs one there too. `render-stats.ts --cull=8` checks it.

A map draws its own plane, and roofs are never in it. Some ground is flagged to show the floors over
it too, which on the game's maps is mostly Prifddinas's walkways and their towers
(`UpperLevels.ts`). Those are baked as overhead (`ModelInfo.overhead`), in boxes of their own, and
as RuneScape hides the roof you're under, the frame leaves all of them out while one's in the way:
`GameWebGLRenderer.updateOverhead` follows a line from the hero to the camera, through where each
square says its floors are (`SdMapData.overheadFloors`, from `OverheadFloors.ts`). It goes by the
line rather than the tile the hero's on, since the camera looks from the south and a walkway hides
who's a little north of it. They go a little before the hero's under one and come back further out,
so an edge doesn't flicker. All go together, as Prifddinas's are one structure. The crowns of its giant
trees are on the ground floor in the cache but as high as the camera, so they're listed as overhead
by id (`isOverheadLoc`), and count from their bottom to their top. Settings' Always hide roofs
(`DisplaySettings.hideRoofs`, off by default) leaves all of it out all the time. It's only what's
drawn: nothing in `Sim` knows of it.

Actors are culled as spheres in `ActorRenderer.draw`, by `ActorModel.reach`: the furthest any vertex
gets from the model's origin in any frame of any animation, so bosses' big swings count. Without
`WEBGL_multi_draw` (Safari, Firefox) every draw is a real draw call, so `InstanceList.sortByFrame`
puts the actors on the same frame of the same animation together and each run of them is one
instanced draw: a crowd of one enemy is a few draws, not hundreds. The shader finds an actor's data
by `DRAW_ID + gl_InstanceID`.

A face's priority (OSRS's 0-11, `faceRenderPriorities`) is 4 bits of each vertex
(`VertexBuffer.addVertex`): 1-12, after terrain's 0. OSRS paints a model's faces in priority order
(10 and 11 among the rest by depth, so over what they're in front of), and the shaders get the same
by pulling a higher priority a little towards the camera, which only matters where faces touch. It
was 3 bits until the Wardrobe, and 7 and up wrapped under the rest: a tiara or a helm's trim sank
into the hair or the helm. Alpha has 7 bits to make room.

That pull is too small for a decal that sits a unit or two behind its cloth, which painting by
priority shows anyway: a skill cape's emblem, a chainbody's rings. So a worn item's model
(`PlayerModelLoader.getWornModel`) goes through `liftDecals` as it loads. A face drawn over a
lower-priority one but behind it, with no corner on a lower-priority face, comes out along its
normal to a unit in front, up to 6 units. One hidden deeper (an eye set in a mask) keeps its
corners still, as does any face the move would turn over, so the rest settles round them.
NPCs' models don't go through it.

A platebody pokes a few units through the cape over it, and the client paints the cape over it
anyway. So a player is drawn in layers (`BakedSet.layered`, set on every player bake, and
`LAYER_DEPTH` in `ActorRenderer`): each priority up to 7 is pulled 3 units nearer the camera, and 10
and 11 (sleeves, hands, what's held) sit at 4, over the body and under a cape. The pull is in depth
only, after projection: moving the vertex nearer moves it on screen too, and opens cracks between
faces of different layers. It's only seen from behind (`seenFromBehind` in `actor.vert.glsl`, from
the view matrix), and from the front or side a player draws as before. From the front, depth alone
keeps the body over the cape's sides, which layers bring out down the torso, and over the cape the
arms that the client draws over it (it puts 10 and 11 among the rest by depth, against each
priority group's average). Doing that per vertex, by lines through the body or the cape, made new
seams at the shoulders and collar. At most a face comes 21 units (0.16 tiles) nearer, which doesn't
bring a player through a wall in front of them.

The silhouette that shows a player through scenery is pulled nearer the same way, by
`SILHOUETTE_DEPTH_BIAS` (8 units): a boot dips a few units into the ground as it steps, and without
it the ground over that dip got the silhouette's pale colour, a rim round the feet. A running
stride dips further, and can reach uphill before the player's middle does, so
`GameView.strideGroundRise` takes the highest ground three quarters of a tile round them (and a
Wardens' floor ramp's rise) as `silhouetteGroundRise`. In `actor.vert.glsl` a silhouette vertex
below that height is depth-tested where its screen ray meets it, so the ground covers the boot
without painting it white, while a wall in front still shows it. A raised platform beside the
player isn't counted, so it can still hide them.

Map squares keep only the world that can be seen. Past the play area the world fades into the sky
over 6 tiles (`PLAY_AREA_FADE` in `fog.glsl`), and a ray from the camera only gets further from the
play area once it's left it, so what's past the fade and further out than the camera can get is
never in front of anything but the sky. `GameWebGLRenderer.setPlayArea` works that keep area out
from `CAMERA_REACH` in `GameClient` (a run's camera can be 15 tiles south of the player, zoomed all
the way out; the title screen's circles closer in). The worker leaves out terrain, scenery and
animated scenery wholly outside it (`SdMapLoaderInput.keepArea`), and `MapManager` doesn't load a
square that's all outside. Collision doesn't come from these squares (it's `RegionDataLoader`'s),
so it isn't touched. If the camera's
pitch or zoom changes, `CAMERA_REACH` has to follow it, or the hole where something was left out
can show.

Scenery can be left out by where it stands and its loc id (`SdMapLoaderInput.hiddenLocs`, set with
`setHiddenLocs`). The title screen leaves out the bushes round the character in Lumbridge castle's
courtyard (`TITLE_HIDDEN_LOCS` in `GameClient`), which hid the pet, and a run there has them back.
Only the squares a change touches load again (`MapManager.reloadMap`), and each is drawn as it was
until its new one's in, so nothing blinks out between the title and a run. Collision isn't touched.

The game has no hover menus, multisampling or FXAA, so its frames are drawn straight to the canvas
(`drawsToCanvas`), with no framebuffer of their own and no screen quad to copy them across. The
canvas has `alpha: false`: the page behind it is black, so there's nothing to blend it with. The
map viewer keeps its framebuffer, for its hover menus. A script that reads a frame back reads the
canvas, in the same task as the frame (there's no `preserveDrawingBuffer`).

Enemies are baked when a run starts, for that map (`getMapEnemies`, `GameAssets.loadEnemies`), in
place of the last map's: they're most of the actors' memory, and a map uses few of them. It goes by
the enemy ids it finds in the map's waves, events and bosses, and in those enemies, so a new way for
an enemy to bring on another needs nothing added. An enemy that isn't baked anyway (the console's
`spawnBoss`) gets baked when it's first drawn, and shows up a moment later. The last map's enemies
stay on the menus, so playing it again starts at once; a run on another map frees what it doesn't
want before its own bake starts, so the two lots are never in memory together, and keeps what
both maps have (the goblins). A key already being baked isn't baked again, and a bake that lands
after the run's stopped wanting it never goes on the GPU.

The Tombs of Amascut bakes a room at a time (`getTombsStageEnemies`, `GameClient.followTombs`):
the Wardens alone were most of the raid's memory. A path's room is baked from the start and freed
once the path's done; the Wardens' are baked once one path's left, while it's played, or at once
when they're fought (the devtools' way there). What's no single room's own (`getTombsRooms`:
what two rooms share, the random events', a remix's) stays the whole raid. A room's enemies are found
from its puzzle's content (`TOMBS_ROOM_CONTENT` in `tombs.ts`) and its boss. An enemy that one
room's content brings on and another room spawns only by its id in `Sim.ts` would go with the
first room: list it in the second's content too. Each player's game follows its own sim, so co-op
needs nothing more.

Enemies that would bake the same model are baked once (`GameAssets.mergeRequests`): the same NPC
with the same first animation (Nex's four phases), the same outfit, the same scenery. The merged
model has all of their animations, and the other enemies' keys point to it. A request's body is
everything its bake reads (`getRequestBody`), so a new field on a bake request goes in there too.
NPCs of their own that look the same, the same models, colours, size and first animation (a
boss's other forms, Akkha's styles, an Awakened boss and its plain self), go by the lowest id
among them (`SAME_NPC_LOOK` in `content/npcLooks.ts`). That file's made from the cache by
`scripts/cache/npc-looks.ts`: run it after adding an enemy, and a test with the cache checks it's
up to date.

A bake is cut into small tasks (`getBakeTasks`: an NPC or player model each, the spot animations,
items and scenery a batch at a time), and each goes on the GPU as it lands, as a page of its own.
Baking a map's worth in one go per worker held all of it in the main thread at once, a spike of
hundreds of MB at the start of a run on the big maps, the likeliest moment for a phone to lose the
tab. The worker sends buffers cut to their length, not the doubled ones it grew.

A player is baked with the swings of the weapons they hold (`getRunAttackSeqs`) rather than every
weapon's, so a new weapon re-bakes them (it changes their `appearanceVersion`). Until it lands
the old model draws, and a swing it hasn't got shows the stance's animation instead. So that a
weapon picked swings at once, a level-up that offers a weapon re-bakes the look with its swings
as soon as it's offered (`getOfferedAttackSeqs`), and a look that has the swings asked for and
more isn't baked again: the ones not picked go at the next re-bake. The menus' look has the
starting weapon's swings (`setCharacterLook`), so a solo run starts with it baked.
`getPlayerAttackSeqs` is every weapon's, for the slim cache.

Dragon claws and Burning claws swing with the claws' special attack, Burning Slice included, so a
look holding either bakes that one attack. It's 34 frames more than the scratch they had, which a
look holding Dragon claws (the Werewolf's from the menus on) pays. Each attack starts it over, so
at a fast cooldown only its start is seen.

A weapon with a `runPose` (the Armadyl crossbow) shows each shot on the move too: the upper body
takes that one frame of its swing, its aim, for a moment (`RUN_POSE_TICKS`) after each shot, while
the legs go on with the run. It's baked over each of the stance's run frames
(`PlayerBakeRequest.runPoses`, from `getHeldRunPoses`) and played on the run's timing
(`getRunPoseFrame`), so the legs never jump however often it fires (faster with Tome of fire, and a
swing starts again at every attack). One frame over the run is the run's few frames more per
player. The whole swing over the run cost its frames times the run's, about three times a player's
look for the armadyl ranger, and baking it as one timeline instead, the run from the swing's
start, made the legs jump back to the start of a stride at every shot. Only the weapon in hand
gets it. While the player moves, the sim records a swing (`player.attackSeq`, `attackStart`) only
from the weapon in hand, and only if it has a run pose, so another weapon can't cut it short and
nothing else changes: any other swing on the move still goes unrecorded, as one would otherwise
play its end when the player stops. Standing still, every weapon's shows. It's display only, and
in no hash. The look's weapon (`getHeldRunPoses`) and the sim's (`Sim.getHeldWeapon`) agree as
long as nothing else is worn in the weapon slot, which a test in `GameAssets.test.ts` checks. The
cache's attacks have no interleave order of their own (it's what the client uses to play an action
over a walk), so they borrow eating's (`PLAYER_INTERLEAVE_SEQ`), which lists the groups the walk
keeps: the legs and the body's root. A skeletal swing or stance, or any run frame that can't be put
together that way, means no pose is baked and the run shows, and so does an interleave order gone
from the cache (the swing would take the legs too).

An alch (a casket's, Auto alch's, Production Prodigy's, or a piece worn over another, which alches
it) shows High Alchemy's glow round the player (`HIGH_ALCH_SPOTANIM`, `GameView.drawAlch`) with its
sound. The glow goes by the clock (`sceneryTick`), not the run's ticks, so it plays on while the
next casket holds the run, and another alch starts it again. The cast's hand movement (713) isn't
played: every look would have to bake it, over the run too, and its first three frames alone made
each look about half as big again (27 frames), for a movement a few pixels high at the play camera.

What an enemy costs is its vertices times its frames. A skeletal animation (the Colosseum's
bosses, the gryphon, the naguas) has a pose for every client tick, and baking each one made
Varlamore's enemies several times any other map's, too much for a phone. `ActorBakeLoader` samples
those every `SKELETAL_TICK_STEP` ticks instead.

Most frames only move the model's vertices, so they're baked as their positions alone
(`ActorBakeFrames.ts`). A set (a model and its animations) bakes one mesh of the model's faces,
each corner holding its vertex's number where its position would be, and each frame adds its
positions (6 bytes a vertex) to the page's positions texture. `actor.vert.glsl` reads a corner's
position from there by that number, starting where the instance's fifth texel says (-1 for a frame
baked whole). A posed copy of the frame was 12 bytes a vertex and its indices besides, so the
bakes are under a third of what they were. A frame whose faces aren't the mesh's (a fade changes
their colours or alpha) gets a mesh of its own, up to `MESHES_PER_SET` in a set, and past that
it's baked whole. So is a frame that would need a new mesh for itself alone (an animation's last),
and every frame once the page's texture is full (2048 by 2048 texels). Instances of different
frames with the same mesh are one instanced draw. `?wholeFrames` bakes every frame whole, as
before, to compare against or to rule this out if a GPU draws actors wrong.
`scripts/cache/check-actor-frames.ts` bakes every actor the game bakes and checks that each frame
draws exactly the corners its model would baked whole; a test runs it on the heroes and a few
enemies when there's a cache. It found `VertexBuffer`'s de-duplication reusing the wrong vertex in
a shared mesh (the cow's): its key is the product of the vertex's three words, which rounds (or
is 0), so it now checks that the vertex it finds is the same one. No frame baked whole, nor any
map square of the few checked, had come across it.

Indices are 16-bit, which halves the index buffer, about a quarter of a bake. WebGL2 has no base
vertex for a draw, so `ActorBakeSegments` cuts a bake's vertices into segments of up to 65,536,
never splits a frame between two (and an animation only if it doesn't fit in one), and counts each
frame's indices from its segment's first vertex. Each segment is drawn with a vertex array that
starts there (`ActorSegment`), so a page is a draw per segment that has something on screen. A
model with more vertices in one frame than that has its whole bake fall back to 32-bit.
`render-stats.ts --bake` shows each map's total and the heaviest actors, so a new boss can be
checked against the other maps before a phone finds it.

The overlay draws each hitsplat (its kind, number and size) once and copies it after, and the
projectile glows likewise: text and gradients are the slowest things on a 2D canvas, and a big
fight has a hundred splats. The effects it prunes each frame are pruned in place, and the enemies
reuse one options object, to keep a phone's garbage collector quiet.
Each hero and enemy has four hitsplat slots, laid out in screen pixels like OSRS and scaled with
the overlay. Slots stay fixed until their splats expire; when all four are occupied, a new hit
replaces the oldest hit on that target in its existing slot. This is display-only, in `GameView`,
not the sim.

Power-ups on the ground have a countdown pie over them, like RuneLite's
(`GameView.drawPickupTimers`): it drains clockwise, from green to orange at half the power-up's
time and red at a quarter. It goes by the sim's ticks, so it stops with the run, and it's gone
once a drop is attracted (those never expire) or the run's over. From the play camera's height a
flat item reaches further up the screen than its height does, so the pie sits over the furthest
the item reaches as it turns, not over its top. The Power-up timers setting
(`DisplaySettings.pickupTimers`, in Settings and the pause menu, on by default) turns it off;
`GameClient` hands it to the view each frame.

`PowerUpDef.scale` draws a dropped item bigger, for one that's hard to spot, and its timer rises
with it. Its pickup range and effect stay as they are.

`PowerUpDef.centerGroundModel` bakes an item whose model sits off its own middle centred, so it
turns on the spot rather than circling its pickup (the Drill Demon's helmet). It goes by the obj
id (`obj:<id>`), so anything else drawing that item gets the centred model too.

`window.frameProbe` (dev only) counts what a frame sends to the GPU, at the GL calls:
`await frameProbe.sample(60)` gives triangles, draws and CPU time, split into world and actors.

### Lights

Any map can have lights (`MapDef.lighting`, a `LightingDef`), and a map without them pays nothing:
its programs are built without them (`LIGHTS` in the shaders) and its sim never makes one. Three
things are separate, each optional:

- **Lights**: anything can give off light, each a `LightLook` (radius in tiles, colour as
  `0xRRGGBB`, intensity, and drawn-only `flicker` and `pulse`).
- **How bright the rest is**: `ambient` (1, as the map always is, when unset; about 0.2 is the
  dark) and `ambientColor`. It can change over a run: `sim.dimTo(level, seconds)` from anything in
  the sim, or a boss phase's `light` (`BossPhasesDef`), which goes back to the map's own as the boss
  falls.
- **The rule**: `litTargetsOnly` (the Scar's). Weapons only pick targets within half a tile of a sim
  light's edge (`nearestEnemies`, which every weapon, thrall, cannon and power-up aims with), and
  the minimap only shows what's lit. Shots carry on and hit whatever they meet, and a chain's
  hops go to what's near, lit or not. Each enemy's lit or not is worked out once a tick, in
  `stepLights` (`Enemy.lit`, read through `isEnemyLit`). The balance bot
  only walks at what's lit, and faint arrows show what's coming out of the dark. A dark map without
  it is only dark; a lit one with glowing lights is cheap.

**Sim lights and drawn lights.** Lights that can matter to play are made by the sim each tick
(`Sim.stepLights`, after the enemies move, before the weapons fire) from squared distances only, so
every co-op copy has the same ones: each player's, the map's own, what enemies carry and what they
leave. Everything else is only drawn (`client/SceneLights.ts`), and never touches the sim or its
hashes: glowing scenery, spells and effects, a floor's tiles, bosses' windups and marks, and
flicker and pulse on any light.

**Drawing them.** Every frame `SceneLights` offers every light there is to `LightBudget`, which
keeps the `MAX_SHOWN_LIGHTS` that tell most: the shown player's own, then the brightest and
biggest for how near the middle of the view each is. A light coming in fades in and one leaving fades
out (a quarter of a second), so a map can have any number and none pops. Those are added into a
light map on the CPU (`render/LightMap.ts`: two texels a tile, 64 tiles round the view, its corner
moving a whole texel at a time so the light doesn't swim), and the shaders read it once a pixel
(`lights.glsl`): its colour times the ambient plus the light there, with a faint haze of the light's
colour added. So a pixel costs the same however many lights there are. `GameWebGLRenderer.setLighting`
changes the programs over as a run starts (the first time, it builds the lit set and the light
map's texture; changing over loads the map squares again and remakes the actors' draw calls).

**A pocket of the dark** (an invading Leviathan's, `Sim.darkPocket`): a run that'll have one is lit
from the start (`POCKET_LIGHTING`, ambient 1), as the programs are picked as a run starts. The pocket
is the light map's alpha (`LightMap.darken`), and `u_ambient.w` its ambient: with that over 0 the
shader mixes from the map's ambient to the pocket's by the alpha, and only adds lights by it too, so
out of the pocket the map's drawn exactly as unlit. The alpha's only in the light map's 64 tiles round
the view, so a pocket further off than that would be drawn lit.

**Drawn at full brightness** (`ActorDrawOptions.unlit`): projectiles, spot animations, power-ups and
caskets on the ground, power-ups' effects, bosses' hazards and everything the boss fight's view draws
(`ActorRenderer.unlitAtLeast`). A hit's flash shows too. The overlay (hitsplats, health bars,
windups, loot beams) was never lit.

**How to add a light**, by what gives it off:

- **A map's own, that stays put** (a sim light):
  `lighting: { lights: [{ x: 2003.5, y: 6370.5, radius: 3, color: 0xff9a4a, flicker: 0.15 }] }`
- **Scenery that glows** (drawn only), every loc of these ids on the map, found as the map's
  collision is built (`RegionDataInput.glowLocs`):
  `lighting: { locs: { 43475: { radius: 3.5, color: 0xff9a4a, intensity: 0.9, flicker: 0.3 } } }`.
  A fire that weapons should aim by goes in `lights` too.
- **Each player's**: `lighting: { player: { radius: 5, color: WARM_LIGHT, intensity: 0.95 } }`.
- **A power-up**: `effect: { kind: "light", bonus: 4, seconds: 30, fade: 5 }` adds to the player's
  light, or is a light of its own that big where players have none (the Abyssal lantern,
  `LANTERN_ID`, drops at a map's `lanternWeight`, and lies at its `lanterns` from the start).
- **An enemy or boss** (a sim light): `light: { radius: 2.5, color: 0xc8ffb0, left: { radius: 4, seconds: 20 } }`
  on its `EnemyDef`; `left` stays where it died.
- **A spell, projectile or effect** (drawn only), by spot animation id in `SPOT_LIGHTS`
  (`content/lights.ts`): `[100, { radius: 2.5, color: 0xff8a3a, intensity: 0.9, flicker: 0.25 }]`.
- **A floor's tiles** (drawn only), by their effect in `FLOOR_LIGHTS`:
  `burn: { radius: 2, color: 0xff6a1a, intensity: 0.7 }`.
- **A weapon's burning ground** (drawn only): `SceneLights` gathers `sim.fires` until each
  patch's `endTick`, using `FLOOR_LIGHTS.burn` with its radius added to the patch's own.
  One light covers each patch, not each flame, and fades out through the usual light budget.
- **A boss's attack**: `light: { radius: 2, color: 0xff3030 }` on the `BossAttackDef` glows on
  each spot as it winds up, growing as the hit comes; on a `GroundPatternDef`, on each mark while
  it's down. `look: { exposedLight: { radius: 3, color: 0xffe08a, pulse: { amount: 0.3, seconds: 1 } } }`
  on a boss lights it while its guard's down (a core exposed).
- **The scene getting darker**: `phases: [{ ... }, { ..., light: 0.1 }]` on a boss, or
  `sim.dimTo(0.1, 2)` and back with `sim.dimTo(sim.baseAmbient, 2)`.
- **A player's light smaller for a while**: a `dim` effect (`PlayerEffectDef`), on an enemy's
  `touches` or a boss attack's `effect`: `tiles` off it a dose, stacking to `stacks` (the Scar's
  Abyssal leeches), or `to` a cap (its black demon's roar). It's shown with the debuffs
  (`Debuff.light`), and a light's never under 1.5 tiles. The Lantern-bearer's trait
  (`CharacterTraitDef` lantern) makes her own `light` times the size.
- **One light and nothing else**: `onlyLight: { inside, outside }` on an enemy with a `light`.
  While it's up `stepLights` makes only its light, so the players', the map's and what's left go
  dark; hits from inside it do `inside` times, and a boss's hits on anyone out of it `outside`
  times. With `circles: { radius, speed }` it goes round the final boss (the Leviathan's
  pathfinder). A boss bigger than two tiles counts as lit by its edge, not its middle.

`scaperune_dark` is a dark map with the rule, fires and lanterns; `scaperune_glow` is a map at its
usual brightness with glowing scenery, a blue light of its own and the wizard's fire spells.

**Cost**: only a map with `lighting` pays, and it pays about the same however many lights it has:
one texture read a pixel, and the light map's few thousand texels on the CPU. In the headless
renderer, a lit map's programs took about a tenth longer a frame than the same view without them,
with no lights or the most it draws, and Lumbridge itself, without lighting, took as long as
before there were lights. A real phone hasn't been measured.
Nothing past the lights is culled: the dark has to read as shapes, so a dark map draws as
many triangles as a lit one.

Combat sounds are picked by the server, not the cache, so the ids in `content/` come from the OSRS
Wiki's [list of in-game sound IDs](https://oldschool.runescape.wiki/w/List_of_in-game_sound_IDs).
A sound's samples are let go once it's first played and its `AudioBuffer` holds them
(`GameAudio.getBuffer`), so each sound is only in memory once.

### Keeping it light on a phone

- **Measuring the sim**: `TICKS=1` on `scripts/game/simulate-run.ts` prints, for each run, what a
  tick cost (mean, p50, p95, p99, p99.9 and the worst, in ms), the most enemies and pickups there
  were at once, and the heap at the end (after a collection, when Node has `--expose-gc`). For a
  before and after, run the same seeds on both sides at once, so each has the same load, on long
  runs (`GOD=1`, `ENDLESS=1`, 60 minutes). The old side is `git archive` of its commit's `src`
  and `scripts`, unpacked into a folder inside the checkout (so it finds `node_modules` and
  `caches/`), with the current `simulate-run.ts` copied over its own and run from the checkout's
  root. Delete the folder before running the tests.
- **What a crowd costs**: most of a long tick is pathfinding (`FlowField.update`). In the
  browser, more enemies cost triangles and main-thread time, not draw calls.
- The enemy and pickup spatial hashes empty their used cells' slots on rebuild, so what was in
  them the tick before can be collected. Each cell keeps its array and a count of what's in it:
  setting an array's length to 0 has V8 drop its storage, and the rebuild then allocates for
  every cell, every tick (it took about twice as long, measured).
- Pickup models skip lookup and terrain sampling beyond the camera's draw distance plus a
  four-tile margin. The simulation still handles every pickup for the whole party, and the
  minimap and loot arrows can point to distant rewards. Background co-op bounds shouts, escapees
  and totem beams even when draw calls stop.
- **Frame cap**: `GameClient.update` sets `Renderer.fpsLimit` every frame from the Frame rate
  setting (`DisplaySettings.frameRate`, in Settings and the pause menu), through `frameCap`. Auto,
  the default and what older saved settings get, is 60 on a touch screen (90 and 120 Hz phones
  would draw twice as often for a sim that ticks 50 times a second) and no cap on a desktop; 30,
  60 and Unlimited are what they say. On the title screen and behind a solo run's menus (level up,
  casket, random event, pause, results), where only the scenery moves, it's 30 at most whatever
  the setting. Co-op isn't capped behind its menus, as its run goes on. The limiter keeps to a
  schedule rather than a gap since the last frame, so a 90 Hz screen capped at 60 draws two frames
  in three (`Renderer.test.ts`).
- **Lost graphics**: a phone can take the WebGL context away (short of memory, or the game in the
  background). `GameApp` calls `preventDefault`, pauses a solo run (`GameClient.onGraphicsLost`),
  stops drawing (`GameWebGLRenderer.contextLost`; a co-op run still steps for the others) and
  shows a Reload button, which ends the run as the pause menu's quit does, so its coins and quests
  are kept. There's no restore: everything on the GPU (programs, the texture array, map squares,
  the actor bakes, which aren't kept in JS) would have to be made again on the new context, which
  means `WebGLMapViewerRenderer.init` again, `clearMaps`, and baking every actor again. To try it,
  `game.renderer.app.gl.getExtension("WEBGL_lose_context").loseContext()`.
  **Copy diagnostics** takes the build, browser user agent, screen and map or loading progress,
  active run mode, tab visibility and last observed visibility change, and canvas size at the
  first loss. It also says whether the browser offered the context back before the report was
  copied. The report stays local and has no save or room details. If the clipboard is unavailable,
  the screen shows selectable text instead.
- **The HUD** is updated 10 times a second, in two parts. `UiSnapshot.hud` (`HudView`) is what the
  hero has (slots, gear, inventory), which changes with a level up or a casket. `HudNumbers` is
  what changes as the run's played (hitpoints, xp, the clock, damage, buffs, the boss bar, quest
  progress), in a store of its own (`GameStore.subscribeNumbers`): the UI's root doesn't see it,
  and each part reads only its own number with `useHudNumber`. `shareUnchanged` keeps whatever
  hasn't changed the same object, so the `memo`'d parts skip drawing, and nothing is told at all
  when nothing's changed. Something new that changes often goes in `HudNumbers`, and its numbers
  are rounded as they're shown (whole seconds), so they don't change when nothing on screen does.
  Hitpoints aren't whole: regeneration (`regen`, hitpoints a minute) heals a sliver every tick in
  `stepPlayer`, so `hp` is rounded for the number and `hpShare` (`getHpShare`, to a thousandth)
  fills the bar.
  The bars fill with `transform: scaleX`, not `width`, which would lay the page out again.
  A weapon whose special's `every` is `SPECIAL_COUNTER_MIN` or more (Tumeken's Light, not the
  godswords' every third) shows its count on its HUD slot: `getSpecialCounts` reads each
  weapon's `uses` against `Sim.specialEvery`, which `takeSpecial` uses too, into
  `HudNumbers.specials`, and `SpecialCount` draws it, gold at `every - 1`, when the next attack
  in reach is the special. It's the shown hero's, so a co-op player sees their own.
  `BuffView` leaves out both timer fields for an effect with no timer: the focused hero's revives
  left. The sim counts revives as one number (`revivesLeft`), so `getRevivesLeft` in
  `ItemViews.ts` splits it for showing: an adventurer's own (`CharacterDef.reviveLook`, the
  Pyromancer's phoenix) is used first, then the shop's Ring of life (its `objId`). The "saves you"
  toast names the one used (`getUsedRevive`). The Ring of life's icon is nudged into the middle of
  its box (`ui-buff-revive-ring`), as its sprite has more empty space on the right and bottom.
- **The minimap** redraws 30 times a second at most, leaves out enemies off it, and draws its
  dots a colour at a time.
- **The casket's rays** have their fade drawn into them (an SVG gradient), not a `mask-image`, which
  makes the browser draw the turning rays again offscreen every frame. They slow to a stop, and the
  glow, float and shimmer stop after a few goes. A phone gets one set of rays and no shimmer.
- **The bundle**: `WebGLMapViewerRenderer` is the game's renderer's base class, so anything it
  imports is in the game's bundle. leva comes in only through the viewer's controls
  (`getControls(folder)`), and the render worker loads jszip only for the viewer's exports.

### Scripts

Run `bun run cards 2415 --preview` to render a cache item as a collectible card with a looping
gold foil preview. The [card generator guide](../scripts/cards/README.md) covers the TypeScript
API, matte and foil finishes, the footprints back and numbered decks.

All run from the repository root with `bun run tsx`:

```
scripts/cache/validate-decoders.ts       decode every type the game uses; fails on new opcodes
scripts/cache/find-npcs.ts goblin        NPC ids, levels and idle/walk animations by name
scripts/cache/find-objs.ts "rune .*"     item ids, wear slots and worn models
scripts/cache/check-items.ts             every casket item's id is the item it's named after
scripts/cache/check-fun-outfits.ts       every item the fun maps' players wear is the one named, in its slot
scripts/cache/check-actor-frames.ts      every actor's frames draw just as their model would baked whole
                                         (a regex for some of them; see What gets drawn)
scripts/cache/find-locs.ts multicannon   scenery ids
scripts/cache/find-npc-seqs.ts 655 1173  animations built on an NPC's skeleton
scripts/cache/classify-npc-seqs.ts 655 6182 6183 6184   tell attack and death animations apart
scripts/cache/dump-idk.ts                player body kits
scripts/cache/dump-config.ts 13 92       raw bytes of a config entry, for working out new opcodes
scripts/cache/compare-caches.ts osrs-241_2026-09-30   what changed since an older cache, in what the
                                         game reads (see A newer cache)
scripts/cache/npc-looks.ts               which enemies' NPCs look the same, baked once (content/npcLooks.ts;
                                         check to only say whether it's up to date)
scripts/cache/sounds.ts wav out 2266     write sound effects to .wav (also validate, seqs, info)
scripts/cache/sprites.ts png out 940-950   interface sprites to .png, to find one (and check, for the game's)
scripts/cache/check-house.ts             the player-owned house's rooms and furniture against the cache:
                                         its doorways, and each piece's size (--write: houseDetail.ts)
scripts/cache/sprite-sheet.ts out.png 5000 5199   a range of sprites on one sheet, each over its id
scripts/cache/spotanims.ts 2242 2236-2240   spot animations: model, animation, length and size
scripts/cache/slim-cache.ts [out dir]    the slim cache for hosting (bun run slim-cache;
                                         SLIM_WORKERS, SLIM_CHECK, SLIM_REUSE: see Hosting)
scripts/scaperune/find-prefabs.ts 50 50  a map square as text, to pick prefabs and survey ground
scripts/scaperune/preview.ts out.png seed=7 biome=snow    a ScapeRune map from above, and its reachability
scripts/scaperune/relief.ts out.png preset=Alpine        a generated map's height, in seconds, without the cache
scripts/scaperune/check-maps.ts          generated maps: every open tile reaches the spawn, roads off bridges, slopes,
                                         road grades, plots, what the camera can see, banned locs, clashes with a
                                         town's walls, gates, roads and fences, and how a map looks against the real
                                         world's numbers (ONLY=regex for some of them)
scripts/scaperune/grid-hash.ts halloween a hash of what a recipe writes, to prove a shipped map hasn't moved
                                         (CHECK=1 holds every shipped map to its pinned hash)
scripts/scaperune/research/              measures real places and made maps the same way
scripts/scaperune/check-prefabs.ts       every prefab, in every rotation: its whole floor, a way out
scripts/scaperune/check-palette.ts       the palette map reads all that generated maps read
scripts/game/check-lairs.ts              every lair's boss fits where it rises, and on the way to
                                         its fight's start if it moves (MapDef.lairs)
scripts/game/simulate-run.ts [character] [seeds]        a bot plays full runs, for balancing
                                                        (MAP=barrows for another map,
                                                        META=max ARMOURY=max for everything
                                                        bought; uses a collision snapshot per
                                                        map in caches/collision, built on the
                                                        first run; FINAL_BOSS=the_nightmare
                                                        BOSS_ARENA=48 tries a phased boss on any
                                                        map, FRESH=1 straight at it, SAFE_WAVES=1
                                                        with what a run earned, FLAT=1 with no
                                                        walls, DODGE=1 dodging a boss's attacks,
                                                        REACT=0.25 each step that late, as a
                                                        person reacts, FROM=101 from that seed,
                                                        PARTY=4 a co-op party of that adventurer;
                                                        GOD=1 untouchable and FUNNEL=1 all into
                                                        its best weapon, with ENDLESS=1, to see
                                                        how damage keeps up with the rounds;
                                                        CA=1 which Combat Achievements each run
                                                        did, what spoilt the rest, and each
                                                        boss's time from arrival to kill)
scripts/game/simulate-tombs.ts [character] [seeds]      the Tombs of Amascut's bot (tombsBot.ts)
                                                        on one room, boss or the whole raid
                                                        (ROOM=apmeken, het, scabaras,
                                                        crondis, baba, akkha, kephri, zebak,
                                                        wardens or raid; LEVEL=2 the path level;
                                                        INVOCATIONS=a,b, all or level:300;
                                                        PARTY=2; KIT=max the dev kit; PATHS=het,
                                                        apmeken the order; LEADIN=0 straight
                                                        there at level one; MINUTES; VERBOSE=1),
                                                        with each puzzle room's own account
scripts/game/sweep-tombs.sh                             simulate-tombs over rooms, raid levels and
                                                        kits (ROOMS, LEVELS, KITS=zero shop all
                                                        dev, CHARACTERS, SEEDS, JOBS), a line each
scripts/dev/icon-test.ts 1321            draw an item icon as ASCII
scripts/dev/render-stats.ts lumbridge    what a map costs to draw, without a browser: triangles,
                                         draw ranges, bytes (--cull=8 checks the culling boxes and
                                         counts what spots draw, --bake is memory per map's actors)
scripts/dev/stuck-monsters.ts --room 4   enemies that stop short of a hero who stands still, room by
                                         room or on any map (--map, --seconds, --seeds, --stand x,y,
                                         --json for agents; see The dev menu)
scripts/dev/sim-report.ts --maps barrows     everything the balance bot's runs did, in parallel: by map
                                         and adventurer, wins, survival, level, kills, drops (each
                                         ± its standard error), what killed it, how long it and the
                                         enemies were stuck on scenery and where (hotspots), --json
                                         for agents; writes the hotspots for the dev menu
scripts/dev/flow-reach.ts barrows 3518 3335 3508 3322   why an enemy can't get to the hero (hero
                                         x y, enemy x y, as a sim-report stuck episode gives them):
                                         whether the flow field reaches it, whether they connect at
                                         all and how far round, and the tiles between (--json)
scripts/dev/hotspot-causes.ts report.json   why enemies got stuck, map by map, from a sim-report
                                         --json file: past the flow field's reach, sealed in, on
                                         scenery the field steps past, or in a crowd; each map's
                                         worst hotspots with theirs (--top, --sample, --json)
scripts/dev/compare-bots.ts --maps barrows   the balance bot at another commit (--ref, the release
                                         branch by default) against this checkout's, same seeds:
                                         by map and adventurer, wins, survival, kills, drops, what
                                         killed it, each marked clearly better, clearly worse or
                                         within noise (see Changing the balance bot)
scripts/dev/check-dev-leaks.ts           after bun run build: fails if anything of src/game/dev/ is
                                         in dist/ (see The dev menu)
```

Tests: `bun run test`. `.github/workflows/check.yml` runs them with the type check on every pull
request (without the game's cache). `generator.test.ts`'s long map checks are opt-in:
`bun run test:maps` (`MAP_CHECKS=1`, with the cache) runs them, and the release workflow runs them
every time. They build the maps with ScapeRune, collision and how a map's scenery loads, so run
them after a change to any of those (`src/game/scaperune/`, `scripts/scaperune/`, `core/world/`,
`RegionDataLoader.ts`, `SceneBuilder.ts`, `LocOverrides.ts`), to a map, or to a newer cache. Asked
for without the cache, they fail rather than pass with nothing checked.

The dev server's file watcher leaves out `.claude/`, where Claude Code keeps its worktrees. Each is
a whole checkout, and watching them all held up the first load after every start by tens of
seconds. Add anything else big that sits inside the checkout to `server.watch.ignored` in
`vite.config.ts` (`node_modules` and `dist` are left out already). A package that only a worker
imports goes in `optimizeDeps.include`, as `threads/worker` and `jszip` do: Vite's startup scan
doesn't follow workers, so it would find the package mid-load and reload the page.

URL flags: `?room=ABCDE` joins a co-op room (the invite link), `?house=<code>` visits a house (a house's link), `?autostart=wizard` starts a run right away, `?stress=300` adds 300 goblins, `?viewer=1`
opens the original map viewer (loaded only then), `?bgtick` (dev only) keeps the game running in a
browser tab that isn't being painted, `?notice` shows the notice even after it's been closed,
`?movementDiagnostics` enables local co-op prediction measurements (see below),
`?raidtest` (dev only) speeds up a raid (see Raids), `?devtools` (dev only) shows the Tombs of
Amascut's testing buttons (skip to boss, straight to any boss or the Wardens), a boss
fight's Next phase (Ocellus's, a phase at a time) and an act that isn't out yet
(`ActDef.released`),
`?director=battle_for_varrock` (dev only) opens the shot editor on a map's cinematics (see Props
and opening cinematics), `?wholeFrames` bakes actors' frames as posed copies of their models, not
as positions (see What gets drawn), `?sprites` draws actors as 2D sprites (see Sprite mode). F3
shows collision and stats.

### Sprite mode

Sprite mode (a prototype) draws everyone as flat, chunky sprites made from their own models, as
RuneScape Classic's were. Settings' Sprite mode (`DisplaySettings.spriteMode`, in the title's
Settings and the pause menu) turns it on with its usual look (`DEFAULT_SPRITES`):
`GameClient.update` hands the setting to `renderer.setSpriteMode` every frame, which calls
`renderer.setActorSprites({ texelsPerTile, directions, rimColor? })` only when it changes, and
`undefined` turns it off again. `?sprites` goes over the setting (`renderer.urlSprites`, set by
`GameApp`): the flag's number is the texels a tile (`?sprites=16`, 24 without one),
`&spriteDirections=` how many ways round a sprite can face (8), and `&spriteRim=000000` a rim of
that colour round each one.

`ActorSprites` (`src/mapviewer/webgl/actor/`) bakes each (frame, way round from the camera, camera
pitch in 16-unit steps, scale in steps of an eighth of a doubling) once on the GPU, a few a frame,
with the unlit actor program and a scene uniform buffer of its own: its solid faces and then its
see-through ones, at 3 by 3 samples a texel (so a leg thinner than a texel is kept), brought down
to a cell of a colour and depth atlas, where a texel is solid, see-through or empty. A frame that
shares a mesh is baked from its positions like any other, and a player's layers are baked in. A
cell is cut to its frame's bounds (`BakedAnim.bounds`, which the bake keeps for every frame) as
the camera's pitch sees them, with the model's origin on a whole texel, so an actor's frames
share a grid. Each actor is then a quad facing the camera that writes the model's depth texel by
texel, so the world hides it and it hides the world as the model did: its solid texels in the
opaque pass, its see-through ones (a shadow, a ghost, a spell) blended in the alpha pass. Tint,
flash, fog, wash and a lit map's light (at the actor's own spot) go on as it's drawn; outlines,
glows and silhouettes are the quad's solid texels in a flat colour, the silhouette with a model's
depth bias and ground rise. When the atlas is full, the sprites longest undrawn give their cells
up a few at a time. The scene's brightness and colour banding are baked in, so a change to either
bakes every sprite again; brightness goes in 32nds (`BRIGHTNESS_STEPS`), since a gaze's light
eases it every frame for seconds (`GameClient`'s `gazeLight`), which baked everything every frame
and left most of a horde drawn as models. What it knows without a GPU is in `SpriteAtlas.ts`,
with tests.

Its limits: `pitch`, `roll`, `stretchX/Z`, `edge` and `early` draws stay models (a floor's tiles,
a thrown axe), as does anything whose sprite isn't baked when the frame's bakes are spent, when
everything in the atlas is in use, or that's bigger than 1024 texels a side. Animated textures
are frozen in a sprite, fog and light are the actor's feet's for all of it, and a sprite is drawn
where a camera looking straight at it would see it, so off the middle of the screen it's a little
off what the model shows. A 2048 atlas holds some 600 to 750 characters' frames at 24 texels a
tile. It's been tried on a desktop only: not on a phone, and not without `WEBGL_multi_draw`.

### Screen filters

Settings' Screen filters (`DisplaySettings.screenFilters`, in the title's Settings and the pause
menu) put looks over the whole 3D view: a CRT, a VHS tape, a handheld's green LCD, 16 colours,
1-bit, old film, noir, night vision, thermal, a comic, a pencil sketch, an oil painting, ASCII
art or a miniature, as many at once as the player likes. The setting's a dropdown that picks
several (`Dropdown`'s `multiple`, in `ScreenFilterSetting`), with None to turn them all off. A
dropdown's list is fixed to the screen beside its button (`placeList`, the UI's zoom measured),
not in its panel's flow: in a panel that scrolls, a list positioned inside it made the panel
longer and scrolled it to show the list. The panel scrolling under it closes it. The
list is `SCREEN_FILTERS` in `src/game/render/ScreenFilters.ts`, and each filter is a fragment
shader in `src/game/render/filters/`, with `common.glsl`'s helpers. `GameClient.update` hands the
setting to `renderer.setScreenFilters` every frame, as it does the frame cap.

However they were picked, they're drawn in one order (`drawOrder`): what's painted, inked or
blurred first, then how it's coloured, then what it's made of (a palette, characters), and last
the film or screen it's shown on, so an oil painting played on a CRT comes out as one. A new
filter needs its place in `DRAW_ORDER` (`ScreenFilters.test.ts` checks every one has one).

The game draws straight to the canvas (`drawsToCanvas`), so with no filter nothing changes and
nothing's spent. With any, `ScreenFilterPass` gives the renderer a frame of its own to draw the
world into (`framebuffer`, colour and depth both textures), and each filter then draws over the
picture the one before it made, with its mipmaps, the last onto the canvas. Those between draw
into one or two pictures of the pass's own, turn and turn about, never the world's frame, since a
filter that reads its depth can't draw into it. Each filter's program is made the first time it's
picked: until all of those on are made, for a moment, the world's drawn as ever. With none on,
the frames' memory is given back.

- **What a filter gets**: the frame with its mipmaps (`u_frame`, so it can blur for nothing, and
  its last mipmap is the frame's average brightness), the canvas's size in device pixels,
  `pixelRatio` (sizes in CSS pixels look the same on any screen), and the time. Comic and Sketch
  read the depth too (`ScreenFilterDef.depth`, `depth.glsl`): an outline goes where one over the
  distance has a large second difference, which is nothing along any flat surface.
- **The world's dim**: OSRS's colours sit low, and a dark map's lower, so a filter of a few shades
  puts its brightness through `exposed`, which sets the frame's average at about a half.
- **Nothing bends**: the overlay's hitsplats, bars and bosses' warnings are drawn flat over the
  world (`Overlay`), and the HUD's React, neither of them filtered, so a filter that moved the
  world (a CRT's curve, a wobble) would leave a warning off what it marks. VHS's wobble is a
  pixel or so, and only its tracking band and the bottom strip move further.
- **What it costs**: a full-screen pass and its mipmaps for each filter on. Oil painting's is the
  heaviest, 49 samples a pixel. It's been tried in the desktop app's browser only, not on a
  phone's GPU.
- **Ints on a phone**: a fragment shader's ints are `mediump` unless it says otherwise, which a
  phone's GPU can keep to 16 bits. ASCII's glyphs are 25 bits a character, so it asks for
  `precision highp int`; a filter with ints that big needs the same.

### Changing the balance bot

The bot's steering is `scripts/game/botSteer.ts` (`botMove` for the waves, `fightMove` for a
boss with phases, and the Chambers of Xeric's bosses, which have none, in `coxFightMove` and
`coxBlastDodge`: only on that map, so no other map's sims move), shared by `simulate-run.ts` and
the dev menu's Auto play. A change to how it
plays moves every sim's numbers, so it has to be better where it changes anything, not only on
average. `scripts/dev/compare-bots.ts` checks that: it plays the bot at another commit and this
checkout's on the same seeds, and marks each number `+` (clearly better), `!` (clearly worse: by
more than twice the two runs' standard errors together) or `~` (within the seeds' noise). Use 8
seeds or more: with 3, one run's luck reads as a regression. Its numbers are in `tuning` in
`botSteer.ts`, which `BOT_TUNE='{"engagePack":3}'` changes for a run without editing it, so
variants can be tried side by side before one becomes the default. The old bot's runs are kept in
`caches/bot-compare/`, by the old commit, this checkout's `src/` and the settings.

0.40.0's bot plays the waves differently from 0.39.0's: it goes after monsters when it's healthy
and not crowded, keeps more room when hurt, picks drops by value and turns more gradually. Every
sim's numbers moved with it, so a before and after must both be on the new bot (or both on the
old): never compare a sim from before that change with one after it.

`STUCK=1` on `simulate-run.ts` runs the dev menu's stuck watch on every run, as well as noting
where the bot itself was pinned (`scripts/game/stuckReport.ts`): each run gets a line of how long
enemies were stuck and where the worst was, and the end lists the map's hotspots, the 4-tile
squares where most time was lost, for enemies and the bot apart. `STUCK_JSON=file` writes every
episode with its run as JSON. It only reads the sim: the runs come out the same with it on.
`scripts/dev/sim-report.ts` is the one command for all of it: it plays a map's runs in parallel with
`STUCK=1` and prints one table (the numbers with how far luck moves them, what killed the runs, and
the hotspots), or `--json`; `compare-bots.ts` with `--env STUCK=1` compares enemies' stuck time too,
where both commits have it. Both share `scripts/dev/simRuns.ts` (playing in parallel, reading the
run lines, the numbers and their noise). The report also writes each map's hotspots to
`caches/sim-report/hotspots.json` for the dev menu's Sim hotspots, to go and look at in the game.

`BOSS_DODGE=1` on `simulate-run.ts` says how readable and dodgeable each boss attack was
(`scripts/game/bossDodgeReport.ts`): by boss and attack, its uses, its warning in seconds, hits a
use, damage, its biggest hit as a share of the hero's hitpoints, and how often it landed within a
second of another attack. With it the hero's hitpoints are filled every tick, so a run sees the
whole fight however it's going. `BOSS_DODGE_JSON=file` writes it as JSON. `RAID_ROOM=n` starts a
raid at room n (from 0, as the dev menu's Raid room does). Run it with `DODGE=1`, and `REACT=0`
against `REACT=0.25`: an attack a perfect dodger still gets hit by had no way out, one only a late
one gets hit by is just hard. Monsters' shots show as `Shot`. It only reads the sim.

### The dev menu

F9 on the dev server opens the dev menu, a panel down the left with the dev tools to switch on and
off: the stuck monsters view, the run's speed (solo only), god mode, auto play, the auto picker
and, in a raid, a jump
to any room's waves. **Add a new tool as an item in `src/game/dev/devMenu.ts`, not as another
key.** It's all in `src/game/dev/` (`DevMode.ts` is the hub), which `GameClient` imports only
inside `import.meta.env.DEV` checks. A build replaces that with `false` and drops the import, so
none of it is in the website, the apps or their source maps, and no URL flag can turn it on.
`scripts/dev/check-dev-leaks.ts` checks a build for it; run it after `bun run build` whenever you
touch the menu. Keep it that way: no dev tool behind a URL flag alone, and nothing from
`src/game/dev/` imported outside a DEV check. (F3's collision view is older and isn't dev only.)

- **Stuck monsters view**: round the hero, the flow field's step out of each tile (a line, with a
  dot at the end it points to), every enemy's collision circle, red with how long for any that's
  stuck, and a count of the run's stuck enemies by kind. An enemy is stuck when it's stayed in one
  spot for a while, out of the crowd queueing round every standing hero, and isn't frozen,
  staggered, a ghost or a boss (`StuckWatchOptions` in `dev/stuckWatch.ts` has how long and how
  far). "wall" means
  it was touching the map's collision, "crowd" only other enemies: a guess from where it stands.
  The watch starts when the menu's first opened. In the console, `devMode.report()` (or the menu's
  Stuck report) gives the run's episodes as JSON, the same shape as the script's `--json`.
- **Speed** runs a solo run's ticks that many times faster than real time. A frame runs at most
  that many times its usual ticks, so a slow machine can fall short of the fastest: compare `sim.tick`
  against the clock to see what it gets. Co-op ignores it. Level ups still stop the run.
- **Auto picker** answers the run's level ups, caskets and random events as the balance bots do
  (`dev/autoPick.ts`, which `simulate-run.ts` and `simulate-tombs.ts` import too), through the
  same `GameClient` calls as a player's picks, so with speed and god mode on a run plays itself
  as a simulation would while you move. Anything else that waits for you (a gauntlet's blessing,
  the Tombs' choices) still does.
- **Auto play** has the balance bot move the hero (`dev/autoPlay.ts`): each tick it asks the
  bot's own steering, `scripts/game/botSteer.ts`, `tombsBot.ts` and `bossReads.ts`, in the order
  `simulate-run.ts`'s loop does, dodging as with `DODGE=1`. The steering was moved out of
  `simulate-run.ts` so both could use it: the script sets it up from its environment
  (`configureBot`, `setBotMap`). So nothing in those three files
  may read `process` or the disk: the dev server loads them in the browser. Auto play turns the
  hero towards the bot's move a little each tick rather than snapping to it (straight back at
  once only with an enemy close), so it looks like a person playing; the script's runs don't
  turn that way. With Auto picker,
  speed and god mode on, a run in the browser plays as the bot's sims do, to watch.
- **Unlock everything** opens every map (each beaten once, so endless and hard mode too), every
  adventurer and every item a task brings in, to try any of them (`dev/unlockAll.ts`). The save
  as it was is kept in localStorage (`run-escape-dev-unlock-backup`) as an export is, and put back
  when it's turned off as an import is (`importSave`: brought up to date if another branch kept
  it, and left kept if a newer game did), through `GameClient`'s own save path. What's earned
  while it's on goes with it. It stays on across reloads until then.
- **Sim hotspots** draws the map's hotspots from the latest `sim-report.ts` (red squares where
  enemies were stuck, yellow where the bot was, with the seconds lost), lists the worst with a Go
  button that puts the hero there (beside it if it's in a wall), to turn on the Stuck monsters view
  and watch. The dev server serves them from `caches/sim-report/hotspots.json`, which a build
  never has.
- **Raid room** jumps to a room's waves (the item picker can stay open over it: the jump waits
  under it), and **Room's boss** brings that room's boss now, skipping the rest of its waves as a
  hall's teleporter does (`Sim.raidBossDueTick`).
- **God mode**, **Auto play**, **Auto picker**, **Raid room**, **Room's boss** and Sim hotspots' Go change the run, so the menu leaves them off in
  co-op. God mode is also a `?devtools` button on the HUD, for a phone on the tunnel, which has
  no F9.

`scripts/dev/stuck-monsters.ts` is the same watch without a browser: a hero who can't die stands
at a raid room's start (or a map's spawn, or `--stand x,y`) for `--seconds` of its waves, on
`--seeds` seeds, and it prints each enemy kind's stuck episodes, wall or crowd, and the longest
with where they were. It runs far faster than real time. `--json` prints the same
as data on stdout, and its timings on stderr, for an agent or for comparing before and after a
change. What it's found so far, and why it was made, is in `docs/plans/stuck-monsters.md`.

### A newer cache

The game runs on the one cache `GAME_CACHE_NAME` names (README, Cache version). Moving it on:

1. With no `caches/slim/` (a checked slim-cache run, which step 4 reads), run
   `bun run build && bun run slim-cache` first, on the old cache. A build leaves the dev maps out,
   so for theirs run this on the old cache too:
   `DEV_MAPS=1 SLIM_CHECK=0 bun run tsx scripts/cache/slim-cache.ts caches/slim-dev/`. Then point
   `GAME_CACHE_NAME` at the new cache's folder name (`osrs-<revision>_<date>`, from the archive's
   timestamp) and run `bun run download-caches`, which fetches just that one. Keep the old one in
   `caches/`.
2. `validate-decoders.ts`. A new revision can move or add opcodes: one type failing on opcodes
   that don't make sense (255, 253, 63) means an opcode it knows now carries data. Rev 242 moved
   multilocs from 77 and 92 to 97 and 98, with 3 byte ids. `dump-config.ts` shows the bytes;
   compare an entry with the same one in the old cache. Gate the fix on the revision.
3. `check-items.ts`, `check-fun-outfits.ts` and `sprites.ts check`, and that again with
   `DEV_MAPS=1`: rev 242 renumbered the Tombs of Amascut's invocation sprites, which only a dev
   map used then. `npc-looks.ts check` too, and `npc-looks.ts` if it says the NPCs that look the
   same have changed.
4. `compare-caches.ts <old cache>`. It goes over the groups the slim-cache run in `caches/slim/`
   kept, the ones the game reads: the map squares, models and so on that changed or went, and each
   npc, item, animation, spot animation and loc that changed, decoded, with the fields that differ.
   A type only written a new way doesn't count. Look up the ids that changed in the content; a map
   square that changed in an arena can move its collision. Then for the dev maps:
   `compare-caches.ts <old cache> caches/slim-dev/`.
5. `bun run test` and `bun run test:maps` with the cache there (a plain `bun run test` leaves the
   map checks out). `grid-hash.ts` pins what the ScapeRune maps write, and a map
   that copies the real world's squares can change with them: re-pin it on purpose.
6. A sim sweep of every map on both caches, the same code. The maps whose collision didn't change
   play exactly as before, run for run, so any difference there is a bug; the ones that changed
   reshuffle their seeds, so give those 6.
7. `scripts/cache/cosmetics.ts`, for the Wardrobe's pieces and kits (The Wardrobe, above).
8. Update the README's table, the changelog, and say in the pull request what changed. A deploy's
   `slim-cache` makes new chunks only where the groups changed, so returning players download
   just those.

The browser's copy of the old full cache goes when the game next loads (`deleteOtherGameCaches`).
So does any other full cache the original map viewer (`?viewer=1`) loaded: the viewer downloads
it again when it's next opened on it.

### Co-op

Co-op runs in lockstep. Every player's browser runs the same `Sim`, built from the same seed and
everyone's loadout (`GameStart`), and only what the players do goes over the network. The host
numbers the ticks (frames) and sends, every frame or two, what happened at each: who changed what
they're pressing (as whole numbers, so every copy moves the same) and who chose what. Guests step
only as far as the host has sent, sending their own input to the host to go in a frame: a change
of move about 15 times a second, sooner for a stop or a key pressed or let go (`CoopRun.setMove`,
below). The host checks what a guest sends (`cleanMove`,
`cleanAction` in `core/lockstep.ts`) before it goes in, since every copy applies it. That only
checks its shape, so whether a player can do it now is the sim's to check: a modified game can
send anything (a downed player can't choose, reroll or skip, as `isChoosing` says). Nothing
waits on a slow guest; they see the run a little behind, and catch up at 8 ms a frame at most.
A decision (a level up, a casket, a random event) is answered once: `CoopRun.act` drops a second
answer to the same one until the host's frame moves it on, or 10 seconds pass, so a double click
can't land on the next decision unseen. Some stay open once answered (a banished reward, a rerolled
casket item, something bought with the rest still for sale), so `CoopRun.decision` gives each a
step that changes with those, and the next answer goes out. Anything else that changes a menu
without closing it needs a step too, or its buttons do nothing for those 10 seconds. An action the
host turns away counts as an answer too, so the client checks what the sim would refuse before
sending it (a reroll with none left, during a hilt choice, or an event's option that's sold or too
dear), or a refused action would hold up the real one.

Auto alch and Auto equip are local `DisplaySettings`, off by default, so never apply them in `Sim`:
`GameClient.autoAnswerChest` sends the casket's usual action through `act`, as a click would, and
Auto alch comes first. Auto equip goes by `Loot.shouldAutoEquip`, as Production Prodigy does in
the sim: the stats as upgraded and rounded as the casket shows them (`stats.compareStatValues`,
which its Wearing and New table uses too, through `stats.pairStats`), none lower and at least one
higher. So it takes what the table's Difference shows only in green, though a stat can be lower
by less than a shown step (2.5% and 3% both show +3%). The other way round (none higher, at
least one lower, `Loot.shouldAutoAlch`) it alches, though not a set piece offered or worn, nor
into an empty slot. It doesn't wait on a reroll or banish left: a casket's first item is answered
at once. But a casket the player rerolled (`rerolledChest`, set in `afterReroll`) asks about worse
gear while `rerollsLeft` is above 0, or the rerolls they meant for it would go unused. Production
Prodigy alches whatever it doesn't wear. It's not the rarity-based `shouldWear`, and
it never replaces a worn set piece. Only an automatic answer gets a line saying what it did (`autoChest`
remembers which casket it was). In co-op the casket stays hidden, though the menu still opens,
until the host's frame brings the answer back. One that's lost or turned away would leave nothing
to click, so `resendAutoChest` offers it to `CoopRun.act` each update that brought frames, which
sends it again once `DECISION_RESEND_MS` is up. Not while no frames come: a reconnecting
`CoopLobby` holds what's sent, and every answer it held would go to a casket, the next ones too.

Guests predict their own **displayed** movement in `client/coop/MovementPrediction.ts`. The
`movePrediction` display setting (Settings and the pause menu) is on by default, and
`CoopRun.setPrediction` applies it, mid-run too. Settings saved while it was a trial all say off,
the default then, so an off only counts from a save marked `movePredictionDefaultOn` (every save
since). Off, a guest has no prediction,
sends no `moveSeq` and shows only what the host confirms; turned back on, it starts afresh. A local
input sequence (`moveSeq`) rides on movement messages and is echoed in the host's frame event,
including when queued moves are coalesced. The guest acknowledges it only after stepping that
frame, then replays a bounded local input history from the confirmed position. A change that
returns to the last sent direction inside the throttle still sends its new sequence, so a brief
predicted tap can't remain unacknowledged forever.

`CoopRun.setMove` sends a stop immediately after a sent movement, even inside the throttle
(`MOVE_INTERVAL_MS`). A change that starts, stops or reverses either sent axis (a key pressed,
let go or turned back, east to northeast as much as north to east) can spend a spare send
credit to go early: waiting for the throttle would leave the host walking the old line, and
the picture would reconcile sideways once the echo came. A stick's smaller changes in between
still wait for the throttle. Two credits refill at one per `MOVE_INTERVAL_MS`, and stops spend
none, which keeps even rapid tapping well under the relays' `MAX_UPS_PER_SECOND`, with room
left for actions. A reconnect restores the credits and forces the current input out. The
policy applies with prediction off too, and doesn't change frame rate, protocol, simulation
rules or hash checks.

Prediction covers the character's position, facing and movement animation, camera, minimap,
health bar, attached text, slashes and auras. `PlayerPose` is presentation state: never write it
into `Sim`. Combat, pickups, world-space attack effects and all hashes still use confirmed
positions. `core/PlayerMovement.ts` shares terrain collision, speed, sleds, curses, facing and
boss arena limits with `Sim.stepPlayer`. Errors ease toward the confirmed path over about 80 ms
(glides up to `GLIDE_DISTANCE`, a jump past it); a wall blocking correction snaps the picture to
its valid target instead of trapping it. Confirmed jumps of over `SNAP_DISTANCE` in one frame
(teleports) reset prediction. Death, known freezes and decisions ease back to confirmed
presentation, including the camera.

The camera follows the predicted pose, so the picture is kept steady:

- The host echoes a held move every `MOVE_REFRESH_MS`, a tick early or late with jitter. An echo
  of the move already applied only re-times the prediction's clock past `DRIFT_MS`; otherwise
  every refresh nudged the camera by a tick. Only a pending _change_ of move holds the clock back.
- Standing still, an error under `DEAD_ZONE` (a stop that reached the host a tick late) is left
  alone; walking takes it out. While the host's frames haven't got the stop yet, there's no
  ordinary correction: with a lead past the budget, the target falls short of where the stop lands.
  Check the latest input sequence against the acknowledged one, not just whether the last
  echoed direction is zero: the start of a short tap may not have been echoed yet either.
  Errors beyond the snap limit still snap. It waits `STOP_HOLD_MS` at most: frames still coming
  with no echo that long means the stop was lost (a relay drops what's past its rate limit).
- Inputs sent before the first host frame stay pending until their echoes arrive. Presentation
  falling back during that initial wait mustn't reset the timeline and acknowledge them itself,
  but the clock keeps up meanwhile: otherwise the first frame's lead is the whole load, and the
  picture holds at every late frame until an echo re-times it.
- When frames stop coming (`QUIET_MS`) with the lead at its budget, the picture holds where it
  is, and from `STALE_MS` it stands still with no walk animation. Easing back to the last
  confirmed spot would walk the hero backwards, then rush forward when a reconnect's resend
  arrives; instead it glides to the resent position.

`PREDICTION_MS` and `MAX_INPUT_HISTORY` bound replay work for one player. When the lead exceeds
that window, replay uses the newest inputs so a stop or turn still takes effect. Long render
frames retain their elapsed animation time and replay movement up to the same safety limit.
Held movement refreshes its sequence at `MOVE_REFRESH_MS` (still subject to the network send
throttle), bounding accumulated timing drift when the host loses simulation time. Prediction
never steps a second full simulation or rolls back combat. Extreme latency remains visible,
and a hit can still arrive after the local picture appears to have moved clear. To measure
it, see Measuring prediction at the end of this section.

- **Loading**: the host waits up to 20 seconds for everyone's map (and an opening cinematic's
  squares: see Props and opening cinematics). Anything that comes for the run
  while a player's map is still loading is kept and handed over once their copy's made
  (`toCoopRun` in `GameClient`), so a guest who loads first, slowly, or leaves meanwhile isn't
  lost.
- **Versions**: each player's game says its build (`__BUILD_ID__`, the version and commit), and a
  room only takes players on the host's, as different builds fall out of step. The slim cache
  checks the same id (Hosting). The Windows and Android apps keep to the website's build when
  they're built with `GAME_SITE_URL` (Following the website, and its Android section).
- **Out of step**: every 50 frames the host sends a hash of its run (positions, hitpoints, the
  RNG, buffs, inventory, caskets and level ups). A guest whose run differs leaves and ends its own
  run, rather than everyone waiting on a copy that can't recover. It tells the relay first
  (`outOfStep`), for the relay's log; the host ignores it.
- **Waiting**: anyone the run waits on for 20 seconds (`DECIDE_AFTER_MS` in `CoopRun.ts`) has
  it decided for them by the host: the first reward, taking the casket, or walking away from the
  offer. The host can kick a player from the menu mid-run.
  Everyone sees the time until the next automatic choice at the top center, even while choosing
  or after answering. It replaces the run clock until the party finishes, and shows the time
  alone on a phone or a window under 860 pixels wide, so it fits where the clock was. Panels
  under it make room and scroll if they must: a `.ui-panel` is content-box on a desktop, so its
  padding and border sit outside a `max-height`, but border-box on a phone.
  `DownMessage.decisionMs` carries the host's remaining wall-clock time (also on resends);
  `CoopRun.decisionSeconds` feeds the HUD's numbers store. It never enters the sim or its hash.
  A guest's deadline only moves later by more than `DEADLINE_SLACK_MS` (for the next wait), so
  frames arriving unevenly can't make it count back up. A run that ends early drops it.
- **Background co-op**: `CoopTicker` starts its worker with the run and takes over when rendering
  stops, including when a covered window still reports itself as visible. Rendering and worker
  callbacks share one clock, so returning to the tab cannot count elapsed time twice. A page timer
  backs it up if the worker is blocked. A page the browser freezes (Memory Saver, Edge's sleeping
  tabs, a phone in the background) stops the worker too, and nothing in the page can help that.

For that every copy has to agree to the bit. The sim only uses its seeded `Rng`, and its
trigonometry goes through `fm` in `core/fmath.ts`: the browser's own `Math` on your own (so solo
runs are as they were), and in co-op versions built from `+ - * /` and `sqrt`, which every engine
rounds the same. Use `fm.sin`, `fm.cos`, `fm.atan2`, `fm.hypot`, `fm.acos` and `fm.pow` in
`core/`, never `Math`'s (`Math.sqrt`, `floor`, `round` and the like are fine).

The sim's player state is split into `Hero`s, one a player. `sim.player`, `sim.weapons`,
`sim.stats` and the rest are the current hero's: whichever one the sim is working on (an enemy's
target, a projectile's owner, whoever's picking something up), and between ticks the one this
browser plays (`focus`). Something that belongs to a hero (a projectile, a thrall, burning ground,
venom) remembers whose with `hero`, and the sim works as them when it acts. Whatever replaces,
merges with or caps those (an orbit weapon's orbs, burning ground, a power-up's timer) matches on
`hero` too, so one player's never takes the place of another's. Co-op actions go
through `sim.as(hero, ...)`. Events that are a hero's own (a hit taken, a pickup, a casket) carry
`hero` in co-op, so the client shows its own and leaves the rest. A solo run has one hero and
plays exactly as before.

Anything that lands where players stand (a boss's swing, bullets, ground marks, pools, a stomp)
checks each hero still up with `forEachHeroInReach`, not just the current one, and what a boss
does to a player (a curse, a parasite, being held) is kept on that `Hero`. Who a boss aims at is
the hero nearest it, as the current one when it acts. Outside a loop over the heroes,
`this.player` is whichever hero the sim last worked on, so don't lean on it there.

When adding to the sim:

- State that's a player's own goes on `Hero`, with a getter on `Sim` like the rest.
- Something that lingers (a projectile, a pool, a turret) carries `hero`, and acts with
  `useHeroAt(thing.hero)`.
- A new event that's about one player goes in `PERSONAL_EVENTS`, so it's tagged with who.
- Trigonometry goes through `fm`. `core/fmath.test.ts` fails on `Math.sin` and the like in
  `core/`.
- `core/runHash.test.ts` pins three seeded runs (solo, hard mode, a party of four) to a hash of
  everything in them, tick by tick. A change that's meant to leave play alone, like a speed-up,
  has to leave them as they are; one meant to change play changes them, so check it's only the
  runs it should, then update the numbers.
- `sim.enemies`, `projectiles`, `enemyProjectiles`, `effects` and `pickups` are the same arrays
  from tick to tick, tidied in place, so don't keep one and expect it to stay as it was. Enemies
  and pickups stay in uid order, which finding one by uid relies on: add them only through
  `spawnEnemy` and `dropPickup`, at the end.

Weapon damage tuning lives in `content/balance.ts`; see [Weapon damage tuning](BALANCE.md) for
class, evolution and normal/hard mode examples. Weapon damage rules use the starting party size
throughout the run.

How much bigger the crowd gets for each player is in `content/coop.ts`, worked out again whenever
one goes down, is revived or leaves, with each of those down or gone still counting as half a player
(`PLAYER_GONE`).

Caskets are scaled there too. `Sim.openCasket` pays a casket's coins (the party's) once and counts
it once towards the run's `casketsOpened` and the picker's `Hero.casketsOpened` (the results
screen's, which add up to the run's), then `offerCasketItem` gives every hero who's up an item of
their own, rolled on that hero's luck, gear and banishes. A hero who's down misses out, unlike a
level up, which waits for their revive. The run waits on each of them, so an idle player who's up holds every casket until
`DECIDE_AFTER_MS`, as they do a level up. With every casket giving the whole party an item, an
ordinary kill's casket chance is times `PartyScale.caskets` (`CASKETS_PER_PLAYER`), so the bigger
crowd's extra kills leave each player about as many items as solo, and the party about as many
casket coins as a player on their own. Elites' and bosses' caskets aren't scaled: they already drop
one a kill, as solo.

Revives are in `content/coop.ts` too (how many a player gets, the hitpoints each brings back,
how long a teammate stands over them, how long the immunity lasts, and the extra revive's item,
price and how often the Mysterious Old Man has one) and `Sim.stepRevives`: a downed hero keeps
who's standing over them and for how long in `Hero.revive`, `reviveHero` brings them back, and
`Hero.immuneEndTick` is how long nothing can hurt them. An extra revive is a utility item whose
use is `revive` (the Prayer cape): `rollCasketItem` only gives it a weight in a party, a casket's
"take" grants it at once through `gainRevive` rather than stashing it, and the old man's offer
carries it as an `EventOption` of kind `revive`. Each adds to `Hero.extraRevives`. The immunity holds
`player.invulnerable` every tick, the way the sled does, and `nearestHero` and `useSpawnHero`
skip an immune hero while anyone else is up (pickups go by `nearestUpHero`, which doesn't: a
revived player can still eat). The reviver's emote (`REVIVE_SEQ`) is baked with
every player look in co-op through `getRunAttackSeqs`, and its graphic (`REVIVE_SPOTANIM`) with
the base bake.
Bosses come as copies (`bossCopies` there), spawned together by `Sim.spawnBosses`: each by a
different player, clear of the others, sharing one boss's hitpoints, experience and loot through
their `Encounter`, so the first says so and the last to fall drops the loot. A boss with its own
spots (`spawnAt`) gets no more copies than it has free spots, which keeps Pest Control's portals
single, and a scripted entrance (`startIntro`) stays one boss.

The boss bar in co-op is each player's own: `GameClient.getCoopBarBoss` shows the living boss
nearest that player, so it's the copy in front of them. Unlike solo, the final boss comes first
no more than any other: a nearer boss (an ambush's copy, or one left from earlier) takes the bar
from it. The bar keeps its boss until another is `BOSS_BAR_SWITCH` tiles nearer, so two copies
about as far away don't take turns on it. Once every final boss has fallen, the last one's empty
bar stays to the victory screen, as in solo. Only the bar works this way: what else follows the
boss on screen (the camera's lean, a gaze's light, `BossFightView`'s arena edge and totem arrows)
goes by `Sim.shownBoss`, so in co-op it can be another copy than the bar's.

Rooms only take players who've unlocked their map (and its endless or hard mode, for a room on
them), and the host can only pick what everyone in the room has, so nobody skips ahead: someone
without it is told "You need Barrows unlocked to join this room", and the open list shows that room
as locked to them. Each player's game sends the maps it has (`unlocks`), checked by the relay on
joining, on the host changing the map, endless or hard mode, and at the start. Whether the run's on
hard mode goes out in `GameStart`, like endless, so every player's copy plays the same.
The Tombs of Amascut go by the host's invocations instead: the lobby shows them as a raid level
(the host's `Loadout.invocations`, which the relays pass as they are, so they needed no change),
the host sets them from the lobby, and `GameStart.invocations` carries them to every copy.
`MULTIPLAYER_ANY_MAP=on` (or `--any-map`) lets anyone into any room instead, and a win then opens
that map for a player who hadn't got there. With no accounts, a player's maps are their game's word:
this keeps fair players fair rather than stopping a cheat.

Both relays check a run's frames as they pass (`server/coop-checks.mjs`) and log what they find,
each entry an object with `event: "coop_run_check"` (the Node relay prints each as a line of JSON).
A Cloudflare room keeps what's been found with the room, so a restart or a sleep mid-run doesn't
lose it.
`MULTIPLAYER_RUN_CHECKS=end` ends a run whose host they catch, as the host leaving does. Set up
for it, a relay also sends the run analytics collector a row for each run they find anything in
(`server/analytics/README.md`, Run checks).

A room's map, endless and hard mode are the relay's: the host's game sends `settings` and shows
what comes back in the room update, never a pick of its own, so a refused one changes nothing. A
host picking a map keeps endless and hard mode on only where everyone has them for it
(`GameClient.roomHas`), which is what the relay would refuse otherwise. The title screen's own
pick (`mapId`, `endless`, `hard` in the store) is only for solo runs and for making a room.

A game that's given a map or adventurer it hasn't got (from a newer or made-up game)
leaves the room rather than playing a run it can't, and other players' shop bonuses are kept within
what the shop sells.

Nobody types a name. The relay gives each player one as they connect (in `welcome`), and each room
one as it's made, from `server/name-gen.mjs`: two words, like "Plucky Chinchompa" or "Moonlit
Crossing", from short lists picked so any pair reads fine. That's why there's no list of banned
words to keep. A name's only one player's (or room's) at a time, and a number goes on the end once
the pairs it tries are all taken. **New name** (`rename`) asks for another, except during a run,
when everyone's copy of it has the old one. A name a game sends is ignored, and there are no
accounts, so a reconnect gets a new name. When adding words, keep them ones that can't make
something unfortunate next to any word in the other list.

`server/coop-relay.mjs` holds the rooms (code, name, open or invite only, host, map, members and their
ready state and loadout) and forwards `up` messages from guests to the host and `down` messages
from the host to everyone else. The host leaving a run ends it for everyone; in the lobby the
room goes to the next player. The balance bot plays a party with `PARTY=4`, each player on their
own, so it can't show teamwork.

The lobby's **Menu** (`LobbyMenu` in `CoopScreen.tsx`) is a list, as a game's pause menu: a row
for each of the title's tiles (`menuItems`), then Settings, with the language and cloud save by
Close (not What's new, Discord or GitHub), without leaving the room. A menu screen opens through
`GameClient.openMenu`, and its Back goes through `leaveMenu`, back to the room (or the rooms'
list, if the room went meanwhile) rather than the title. The Menu's open state is the store's
(`roomMenu`, by the room's code, `setRoomMenu`), so it's still open when a menu screen comes back;
a run starting shuts it. Settings and cloud save show in the room's place, and shut back to the
Menu. Stepping away unreadies a player (`stepAwayFromRoom`, even when the room doesn't show them
ready yet), so the host can't start a run with them halfway through a shop. Back in the room
(`backToRoom`), their loadout and unlocks go again, for what was bought, and a player who was
ready is again, unless a run started meanwhile. A new menu screen goes in `MenuScreen` and
`menuItems`, with `leaveMenu` for its Back.

A run's **setup bar**, alone (`CharacterScreen`) or in a room, is the same (`ui-setup-bar` in
`GameUi.css`): three groups on a grid (`ui-setup-bar-out`, `-modes`, `-go`), the modes centred and
every control one height, the invocations first and then endless, hard and expert as
`ModeSwitch`es (`GameUi.tsx`), two lines like the invocations'. As on the title, the rest is sunk
into the stone and the way in is the raised buttons, in green (`ui-setup-go`). In a room,
whichever is up to you next flashes yellow (`ui-setup-go-now`): Ready until you are, then the
host's Start once it can start (`canStart`: everyone ready, and in a Cards only room with their
cards, as `startCoopRun` takes it). Ready is a toggle (`aria-pressed`), sunk and ticked while
you're ready; alone, Start doesn't flash, as it's always up to you.

The Cloudflare relay (`server/cloudflare/`) speaks the same protocol, with one more message: it
answers `create` and `join` with a `goto` (a room code and a one-time ticket), and `CoopLobby`
then makes or joins the room on that room's own connection, at `coop/room/<code>`. What's said in
a room goes over that connection (`ROOM_MESSAGES` in `CoopLobby.ts`); pings, the list and
making or joining go to the lobby's. The Node relay never sends `goto`, so with it there's only
the one connection. Change the protocol in both relays.

Cloudflare restarts its objects now and then, dropping their connections, so the Cloudflare relay's
`room` message carries a `token`. `CoopLobby` reconnects to `coop/room/<code>?resume=<token>` for
`RESUME_WINDOW_MS` when the room's connection drops, holding what's said meanwhile. Each handshake
is limited by `RESUME_ATTEMPT_MS`, so a hanging attempt leaves time for another (the trade: one
that always takes longer, on a weak mobile signal, never gets through). The room
(kept in storage) holds the player's place a little longer. A guest that misses some of the host's
frames asks for them immediately on reconnect, or from `from` on the next `down`, with a `resend`
up message; the host keeps 20 seconds of what it's sent (longer than the room holds a dropped
player) and answers
once a second at most, from the earliest frame asked for, to every guest; each takes only frames
after the ones it has, in messages of `RESEND_EVENTS` at most. That part works on either relay.
A guest numbers its actions that aren't decisions (`actionSeq`, so using an item), and the host's
frames echo the number; after reconnecting it sends again those not echoed yet, and the host takes
each number once. Decisions have their own resend (`DECISION_RESEND_MS`). The room saves someone
joining or leaving, and the run starting or ending, at once and before telling anyone, and a
change of pick or ready it confirms (below); other changes at most once a second. The Node relay sends no token, so with it a dropped connection
still ends a guest's run.

A room's connection can also die without closing (a laptop asleep, a network that went away). During
a run `GameClient` calls `CoopLobby.keepAlive()` on each step, which pings a room that's been quiet
for `RUN_QUIET_MS` and takes one that hasn't answered within `PONG_WAIT_MS` as dropped, coming back
as above while the host still has the frames (about 7 seconds are left for that: past them the
guests' runs end, as below). It doesn't judge after a gap in its own calls (a frozen page), whose
replies may be unread. It also pings a room it's sent nothing to for `PING_INTERVAL_MS` (a guest
standing still), since `CoopTicker`'s worker keeps it going once drawing stops, and the regular
ping is slowed in a hidden tab. The ping
every `PING_INTERVAL_MS` checks the connection outside a run; a local timer (`ROOM_CHECK_MS`)
checks for its reply without sending more frequent pings. After a gap in its own runs that timer
only waits for the next one: in a hidden tab slowed to a run a minute, it would otherwise forget
the regular ping every time, and that ping's own check (`tick`) judges it instead.
The Cloudflare room lets go of a player it's heard nothing
from, not even a ping, for `SILENT_MS`, as if their connection had closed
(the Node relay finds those with its own pings). A guest whose missing frames haven't come for
`GIVE_UP_GAP_MS` while the host's others do ends its run (the host no longer has them); a break of
`GAP_LATE_MS` between sightings (a frozen page) starts that wait over. A frame that fails to step
`MAX_FAILED_STEPS` times in a row ends the run too (an error in the game; the host leaving ends it
for everyone). A failed step has already changed the sim, so trying it again only keeps the copies
together when every copy failed alike; the hash check finds one that didn't. The host's frames go
out even when something after a step throws, and no time is banked for the steps it stopped. Only
the Cloudflare relay gives a room its own connection to check; the rest is the game's, so it holds
on either relay.

Cloudflare rooms advertise `memberAcks` and acknowledge a player's numbered `me` changes with
`meSeq` in the existing room update. `CoopLobby` keeps the latest unconfirmed changes (merged, so
a retry carries all of them) and sends them again once per connection after `MEMBER_RETRY_MS`,
with a ping: Cloudflare answers pings without waking the room, so only the confirmation shows
the room itself got it. An unanswered ping makes the connection again as above, and the changes
go again on the new one. A room that answers but hasn't confirmed within `MEMBER_WAIT_MS` of the
retry gets no more tries, and the player's told to choose again; that message stays through
others' room updates until a confirmation or a new choice. Leaving or starting clears what's
waiting. A new pick leaves out a Ready still waiting for its confirmation: the relays un-ready
a player whose pick changes (below), and a Ready carried along would ready them on a pick the
host may not have yet. The room keeps each player's sequence through sleep and ignores older
retries. It saves a change of pick or ready before the update that confirms it, throttle or not,
since the game won't send a confirmed pick again after a restart. Once a message is handled the
room runs any alarm jobs that are overdue, so a late alarm can't hold back the members' update;
after it, so the heartbeat counts its sender as just heard from.
Relays without `memberAcks` keep the old messages; if support disappears on reconnect,
what's waiting is sent once without waiting for a confirmation.

What starts the run is the host's view of everyone's picks (`startCoopRun`), which can be behind
the relay's. So both relays un-ready a player whose adventurer or loadout changes while they're
ready (`setMember`, `pickOf`: sending the same pick again, as on a map change, doesn't), and
refuse the host's start while anyone's been un-readied that way and hasn't readied again
(`repicked`, kept through the Cloudflare room's sleep). The change reaches the relay before the
host's start, so a start made from a view that still says ready is turned away with a message.
A map with its own adventurer (Durial321's) sets everyone's skill page to its adventurer's, so
switching to or from one changes their loadouts and un-readies them too: the message says their
pick changed, not that they changed it.
`CoopLobby.setReady(true)` sends the player's adventurer and loadout in the same message, so a
pick that never arrived can't leave them ready with an older one.

The open rooms list comes a page at a time (8 rooms, the fullest first, then the ones waiting
longest), worked out once after each change rather than for every request. Both relays send it
again to everyone looking at it when it changes (within a second, and only if their page did), and
say so with `listUpdates` in their welcome; the menu then asks only for another page, when joining
fails, and whenever it's back on the list, out of a room or turned away from one (`outOfRoom` in
`CoopLobby.ts`): the Cloudflare lobby stops sending it on a create or join until it's asked again.
It asks every 5 seconds of a relay without `listUpdates`, so either can be deployed first. On
Cloudflare every request costs, so think twice before adding a timer that sends something: incoming
messages and calls between objects are billed (see Cost in `server/cloudflare/README.md`), and what
the relay sends out is free.

**Chat.** A room's players can talk: their own words, or a quick-chat phrase sent as its id
(`QUICK_CHAT` in `client/coop/chat.ts`) and shown in each player's own language. A game sends `{ t:
"chat", text }` or `{ t: "chat", quick }`, and both relays pass it to everyone in the room, the
sender too, with who said it (`server/coop-chat.mjs`, shared by `coop-relay.mjs` and
`cloudflare/src/room.mjs`). They keep none of it, so there's nothing to store or log: each game
keeps its room's lines in `CoopView.chatLines`, in memory, and drops them on leaving the room.
`chatLine` cleans a line (one line, no control, direction-turning or invisible characters,
`MAX_CHAT_CHARS` at most; the game's `cleanChatText` is the same, which `chat.test.ts` checks) and
drops it past `CHAT_BURST` at once or `CHAT_PER_SECOND` after, counted for each connection: only the
room hears it, and joins and connections are already limited by address. The game's `ChatLimiter`
fills a little slower, so a line held up on the way still fits. Chat doesn't count as activity for a
room's `IDLE_MS`, as a player's own updates don't, or a line now and then could hold a room for
ever. A relay that passes chat says so in its welcome (`chat: true`), and the game shows chat only
then, so an older relay never has a box nobody hears. Ids of new phrases only ever get added: a game
skips one it doesn't know. Chat stays out of `UpMessage` and the run checks: it's said to the room,
not the run. The `coopChat` display setting shows everything, quick chat only, or nothing, and
muting someone (the room's member list) lasts while in the room.

In the room the chat is its own panel in the middle column; on a phone it's a tap from the room's
bar, full screen like the map list. In a run, the last few lines show over the world for a moment
(`RUN_LINE_MS`), low on the left, and Enter opens the box (`GameClient.openChat`), with nothing over
the run: on co-op's menu Enter is its buttons', a controller's confirm too. It opens only where the
HUD draws it (`canOpenChat`, as `CoopChatRun` is mounted): not for a host playing their room alone,
nor in a cinematic, where it would hide and take Escape's first press. The box shuts as a run
starts or ends (`setCoopRun`), since its HUD goes with the run. `takesKey` takes that Enter so its
keypress doesn't reach the box it opens, and the box opening lets go of held keys
(`GameInput.release`): its own keys never reach `GameInput`, so their releases wouldn't either. On a
touch screen it's high in the middle instead, clear of the stick, with a Chat button by pause.
The menu, or a level up, casket or random event while the box isn't being typed in, shuts it, so
what's being typed can't press their keys. While it has the focus (`chatTyping`, set by its
`onFocus`/`onBlur`), those three choices (`CHAT_HOLDS`) wait behind it instead: `RunScreen` doesn't
draw their windows, the box says one's waiting, and it opens once the message is sent or the box
shut. The auto-choice still counts down meanwhile. What's typed and not sent is kept in
`GameClient.chatDraft` while the box is shut, for when it opens again, and dropped as the run
ends. A controller has no way into the run's chat yet.

**Flags.** A relay that knows where a player is sends it as `country` (ISO 3166's two letters): in
`welcome` for their own and on each room member. The Cloudflare relay's Worker gets it from
`request.cf.country` and hands it on as `x-country`, replacing whatever a player sent; the Node
relay gets it only behind Cloudflare (`PROXY`, above). A member keeps the country they joined from
when they resume. A player who turns off **Co-op flag** in Settings sends `hideCountry` with what
they say about themselves, and the relay leaves their country out, except while they host an open
room: then it shows in the party anyway (`shownCountry` in each relay), and the game says so on
Open to all. The game draws a flag with `CountryFlag` (`ui/CountryFlag.tsx`): the login screen's
world list flags (sprite 815, a frame for each country it has, in `content/flags.ts`), or the
country's letters where there's no flag, with its name from `Intl.DisplayNames` as the tooltip.
Emoji flags won't do: Windows has none, so they show as two letters there anyway.

A room in the list has a flag too. On Cloudflare it's where the room's Durable Object runs, which
needn't be near its host, nor where the request came in (`cf.colo`). The room measures it once and
saves it (`server/cloudflare/src/location.mjs`, explained in that relay's README), and its listing
says `countrySource: "server"`, which the game shows as "Server in". The lobby lists it by its
current code (`currentCountry`), as rooms measured with an older colo table saved `UK` and `FX`
for `GB` and `FR`. A room that couldn't measure
it has no flag, never its host's. The Node relay lists the host's country instead, as "Host
playing from".

To try it locally, `bun run start` and open the game in two windows (one private, for a
save of its own), make a room in one and join it from the other. A second ordinary window says the
game's open in another tab, and Play without saving lets it play (see Saves).

#### Measuring prediction

Open the game with `?movementDiagnostics` (or append `&movementDiagnostics` to an existing
query), join as a guest with movement prediction on, and reproduce the slide. In the browser
console, `movementDiagnostics.snapshot()` returns the current capture;
`copy(JSON.stringify(movementDiagnostics.stop()))` copies it and disables capture in browsers
with the DevTools `copy` helper. `movementDiagnostics.start()` resets and enables it again.
Capture before leaving the run; a new run or recreating prediction starts fresh. The flag works
on release builds too, exposing only these three diagnostic methods, but only in a browser tab:
the Windows and Android apps can't take the flag, and turn DevTools off in their release builds.
In dev, the equivalent methods are `game.setMovementDiagnostics(true)` and
`game.getMovementDiagnostics()`.

The snapshot includes the build, applied frame and queued-frame count, plus these measurements:

- `inputToSendMs`: Time from sampling an input to sending it; a high value points to local
  throttling or a long local frame. Only inputs sampled during the capture count, each on its
  first send (a reconnect sends the latest again).
- `sendToConfirmMs`, `inputToConfirmMs`: Time until its echo is **applied**. Includes relay travel,
  host scheduling and the guest buffer; it is not a ping measurement. Coalesced inputs without their
  own echo don't contribute a confirmation sample.
- `errorTiles`: Distance between the predicted pose after local movement and the replayed
  authoritative target, before correction. Measured while prediction is active.
- `correctionTiles`, `idleCorrectionTiles`: Total distance actually moved by reconciliation, with
  the stationary portion separate from intended movement. Small idle errors can remain inside the
  dead zone.
- `fallbackCorrectionTiles`: Correction when returning to confirmed presentation, such as on a
  freeze or death.
- `renderGapMs`, `longRenderFrames`: Elapsed time between prediction renders and the number over
  `LONG_RENDER_MS`; useful for spotting local hitches. These aren't CPU execution times.
- `leadMs`, `confirmedAgeMs`: Uncapped prediction lead and time since a host frame was applied. A
  large age can mean network or host delay, or that the guest stopped processing frames.
- `pendingStopFrames`, `haltedFrames`, `stalledFrames`: Frames waiting for a stop echo or holding
  the picture at the replay/staleness limits.
- `distanceSnaps`, `wallSnaps`, `teleports`: Counts of the distinct hard-correction paths.

Measures contain count, mean and maximum. Counters cover every prediction render from the run's
first host frame while enabled (the wait before it is the run loading, not the link); `samples`
keeps only the latest `SAMPLES` details, `SAMPLE_MS` apart at least (both in
`client/coop/PredictionDiagnostics.ts`), so it can miss a short
spike whose maximum still appears in the counters. Capture is off by default and stays local:
no automatic upload, storage, timers, console logging or per-frame allocations for diagnostics.
The sample slots and input timings are allocated once and reused; snapshot copying happens only
when requested. Use the existing `frameProbe.sample(60)` in dev for CPU/render costs with
capture off and on. These observations narrow the cause but cannot by themselves separate host
CPU delay from network delay; that needs a matching host capture or external network
measurements.

### Touch screens

Everything touch only hangs off `pointer: coarse`, so a mouse and keyboard never see it:
`isCoarsePointer` in code, a media query in `Mobile.css`.

- `client/GameTouch.ts` is the stick, with no DOM. `GameInput.getMoveVector` reads it when no key
  is down, so the sim gets the same input a keyboard gives: length 0 or 1.
- `ui/TouchControls.tsx` feeds it pointer events. The whole screen is the stick, with the buttons
  on top. Pause acts on `pointerdown`; items act on `pointerup`, because a browser won't fire
  `click` for a second finger while the thumb's down. `ui/DescriptionButton.tsx` shares hover,
  keyboard or controller focus and holds across bag items, weapons, passives, HUD effects,
  worn gear and Armoury tiles and upgrade steps, and `ItemDescription` draws an `ItemView` in one.
  A hold describes after `HOLD_MS` on a button with `onUse` (a bag item, an Armoury tile, a
  catalogue entry), and after the shorter `DESCRIBE_HOLD_MS` on one a tap does nothing on (the
  HUD's slots, effects and gear, its quests, an upgrade step), where there's no tap to mistake a
  short hold for.
  A button only describes with an `itemId`, and one showing only an icon or a countdown needs an
  `aria-label` for its name.
  `ui/InventoryItem.tsx` uses it for both bag layouts, with the same `ItemView.lines` as the
  casket. Descriptions are portalled outside scrolling panels and the phone HUD's extra zoom,
  clamped to the viewport while keeping the UI's text scale. Whether the browser's rectangles
  include CSS zoom is measured once (`zoomedRects`): Chrome's didn't before 128, and standard
  zoom's do.
  The HUD renders after the touch movement zone so its slots receive holds; a run overlay
  disables those slots and dismisses their descriptions. Empty bag slots are dimmed by
  `.ui-inv-slot-empty`, not `:disabled`, so the bag doesn't dim under every overlay.
  Being after the zone keeps the HUD above it, so nothing in the HUD needs a z-index for that,
  and one would put it over the run's panels too.
  Releasing a hold never uses the item, and a held finger can drift. Before the hold, moving
  further than `TAP_SLOP` (shared with `SharedTaps`), cancellation or losing focus cancels the tap.
  The click a touch press makes after its `pointerup` is ignored for a moment, but keys and later
  clicks still use the item. The focus a tap gives (after its `pointerup`) doesn't open a
  description either, or it would stay up. Holding an Armoury tile never selects or buys it; a
  quick tap still selects it. A scroll ends holds and hovers, but a focused tile's description
  follows it, since a controller scrolls its list to what it highlights. Escape dismisses them all.
  Buttons only listen on the window while described or pressed. Small phones keep worn gear and
  its descriptions in the pause menu, under the player's stats, weapons and passives. With a
  mouse, the HUD's worn gear is a row under the passives (`.ui-gear-slots`), or the gear panel
  under the damage panel when `DisplaySettings.gearPanel` is on (it's off by default); a phone's
  HUD only shows it in the panel.
- `ui/Mobile.css` lays the screens out again for a phone held sideways (`max-height: 520px`). The
  UI's zoom never goes below 1, as the pixel fonts don't survive it, so a new screen needs rules
  there too. Check it at 844x390 and 667x375. It's imported last, so it wins over the other CSS,
  all but `src/index.css`, which comes after it (Prettier sorts `index.tsx`'s imports): the
  page's height for a touch screen, `100dvh`, is there for that reason. Under `100vh` the bottom
  of every screen was under a 12.9" iPad's edge.
  A panel whose contents can grow (an error line, a row of pages) has to fit or scroll there: the
  desktop's `90vh` cap leaves its buttons below the screen. Give it the screen's height less the
  safe area. The full-height panels (the shop, pause and the like) then hide their overflow and
  scroll a part inside, so their buttons stay in view. The co-op room browser scrolls as a whole
  (`overflow-y: auto`), since only its worst case doesn't fit. The HUD's right column comes down
  into the item buttons' column there, where the Tombs' fight button sits. Its lines let taps
  through to the button, but the DPS doesn't, so with a fight button over the items it keeps left
  of that column (`.ui-damage-beside-ability`). Anything new to tap in that column needs the same.
- A phone's run setup is laid out in React as well as CSS, as CSS alone left it five scrolling
  boxes a row or two tall: `usePhoneLayout` (`ui/usePhoneLayout.ts`, the same query as
  `Mobile.css`'s) makes `CharacterScreen` render `PhoneSetup` instead. It's a screen of what's
  picked (the map's card, the switches, the adventurer under the hero) with each list over the
  whole screen: `AdventurerPanel` and `MapPanel` with `onDone`, which adds Done, the first go
  button so a controller's Start presses it. A phone has width and not height, so the pickers
  put details beside the list, never under it. The co-op room (`CoopLobby`) does the same with
  its own pieces: the party on the left, the map's card and your adventurer's on the right. Only
  the host's map card opens a list, with the host's switches beside it, as only the host picks;
  a guest's is only to see. The pane's 667x375 and 740x360 show it; past 768 wide the pane
  doesn't emulate touch.
- A tablet is `pointer: coarse` too, but taller than 520px, so it gets the desktop's layout with
  the touch controls over it. The HUD lets pointers through to the stick, so whatever a finger
  has to reach there takes them back (`pointer-events: auto`) in `Mobile.css`'s plain
  `(pointer: coarse)` block, not the phone's. The camera's zoom slider is in the HUD's right
  column on a tablet, with the other toggles, and by the timer on a phone. The title's corner
  keeps clear of the home bar, and held upright it stacks as a narrow window's does. Check a
  tablet at 760x560 and 760x1000 in the browser pane: under 768 wide it emulates touch.
- A touch screen also gets a pixel ratio capped at 1.5 (2 elsewhere, `DeviceUtil.pixelRatio`), 2
  workers instead of 4, textures at half size (64 a side, a quarter of the memory), 60 frames a
  second at most unless the Frame rate setting says otherwise (see Keeping it light on a phone),
  and a closer camera on a phone.
- `public/manifest.webmanifest` lets a browser install the game to the home screen (HTTPS only,
  apart from localhost), opening full screen and sideways. `enterFullscreen` leaves an installed
  game alone. iOS ignores `orientation`, so an iPhone still gets the rotate notice, and it can give
  an installed game its own storage, without the saves or cache from Safari. There's no service
  worker, so it still needs a connection. The icons in `public/icons/` are whole multiples of
  `favicon.png`, to keep its pixels square.
- `client/saveFile.ts` exports a save. Installed on iOS it uses the share sheet, since a download
  there opens a sheet too small to use when held sideways. Everywhere else it's a plain download,
  of a file typed `application/octet-stream` (still named `.json`): typed as JSON, a player's
  older iPhone opened it as a page in Safari, with no way to save it (which iOS, nobody knows; the
  game needs WebGL2, so it's at least 15, where download links work). The link lasts a minute,
  since iOS asks before it downloads.

To test it, Playwright's `isMobile` and `hasTouch` turn on `pointer: coarse`, and CDP's
`Input.dispatchTouchEvent` sends real multi-touch. Mouse clicks don't test any of this.
Keep the CDP session open for the whole gesture; `touchEnd` lists the fingers being lifted,
not the ones still touching the screen.

### Controllers

`client/GamePad.ts` reads the browser's Gamepad API once a frame (`GameInput.pollPads`, from
`GameClient.update`). It's a web standard, so the desktop app (Electron) gets it too, with nothing
of its own.

- **Which pad.** One at a time: whichever was pressed last, once the one in use has been let go for
  `HAND_OVER_MS`. A pad's only noticed once something on it is pressed (browsers hide pads until
  then), so "connected" shows on the first press, and that press counts; the press that takes a
  second pad over doesn't. One controller can show as two: DS4Windows adds an Xbox pad beside the
  PlayStation one, unless it's set to hide it. The two change a frame or so apart, either one
  first, so taking up the one ahead at once would lose the press and swap them back and forth. A
  pad held the same way for `RESTING_MS` (a stuck button, a throttle resting at its end, something
  on the stick) neither keeps another from taking over nor takes over itself.
- **Its buttons** are only trusted when the browser reports `mapping: "standard"`, where button 0 is
  the bottom face button whoever made it. Any other pad gets the left stick and nothing else, rather
  than buttons that might be anything. `identifyPad` reads the maker from the id (Chrome's
  `Vendor: 054c`, Firefox's `054c-0ce6-` prefix, or a name like `Xbox`) for the labels only: Xbox,
  PlayStation, Switch, and Xbox's for anything else. A Switch pad confirms with the button in A's
  place on an Xbox pad, which it calls B.
- **Buttons are keys.** Each is sent to the window as the `KeyboardEvent` the game already answers
  (`RUN_KEYS` during play, `MENU_KEYS` otherwise), so every screen's own keys work with no changes and
  a pad can't do anything the keyboard can't. Synthetic events have `isTrusted` false, which is how a
  real key or click tells it the player's off the pad.
- **Menus** use the focus: the d-pad or stick moves it to the nearest button that way in the top
  `.ui-modal` (or the screen), and the bottom button clicks it. With nothing focused it sends Enter
  and focuses the `.ui-button-go` or first button, so a press as a level up appears can't pick
  one. The first button is the screen's own: the game's canvas behind it is no stop for the
  highlight or for Tab (`RendererCanvas`'s `focusable={false}`, as the game reads its keys from the
  window), though a click still focuses it. So keep a screen's way out (Back, an X) after what's on
  it in the page, or the first press lands there and a second leaves: the Collection log's Back
  comes after the whole log, along its bottom. Start clicks the `.ui-button-go` (Enter the map,
  Resume, a casket's best choice) wherever the focus is, so starting a run doesn't mean walking
  the highlight across the screen. A click can't open a dropdown (`<select>`), so left and right
  step through its options while it's highlighted (the Collection log's entries on a narrow
  screen), and up and down move on. Left and right move a highlighted slider
  (`<input type="range">`, the max cape's colours) a 32nd of the way (`RANGE_PRESSES`), set
  through `HTMLInputElement`'s own value setter so React's `onChange` hears it.
- **Hints.** `ui/PadHint.tsx`'s `KeyHint` shows a key, or the pad's button while one's in use. The
  numbered choices have none (the d-pad picks them). `:root[data-input="pad"]` shows the highlight.
  The icons are Kenney's [Input Prompts](https://kenney.nl/assets/input-prompts) (CC0, its licence
  alongside), in `ui/input-prompts/<make>/<button>.svg`, named by `PadButton`. Only the buttons
  for the three makes are copied in, not the whole pack. They're in the bundle as data URLs
  (`PAD_ICONS`, from Vite's `?inline`), not files served beside it: the desktop app's launcher 1.0.0
  serves `.svg` with no image type, which an `<img>` won't draw, and players keep the launcher they
  have.
- **What each button does** is listed by `PadControls` (`ui/PadHint.tsx`) in the pause menu and
  Settings while a pad's in use, and the title's hint shows its buttons. Change it with `RUN_KEYS`
  or `MENU_KEYS`. With no pad, and not on a touch screen, `KeyboardControls` lists the
  keyboard's keys there instead, which follow `GameClient.onKeyPress`.

The tests fake `navigator.getGamepads`. In a browser, an init script that replaces it does the same.

### Fast mode

Fast mode (`content/fast.ts`) is a switch on the setup bar after Hard, open once a map's been beaten
(`isFastUnlocked`), on any map with waves (`takesFast`: not a map that's one boss fight, nor one to
walk round). `Sim.fast` multiplies the waves' crowd (`FAST_CROWD`, with hard mode's and the
party's: spawn rate, and how many are about at once, `MAX_ENEMIES` still the cap) and spawns wave
monsters, and relocates far ones, at `FAST_SPAWN_MIN_DISTANCE` to `FAST_SPAWN_MAX_DISTANCE` tiles
instead of 19 to 24 (elites too, though they come no oftener). A Tombs room keeps its own ways in
and distances, so only its crowd doubles. Bosses, events and the run's length aren't touched, nor
experience.
Coins are worth `FAST_COINS` (in `Sim.coinScale`, so the run's prices follow), as twice the crowd
drops more of them. Combat Achievements don't follow a fast run (`CombatTracker.forRun`), and its
run report has a mode of its own (`normal_fast`, `hard_fast`, `expert_fast`), which the collector
takes as it is. A run's `RunResult.fast` keeps its records apart: `recordRun` puts a fast run's wins and
endless rounds in `SaveData.fastRecords` (optional, relic-free) and none of the map's others
(hard, act, invocation, remix), while `mapVictories`, quests and unlocks count it as any win.
`isHardRecord` is false for one, so it's never a first hard win. In co-op it's the host's, as
their remixes are: `GameStart.fast`, with no relay change, so guests don't see the switch in the
room. `FAST=1` runs it in `simulate-run.ts` and `simulate-tombs.ts`.

### Saves

The save is in localStorage under `rune-survivors-save` (`LocalSaveStore` in `core/save.ts`). A
tab loads it once and writes the whole of it back after each run or purchase, so these keep one
from being lost:

- **One tab at a time.** `client/SaveLock.ts` holds the Web Lock `run-escape-save` for as long as
  the tab's open. Another tab doesn't save, and says the game's open elsewhere: Play here takes the
  lock, and the tab that had it stops saving. When the tab with it closes, the next one gets it.
  A tab reads the save again whenever it gets the lock, so it carries on from where the other left
  off. Never rename the lock, or an old tab and a new one won't see each other. Without Web Locks
  (Safari before 15.4, or plain http other than localhost) every tab saves, as before.
- **A newer game's save isn't written over.** Every write marks the save with `gameVersion`
  (`package.json`'s). One from a newer version, or with a `version` above `SAVE_VERSION`, is played
  but not written, and the player's told to reload. `migrateSave` keeps only the ids it knows, so
  an older game would otherwise drop new maps, upgrades and items. `SAVE_VERSION` alone can't
  tell, as new ids don't raise it. This catches a tab left open over a deploy, and an older branch
  on the dev server. Import turns one away too. Export gives the stored text as it is, not this
  game's pruned copy. Save anyway (`saveOverNewer`) writes over it after all, losing only what was
  new: the way out when a release is rolled back, so every player isn't stuck not saving. It isn't
  offered for a newer `version`, whose format this game can't read. The check comes before
  `migrateSave`, so a newer save that won't migrate still counts as newer, not unreadable.
- **One that won't load is kept.** A save that won't parse goes to
  `rune-survivors-save-unreadable-<Date.now()>` (the last two are kept) before a fresh one takes
  its place. The title screen says so, with Export, and Settings lists them to export or delete.
  With no room in localStorage for the copy, it stays where it is and nothing's written over it;
  the panel says so (`noRoom`), with Export.

**Exports are the only backup** unless cloud save has a copy. Clearing the browser's data (or
uninstalling the Android app)
loses the save for good, so once a run's been played (`runs > 0`) the title screen shows a slim
reminder under its menu on any day it hasn't been exported (`ui/exportReminder.ts`,
`ExportReminder` in `ui/SavePanels.tsx`), except while the game isn't saving or cloud save has a
copy (`cloudKeepsCopy`: on, synced, and nothing wrong or waiting). It comes after the
menu so a controller's highlight still starts on Singleplayer. The file Export gives has
`SaveData.lastExported` (`Date.now()`) in it, so it says when it was made; a newer game's save goes
as it's stored, without one. The save itself takes the date, and the reminder goes until tomorrow,
once `saveFile` says the file's kept. The Android app says so when it's written the file, and iOS's
share sheet when it isn't cancelled, but a browser's download can't tell: there, and in the desktop
app, whose Save As dialog can be cancelled too, it counts as soon as the download starts. Days are
the player's local ones, and an export dated ahead of the clock doesn't count. Not today keeps the
day in localStorage (`rune-survivors-export-reminder-dismissed`), not the save: it's this browser's
reminder, it shouldn't travel in an exported file, and it can be put off while another tab holds
the save.

**Cloud save** (`client/CloudSave.ts`, `ui/CloudSave.tsx`) keeps a copy with the cloud-save
Worker (`server/cloud-saves/`), in a build with `VITE_CLOUD_SAVE_URL` whose Worker answers
`/v1/health`. An app that doesn't let requests out to it (an older desktop launcher or APK)
answers something else, so Settings doesn't offer it there. There's no account: Turn on makes a
sync code, and typing it on another device links that one. The local save stays the main copy,
and none of this changes `SaveData`. Its button sits beside Settings on the title screen
(`CloudSaveButton`): the client's storage chest with an up arrow (`CLOUD_SAVE_SPRITES` in
`content/titleIcons.ts`), faded while it's off, with a "!" in its corner while a choice is
waiting and a "no" sign while it can't sync. It opens the choice, or cloud save's own panel
(`CloudSavePanel`): Settings' rows, on their own.

- **What's kept here.** `rune-survivors-cloud` holds the code, the cloud's revision this save came
  from or went up as, and the save's `fingerprint` then (a hash of its progress that leaves out
  `gameVersion`, `lastExported` and key order). A save with a different one has changed. It's
  apart from the save, so it never goes out in an export. Never rename it.
- **Uploads happen at save points only** (`CloudSync.savePoint`): a run's results, leaving
  Skills or the Armoury, an import, and leaving the tab. Not on every write: buying ranks one
  after another goes up once, on leaving Skills. A save point uploads only if the fingerprint's
  changed, and only where the save's written at all (`GameClient.canPersist`: the lock, not a
  newer game's, room to keep it). Uploads are `UPLOAD_COOLDOWN_MS` (2 minutes) apart at least: a
  save point within it waits for it to pass, and whatever's changed by then goes up once. Leaving
  the tab doesn't wait: the page may not come back (an app closed, a phone's browser put away),
  so it sends at once, with `keepalive`. A save that didn't get up is still changed, so the next
  save point or check sends it. Sync now in Settings sends it at once. A download is in step as
  it goes in, so it doesn't come back up. A request with no answer after `REQUEST_TIMEOUT_MS`
  has failed, so one that hangs can't hold up the rest.
- **A save with no runs never goes up over the cloud's.** One that's changed since it was in
  step is a save that couldn't be read and was made fresh, so the cloud's goes in instead, as
  for the player who cleared their browser.
- **Checks** happen when the tab gets the save lock, and on coming back to the tab (every
  minute at most). They only read. The cloud's revision being this device's means only local
  changes are news. A different one is taken silently when nothing changed here and it has at
  least this save's runs, or when this save has none (the player who cleared their browser).
  Otherwise, and when an upload's refused as stale, the title screen asks which to keep, over
  Settings or cloud save's panel if one's open, showing both summaries, unless the two hold the
  same progress (the same fingerprint). Fewer runs is asked about so that a device that lost
  its progress can't pass it on silently. Nothing syncs until the player picks: Later puts it in
  Settings, and it stays put off, though checks go on (one about a newer cloud save updates the
  choice). Keeping this device's uploads with `force`.
- **A code that stops working** (New code used elsewhere, or the Worker's `INACTIVE_DAYS` without
  use) is a 401: Settings says so and offers only Turn off, after which the new code can be
  typed in or cloud save turned on again.
- **A newer game's cloud save** isn't loaded: `importSave` turns it away, as it does a file. The
  Worker refuses an older game's upload over it, so the choice says why, and only Keep this
  device's (losing what's new) or Later.
- **Deleting is undoable for a week**, so a leaked code can't wipe every version. The Worker only
  marks the code, and answers it with a 410 and `restorableUntil` until its saves are removed.
  The game shows that as the `deleted` problem, with the date and a Restore button
  (`CloudSync.restore`), on the device that deleted it and on any the code's typed into.
- **New code** (`CloudSync.newCode`) is what shuts out a leaked code: the same saves get a new
  one, and the old one stops working everywhere. Deleting can't, as whoever has a code can
  restore it.
- **The Worker's answers are untrusted too.** Anything can answer these requests (a captive
  portal, a proxy), so `readMeta` checks each field before the game shows or acts on it, a 200
  that isn't JSON is a problem, and a downloaded save goes through `importSave` like a file.

Play without saving closes the panel, and a Not saving button on the title screen and in the pause
menu opens it again. What's bought or earned meanwhile lasts until the tab gets the save back or
reloads: getting the lock reads the stored save, which replaces what this tab had in memory. When
the lock goes mid-run, a solo run pauses under the panel (co-op's goes on for the others).

The desktop app has one window and plays the newest game it has, so neither tabs nor an older
game come up there; an export from a newer version is turned away on import, as anywhere.

`SaveData.skillPages` holds independent `melee`, `ranged` and `magic` allocations, each with
`upgrades` and `upgradesSpent`, what was paid for them. Each page can allocate the full budget:
`coins + max(upgradesSpent)`. `coins` is the unreserved bank available outside Skills, while
`getSkillCoins(save, style)` subtracts that page's spending from the budget.
Purchases and refunds adjust the bank only by the change in the largest page's spending; they never
change another class's ranks or remaining budget. Armoury purchases still spend unreserved coins.
Save format 11 converts the former sum of page investments into a maximum reservation, restoring
the difference to `coins` once. Export/import retains this budget.
Save format 10 moves the old shared allocation and its investment into Melee without duplicating either;
Ranged and Magic start empty. Export and import preserve all three pages.
Solo and co-op loadouts use the actual adventurer's style, including maps with a forced adventurer;
changing a co-op adventurer or room map refreshes the transmitted loadout.
Prices come from `getPageCost` in `content/shop.ts`: what a page's ranks cost in all. It goes only
by the ranks, never the order they were bought in, so buying the same ranks in any order costs the
same. A rank's price is what it adds to the page (`getUpgradeCost`): each rank of a skill costs more
than the last, and every rank on the page adds a little to the price of the whole page. That part
falls on whatever's bought next, so a cheap skill costs several times its own price once dear ones
are on the page. Any price that ignores the order works that way, as long as ranks make each other
dearer.
The arrow button on bought cards (the client's back-arrow sprite,
`REFUND_SPRITE`) takes one rank of that skill off the page, through `GameClient.persist()`. It gives
back that rank's share of the page's `upgradesSpent`: what it adds to the page at today's prices,
times `upgradesSpent` over `getPageCost`. The two are the same unless prices have changed since the
page was bought. Then each rank gives back its part of the difference, rather than one rank giving
back all of it, or nothing and leaving the rest free. The page's last rank gives back the rest, so
a page returns exactly what it cost, and changing a skill's cost needs no migration. The
button is separate from the purchase button and has a larger hit area on coarse pointers. Desktop
right-clicking does the same; coarse-pointer context menus never refund. Unavailable purchases use
`aria-disabled` and keep their disabled appearance on hover, without blocking the desktop
right-click shortcut or the refund button.
Older games kept each page's purchase order (`upgradeOrder`) or the price paid for each rank
(`upgradeRefunds`), because their prices depended on it. Loading drops both: every page can refund
single ranks, whatever game bought them.
Refund all asks first, then clears only the selected class's ranks and spending. It's there
whenever the page has ranks, even with no spending recorded.
The Skills panel is as wide as the window allows, so every skill fits in a few rows of cards
and the page needs no scrolling on a window at least about 1000x720 in the UI's own pixels (a
bigger window draws the UI bigger, so it fits the same way) and on tablets. A narrower window
(960x720 has five columns) or a shorter one, such as a phone held sideways, scrolls only the
cards, so the tabs and buttons stay in view; the whole panel scrolls only when even those don't
fit. The cards' grid scrolls, so it clips what's outside it: its 6px padding (and `scroll-padding`)
is room for a controller's highlight around the cards at its edges. On a touch screen the refund
button's tap area reaches up beside the pips rather than making the cost's row taller. Adding a
skill adds a card, so check the page still fits at 1024x768 and 1280x720. On a phone the
one-line help under the title stays, though other panels drop their subtitle there: it says which
preset an adventurer uses. Keep it to one line at 667 wide: its second sentence
(`ui-shop-help-coins`) and the refund hint under the cards are left out there, as the
balance's label says as much.

Save format 12 adds Combat Achievements: `combatTasks` (the ids done and paid) and `combatProgress`
(task id to kills so far, `task:map` to 1 for each map a beat-them-all task has had beaten, or
`task:enemy` to 1 for each enemy a one-of-each kill count has had killed). A
save from before it gets the kill counts, wins and endless rounds its records show, once, without
coins; later saves never look at those records for them, since co-op runs add to them and co-op
doesn't count. A solo run's tasks are saved as they're done (`GameClient.observeCombat` calls
`bankCombatTasksDone` and persists, so a closed tab or a crash keeps them, coins and tier rewards
too), and banked again in `recordRun` from `RunSummary.combatTasks`, which only a run
`CombatTracker` followed has: there it skips the ones saved, and adds what only the run's end can
tell (kill counts and the like over more runs). The results list both. The tiers' rewards
(Ghommal's hilts) go in `trophies`.
Progress the summary can't show comes in `RunSummary.combatProgress`, the keys the tracker saw the
run earn: `task:style` for each combat style a beat-with-each task has been won with. The
optional `combatPinned` holds the tasks pinned on their screen, still to do, in the order they
were pinned (`MAX_COMBAT_PINS` at most). Banking a task unpins it. The Wardrobe sold Ghommal's
hilts until 12 made them the tiers' rewards: a save from before it gets back what each one it
bought costs (`getHiltRefund`), once, as loading drops them from `cosmetics` and its outfits.

### Languages

The game is in English, Português (BR) and Čeština. Only English is checked: the others are
their translators', set in `LANGS` (`i18n/types.ts`) and credited under the language's name
wherever it's picked (`LanguageName` in `ui/LanguageSetting.tsx`: Settings' and the pause menu's
dropdown, and the title's globe). The first time the game is in another language, picked or the
browser's, `ui/LanguageNotice.tsx` says so,
once (its own `rune-survivors-language-notice` key, not the save). **Agents never translate**:
text is written in English only unless the developer asks for a translation (CLAUDE.md,
Conventions), and a language without a key shows the English.

Czech keeps OSRS's names in English (items, weapons, maps, monsters, quests, and Melee, Ranged
and Magic), so its files leave those keys out and they show the English, and translates what's
round them. It was machine translated first, then edited by hand, so never regenerate it. Its
translator's words: "výprava" for a run, "truhla" for a casket ("rakev" is a coffin), "Zpět" for
Back. The UI's fonts in `src/index.css` are `*-Czech.ttf` copies of the originals with Czech's
carons and rings drawn on their pixel grid, every original glyph as it was:
`python scripts/i18n/extend-czech-fonts.py` (Python's `fonttools`) makes them again.

Text lives in flat `{"key": "text"}` files at `src/game/i18n/locales/<lang>/<namespace>.json`. A
new language is a folder of them, an entry in `LANGS` and `Lang`, and its browser-language match
in `i18n/store.ts`.

- `t(key, params)` looks the key up in the active language, then English, then gives the key.
  `tp(key, n)` picks a plural form (`key.one`, `key.other`, `key.zero`). `tr(key, english)` ends
  on the English in the code: content's accessors (`weaponName`, `mapName` and the rest in
  `src/game/content/`) read names and descriptions with it, so call those rather than building
  keys.
- The sim works in English. It reads definitions' own names, and its events carry English text,
  so co-op players in different languages run the same sim. The views turn that text into the
  active language with `tl(text)`, which finds the key whose English it is. Sentences the sim
  builds round names and numbers ("Teleported to the Maiden of Sugadinti. 2 teleports left.") are
  patterns in `SENTENCES` (`i18n/store.ts`), each filling a `notice.*` key in `ui-misc.json`. A
  language without that key keeps the whole sentence in English, and a new sentence of the kind
  needs a pattern and its English key. In `core/`, only `Upgrades.ts`'s choice descriptions read
  the accessors, for the level-up cards. `CombatTracker` keeps why a task failed as data, a
  `CombatReason`, and `describeCombatReason` (`content/combatTasks.ts`) words it as it's shown.
- `items.json`, `world.json` and `gen.json` are generated from the content by
  `scripts/i18n/extractors/`: run `bun run tsx scripts/i18n/extract.ts` after changing content, or
  `i18n.test.ts` fails. A line in a list (an enemy's chat, a raid's rooms, a floor's script) is
  keyed by its text, not its place, so a changed line is a new key and the test fails on the old
  one's translations until they're removed. `ui.json`, `ui-misc.json` and `ui-ux.json` are written
  by hand.
- Numbers go through `fmtNum`, lists through `list` (in English as the game always wrote them, "a,
  b and c") and dates through `dateLocale()` (in English, the browser's own format). Their `Intl`
  formatters are kept, as numbers are formatted every frame.
- Stat icons (`statIconFor` in `content/statIcons.ts`) need no code per language: they go by a
  line's English, never by a language's words. A line the game builds from a stat (`formatStats`,
  `weaponStats`, a passive's value) is a `StatText` that carries its English, and `StatLine` takes
  it as `english`. A text the language files hold goes back to its English through the files'
  keys (`englishOf`), so it gets exactly its English's icon, none if the English has none. A new
  line built from a stat must carry its English, or it loses its icon in other languages. A line
  that isn't a stat gives `StatLine` its `icon` (a potion's duration has `DURATION_ICON`).
  `statIcons.test.ts` runs every language in `LANGS` over every such line, so a new language is
  checked by adding it there.
- `scripts/i18n/find-untranslated.ts` lists English a screen shows without the language files
  (JSX text, what a player sees or hears in `title`, `aria-label`, `placeholder` and `alt`, and
  strings a JSX expression shows straight). It's a list to look through, not a check: the dev
  screens and `?devtools` buttons are left out, and text a view builds in a `.ts` file (a label
  `GameClient` hands the HUD) isn't seen, so that goes through `tl()` where it's shown.
- Under tsx, where `import.meta.glob` doesn't exist, the files aren't read: `t()` and `tp()` give
  keys there, and `tr()` and `tl()` English.
- The choice is saved under `rune-survivors-language` in localStorage. Tests start in English
  whatever the machine's language (`src/setupTests.ts`).

### Menus' keys and windows

A screen answers Escape and Enter through `useMenuKeys` (`ui/menuKeys.ts`). Enter on a button
reached with Tab or the arrows is that button's; on one that was only clicked it's the screen's, so
a player can click a map and press Enter. A controller's Enter is left out, as its south button
already presses what's highlighted. Results pass `guardMs`, because Escape is also the pause key
and a run can end just as it's pressed. After a click, buttons call `releaseFocus` rather than
`blur()`, which leaves a press from the keyboard or a controller where it is.

A window over a screen uses `useDialog` (`ui/useDialog.ts`): its role and title for screen
readers, the focus on the window itself (a level up can open in the middle of a key press, so never
on a button in it), and everything outside it inert. Toasts stay out of the inert part, so they're
still announced, and so do other windows, such as the language notice over every screen, which can
still be answered. Co-op's pause menu passes `modal: false`, as the run goes on behind it.

Anything irreversible asks with `useConfirm` (`ui/ConfirmDialog.tsx`), not the browser's `confirm`:
the button says what it does, the focus starts on the way out, and the screen behind doesn't hear
the keys. It's portaled over every screen and window, so it makes them all inert with
`inertOthers(..., { spareWindows: false })`, except the toasts inside them.

### Text colours

Text on the stone and cards takes its colour from the `--ui-text-*` and `--ui-green-text`
variables in `ui/GameUi.css`. `--ui-text-dim`, `--ui-text-faint` and `--ui-green-text` reach 4.5:1
on the stone, and `--ui-text-locked` and `--ui-text-disabled`, for locked cards and disabled
buttons, on a card's darker brown. `--ui-red-text`, for what's gone wrong or isn't reached yet,
reaches it on a card (about 3.3:1 on the stone), as a card faded for being out of reach still says
in it how many coins it's short. `--ui-quest-red-text`, the quest tab's red for quests not
started, was picked for its tone and is well under that, with the outline quest names have.
`--ui-outline` is for text over the world and quest names. A button doesn't inherit it, so one
over the world sets `text-shadow` itself.

### Notice

Whatever's written in [public/notice.md](../public/notice.md) pops up on the title screen until the
player closes it, once: a `# Title`, then paragraphs and `- ` lists, with `**bold**`. Changing it
shows it to everyone again; with nothing but its comment there's no notice. It's fetched when the
game loads rather than built in, so on a hosted game `notice.md` can be edited on the server.

### Versions

The version is `package.json`'s, shown in the title screen's corner, and [CHANGELOG.md](../CHANGELOG.md)
says what changed in each one; the title screen shows it too. Note changes under Unreleased as
they're made. For a release, run `bun pm version minor --no-git-tag-version` (use `patch` for fixes
alone), then turn Unreleased into the new version's heading with the date. A test checks the two
agree.
