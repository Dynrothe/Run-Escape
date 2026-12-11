// GitHub Pages can't send the headers that make a page cross-origin isolated, which the game needs
// (see GameApp's loadViewer). A build for it, made with VITE_COI_SERVICE_WORKER=1, has a service
// worker (src/coi-serviceworker.js) that adds them, and the page loads again under it before
// anything's drawn. See GitHub Pages in docs/DEVELOPMENT.md.

// Where vite.config.ts puts the worker: beside index.html, so the game's folder is its scope
export const SERVICE_WORKER_FILE = "coi-serviceworker.js";

// Set before loading again, so a page the worker can't isolate loads only once more, not forever
export const RELOADED_KEY = "run-escape-coi-reloaded";

// How long to wait for the worker before drawing anyway (GameApp then says what's wrong)
const READY_TIMEOUT_MS = 10_000;

export type IsolationHost = {
    crossOriginIsolated: boolean;
    isSecureContext: boolean;
    serviceWorker: Pick<ServiceWorkerContainer, "register" | "ready"> | undefined;
    // Undefined where the browser won't give a page its session storage
    session: Pick<Storage, "getItem" | "setItem" | "removeItem"> | undefined;
    reload(): void;
};

// Resolves to true when the page is loading again, so there's nothing to draw
export async function isolateWithServiceWorker(
    host: IsolationHost = browserHost(),
    timeoutMs = READY_TIMEOUT_MS,
): Promise<boolean> {
    if (host.crossOriginIsolated) {
        host.session?.removeItem(RELOADED_KEY);
        return false;
    }
    // No worker: a page that isn't HTTPS, or a private window in some browsers
    if (!host.isSecureContext || !host.serviceWorker || !host.session) {
        return false;
    }
    try {
        await host.serviceWorker.register(SERVICE_WORKER_FILE);
        const ready = await Promise.race([
            host.serviceWorker.ready.then(() => true),
            new Promise<false>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
        ]);
        if (!ready) {
            return false;
        }
    } catch (error) {
        console.warn("Couldn't start the service worker that isolates the page", error);
        return false;
    }
    // Already loaded again once under the worker, and still not isolated
    if (host.session.getItem(RELOADED_KEY) !== null) {
        return false;
    }
    host.session.setItem(RELOADED_KEY, "1");
    host.reload();
    return true;
}

function browserHost(): IsolationHost {
    let session: Storage | undefined;
    try {
        session = window.sessionStorage;
    } catch {
        // Blocked with the site's other storage
    }
    return {
        crossOriginIsolated: window.crossOriginIsolated,
        isSecureContext: window.isSecureContext,
        serviceWorker: "serviceWorker" in navigator ? navigator.serviceWorker : undefined,
        session,
        reload: () => window.location.reload(),
    };
}
