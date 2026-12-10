package io.jere.run_escape;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.util.Log;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;
import org.json.JSONTokener;

/**
 * One-time, best-effort transfer of everything the app's previous WebView-based releases kept in
 * window.localStorage into the GeckoView build's own storage.
 *
 * Before this build, the game ran in android.webkit.WebView under a fixed intercepted origin
 * (https://appassets.androidplatform.net), and its save and every setting lived in that engine's
 * own window.localStorage under that origin - Chromium's on-disk format, scoped to that one
 * origin. GeckoView is a different browser engine with its own separate storage implementation,
 * and LoopbackServer serves the game from a different origin (a real http://127.0.0.1 socket,
 * not that intercepted scheme), so an upgrading player's data is invisible to the new build on
 * both counts, not reachable by copying bytes, and not something either engine's own storage
 * migration (there is none across engines) would ever bridge on its own.
 *
 * This queries the OLD origin's localStorage through a real, temporary android.webkit.WebView
 * (the one engine that can actually read Chromium's localStorage for that origin). To keep that
 * as fast and as safe as possible, it loads a tiny stub page at the old origin rather than the
 * old game's real index.html: the stub is a few hundred bytes, has nothing that can crash in a
 * renderer (it never touches WebGL, workers, or the game's own cache), and reading localStorage
 * needs only that the page shares the origin, not that it's the game itself.
 *
 * Three rules this has to hold, all found in review:
 * - The game must not load before this has an answer. MainActivity gates its first loadGame() on
 *   onSettled below, so the injected page can never race past a migration still in flight and
 *   serve a fresh start to a player who actually had an old save.
 * - A pending migration is only ever cleared once the game page itself reports back that it
 *   put it in place, and clearing it also marks the whole migration done, so it never runs a
 *   second time.
 * - Progress on both origins at once is never silently overwritten: an untouched save (no runs)
 *   on the new origin takes the old one, as cloud save's would, and otherwise the old save is
 *   kept under save.ts's own unreadable-saves key, so it shows up in Settings and can be
 *   exported from there like any other kept save (see LoopbackServer's injected script, which
 *   does this, since only the game page can write to the new origin). The old origin's other
 *   keys go with its save only: its cloud link beside a different save would upload that save
 *   over the old one's cloud copy.
 *
 * The one real risk this must not reintroduce is the WebView dependency this app's GeckoView
 * port exists to remove: a device with no usable system WebView (this project's whole reason for
 * being) must never crash or hang trying to construct one just to check for old data. Guarded
 * four ways: WebView.getCurrentWebViewPackage() must report an installed provider before any
 * WebView is even constructed (null means there is nothing to migrate from in the first place,
 * since the old build could never have run there either); every step after that is wrapped in
 * try/catch; onRenderProcessGone is overridden to settle and give up instead of taking the whole
 * app down with the renderer; and a capped attempt counter stops retrying forever on a device
 * where this repeatedly fails or never calls back.
 */
final class LegacySaveMigrator {
    private static final String TAG = "LegacySaveMigrator";
    private static final String PREFS = "legacy-save-migration";
    private static final String KEY_ATTEMPTS = "attempts";
    private static final String KEY_SAVE = "migrated-blob";
    private static final String KEY_DONE = "done";
    private static final int MAX_ATTEMPTS = 3;
    private static final long TIMEOUT_MS = 8000;

    private static final String OLD_ORIGIN = "https://appassets.androidplatform.net";
    // Only used as the stub page's base URL, to give it the same origin the real old game page
    // had - the stub itself is never fetched from anywhere, it's passed straight to the WebView.
    private static final String OLD_GAME_URL = OLD_ORIGIN + "/assets/game/index.html";
    static final String SAVE_KEY = "rune-survivors-save";
    // Must match save.ts's UNREADABLE_KEY (STORAGE_KEY + "-unreadable-"), so the game's own
    // unreadable-saves listing (LocalSaveStore.getUnreadable) picks up a conflicting old save
    // automatically, with no game-side change needed.
    static final String UNREADABLE_KEY = SAVE_KEY + "-unreadable-";
    // And save.ts's UNREADABLE_KEPT: how many such saves the game keeps
    static final int UNREADABLE_KEPT = 2;
    // Set on the new origin once its page has put the migration in place. A page that runs it
    // again before its ack (the app closed within the ack's wait) then only acks: by then the
    // game may have saved, or unlinked cloud save, and a second pass would undo that.
    static final String APPLIED_KEY = "rune-survivors-android-migrated";

    private LegacySaveMigrator() {
    }

    /**
     * Whether anything is waiting to be migrated, so the injected page's check script knows to
     * run at all. Only the fact that something's pending is exposed here - the migrated
     * settings' actual contents are fetched separately by that script, over a token-gated
     * endpoint (see LoopbackServer.handleMigrationBlob).
     */
    static boolean hasPending(Context context) {
        return prefs(context).getString(KEY_SAVE, null) != null;
    }

    /**
     * The JSON object of every migrated key/value pair waiting to be fetched back by the
     * injected script, if any. This is what LoopbackServer.handleMigrationBlob serves, only to a
     * request carrying the per-launch token.
     */
    static String pendingBlob(Context context) {
        return prefs(context).getString(KEY_SAVE, null);
    }

    /**
     * Clears the pending migration once the injected page has reported what it found with it -
     * applied the migrated settings, or kept the old save aside, either way the migration's job
     * here is finished. Also marks the whole migration done, so it is never attempted again:
     * without this, every later launch would re-run the (already-succeeded) migration from
     * scratch - and since the old origin's localStorage is never deleted, it would then read a
     * save the new origin already has and report a conflict on every launch from then on.
     */
    static void clearPending(Context context) {
        SharedPreferences p = prefs(context);
        if (p.getString(KEY_SAVE, null) == null && p.getBoolean(KEY_DONE, false)) return;
        p.edit().remove(KEY_SAVE).putBoolean(KEY_DONE, true).apply();
        Log.i(TAG, "migration acknowledged by the game page, cleared and marked done");
    }

    /**
     * Fires off a best-effort attempt in the background if one hasn't already reached a final
     * answer. Never throws; any failure here just means the player keeps whatever (if anything)
     * the new engine already has. onSettled fires exactly once, as soon as there is a definite
     * answer - already-done, nothing to migrate, migrated, or this attempt timing out - and
     * always on the main thread; MainActivity holds its first game load until then.
     */
    static void attemptIfNeeded(Context context, Handler handler, Runnable onSettled) {
        try {
            SharedPreferences prefs = prefs(context);
            if (prefs.getBoolean(KEY_DONE, false)) {
                handler.post(onSettled);
                return;
            }
            int attempts = prefs.getInt(KEY_ATTEMPTS, 0);
            if (attempts >= MAX_ATTEMPTS) {
                handler.post(onSettled);
                return;
            }
            if (WebViewUnavailable.check()) {
                // No WebView provider at all: nothing could have saved under the old engine on
                // this device either, so there is nothing to migrate from.
                prefs.edit().putBoolean(KEY_DONE, true).apply();
                handler.post(onSettled);
                return;
            }
            prefs.edit().putInt(KEY_ATTEMPTS, attempts + 1).apply();
            handler.post(() -> runAttempt(context, prefs, handler, onSettled));
        } catch (Exception e) {
            Log.w(TAG, "could not start migration attempt", e);
            handler.post(onSettled);
        }
    }

    // A page with no scripts of its own, loaded at the old origin just to get an execution
    // context there: the old game's own index.html would also work, but it boots the whole WebGL
    // game, its cache, and its workers first - needlessly slow on exactly the low-end,
    // WebView-poor devices this whole port exists for, and a renderer crash in any of that would
    // be a far bigger deal to lose than reading localStorage ever should be.
    private static final String STUB_PAGE = "<!doctype html><title>ready</title>";

    private static void runAttempt(Context context, SharedPreferences prefs, Handler handler,
                                    Runnable onSettled) {
        WebView webView;
        try {
            webView = new WebView(context);
        } catch (Throwable e) {
            // A device can report a WebView package yet still fail to actually construct one
            // (corrupt/incompatible provider); this is exactly the failure mode the GeckoView
            // port exists to not depend on, so it must not take the rest of the app down with it.
            Log.w(TAG, "could not construct a WebView for migration", e);
            settle(handler, onSettled);
            return;
        }
        Handler timeoutHandler = new Handler(context.getMainLooper());
        boolean[] finished = {false};
        Runnable giveUp = () -> {
            if (finished[0]) return;
            finished[0] = true;
            Log.w(TAG, "migration attempt timed out");
            destroy(webView);
            settle(handler, onSettled);
        };
        try {
            webView.getSettings().setJavaScriptEnabled(true);
            webView.getSettings().setDomStorageEnabled(true);
            webView.setWebViewClient(new WebViewClient() {
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    // Without this override, a renderer crash here takes down the whole app
                    // process, WebView's documented default since Android 8.
                    if (finished[0]) return true;
                    finished[0] = true;
                    Log.w(TAG, "migration attempt's renderer went away: "
                            + (detail == null ? "unknown" : detail.didCrash()));
                    timeoutHandler.removeCallbacks(giveUp);
                    destroy(view);
                    settle(handler, onSettled);
                    return true;
                }

                @Override
                public void onPageFinished(WebView view, String url) {
                    if (finished[0]) return;
                    view.evaluateJavascript(DUMP_LEGACY_STORAGE,
                            value -> onResult(context, prefs, value, finished, timeoutHandler,
                                    giveUp, handler, onSettled, view));
                }
            });
            webView.setWebChromeClient(new WebChromeClient());
            timeoutHandler.postDelayed(giveUp, TIMEOUT_MS);
            webView.loadDataWithBaseURL(OLD_GAME_URL, STUB_PAGE, "text/html", "utf-8", null);
        } catch (Exception e) {
            Log.w(TAG, "migration attempt failed", e);
            finished[0] = true;
            timeoutHandler.removeCallbacks(giveUp);
            destroy(webView);
            settle(handler, onSettled);
        }
    }

    private static void settle(Handler handler, Runnable onSettled) {
        handler.post(onSettled);
    }

    // Reads out every legacy key in one JS round trip, as a JSON object literal - the same shape
    // LoopbackServer's token-gated MIGRATE_BLOB endpoint later hands back to the real game
    // page's own script, and the same shape this stores in prefs under KEY_SAVE.
    private static final String DUMP_LEGACY_STORAGE =
            "(function(){var o={};for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);"
                    + "if(k.indexOf('rune-survivors-')===0||k.indexOf('run-escape-')===0){"
                    + "o[k]=localStorage.getItem(k);}}return JSON.stringify(o);})()";

    private static void onResult(Context context, SharedPreferences prefs, String rawResult,
                                  boolean[] finished, Handler timeoutHandler, Runnable giveUp,
                                  Handler handler, Runnable onSettled, WebView view) {
        if (finished[0]) return;
        finished[0] = true;
        timeoutHandler.removeCallbacks(giveUp);
        try {
            // evaluateJavascript's callback value is a JSON-encoded representation of the JS
            // value, so the JSON string DUMP_LEGACY_STORAGE returns arrives double-encoded here
            // (a JSON string literal wrapping a JSON object) and needs one decode to get the
            // object's own text back out. Anything that isn't that shape (null, or a JS "throw",
            // which WebView surfaces as a literal null value) is treated as "this attempt didn't
            // get an answer", not as "there was nothing to migrate" - only a real, parsed, and
            // genuinely empty object ever marks the whole migration done.
            Object decoded = rawResult == null ? null : new JSONTokener(rawResult).nextValue();
            if (decoded instanceof String) {
                JSONObject found = new JSONObject((String) decoded);
                if (found.length() > 0) {
                    prefs.edit().putString(KEY_SAVE, found.toString()).apply();
                    Log.i(TAG, "found " + found.length() + " legacy key(s) to migrate");
                    // Deliberately does NOT set KEY_DONE: that only means "nothing more to ever
                    // do." A real migration still has to be applied by the page itself, and only
                    // that (clearPending above) ends the story for good.
                } else {
                    prefs.edit().putBoolean(KEY_DONE, true).apply();
                }
            } else {
                Log.w(TAG, "migration read back nothing usable, not marking it done");
            }
        } catch (Exception e) {
            Log.w(TAG, "could not read the migration result", e);
        } finally {
            destroy(view);
            settle(handler, onSettled);
        }
    }

    private static void destroy(WebView webView) {
        try {
            webView.stopLoading();
            webView.destroy();
        } catch (Exception ignored) {
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Isolated so a missing WebView class entirely (not just a missing provider) can't crash. */
    private static final class WebViewUnavailable {
        static boolean check() {
            try {
                return android.webkit.WebView.getCurrentWebViewPackage() == null;
            } catch (Throwable e) {
                return true;
            }
        }
    }
}
