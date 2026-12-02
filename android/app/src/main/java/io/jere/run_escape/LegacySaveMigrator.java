package io.jere.run_escape;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.util.Log;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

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
 * (the one engine that can actually read Chromium's localStorage for that origin), using the
 * exact same WebViewAssetLoader + GamePathHandler setup the old MainActivity used, then hands
 * every "rune-survivors-*"/"run-escape-*" key it finds off for LoopbackServer to inject into the
 * new origin's localStorage the next time the real game page loads (see
 * LoopbackServer.injectNativeBridge) - the save itself, but also the cloud-save link, display
 * and audio settings, the chosen language, and the dismissed-notices flags, since none of those
 * are anything a player would expect to have to set up again just because the engine changed.
 * Each is set only if the new origin doesn't already have that key, so this is safe to retry or
 * to run again on a later launch without ever overwriting anything already there.
 *
 * Two rules this has to hold, both found in review:
 * - The game must not load before this has an answer. MainActivity gates its first loadGame() on
 *   onSettled below, so the injected page can never race past a migration still in flight and
 *   serve a fresh start to a player who actually had an old save.
 * - A pending migration is only cleared once the injected page reports back that it actually ran
 *   (LoopbackServer's /__native/migrate endpoint), never merely because the page was served, and
 *   a player who somehow has something on both origins at once is never silently overwritten -
 *   that case is marked (markConflict below) and the old data is kept untouched instead.
 *
 * The one real risk this must not reintroduce is the WebView dependency this app's GeckoView
 * port exists to remove: a device with no usable system WebView (this project's whole reason for
 * being) must never crash or hang trying to construct one just to check for old data. Guarded
 * three ways: WebView.getCurrentWebViewPackage() must report an installed provider before any
 * WebView is even constructed (null means there is nothing to migrate from in the first place,
 * since the old build could never have run there either); every step after that is wrapped in
 * try/catch; and a capped attempt counter stops retrying forever on a device where this
 * repeatedly fails or never calls back.
 */
final class LegacySaveMigrator {
    private static final String TAG = "LegacySaveMigrator";
    private static final String PREFS = "legacy-save-migration";
    private static final String KEY_ATTEMPTS = "attempts";
    private static final String KEY_SAVE = "migrated-blob";
    private static final String KEY_DONE = "done";
    private static final String KEY_CONFLICT = "conflict";
    private static final int MAX_ATTEMPTS = 3;
    private static final long TIMEOUT_MS = 8000;

    private static final String OLD_ORIGIN = "https://appassets.androidplatform.net";
    private static final String OLD_GAME_URL = OLD_ORIGIN + "/assets/game/index.html";
    static final String SAVE_KEY = "rune-survivors-save";

    private LegacySaveMigrator() {
    }

    /**
     * The JSON object of every migrated key/value pair waiting to be injected, if any. This is
     * what LoopbackServer.injectNativeBridge splices straight into the page's own script.
     */
    static String pendingBlob(Context context) {
        return prefs(context).getString(KEY_SAVE, null);
    }

    /** Clears the pending migration once the injected page has reported it actually applied. */
    static void clearPending(Context context) {
        SharedPreferences p = prefs(context);
        if (p.getString(KEY_SAVE, null) == null) return;
        p.edit().remove(KEY_SAVE).apply();
        Log.i(TAG, "migrated settings acknowledged by the game page and cleared");
    }

    /**
     * Something is already saved on both the old and the new origin at once. This should not
     * normally happen given the load gate above, but it's handled anyway rather than silently
     * choosing one and discarding the other: the migrated data stays put, untouched, and no
     * further attempt is made - a player in this state always keeps whichever save the new
     * origin already had, and nothing is ever deleted to make that happen.
     */
    static void markConflict(Context context) {
        SharedPreferences p = prefs(context);
        if (p.getBoolean(KEY_CONFLICT, false)) return;
        p.edit().putBoolean(KEY_CONFLICT, true).apply();
        Log.w(TAG, "found saves on both the old and the new origin; keeping the new one, the old "
                + "one is left untouched and will not overwrite it");
    }

    /**
     * Fires off a best-effort attempt in the background if one hasn't already succeeded, hit a
     * conflict, or run out of retries. Never throws; any failure here just means the player
     * keeps whatever (if anything) the new engine already has. onSettled fires exactly once, as
     * soon as there is a definite answer - already-done, nothing to migrate, migrated, a
     * conflict, or this attempt timing out - and always on the main thread; MainActivity holds
     * its first game load until then.
     */
    static void attemptIfNeeded(Context context, GamePathHandler games, Handler handler,
                                 Runnable onSettled) {
        try {
            SharedPreferences prefs = prefs(context);
            if (prefs.getBoolean(KEY_DONE, false) || prefs.getBoolean(KEY_CONFLICT, false)) {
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
            handler.post(() -> runAttempt(context, games, prefs, handler, onSettled));
        } catch (Exception e) {
            Log.w(TAG, "could not start migration attempt", e);
            handler.post(onSettled);
        }
    }

    private static void runAttempt(Context context, GamePathHandler games, SharedPreferences prefs,
                                    Handler handler, Runnable onSettled) {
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
            WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                    .addPathHandler("/assets/", games)
                    .build();
            webView.setWebViewClient(new WebViewClient() {
                @Override
                public android.webkit.WebResourceResponse shouldInterceptRequest(
                        WebView view, android.webkit.WebResourceRequest request) {
                    return assetLoader.shouldInterceptRequest(request.getUrl());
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
            webView.loadUrl(OLD_GAME_URL);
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

    // Reads out every legacy key in one JS round trip, as a JSON object literal - the same
    // shape LoopbackServer.injectNativeBridge later splices straight into the new page's own
    // script, and the same shape this stores in prefs under KEY_SAVE.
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
            // object's own text back out.
            Object decoded = rawResult == null ? null : new JSONTokener(rawResult).nextValue();
            if (decoded instanceof String && !((String) decoded).isEmpty()) {
                JSONObject found = new JSONObject((String) decoded);
                if (found.length() > 0) {
                    prefs.edit().putString(KEY_SAVE, found.toString()).apply();
                    Log.i(TAG, "found " + found.length() + " legacy key(s) to migrate");
                    // Deliberately does NOT set KEY_DONE: that only means "nothing to do, ever
                    // again." A real migration still has to be applied by the page itself, and
                    // only that (clearPending/markConflict above) ends the story for good.
                } else {
                    prefs.edit().putBoolean(KEY_DONE, true).apply();
                }
            } else {
                prefs.edit().putBoolean(KEY_DONE, true).apply();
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
