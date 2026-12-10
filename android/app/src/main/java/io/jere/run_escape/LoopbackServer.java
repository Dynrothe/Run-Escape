package io.jere.run_escape;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;
import android.webkit.WebResourceResponse;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.Semaphore;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * Serves the game over a real loopback HTTP origin instead of WebView's virtual
 * appassets.androidplatform.net scheme. The point is that GeckoView (any real browser engine,
 * really) honours genuine Cross-Origin-Opener-Policy/Cross-Origin-Embedder-Policy response
 * headers for SharedArrayBuffer, the same way desktop/gameServer.ts's real HTTP responses do for
 * the Electron app - no WebView-only CROSS_ORIGIN_ISOLATED_ALLOWLIST escape hatch needed, and
 * none exists in GeckoView.
 *
 * <p>The origin (host:port) is where the game's localStorage/IndexedDB/save data lives, so it
 * must stay exactly the same across every launch, forever: this always binds PREFERRED_PORT
 * itself, never a persisted or discovered value, and fails loudly (the caller shows a retry
 * screen) rather than silently picking a new port and stranding saves under the old one.
 */
final class LoopbackServer extends Thread {
    private static final String TAG = "LoopbackServer";
    // No longer read or written for anything: an earlier draft of this PR (never shipped)
    // briefly persisted whichever port it happened to bind, which is exactly the bug this
    // class exists to not have. Cleared once on construction in case anyone ran that draft.
    private static final String PREFS = "loopback-server";
    private static final String KEY_PORT = "port";
    // The one port, always, never a fallback (see class doc).
    private static final int PREFERRED_PORT = 47893;
    private static final String GAME = "game/";
    private static final String CHECK_PATH = "game/offline-check.html";
    private static final String WORKER_PATH = "game/offline-check-worker.js";
    private static final String EXPORT_PATH = "/__native/export";
    private static final String IMPORT_PATH = "/__native/import";
    private static final String MIGRATE_PATH = "/__native/migrate";
    private static final String MIGRATE_BLOB_PATH = "/__native/migrate-blob";
    // A header block far larger than anything a real client (GeckoView, or the probe used in
    // testing) ever sends is a sign of someone trying to exhaust this thread's memory with a
    // never-ending stream of bytes before a blank line ever arrives.
    private static final int MAX_HEADER_BYTES = 32 * 1024;
    // A POST body this big is refused outright and its connection closed, never read. The only
    // body is an export's {name, text}: a save of up to 2 MB (MainActivity.MAX_SAVE_BYTES),
    // made larger by JSON's escaping.
    private static final int MAX_BODY_BYTES = 4 * 1024 * 1024;
    // Every export's body held at once, together: past this one is refused before it's read, so
    // nothing holding the token (any app on the phone can read the page) can run the game out of
    // memory with many big bodies. The game sends one export at a time.
    private static final int MAX_BODIES_BYTES = 4 * MAX_BODY_BYTES;
    // Connections served at once. Gecko keeps about six to a server, and an export or import
    // holds one while its picker's open; past this a connection is closed rather than given a
    // thread, so nothing on the device can run the app out of them.
    private static final int MAX_CONNECTIONS = 64;
    // Every /__native/ request has to carry this, as a header. The page fetches this same
    // origin it was served from, so this isn't a cross-origin request and a custom header here
    // never triggers a CORS preflight.
    private static final String TOKEN_HEADER = "X-RunEscape-Token";

    /** Mirrors saveFile.ts's AppDownloads message: the game hands over {name, text}. */
    interface ExportHandler {
        /** Must block the calling (request) thread until the export is written or has failed. */
        boolean export(String name, String text);
    }

    /** Mirrors saveFile.ts's importFromApp(): the game asks for a save file, or null. */
    interface ImportHandler {
        /**
         * Must block the calling (request) thread until a file is picked, or the player
         * cancels. Null means nothing was imported.
         */
        MainActivity.PickedFile importFile();
    }

    private final Context context;
    private final GamePathHandler games;
    private final RelayPolicy relayPolicy;
    private final ExportHandler exportHandler;
    private final ImportHandler importHandler;
    private final ServerSocket socket;
    // Random per server instance (so per process; this is never persisted anywhere, and every
    // new process gets a fresh one) - see tokenMatches().
    private final String token;
    private final String expectedHost;
    private volatile boolean running = true;
    // Every connection this server has accepted, so shutdown() can close them too, not just the
    // listening socket. Without this, a connection thread already parked in readHeaderBlock()
    // waiting for keep-alive's next request serves that next request (which could be
    // index.html itself, or a /__native/ call) using this instance's token and files, even long
    // after shutdown() - GeckoView's own connection pool happily reuses an idle connection for
    // about two minutes, well past a Retry/Reopen/Restart, which would otherwise hand back an
    // old build's page or reject every /__native/ call against the fresh server's new token.
    private final Set<Socket> openSockets = Collections.synchronizedSet(new HashSet<>());
    // One thread per connection (an export waiting on its picker must never hold up the game's
    // own requests), up to MAX_CONNECTIONS
    private final ThreadPoolExecutor connections = new ThreadPoolExecutor(0, MAX_CONNECTIONS,
            30, TimeUnit.SECONDS, new SynchronousQueue<>());
    // Bytes of export bodies held now, up to MAX_BODIES_BYTES
    private final Semaphore bodyBytes = new Semaphore(MAX_BODIES_BYTES);

    LoopbackServer(Context context, GamePathHandler games, RelayPolicy relayPolicy,
                    ExportHandler exportHandler, ImportHandler importHandler) throws IOException {
        this.context = context;
        this.games = games;
        this.relayPolicy = relayPolicy;
        this.exportHandler = exportHandler;
        this.importHandler = importHandler;
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(KEY_PORT).apply();
        this.socket = bind(PREFERRED_PORT);
        byte[] tokenBytes = new byte[16];
        new SecureRandom().nextBytes(tokenBytes);
        StringBuilder hex = new StringBuilder(tokenBytes.length * 2);
        for (byte b : tokenBytes) hex.append(String.format("%02x", b));
        this.token = hex.toString();
        this.expectedHost = "127.0.0.1:" + getPort();
    }

    // Binds exactly PREFERRED_PORT, always: a different port would be a different origin, and
    // the origin is where every player's saved game lives under (CLAUDE.md, The Android app) -
    // moving it once strands that save on an address the app will never load again. If it can't
    // be had, that's a hard failure the caller already surfaces as the retry screen; a
    // neighbour port is exactly the situation where a fallback would quietly cost a real player
    // their save.
    private static ServerSocket bind(int port) throws IOException {
        InetAddress loopback = InetAddress.getByName("127.0.0.1");
        try {
            return new ServerSocket(port, 50, loopback);
        } catch (IOException exception) {
            throw new IOException("Could not serve the game from its required origin, port "
                    + port + "; that port must be free for this app to use it", exception);
        }
    }

    // A fresh, per-request CSP nonce for the one inline <script> this page carries (the native
    // bridge shim, and the migration check when one's pending) or the diagnostic page's own.
    private String newNonce() {
        byte[] bytes = new byte[16];
        new SecureRandom().nextBytes(bytes);
        return android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP);
    }

    int getPort() {
        return socket.getLocalPort();
    }

    String origin() {
        return "http://127.0.0.1:" + getPort();
    }

    void shutdown() {
        running = false;
        try {
            socket.close();
        } catch (IOException ignored) {
        }
        // This also breaks the blocking readHeaderBlock() on any thread parked there waiting
        // for a keep-alive follow-up: a read on a closed socket throws, which its own catch
        // already handles as an ordinary connection close.
        synchronized (openSockets) {
            for (Socket s : openSockets) {
                try {
                    s.close();
                } catch (IOException ignored) {
                }
            }
        }
        connections.shutdown();
    }

    @Override
    public void run() {
        while (running) {
            try {
                Socket client = socket.accept();
                try {
                    client.setTcpNoDelay(true);
                    // A connection that goes quiet mid-request (a client that opened a socket
                    // and never sends a full request, or died partway through one) must not pin
                    // one of these per-connection threads forever. Deliberately generous rather
                    // than tuned tight: this also bounds how long an idle keep-alive connection
                    // the game's own pool happens to be holding sits unused before it closes
                    // (GeckoView will transparently open a fresh one if its pooled connection was
                    // dropped in the meantime), so the real concern here is a connection that's
                    // open and never doing anything at all, not a busy one being cut off too
                    // soon.
                    client.setSoTimeout(120_000);
                } catch (IOException ignored) {
                }
                openSockets.add(client);
                try {
                    connections.execute(() -> handle(client));
                } catch (RejectedExecutionException full) {
                    openSockets.remove(client);
                    try {
                        client.close();
                    } catch (IOException ignored) {
                    }
                }
            } catch (IOException e) {
                if (running) Log.w(TAG, "accept failed", e);
            }
        }
    }

    private void handle(Socket client) {
        String lastPath = null;
        try (Socket c = client) {
            // One buffered stream shared by the whole connection: readHeaderBlock below reads a
            // byte at a time looking for the CRLFCRLF that ends the headers, which straight off
            // the raw socket is one read() syscall per byte. Body reads (readExactly) further
            // below use this same buffered stream, so nothing reads unbuffered directly off the
            // socket anywhere in this connection's lifetime.
            BufferedInputStream rawIn = new BufferedInputStream(c.getInputStream());
            OutputStream out = c.getOutputStream();
            // HTTP/1.1 keep-alive: GeckoView's connection pool expects to reuse connections
            // rather than a fresh TCP connection per request (HTTP/1.0 "Connection: close").
            while (running) {
                byte[] headerBytes = readHeaderBlock(rawIn);
                if (headerBytes == null) return; // client closed the connection
                if (headerBytes.length >= MAX_HEADER_BYTES) return; // oversized, see readHeaderBlock
                String headerText = new String(headerBytes, StandardCharsets.US_ASCII);
                String[] lines = headerText.split("\r\n");
                if (lines.length == 0) return;
                String[] parts = lines[0].split(" ");
                if (parts.length < 2) return;
                String method = parts[0];
                String path = parts[1];
                lastPath = path;

                Map<String, String> requestHeaders = parseHeaders(lines);
                String host = requestHeaders.get("host");
                if (!expectedHost.equals(host)) {
                    // This is what a DNS-rebinding attack actually looks like: a web page
                    // elsewhere on the internet pointing its own hostname's DNS at 127.0.0.1 so
                    // its scripts can reach this server through the browser. That page's Host
                    // header is the hostname it thinks it's talking to, never this literal
                    // 127.0.0.1:<port>, so the request stops here.
                    Log.w(TAG, "rejected request with unexpected Host header: " + host);
                    writeResponse(out, 403, "text/plain", null, "Bad Host".getBytes(StandardCharsets.UTF_8));
                    return;
                }

                int contentLength = 0;
                String contentLengthHeader = requestHeaders.get("content-length");
                if (contentLengthHeader != null) {
                    try {
                        contentLength = Integer.parseInt(contentLengthHeader.trim());
                    } catch (NumberFormatException unreadable) {
                        contentLength = -1;
                    }
                }
                // Too big to read, or a length that can't be: answered and closed, never read
                // or skipped, so no request can make this hold its body in memory
                if (contentLength < 0 || contentLength > MAX_BODY_BYTES) {
                    writeResponse(out, 413, "text/plain", null, "Too large".getBytes(StandardCharsets.UTF_8));
                    return;
                }

                if (!"POST".equals(method)) {
                    // Every body is skipped, so a keep-alive connection's next request starts
                    // where it should
                    drain(rawIn, contentLength);
                    if (!"GET".equals(method)) {
                        writeResponse(out, 405, "text/plain", null,
                                "Method not allowed".getBytes(StandardCharsets.UTF_8));
                        continue;
                    }
                    handleGet(path, out);
                    continue;
                }
                // Every /__native/ endpoint below is only meaningful to the page this exact
                // server instance just served (see tokenMatches) - it must be gated before
                // anything touches a handler that reads or writes the player's files.
                boolean nativeEndpoint = path.equals(EXPORT_PATH) || path.equals(IMPORT_PATH)
                        || path.equals(MIGRATE_PATH) || path.equals(MIGRATE_BLOB_PATH);
                if (nativeEndpoint && !tokenMatches(requestHeaders)) {
                    Log.w(TAG, "rejected an unauthenticated /__native/ request");
                    writeResponse(out, 403, "text/plain", null, "Forbidden".getBytes(StandardCharsets.UTF_8));
                    drain(rawIn, contentLength);
                    continue;
                }
                if (EXPORT_PATH.equals(path)) {
                    // Held until it's written, so counted until then; refused and closed unread
                    // when too much is held already (MAX_BODIES_BYTES)
                    if (!bodyBytes.tryAcquire(contentLength)) {
                        writeResponse(out, 503, "text/plain", null, "Busy".getBytes(StandardCharsets.UTF_8));
                        return;
                    }
                    try {
                        byte[] body = readExactly(rawIn, contentLength);
                        handleExport(body, out);
                    } finally {
                        bodyBytes.release(contentLength);
                    }
                } else if (IMPORT_PATH.equals(path)) {
                    drain(rawIn, contentLength); // No body expected; drained all the same
                    handleImport(out);
                } else if (MIGRATE_PATH.equals(path)) {
                    drain(rawIn, contentLength);
                    handleMigrationAck(out);
                } else if (MIGRATE_BLOB_PATH.equals(path)) {
                    drain(rawIn, contentLength);
                    handleMigrationBlob(out);
                } else {
                    // A POST this server has no handler for at all (shouldn't happen; logged,
                    // not silently treated as one of the endpoints above)
                    Log.w(TAG, "unhandled POST path: " + path);
                    drain(rawIn, contentLength);
                    writeResponse(out, 405, "text/plain", null,
                            "Method not allowed".getBytes(StandardCharsets.UTF_8));
                }
            }
        } catch (IOException | RuntimeException e) {
            // A malformed request ends its connection, never the app
            Log.w(TAG, "request handling failed for " + lastPath + ": " + e, e);
        } finally {
            openSockets.remove(client);
        }
    }

    // Header names lower-cased (HTTP header names are case-insensitive); repeated names keep the
    // last one seen, which is fine for the only two this server ever looks at ("host" and the
    // token header below, neither of which is meaningfully repeated).
    private static Map<String, String> parseHeaders(String[] lines) {
        Map<String, String> headers = new LinkedHashMap<>();
        for (int i = 1; i < lines.length; i++) {
            int colon = lines[i].indexOf(':');
            if (colon <= 0) continue;
            String name = lines[i].substring(0, colon).trim().toLowerCase(Locale.ROOT);
            String value = lines[i].substring(colon + 1).trim();
            headers.put(name, value);
        }
        return headers;
    }

    // The token keeps the /__native/ endpoints to pages this server served: a web page elsewhere
    // (in a browser on the device) can't read index.html across origins to learn it. It isn't
    // secret from other apps: any of them can open 127.0.0.1:<port>, send the right Host and read
    // index.html. What that leaves them is narrow. A picker opens only while the game is in front
    // (MainActivity.resumed), so not over another app, and the player chooses what it reads or
    // writes; the migrated settings (with a cloud-save sync code) are served only on the one
    // launch that applies them, never inline.
    private boolean tokenMatches(Map<String, String> requestHeaders) {
        String provided = requestHeaders.get(TOKEN_HEADER.toLowerCase(Locale.ROOT));
        return token.equals(provided);
    }

    // The migration script (injectNativeBridge below) calls this only once it has run in the
    // page and put what it was handed in place, and some seconds after, so the page's storage
    // is on disk first. Never merely because index.html was served: that's the difference
    // between a save surviving a bad load and vanishing for good. It's final: the pending
    // migration is cleared and no further attempt is ever made.
    private void handleMigrationAck(OutputStream out) throws IOException {
        LegacySaveMigrator.clearPending(context);
        writeResponse(out, 204, "text/plain", null, new byte[0]);
    }

    private void handleMigrationBlob(OutputStream out) throws IOException {
        String blob = LegacySaveMigrator.pendingBlob(context);
        if (blob == null) {
            writeResponse(out, 204, "text/plain", null, new byte[0]);
            return;
        }
        writeResponse(out, 200, "application/json; charset=utf-8", null,
                blob.getBytes(StandardCharsets.UTF_8));
    }

    // Reads raw bytes up to and including the blank line that ends the request's headers,
    // without decoding or over-buffering past it (the body, if any, must be read as bytes next -
    // UTF-8 save text would get mangled by a char-based reader on an arbitrary byte boundary).
    // Gives up, closing the connection, at MAX_HEADER_BYTES rather than buffering forever.
    private static byte[] readHeaderBlock(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        int state = 0; // counts progress through \r\n\r\n
        int b;
        while ((b = in.read()) != -1) {
            buf.write(b);
            if (buf.size() >= MAX_HEADER_BYTES) return buf.toByteArray();
            switch (state) {
                case 0: state = b == '\r' ? 1 : 0; break;
                case 1: state = b == '\n' ? 2 : (b == '\r' ? 1 : 0); break;
                case 2: state = b == '\r' ? 3 : 0; break;
                case 3:
                    if (b == '\n') return buf.toByteArray();
                    state = b == '\r' ? 1 : 0;
                    break;
                default: state = 0;
            }
        }
        return buf.size() > 0 ? buf.toByteArray() : null;
    }

    // Skips a body through a small buffer, never holding it
    private static void drain(InputStream in, int length) throws IOException {
        byte[] chunk = new byte[8192];
        int left = length;
        while (left > 0) {
            int n = in.read(chunk, 0, Math.min(chunk.length, left));
            if (n == -1) return;
            left -= n;
        }
    }

    private static byte[] readExactly(InputStream in, int length) throws IOException {
        if (length <= 0) return new byte[0];
        byte[] buf = new byte[length];
        int read = 0;
        while (read < length) {
            int n = in.read(buf, read, length - read);
            if (n == -1) break;
            read += n;
        }
        return read == length ? buf : java.util.Arrays.copyOf(buf, read);
    }

    private void handleGet(String path, OutputStream out) throws IOException {
        String withoutQuery = path.contains("?") ? path.substring(0, path.indexOf('?')) : path;
        String assetPath = withoutQuery.startsWith("/") ? withoutQuery.substring(1) : withoutQuery;
        if (assetPath.isEmpty() || assetPath.equals("game") || assetPath.equals(GAME)) {
            assetPath = "game/index.html";
        }

        if (CHECK_PATH.equals(assetPath)) {
            String nonce = newNonce();
            byte[] body = diagnosticHtml(nonce).getBytes(StandardCharsets.UTF_8);
            writeResponse(out, 200, "text/html; charset=utf-8", isolationHeaders(nonce, true), body);
            return;
        }
        if (WORKER_PATH.equals(assetPath)) {
            byte[] body = diagnosticWorkerJs().getBytes(StandardCharsets.UTF_8);
            writeResponse(out, 200, "text/javascript; charset=utf-8", isolationHeaders(null, false), body);
            return;
        }

        WebResourceResponse response = assetPath.startsWith(GAME) ? games.handle(assetPath) : null;
        // androidx.webkit's AssetsPathHandler/InternalStoragePathHandler answer an unknown path
        // with a non-null response whose data stream is null, not with a null response itself -
        // checking only for null here would serve a 200 with a blank body for a genuinely missing
        // file, which the game's own fetch()-based checks (e.g. the slim cache probe) can't tell
        // apart from a real, empty file.
        if (response == null || response.getData() == null) {
            writeResponse(out, 404, "text/plain", null, "Not found".getBytes(StandardCharsets.UTF_8));
            return;
        }

        byte[] body = readAll(response.getData());
        String nonce = assetPath.equals("game/index.html") ? newNonce() : null;
        if (nonce != null) body = injectNativeBridge(body, nonce);

        String mimeType = response.getMimeType();
        if (mimeType == null) mimeType = guessMimeType(assetPath);
        Map<String, String> headers = new HashMap<>(isolationHeaders(nonce, false));
        if (response.getResponseHeaders() != null) headers.putAll(response.getResponseHeaders());
        // The asset response's own Cache-Control (observed: "private, max-age=31536000", a full
        // year) would otherwise win over isolationHeaders()'s "no-cache" above via the putAll
        // just now - fine for hashed, immutable asset files, but index.html's own content is not
        // static: it's rewritten per request (injectNativeBridge adds the native bridge shim and,
        // when one is pending, a migrated-settings check script), so a long-lived cached copy of
        // it would silently skip migrating a save that arrives on a later launch, or any future
        // request-time rewrite. Re-assert no-cache for the document after the merge so it always
        // wins.
        if (assetPath.equals("game/index.html")) headers.put("Cache-Control", "no-cache");
        writeResponse(out, 200, mimeType, headers, body);
    }

    // The game expects window.NativeDownloads.postMessage(json) / .onmessage (saveFile.ts),
    // exactly the shape androidx.webkit's WebMessageListener used to inject into the WebView
    // page. GeckoView has no equivalent "inject a named JS object" API, so the same contract is
    // recreated here with a plain <script> shim backed by fetch() to our own /__native/export -
    // the unmodified game code never has to know the difference. importFile does the same for
    // import (/__native/import): GeckoView's own <input type=file> can't actually read what's
    // picked (see MainActivity's importFile/startImport and saveFile.ts for the full story), so
    // the app picks and reads the file itself and hands the text back through this bridge instead.
    private byte[] injectNativeBridge(byte[] html, String nonce) {
        String nonceAttr = " nonce='" + nonce + "'";
        String tokenHeaders = "{'" + TOKEN_HEADER + "':'" + token + "'}";
        String post = "{method:'POST',headers:" + tokenHeaders + "}";
        String shim = "<script" + nonceAttr + ">window.NativeDownloads={onmessage:null,postMessage:function(msg){"
                + "fetch('" + EXPORT_PATH + "',{method:'POST',headers:" + tokenHeaders + ",body:msg}).then(function(r){"
                + "if(r.ok&&window.NativeDownloads.onmessage){window.NativeDownloads.onmessage({data:'saved'});}"
                + "});},importFile:function(){"
                + "return fetch('" + IMPORT_PATH + "'," + post + ").then(function(r){"
                + "return r.status===204?null:r.json();"
                + "}).catch(function(){return null;});"
                + "}};</script>";
        // A migration from the app's WebView-based releases (LegacySaveMigrator), put in place
        // here, in the real game page. The data is fetched from MIGRATE_BLOB_PATH, never inlined,
        // and synchronously: this runs before the game's own scripts, so the game reads what it
        // puts in place, never a fresh save it would then write over it.
        //  - The old save where this origin has none, or only an untouched one (no runs: the
        //    same rule as cloud save's), as after a first launch whose read of the old one failed,
        //    and with it every other key where this origin has none.
        //  - Otherwise both have progress, and neither is written over: the old save is kept
        //    under save.ts's unreadable-saves key, where Settings lists it to export, once, and
        //    with as many kept as the game keeps. None of its other keys come: its cloud link
        //    beside this save would upload this one over the old one's cloud copy.
        // Once in place it's marked (LegacySaveMigrator.APPLIED_KEY), so a page that goes before
        // its ack (a reload, the app stopped) only acks next time, and undoes nothing the game
        // did meanwhile. Anything that throws (no room) leaves it unmarked and pending for the
        // next load.
        if (LegacySaveMigrator.hasPending(context)) {
            shim += "<script" + nonceAttr + ">(function(){"
                    + "var saveKey='" + LegacySaveMigrator.SAVE_KEY + "',kept='"
                    + LegacySaveMigrator.UNREADABLE_KEY + "',keep=" + LegacySaveMigrator.UNREADABLE_KEPT
                    + ",applied='" + LegacySaveMigrator.APPLIED_KEY + "';"
                    + "function post(path,wait){var x=new XMLHttpRequest();x.open('POST',path,!wait);"
                    + "x.setRequestHeader('" + TOKEN_HEADER + "','" + token + "');x.send();return x;}"
                    + "try{if(localStorage.getItem(applied)===null){"
                    + "var x=post('" + MIGRATE_BLOB_PATH + "',true);if(x.status!==200)return;"
                    + "var blob=JSON.parse(x.responseText);"
                    + "var old=blob[saveKey],mine=localStorage.getItem(saveKey),aside=false;"
                    + "if(old!==undefined&&old!==mine){"
                    + "var untouched=mine===null;"
                    + "if(!untouched){try{untouched=JSON.parse(mine).runs===0;}catch(e){}}"
                    + "if(untouched){localStorage.setItem(saveKey,old);}else{aside=true;"
                    + "var keys=[],same=false;"
                    + "for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);"
                    + "if(k&&k.indexOf(kept)===0){if(localStorage.getItem(k)===old)same=true;keys.push(k);}}"
                    + "if(!same){localStorage.setItem(kept+Date.now(),old);"
                    + "keys.sort(function(a,b){return Number(b.slice(kept.length))-Number(a.slice(kept.length));});"
                    + "for(var j=keep-1;j<keys.length;j++)localStorage.removeItem(keys[j]);}}}"
                    + "if(!aside)Object.keys(blob).forEach(function(k){"
                    + "if(k!==saveKey&&localStorage.getItem(k)===null)localStorage.setItem(k,blob[k]);});"
                    + "localStorage.setItem(applied,'1');}"
                    + "}catch(e){return;}"
                    // Some seconds on, so what was set is on disk before the old copy's let go
                    + "setTimeout(function(){post('" + MIGRATE_PATH + "',false);},10000);"
                    + "})();</script>";
        }
        String page = new String(html, StandardCharsets.UTF_8);
        // Vite marks the bundle's own <script>/<link> tags crossorigin for real web deployments
        // (SRI, cross-origin error reporting). Everything here is served from one origin by this
        // same loopback server, so it is never actually cross-origin, and keeping the now-
        // meaningless attribute off avoids a CORS-mode fetch for no reason.
        page = page.replace(" crossorigin ", " ").replace(" crossorigin>", ">").replace(" crossorigin/>", "/>");
        // Insert right after <head>, not right before </head>: a blocking inline <script> placed
        // after the bundle's own deferred <script type=module> and <link rel=stylesheet> must
        // wait on those per spec before it can run. Putting the shim first instead avoids that
        // ordering entirely (the shim only ever defines window.NativeDownloads and its own
        // self-contained migration check - it never touches the DOM, so running first changes
        // nothing it depends on).
        int headStart = page.indexOf("<head>");
        if (headStart >= 0) {
            int insertAt = headStart + "<head>".length();
            return (page.substring(0, insertAt) + shim + page.substring(insertAt))
                    .getBytes(StandardCharsets.UTF_8);
        }
        int headEnd = page.indexOf("</head>");
        String withShim = headEnd >= 0
                ? page.substring(0, headEnd) + shim + page.substring(headEnd)
                : shim + page;
        return withShim.getBytes(StandardCharsets.UTF_8);
    }

    // The save's own size is MainActivity's to check (MAX_SAVE_BYTES), as it was the WebView
    // build's: the body is larger, with JSON's escaping
    private void handleExport(byte[] body, OutputStream out) throws IOException {
        boolean ok;
        try {
            JSONObject file = new JSONObject(new String(body, StandardCharsets.UTF_8));
            ok = exportHandler.export(file.optString("name"), file.getString("text"));
        } catch (Exception exception) {
            ok = false;
        }
        byte[] responseBody = (ok ? "saved" : "failed").getBytes(StandardCharsets.UTF_8);
        writeResponse(out, ok ? 200 : 500, "text/plain", null, responseBody);
    }

    // 204 (no text, valid JS null through the shim below) when the player cancelled the picker;
    // the file's text and real name as a JSON object, when they picked one.
    private void handleImport(OutputStream out) throws IOException {
        MainActivity.PickedFile picked = importHandler.importFile();
        if (picked == null) {
            writeResponse(out, 204, "text/plain", null, new byte[0]);
            return;
        }
        JSONObject json = new JSONObject();
        try {
            json.put("text", picked.text);
            json.put("name", picked.name);
        } catch (org.json.JSONException exception) {
            // JSONObject.put() only throws for a non-finite double or a null key, neither of
            // which is possible here; treat it as "couldn't import" the same as a cancelled pick.
            writeResponse(out, 204, "text/plain", null, new byte[0]);
            return;
        }
        writeResponse(out, 200, "application/json; charset=utf-8", null,
                json.toString().getBytes(StandardCharsets.UTF_8));
    }

    // The diagnostic page and the migration check script this server injects are each one
    // inline <script> (and the diagnostic also has one inline <style>), which a plain
    // script-src 'self' would correctly block. Rather than weaken script-src across the board,
    // every request gets a fresh one-time nonce, listed right beside 'self' - the injected
    // script carries the matching attribute, and anything else trying to inline a script still
    // gets blocked, same as if there were no exemption at all.
    private Map<String, String> isolationHeaders(String scriptNonce, boolean inlineStyleAllowed) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Document-Isolation-Policy", "isolate-and-credentialless");
        headers.put("Cross-Origin-Opener-Policy", "same-origin");
        headers.put("Cross-Origin-Embedder-Policy", "require-corp");
        headers.put("Cross-Origin-Resource-Policy", "same-origin");
        String csp = relayPolicy.contentSecurityPolicy(scriptNonce);
        if (inlineStyleAllowed) {
            csp = csp.replace("style-src 'self' blob:;", "style-src 'self' blob: 'unsafe-inline';");
        }
        headers.put("Content-Security-Policy", csp);
        headers.put("Cache-Control", "no-cache");
        return headers;
    }

    private static byte[] readAll(InputStream input) throws IOException {
        if (input == null) return new byte[0];
        try (InputStream in = input; ByteArrayOutputStream buf = new ByteArrayOutputStream()) {
            byte[] chunk = new byte[8192];
            int n;
            while ((n = in.read(chunk)) != -1) buf.write(chunk, 0, n);
            return buf.toByteArray();
        }
    }

    private static String guessMimeType(String path) {
        if (path.endsWith(".wasm")) return "application/wasm";
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "text/javascript; charset=utf-8";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        if (path.endsWith(".html")) return "text/html; charset=utf-8";
        if (path.endsWith(".css")) return "text/css; charset=utf-8";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".ogg")) return "audio/ogg";
        if (path.endsWith(".ttf")) return "font/ttf";
        if (path.endsWith(".bin")) return "application/octet-stream";
        return "application/octet-stream";
    }

    private void writeResponse(OutputStream out, int status, String contentType,
                                Map<String, String> extraHeaders, byte[] body) throws IOException {
        StringBuilder headers = new StringBuilder();
        headers.append("HTTP/1.1 ").append(status).append(' ').append(reason(status)).append("\r\n");
        headers.append("Content-Type: ").append(contentType).append("\r\n");
        headers.append("Content-Length: ").append(body.length).append("\r\n");
        if (extraHeaders != null) {
            for (Map.Entry<String, String> entry : extraHeaders.entrySet()) {
                headers.append(entry.getKey()).append(": ").append(entry.getValue()).append("\r\n");
            }
        }
        headers.append("Connection: keep-alive\r\n\r\n");
        out.write(headers.toString().getBytes(StandardCharsets.UTF_8));
        out.write(body);
        out.flush();
    }

    private static String reason(int status) {
        switch (status) {
            case 200: return "OK";
            case 204: return "No Content";
            case 403: return "Forbidden";
            case 404: return "Not Found";
            case 405: return "Method Not Allowed";
            case 413: return "Payload Too Large";
            case 500: return "Internal Server Error";
            case 503: return "Service Unavailable";
            default: return "Unknown";
        }
    }

    // Same check as before (src/game/cache.ts's offline bootstrap), reporting through
    // document.title instead of a polled global: GeckoSession's ContentDelegate.onTitleChange
    // (proven in the feasibility spike) is the hook MainActivity uses to gate loading the real
    // game, since GeckoView has no public generic evaluateJavascript to poll a JS variable the
    // way WebView's did.
    private static String diagnosticHtml(String nonce) {
        return "<!doctype html><title>pending</title>"
                + "<meta name='viewport' content='width=device-width,initial-scale=1'>"
                + "<style>html,body{background:#000}</style><script nonce='" + nonce + "'>"
                + "let worker;function report(s){document.title=s;}"
                + "try{if(!window.crossOriginIsolated||typeof SharedArrayBuffer!=='function')throw Error('isolation');"
                + "let canvas=document.createElement('canvas');let gl=canvas.getContext('webgl2');"
                + "if(!gl)throw Error('graphics');let lose=gl.getExtension('WEBGL_lose_context');"
                + "if(lose)lose.loseContext();canvas=null;gl=null;"
                + "const buffer=new SharedArrayBuffer(4),view=new Int32Array(buffer);view[0]=42;"
                + "worker=new Worker('offline-check-worker.js');"
                + "worker.onmessage=e=>{report(e.data===43&&view[0]===43?'passed':'failed');worker.terminate()};"
                + "worker.onerror=()=>{report('failed');worker.terminate()};"
                + "worker.postMessage(buffer);"
                + "setTimeout(()=>{if(document.title==='pending'){report('failed');worker.terminate()}},8000);"
                + "}catch(e){report('failed')}"
                + "</script>";
    }

    private static String diagnosticWorkerJs() {
        return "self.onmessage=async e=>{try{"
                + "const r=await fetch('caches/caches.json');if(!r.ok)throw Error('cache');"
                + "const c=await r.json();if(!Array.isArray(c)||!c.length)throw Error('cache');"
                + "const v=new Int32Array(e.data);v[0]+=1;self.postMessage(v[0]);"
                + "}catch(e){self.postMessage(-1)}};";
    }
}
