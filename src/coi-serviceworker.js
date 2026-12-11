// The service worker of a build for a host that can't send headers (GitHub Pages): it adds the two
// that make the page cross-origin isolated, which the game needs for its SharedArrayBuffer, to
// every response from the site. vite.config.ts puts it beside index.html as coi-serviceworker.js,
// so its scope is the game's folder, and src/crossOriginIsolation.ts registers it. Plain script:
// it's copied as it is, not bundled.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
    const request = event.request;
    // Other sites' answers go to the page as they would without the worker: on a host that sends
    // the headers, those are what the game already gets
    if (new URL(request.url).origin !== self.location.origin) {
        return;
    }
    event.respondWith(fetch(request).then(isolated));
});

function isolated(response) {
    // An opaque answer or redirect can't be rebuilt, and needs no headers of its own
    if (response.status === 0) {
        return response;
    }
    const headers = new Headers(response.headers);
    headers.set("Cross-Origin-Opener-Policy", "same-origin");
    headers.set("Cross-Origin-Embedder-Policy", "require-corp");
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
    });
}
