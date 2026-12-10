package io.jere.run_escape;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.mozilla.geckoview.AllowOrDeny;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoView;
import org.mozilla.geckoview.WebRequestError;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Pattern;

/**
 * Runs the bundled game under GeckoView, served from a real loopback HTTP origin
 * (LoopbackServer) instead of WebView's intercepted appassets.androidplatform.net scheme.
 * GeckoView has no system-WebView dependency at all: it bundles its own browser engine, so a
 * device whose Android System WebView is missing, outdated, or not Google-certified (the
 * problem this replaces WebView to fix) plays the game exactly the same as any other device.
 */
public final class MainActivity extends Activity {
    private static final String RELEASES_URL = "https://github.com/Dynrothe/Run-Escape/releases";
    private static final String CHECK_PATH = "/game/offline-check.html";
    private static final String GAME_PATH = "/game/index.html";
    private static final int EXPORT_SAVE = 102;
    private static final int IMPORT_FILE = 103;
    // The names the game gives its files (src/game/client/GameClient.ts), such as
    // run-escape-save-unreadable.json
    private static final Pattern SAVE_NAME = Pattern.compile("[A-Za-z0-9][A-Za-z0-9._-]{0,63}\\.json");
    private static final String DEFAULT_SAVE_NAME = "run-escape-save.json";
    private static final String PENDING_EXPORT = "pending-export.json";
    // As the WebView build: a save to export, and a picked file read whole (anything bigger
    // isn't a save, so the game is handed nothing and says so)
    private static final int MAX_SAVE_BYTES = 2 * 1024 * 1024;
    private static final int MAX_IMPORT_BYTES = 16 * 1024 * 1024;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final RelayPolicy relayPolicy =
            new RelayPolicy(BuildConfig.COOP_URL, BuildConfig.RUN_ANALYTICS_URL,
                    BuildConfig.CLOUD_SAVE_URL);
    // GeckoRuntime.create() only ever allows one instance per process, and there's no way to
    // make a fresh one after the first (not even GeckoRuntime.shutdown() and recreate - the
    // second create() throws IllegalStateException, "Only one GeckoRuntime instance is allowed").
    // onCreate runs again every time the activity recreates: Restart on the latest version, the
    // compatibility screen's Retry, Reopen after the content process died, and reopening the app
    // after Exit while Android had kept the process alive. Every one of those crashed the app.
    // The runtime therefore lives for the whole process, in a static holder created once. It's
    // built from the application context, not from `this`, so it doesn't pin the first
    // MainActivity instance in memory for the life of the process.
    private static GeckoRuntime processRuntime;

    private GeckoRuntime runtime;
    private GeckoSession session;
    private GeckoView geckoView;
    private LoopbackServer server;
    private FrameLayout root;
    private TextView loading;
    private Button menuButton;
    // The import waiting on the document picker's result, completed (with the file's text and
    // real name, or null if the player cancelled) once it's read. Only ever touched on the UI
    // thread; importFile() blocks a LoopbackServer worker thread on its own CompletableFuture,
    // which this field is not.
    private CompletableFuture<PickedFile> pendingImportResult;
    // The export waiting on the document picker's result, completed once it's written. Only
    // ever touched on the UI thread; exportSave() blocks a LoopbackServer worker thread on its
    // own CompletableFuture, which this field is not.
    private CompletableFuture<Boolean> pendingExportResult;
    // Read by LoopbackServer's request threads too (exportSave, importFile)
    private volatile boolean gameReady;
    private volatile boolean destroyed;
    // In front: only then does a request open a picker, so another app can't open one over it
    private volatile boolean resumed;
    private boolean awaitingGameLoad;
    private int diagnosticGeneration;
    private int navigationGeneration = -1;
    // This check's verdict has started the game's load: GeckoView can report the same title
    // twice, and a second load would cancel the game's own requests. loadGame() clears it for
    // the next check (Restart game).
    private boolean pastDiagnostic;
    private AppUpdater updater;
    private SiteUpdater siteUpdater;
    private File siteGame;
    private boolean siteReady;
    private String gameOrigin;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
        hideSystemBars();

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        setContentView(root);
        try {
            updater = new AppUpdater(this, savedInstanceState == null);
        } catch (RuntimeException exception) {
            android.util.Log.i("AppUpdater", "Updates unavailable on this device", exception);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }

        buildGeckoView();

        try (InputStream ignored = getAssets().open("game/index.html")) {
            // All game files are packaged before making an installable release.
        } catch (Exception exception) {
            showMissingGameScreen();
            return;
        }

        try {
            GamePathHandler games;
            try {
                siteGame = SiteUpdater.pickGame(this);
                games = new GamePathHandler(this, siteGame);
            } catch (RuntimeException exception) {
                android.util.Log.w("SiteUpdater", "Playing the app's own game", exception);
                siteGame = null;
                games = new GamePathHandler(this, null);
            }

            server = new LoopbackServer(this, games, relayPolicy, this::exportSave, this::importFile);
            server.start();
            gameOrigin = server.origin();

            try {
                siteUpdater = new SiteUpdater(this, siteGame, this::onSiteGameReady);
            } catch (RuntimeException exception) {
                android.util.Log.w("SiteUpdater", "Not keeping to the website", exception);
            }

            // The very first game load waits for this, and only this, to answer (or time out) -
            // serving index.html before there's a migrated save to inject would let a fresh
            // start win against a save that's still being read off the old origin.
            LegacySaveMigrator.attemptIfNeeded(this, handler, this::loadGame);
        } catch (Exception exception) {
            android.util.Log.e("MainActivity", "Could not start the game server", exception);
            showCompatibilityScreen(true);
        }
    }

    private void buildGeckoView() {
        if (processRuntime == null) {
            processRuntime = GeckoRuntime.create(getApplicationContext());
        }
        runtime = processRuntime;
        session = new GeckoSession();
        session.open(runtime);
        session.setContentDelegate(new GameContentDelegate());
        session.setNavigationDelegate(new GameNavigationDelegate());
        session.setPromptDelegate(new GamePromptDelegate());
        session.setProgressDelegate(new GameProgressDelegate());
        session.setPermissionDelegate(new GamePermissionDelegate());
        session.setSelectionActionDelegate(new GameSelectionActionDelegate());

        geckoView = new GeckoView(this);
        geckoView.setSession(session);
        root.addView(geckoView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        loading = new TextView(this);
        loading.setText("Preparing your game…");
        loading.setTextColor(Color.WHITE);
        loading.setBackgroundColor(Color.BLACK);
        loading.setTextSize(18);
        loading.setGravity(Gravity.CENTER);
        root.addView(loading, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        menuButton = new Button(this);
        menuButton.setText("⋮");
        menuButton.setTextSize(24);
        menuButton.setTextColor(Color.WHITE);
        menuButton.setBackgroundColor(0x66000000);
        menuButton.setContentDescription("Game menu");
        menuButton.setPadding(0, 0, 0, 0);
        menuButton.setVisibility(View.GONE);
        menuButton.setOnClickListener(v -> showGameMenu());
        FrameLayout.LayoutParams buttonParams = new FrameLayout.LayoutParams(
                dp(40), dp(40), Gravity.TOP | Gravity.RIGHT);
        buttonParams.setMargins(dp(6), dp(6), dp(6), dp(6));
        root.addView(menuButton, buttonParams);
    }

    // Loads the diagnostic first (same check WebView used to run, now reporting through
    // document.title - see LoopbackServer.diagnosticHtml - since GeckoView has no public
    // generic evaluateJavascript to poll a JS variable the way WebView's did). The content
    // delegate's onTitleChange below advances to the real game, or shows the failure screen.
    private void loadGame() {
        if (destroyed || session == null || gameOrigin == null) return;
        gameReady = false;
        pastDiagnostic = false;
        diagnosticGeneration++;
        if (loading != null) loading.setVisibility(View.VISIBLE);
        if (menuButton != null) menuButton.setVisibility(View.GONE);
        session.loadUri(gameOrigin + CHECK_PATH);
    }

    private void showMissingGameScreen() {
        loading.setText("The game files are missing from this copy.\nInstall the complete Run Escape release.");
        loading.setPadding(dp(24), dp(16), dp(24), dp(16));
    }

    private void showCompatibilityScreen(boolean retryAvailable) {
        diagnosticGeneration++;
        pastDiagnostic = false;
        gameReady = false;
        if (destroyed || root == null) return;
        if (session != null) session.stop();
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER);
        panel.setPadding(dp(28), dp(16), dp(28), dp(16));
        panel.setBackgroundColor(Color.BLACK);
        TextView title = new TextView(this);
        title.setText("Run Escape could not start");
        title.setTextColor(Color.WHITE);
        title.setTextSize(22);
        title.setGravity(Gravity.CENTER);
        panel.addView(title);
        TextView message = new TextView(this);
        message.setText("Something on this device stopped the game from starting (its graphics "
                + "check failed, or its local server couldn't open). Trying again, or closing "
                + "other recently-opened apps first, sometimes fixes this.");
        message.setTextColor(0xffcccccc);
        message.setTextSize(16);
        message.setGravity(Gravity.CENTER);
        message.setPadding(0, dp(12), 0, dp(12));
        panel.addView(message);
        if (retryAvailable) {
            Button retry = new Button(this);
            retry.setText("Try again");
            retry.setOnClickListener(v -> recreate());
            panel.addView(retry);
        }
        Button close = new Button(this);
        close.setText("Close");
        close.setOnClickListener(v -> finish());
        panel.addView(close);
        root.addView(panel, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
    }

    private void showGameMenu() {
        if (!gameReady || destroyed) return;
        String restart = siteReady ? "Restart on the latest version" : "Restart game";
        String[] options = {"Close menu", "Save help", restart, "About", "Exit"};
        new AlertDialog.Builder(this).setTitle("Run Escape")
                .setItems(options, (dialog, which) -> {
                    switch (which) {
                        case 1:
                            new AlertDialog.Builder(this).setTitle("Your progress")
                                    .setMessage("From the title screen, open Settings, then use Export "
                                            + "to save a copy or Import to restore one.\n\n"
                                            + "Progress is kept on this device, and updates keep it. "
                                            + "To update by hand, install the new version's APK over "
                                            + "this one: uninstalling first deletes your progress. "
                                            + "Export a copy before uninstalling or clearing the app's "
                                            + "data.")
                                    .setPositiveButton("Close", null).show();
                            break;
                        case 2:
                            // Made again, the activity serves the build that's ready
                            if (siteReady) recreate();
                            // The renderer can have gone while this menu was open
                            else if (session != null) loadGame();
                            break;
                        case 3:
                            new AlertDialog.Builder(this).setTitle("Run Escape " + BuildConfig.VERSION_NAME)
                                    .setMessage("Solo play works offline, including in airplane mode. "
                                            + "Co-op needs an internet connection and an available server.\n\nGame by Dynrothe.\n"
                                            + "Source: github.com/Dynrothe/Run-Escape\n\n"
                                            + "A fan project, not affiliated with Jagex. "
                                            + "Old School RuneScape assets belong to Jagex.\n\n"
                                            + "The app checks GitHub for updates when opened, and asks "
                                            + "before downloading one and before installing it. Co-op "
                                            + "needs everyone on the same version.\n\n"
                                            + siteAbout()
                                            + "Use Android's Back action to reopen this menu.")
                                    .setNeutralButton("Licenses", (about, action) -> showLicenses())
                                    .setNegativeButton("New versions", (about, action) -> openReleases())
                                    .setPositiveButton("Close", null).show();
                            break;
                        case 4: finish(); break;
                        default: break;
                    }
                    hideSystemBars();
                }).setOnDismissListener(dialog -> hideSystemBars()).show();
    }

    // What About says of the website's builds, when the app keeps to them
    private String siteAbout() {
        if (SiteUpdater.baseUrl() == null) return "";
        return "The app also keeps to the website's version of the game, so co-op matches it "
                + "between releases. On Wi-Fi, a new one downloads in the background, and plays "
                + "when you restart the game from this menu or reopen the app."
                + (siteGame == null ? "" : " Playing the website's " + siteGame.getName() + ".")
                + "\n\n";
    }

    // SiteUpdater's word that another build's ready. It never interrupts a run: Restart game plays it.
    private void onSiteGameReady() {
        if (destroyed || siteReady) return;
        siteReady = true;
        toast("The latest version is ready: restart the game from the menu (Back) to play it.");
    }

    // About's New versions button: the releases page, to install an APK by hand
    private void openReleases() {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(RELEASES_URL)));
        } catch (ActivityNotFoundException exception) {
            toast("No browser is available to open this link.");
        }
    }

    private void showLicenses() {
        String license;
        try (InputStream input = getAssets().open("archive/LICENSE-game.txt");
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int read;
            while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
            license = output.toString(StandardCharsets.UTF_8.name());
        } catch (Exception exception) {
            toast("The license text could not be opened.");
            return;
        }
        TextView text = new TextView(this);
        text.setText("Run Escape by Dynrothe\n"
                + "Source: github.com/Dynrothe/Run-Escape\n\n"
                + "Old School RuneScape assets belong to Jagex. "
                + "This fan project is not affiliated with or endorsed by Jagex.\n\n"
                + license);
        text.setTextSize(14);
        text.setTextIsSelectable(true);
        text.setPadding(dp(20), dp(12), dp(20), dp(12));
        ScrollView scroll = new ScrollView(this);
        scroll.addView(text);
        new AlertDialog.Builder(this).setTitle("Licenses and credits")
                .setView(scroll).setPositiveButton("Close", null)
                .setOnDismissListener(dialog -> hideSystemBars()).show();
    }

    // Called from LoopbackServer's per-request thread (never the UI thread): the game's
    // fetch('/__native/export') only resolves once this returns, matching the old
    // WebMessageListener reply contract (saveFile.ts's app.onmessage fires only once the file is
    // written). Blocks that one request thread while the document picker is open; every other
    // request (game assets) is served by its own thread, so nothing else stalls.
    private boolean exportSave(String name, String text) {
        if (destroyed || !gameReady || !resumed) return false;
        CompletableFuture<Boolean> result = new CompletableFuture<>();
        handler.post(() -> startExport(name, text, result));
        return await(result, false);
    }

    // Waits for the picker's answer however long the player takes, but not past this activity:
    // onDestroy drops a posted step that hasn't run yet, and then nothing would complete it
    private <T> T await(CompletableFuture<T> result, T otherwise) {
        while (true) {
            try {
                return result.get(1, TimeUnit.SECONDS);
            } catch (TimeoutException waiting) {
                if (destroyed) return otherwise;
            } catch (Exception exception) {
                return otherwise;
            }
        }
    }

    private void startExport(String name, String text, CompletableFuture<Boolean> result) {
        if (destroyed || isFinishing() || pendingExportResult != null) {
            result.complete(false);
            return;
        }
        try {
            byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            if (bytes.length > MAX_SAVE_BYTES) throw new IllegalArgumentException("Save too large");
            if (!SAVE_NAME.matcher(name).matches()) name = DEFAULT_SAVE_NAME;
            Files.write(pendingExportFile().toPath(), bytes);
            pendingExportResult = result;
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("application/json");
            intent.putExtra(Intent.EXTRA_TITLE, name);
            startActivityForResult(intent, EXPORT_SAVE);
        } catch (Exception exception) {
            pendingExportFile().delete();
            pendingExportResult = null;
            result.complete(false);
            toast("The save could not be exported. Please try again.");
        }
    }

    private File pendingExportFile() {
        return new File(getCacheDir(), PENDING_EXPORT);
    }

    // Called from LoopbackServer's per-request thread (never the UI thread): the game's
    // fetch('/__native/import') only resolves once this returns. GeckoView's own <input type=file>
    // can't actually read what the player picks here (GeckoViewFilePickerDelegate logs "Error
    // resolving files from file picker: ... NS_ERROR_FILE_UNRECOGNIZED_PATH" from inside
    // FilePickerDelegate.sys.mjs's _getDOMFile - confirmed on a real device against both Android's
    // Downloads provider's own content:// URI and this app's own FileProvider URI, so it is a
    // GeckoView-side limitation reading content:// URIs in general, not one specific provider's
    // shape of URI), so this reads the file itself through Android's own ContentResolver, which
    // has no trouble with the exact same URI, and hands the text back directly instead of ever
    // routing the picked file through GeckoView's broken resolution. Null means nothing was
    // imported (the player cancelled, or the read itself failed) - see LoopbackServer.handleImport.
    private PickedFile importFile() {
        if (destroyed || !gameReady || !resumed) return null;
        CompletableFuture<PickedFile> result = new CompletableFuture<>();
        handler.post(() -> startImport(result));
        return await(result, null);
    }

    private void startImport(CompletableFuture<PickedFile> result) {
        if (destroyed || isFinishing() || pendingImportResult != null) {
            result.complete(null);
            return;
        }
        try {
            pendingImportResult = result;
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("application/json");
            startActivityForResult(intent, IMPORT_FILE);
        } catch (Exception exception) {
            pendingImportResult = null;
            result.complete(null);
            toast("No file picker is available on this device.");
        }
    }

    // A picked file's text and its real name, kept together so an error message can name the
    // file the player actually picked (LoopbackServer.handleImport's JSON), not a generic label.
    static final class PickedFile {
        final String text;
        final String name;

        PickedFile(String text, String name) {
            this.text = text;
            this.name = name;
        }
    }

    // Reads a picked document's bytes as UTF-8 text, alongside its real display name, or null if
    // that fails. Off the UI thread: a cloud provider's file can take a while to arrive. A file
    // past MAX_IMPORT_BYTES comes back empty, which the game reports as not a save.
    private PickedFile readPickedFile(Uri uri) {
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) return null;
            byte[] bytes = readAtMost(in, MAX_IMPORT_BYTES + 1);
            String text = bytes.length > MAX_IMPORT_BYTES ? "" : new String(bytes, StandardCharsets.UTF_8);
            return new PickedFile(text, displayName(uri));
        } catch (Exception exception) {
            Log.w("MainActivity", "could not read the picked file", exception);
            return null;
        }
    }

    // Best-effort display name (MediaStore.MediaColumns.DISPLAY_NAME is the column SAF's own
    // Downloads provider and most others report); the URI's own last path segment, or a fixed
    // fallback, stands in when it's not available, which still beats the button's own label the
    // old code used to fall back to.
    private String displayName(Uri uri) {
        String[] projection = {MediaStore.MediaColumns.DISPLAY_NAME};
        try (android.database.Cursor cursor = getContentResolver().query(uri, projection,
                null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int columnIndex = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.DISPLAY_NAME);
                String name = cursor.getString(columnIndex);
                if (name != null && !name.isEmpty()) {
                    return name;
                }
            }
        } catch (Exception ignored) {
        }
        String lastSegment = uri.getLastPathSegment();
        return lastSegment != null && !lastSegment.isEmpty() ? lastSegment : DEFAULT_SAVE_NAME;
    }

    private static byte[] readAtMost(InputStream in, int limit) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        int read;
        while (buffer.size() < limit && (read = in.read(chunk, 0, Math.min(chunk.length, limit - buffer.size()))) >= 0) {
            buffer.write(chunk, 0, read);
        }
        return buffer.toByteArray();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == IMPORT_FILE) {
            CompletableFuture<PickedFile> result = pendingImportResult;
            pendingImportResult = null;
            Uri picked = resultCode == Activity.RESULT_OK && data != null ? data.getData() : null;
            if (result == null) {
                // Android stopped the app while the picker was open, and the game started over
                if (picked != null) toast("The import was interrupted. Please choose the file again.");
            } else if (picked == null) {
                result.complete(null);
            } else {
                new Thread(() -> result.complete(readPickedFile(picked)), "ImportRead").start();
            }
            return;
        }
        if (requestCode == EXPORT_SAVE) {
            CompletableFuture<Boolean> result = pendingExportResult;
            pendingExportResult = null;
            File file = pendingExportFile();
            boolean ok = false;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                Uri document = data.getData();
                try {
                    byte[] save = Files.readAllBytes(file.toPath());
                    try (OutputStream stream = getContentResolver().openOutputStream(document, "wt")) {
                        if (stream == null) throw new IllegalStateException("No output stream");
                        stream.write(save);
                    }
                    ok = true;
                    toast("Save exported.");
                } catch (Exception exception) {
                    // The picker made the document already: don't leave an empty one that
                    // looks like a save
                    try {
                        DocumentsContract.deleteDocument(getContentResolver(), document);
                    } catch (Exception ignored) {
                    }
                    toast("The save could not be written. Please try again.");
                }
            }
            file.delete();
            if (result != null) result.complete(ok);
        }
    }

    private void reopenAfterContentProcessLoss() {
        if (destroyed) return;
        gameReady = false;
        diagnosticGeneration++;
        new AlertDialog.Builder(MainActivity.this).setTitle("The game stopped")
                .setMessage("Reopen the game to continue. Your saved progress is kept.")
                .setPositiveButton("Reopen", (dialog, which) -> recreate())
                .setNegativeButton("Close", (dialog, which) -> finish()).show();
    }

    private final class GameContentDelegate implements GeckoSession.ContentDelegate {
        // The diagnostic's verdict (LoopbackServer.diagnosticHtml), reported via document.title
        // since GeckoView has no generic evaluateJavascript to poll a variable the way WebView's
        // did - the same technique the feasibility spike proved out.
        @Override
        public void onTitleChange(GeckoSession session, String title) {
            // Only the check page's two verdicts count: the session reports every page's title,
            // the game's own too ("Run Escape"), which isn't a failed check
            boolean passed = "passed".equals(title);
            if (destroyed || !(passed || "failed".equals(title))) return;
            // Guards against GeckoView re-firing onTitleChange for the same verdict (observed:
            // a stray repeat title event re-triggering loadUri mid-load, cancelling the real
            // game page's still-in-flight subresource fetches). Each diagnostic attempt gets
            // one shot at starting the real game load, not more.
            if (pastDiagnostic || navigationGeneration == diagnosticGeneration) return;
            if (passed) {
                navigationGeneration = diagnosticGeneration;
                diagnosticGeneration++;
                pastDiagnostic = true;
                awaitingGameLoad = true;
                session.loadUri(gameOrigin + GAME_PATH);
            } else {
                navigationGeneration = diagnosticGeneration;
                showCompatibilityScreen(true);
            }
        }

        @Override
        public void onCrash(GeckoSession session) {
            reopenAfterContentProcessLoss();
        }

        @Override
        public void onKill(GeckoSession session) {
            reopenAfterContentProcessLoss();
        }
    }

    // Everything here is the bundled game's own origin, not arbitrary web content, so this grants
    // what Electron's desktop build grants implicitly (its own permission request handler only
    // ever sees "fullscreen" and "pointerLock", since Electron's Chromium doesn't gate audible
    // autoplay behind a permission the way GeckoView does - with no delegate here at all, GeckoView
    // was silently denying PERMISSION_AUTOPLAY_AUDIBLE, which is why the game's music never played).
    private final class GamePermissionDelegate implements GeckoSession.PermissionDelegate {
        @Override
        public GeckoResult<Integer> onContentPermissionRequest(
                GeckoSession session, ContentPermission perm) {
            if (perm.permission == PERMISSION_AUTOPLAY_AUDIBLE
                    || perm.permission == PERMISSION_AUTOPLAY_INAUDIBLE) {
                return GeckoResult.fromValue(ContentPermission.VALUE_ALLOW);
            }
            return GeckoSession.PermissionDelegate.super.onContentPermissionRequest(session, perm);
        }
    }

    // Clipboard copy (a coop room code, a cloud save key) goes through a separate delegate from
    // PermissionDelegate above: GeckoSession.SelectionActionDelegate.onShowClipboardPermissionRequest,
    // which also has no default implementation that grants anything. With no delegate set at all,
    // GeckoView silently dismissed every clipboard write (GeckoView:DismissClipboardPermissionRequest
    // in logcat), so the player's tap on a copy button did nothing. GeckoView bundles a fuller
    // BasicSelectionActionDelegate (Android's own text-selection toolbar, cut/copy/paste), which
    // isn't used here: the game has its own UI for everything a player selects or copies, and
    // bringing in Android's native selection toolbar on top of it would be a second, unwanted
    // overlay. Only the clipboard permission itself is granted.
    private final class GameSelectionActionDelegate implements GeckoSession.SelectionActionDelegate {
        @Override
        public GeckoResult<AllowOrDeny> onShowClipboardPermissionRequest(
                GeckoSession session, ClipboardPermission perm) {
            return GeckoResult.fromValue(AllowOrDeny.ALLOW);
        }
    }

    private final class GameProgressDelegate implements GeckoSession.ProgressDelegate {
        @Override
        public void onPageStart(GeckoSession session, String url) {
        }

        @Override
        public void onPageStop(GeckoSession session, boolean success) {
            Log.i("MainActivity", "onPageStop success=" + success + " awaitingGameLoad=" + awaitingGameLoad
                    + " destroyed=" + destroyed);
            if (destroyed || !awaitingGameLoad) return;
            awaitingGameLoad = false;
            if (!success) {
                showCompatibilityScreen(true);
                return;
            }
            gameReady = true;
            if (loading != null) loading.setVisibility(View.GONE);
            if (menuButton != null) menuButton.setVisibility(View.VISIBLE);
            handler.postDelayed(() -> {
                if (!destroyed && menuButton != null) menuButton.setVisibility(View.GONE);
            }, 6000);
            if (!getPreferences(MODE_PRIVATE).getBoolean("save-menu-hint", false)) {
                toast("Use Back to open the game menu.");
                getPreferences(MODE_PRIVATE).edit().putBoolean("save-menu-hint", true).apply();
            }
        }

        @Override
        public void onProgressChange(GeckoSession session, int progress) {
        }

        @Override
        public void onSecurityChange(GeckoSession session, SecurityInformation securityInfo) {
        }

        @Override
        public void onSessionStateChange(GeckoSession session, GeckoSession.SessionState state) {
        }
    }

    private final class GameNavigationDelegate implements GeckoSession.NavigationDelegate {
        @Override
        public GeckoResult<AllowOrDeny> onLoadRequest(GeckoSession session, LoadRequest request) {
            String url = request.uri;
            if (gameOrigin != null && url.startsWith(gameOrigin + "/")) {
                return GeckoResult.allow();
            }
            Uri uri = Uri.parse(url);
            if (request.hasUserGesture && "https".equals(uri.getScheme())
                    && ("github.com".equals(uri.getHost()) || "discord.gg".equals(uri.getHost())
                    || "discord.com".equals(uri.getHost()))) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException ignored) {
                    toast("No browser is available to open this link.");
                }
            }
            // Any other navigation away from the game's own origin is denied, not followed in
            // the app: the relay/analytics/cloud-save traffic goes out as fetch()/WebSocket
            // under this page's Content-Security-Policy, never as a page navigation.
            return GeckoResult.deny();
        }

        @Override
        public GeckoResult<GeckoSession> onNewSession(GeckoSession session, String uri) {
            return null;
        }

        @Override
        public void onCanGoBack(GeckoSession session, boolean canGoBack) {
        }

        @Override
        public void onCanGoForward(GeckoSession session, boolean canGoForward) {
        }

        @Override
        public GeckoResult<String> onLoadError(GeckoSession session, String uri, WebRequestError error) {
            Log.i("MainActivity", "onLoadError uri=" + uri + " error=" + error
                    + " category=" + (error != null ? error.category : "?")
                    + " code=" + (error != null ? error.code : "?"));
            if (gameOrigin != null && uri != null && uri.startsWith(gameOrigin)) {
                showCompatibilityScreen(true);
            }
            return null;
        }
    }

    // <input type=file> (save import) is routed around entirely rather than handled here: see
    // importFile()/startImport() and saveFile.ts's importFromApp() for why GeckoView's own
    // GeckoSession.PromptDelegate.onFilePrompt can't actually serve the picked file's bytes back
    // to the page.
    private final class GamePromptDelegate implements GeckoSession.PromptDelegate {
        // A <select> (the Collection log's and the Monster diary's on a phone): GeckoView draws
        // no list of its own and shuts one nobody answers, so the app shows its choices. The
        // game has no <select multiple> or context menus, which stay dismissed.
        @Override
        public GeckoResult<PromptResponse> onChoicePrompt(GeckoSession session, ChoicePrompt prompt) {
            if (destroyed || prompt.type != ChoicePrompt.Type.SINGLE) return null;
            List<ChoicePrompt.Choice> choices = new ArrayList<>();
            addChoices(prompt.choices, choices);
            if (choices.isEmpty()) return null;
            String[] labels = new String[choices.size()];
            int checked = -1;
            for (int i = 0; i < labels.length; i++) {
                labels[i] = choices.get(i).label;
                if (choices.get(i).selected) checked = i;
            }
            GeckoResult<PromptResponse> result = new GeckoResult<>();
            PromptResponse[] answer = {null};
            boolean[] answered = {false};
            AlertDialog dialog = new AlertDialog.Builder(MainActivity.this)
                    .setTitle(prompt.title)
                    .setSingleChoiceItems(labels, checked, (shown, which) -> {
                        answer[0] = prompt.confirm(choices.get(which));
                        shown.dismiss();
                    })
                    .setOnDismissListener(shown -> {
                        hideSystemBars();
                        if (answered[0]) return;
                        answered[0] = true;
                        result.complete(answer[0] != null ? answer[0] : prompt.dismiss());
                    })
                    .create();
            // The page can take it back (the screen changed under it)
            prompt.setDelegate(new PromptInstanceDelegate() {
                @Override
                public void onPromptDismiss(BasePrompt dismissed) {
                    dialog.dismiss();
                }
            });
            dialog.show();
            return result;
        }

        // An <optgroup>'s options in place of the group, and none that can't be picked
        private void addChoices(ChoicePrompt.Choice[] from, List<ChoicePrompt.Choice> to) {
            if (from == null) return;
            for (ChoicePrompt.Choice choice : from) {
                if (choice.items != null) addChoices(choice.items, to);
                else if (!choice.disabled && !choice.separator) to.add(choice);
            }
        }
    }

    private void handleBack() {
        if (gameReady) showGameMenu(); else finish();
    }

    @Override
    public void onBackPressed() {
        handleBack();
    }

    private void hideSystemBars() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    // As the WebView build's onPause/onResume: a page that loses focus pauses its run (the
    // game's blur), and one that's hidden stops drawing and its music (visibilitychange).
    // GeckoView only tells the page what the app says.
    @Override
    protected void onPause() {
        resumed = false;
        if (session != null) session.setFocused(false);
        if (updater != null) updater.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        if (session != null) session.setFocused(true);
        if (updater != null) updater.onResume();
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (session != null) session.setActive(true);
    }

    @Override
    protected void onStop() {
        if (session != null) session.setActive(false);
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        if (updater != null) updater.close();
        if (siteUpdater != null) siteUpdater.close();
        diagnosticGeneration++;
        handler.removeCallbacksAndMessages(null);
        if (pendingImportResult != null) {
            pendingImportResult.complete(null);
            pendingImportResult = null;
        }
        if (pendingExportResult != null) {
            pendingExportResult.complete(false);
            pendingExportResult = null;
        }
        if (session != null) {
            session.close();
            session = null;
        }
        if (server != null) {
            server.shutdown();
            server = null;
        }
        super.onDestroy();
    }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
