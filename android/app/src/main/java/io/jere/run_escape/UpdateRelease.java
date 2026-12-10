package io.jere.run_escape;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.net.HttpURLConnection;

/** The APK published alongside a stable game release. No Android dependencies, for local tests. */
final class UpdateRelease {
    static final String REPOSITORY = "Dynrothe/Run-Escape";
    static final String LATEST_URL = "https://api.github.com/repos/" + REPOSITORY + "/releases/latest";

    final String version;
    // The release's APK this phone downloads
    final String name;
    final String url;
    final long size;

    private UpdateRelease(String version, String name, String url, long size) {
        this.version = version;
        this.name = name;
        this.url = url;
        this.size = size;
    }

    // The APK for every phone on a release (.github/workflows/release.yml), and the download's
    // name here whichever was downloaded. Apps before 0.41.0 download this name: never change it.
    static String fileName(String version) { return "Run-Escape-" + version + "-android.apk"; }

    // The smaller APK for one kind of chip (an ABI, as Build.SUPPORTED_ABIS names them)
    static String fileName(String version, String abi) {
        return "Run-Escape-" + version + "-android-" + abi + ".apk";
    }

    static UpdateRelease readResponse(HttpURLConnection request, int installedVersionCode, String[] abis)
            throws IOException, JSONException {
        int status = request.getResponseCode();
        if (status == 404) return null;
        if (status != 200) throw new IOException("GitHub returned " + status);
        return parse(LimitedText.read(request.getInputStream(), 2 * 1024 * 1024), installedVersionCode, abis);
    }

    static UpdateRelease readResponse(HttpURLConnection request, int installedVersionCode)
            throws IOException, JSONException {
        return readResponse(request, installedVersionCode, new String[0]);
    }

    static UpdateRelease parse(String json, int installedVersionCode) throws JSONException {
        return parse(json, installedVersionCode, new String[0]);
    }

    // abis: the phone's, best first. The first with an APK of its own on the release, or the APK
    // for every phone.
    static UpdateRelease parse(String json, int installedVersionCode, String[] abis) throws JSONException {
        JSONObject release = new JSONObject(json);
        if (release.optBoolean("draft") || release.optBoolean("prerelease")) return null;
        String tag = release.optString("tag_name");
        if (!tag.startsWith("v")) return null;
        String version = tag.substring(1);
        if (versionCode(version) <= installedVersionCode) return null;
        JSONArray assets = release.optJSONArray("assets");
        if (assets == null) return null;
        for (String abi : abis) {
            if (abi == null || !abi.matches("[a-z0-9_-]{1,32}")) continue;
            UpdateRelease apk = find(assets, tag, version, fileName(version, abi));
            if (apk != null) return apk;
        }
        return find(assets, tag, version, fileName(version));
    }

    private static UpdateRelease find(JSONArray assets, String tag, String version, String name)
            throws JSONException {
        String url = "https://github.com/" + REPOSITORY + "/releases/download/" + tag + "/" + name;
        for (int i = 0; i < assets.length(); i++) {
            JSONObject asset = assets.getJSONObject(i);
            long size = asset.optLong("size");
            if (name.equals(asset.optString("name")) && url.equals(asset.optString("browser_download_url"))
                    && "uploaded".equals(asset.optString("state")) && size > 0) {
                return new UpdateRelease(version, name, url, size);
            }
        }
        return null;
    }

    // Matches app/build.gradle; the last digit is reserved for Android-only rebuilds.
    static long versionCode(String version) {
        if (!version.matches("(0|[1-9][0-9]{0,2})\\.(0|[1-9][0-9]{0,2})\\.(0|[1-9][0-9]{0,2})")) return -1;
        String[] parts = version.split("\\.");
        long code = Long.parseLong(parts[0]) * 10000000L
                + Long.parseLong(parts[1]) * 10000L + Long.parseLong(parts[2]) * 10L;
        return code > 0 && code <= 2100000000L ? code : -1;
    }
}
