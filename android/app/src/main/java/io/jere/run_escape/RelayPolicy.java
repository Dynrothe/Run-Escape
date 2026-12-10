package io.jere.run_escape;

import java.net.URI;
import java.util.Locale;

/**
 * The only remote addresses the bundled game may reach, matching the desktop app: the relay, the
 * run collector's one URL, and the cloud-save Worker's /v1/ (src/util/cloudSaveUrl.ts), as the
 * page's Content-Security-Policy.
 */
public final class RelayPolicy {
    private static final String COLLECTOR_PATH = "/v1/runs";

    private final String httpsOrigin;
    private final String websocketOrigin;
    private final String collectorUrl;
    private final String savesOrigin;

    public RelayPolicy(String coopUrl) {
        this(coopUrl, "", "");
    }

    public RelayPolicy(String coopUrl, String runAnalyticsUrl) {
        this(coopUrl, runAnalyticsUrl, "");
    }

    public RelayPolicy(String coopUrl, String runAnalyticsUrl, String cloudSaveUrl) {
        URI relay = parse(coopUrl);
        boolean valid = relay != null && "wss".equals(relay.getScheme())
                && relay.getHost() != null && relay.getRawUserInfo() == null
                && relay.getRawQuery() == null && relay.getRawFragment() == null
                && validPort(relay.getPort());
        String authority = valid
                ? authority(relay.getHost().toLowerCase(Locale.ROOT), effectivePort(relay)) : null;
        httpsOrigin = authority == null ? null : "https://" + authority;
        websocketOrigin = authority == null ? null : "wss://" + authority;

        // The same rules as src/util/runAnalyticsUrl.ts, less its plain http for local testing
        URI collector = parse(runAnalyticsUrl);
        boolean collectorValid = collector != null && isCollector(collector);
        collectorUrl = collectorValid ? "https://" + authority(collector.getHost().toLowerCase(Locale.ROOT),
                effectivePort(collector)) + COLLECTOR_PATH : null;

        // An https origin with no path, as src/util/cloudSaveUrl.ts takes it
        URI saves = parse(cloudSaveUrl);
        boolean savesValid = saves != null && "https".equals(saves.getScheme())
                && saves.getHost() != null && saves.getRawUserInfo() == null
                && saves.getRawQuery() == null && saves.getRawFragment() == null
                && validPort(saves.getPort())
                && (saves.getRawPath() == null || saves.getRawPath().isEmpty()
                        || "/".equals(saves.getRawPath()));
        savesOrigin = savesValid ? "https://" + authority(saves.getHost().toLowerCase(Locale.ROOT),
                effectivePort(saves)) : null;
    }

    // GeckoView has no hook on a page's requests, as WebView's shouldInterceptRequest was, so
    // this is the one thing keeping the bundled game to the same remote addresses the desktop
    // app does. It limits addresses, not methods.
    // default-src is the real policy here, not decoration: without it, anything that isn't
    // connect-src (images, fonts, media, scripts, styles, frames, workers) loads from anywhere,
    // which is exactly how the old WebView build's shouldInterceptRequest filter got relaxed to
    // nothing when this was ported. script-src keeps 'self' only, plus what the game's own
    // bundle was measured to need on a device: WebAssembly ('wasm-unsafe-eval') and
    // 'unsafe-eval', because its module-*.js workers call Function() and the game stops with
    // "call to Function() blocked by CSP" without it. There is no 'unsafe-inline': this
    // server's own inline scripts (the bridge shim, the migration check, the diagnostic page)
    // each get a fresh per-request nonce instead; see contentSecurityPolicy(String).
    // connect-src also lists blob:, measured on the RP6: Gecko (unlike Chromium) does not count a
    // same-origin blob: URL as 'self', and the game fetch()es its own blob: URLs when a run
    // starts. A blob: URL is in-memory and never leaves the page, so it opens no remote address.
    // blob:/data: are needed the same way here as in default-src, for the game's own
    // generated images and its workers' blob URLs.
    public String contentSecurityPolicy(String scriptNonce) {
        String remote = (httpsOrigin == null ? "" : " " + httpsOrigin + " " + websocketOrigin)
                + (collectorUrl == null ? "" : " " + collectorUrl)
                + (savesOrigin == null ? "" : " " + savesOrigin + "/v1/");
        return "default-src 'self' blob: data:;"
                + "connect-src 'self' blob:" + remote + ";"
                + "img-src 'self' blob: data:;"
                + "font-src 'self' data:;"
                + "media-src 'self' blob: data:;"
                + "worker-src 'self' blob:;"
                + "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'" + (scriptNonce == null ? "" : " 'nonce-" + scriptNonce + "'") + ";"
                + "style-src 'self' blob:;"
                + "frame-src 'self';"
                + "object-src 'none';"
                + "base-uri 'self';"
                + "form-action 'none';"
                + "frame-ancestors 'none'";
    }

    public String contentSecurityPolicy() {
        return contentSecurityPolicy(null);
    }

    private static boolean isCollector(URI uri) {
        return "https".equals(uri.getScheme()) && uri.getHost() != null
                && uri.getRawUserInfo() == null && uri.getRawQuery() == null
                && uri.getRawFragment() == null && validPort(uri.getPort())
                && COLLECTOR_PATH.equals(uri.getRawPath());
    }

    private static String authority(String host, int port) {
        return host + (port == 443 ? "" : ":" + port);
    }

    private static URI parse(String url) {
        if (url == null || url.trim().isEmpty()) return null;
        try {
            return new URI(url.trim());
        } catch (Exception exception) {
            return null;
        }
    }

    private static boolean validPort(int port) {
        return port == -1 || (port > 0 && port <= 65535);
    }

    private static int effectivePort(URI uri) {
        return uri.getPort() == -1 ? 443 : uri.getPort();
    }
}
