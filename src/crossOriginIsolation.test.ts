import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
    IsolationHost,
    RELOADED_KEY,
    SERVICE_WORKER_FILE,
    isolateWithServiceWorker,
} from "./crossOriginIsolation";

function makeHost(overrides: Partial<IsolationHost> = {}) {
    const stored = new Map<string, string>();
    const register = vi.fn(async () => ({}) as ServiceWorkerRegistration);
    const reload = vi.fn();
    const host: IsolationHost = {
        crossOriginIsolated: false,
        isSecureContext: true,
        serviceWorker: { register, ready: Promise.resolve({} as ServiceWorkerRegistration) },
        session: {
            getItem: (key) => stored.get(key) ?? null,
            setItem: (key, value) => void stored.set(key, value),
            removeItem: (key) => void stored.delete(key),
        },
        reload,
        ...overrides,
    };
    return { host, stored, register, reload };
}

describe("isolateWithServiceWorker", () => {
    it("registers the worker and loads the page again under it", async () => {
        const { host, stored, register, reload } = makeHost();
        expect(await isolateWithServiceWorker(host)).toBe(true);
        expect(register).toHaveBeenCalledWith(SERVICE_WORKER_FILE);
        expect(reload).toHaveBeenCalledTimes(1);
        expect(stored.has(RELOADED_KEY)).toBe(true);
    });

    it("leaves an isolated page as it is, ready to load again after a reload past the worker", async () => {
        const { host, stored, register, reload } = makeHost({ crossOriginIsolated: true });
        stored.set(RELOADED_KEY, "1");
        expect(await isolateWithServiceWorker(host)).toBe(false);
        expect(register).not.toHaveBeenCalled();
        expect(reload).not.toHaveBeenCalled();
        expect(stored.has(RELOADED_KEY)).toBe(false);
    });

    it("loads again only once when the worker doesn't isolate the page", async () => {
        const { host, stored, reload } = makeHost();
        stored.set(RELOADED_KEY, "1");
        expect(await isolateWithServiceWorker(host)).toBe(false);
        expect(reload).not.toHaveBeenCalled();
    });

    it("draws the page without a worker where there can't be one", async () => {
        for (const overrides of [
            { isSecureContext: false },
            { serviceWorker: undefined },
            { session: undefined },
        ]) {
            const { host, reload } = makeHost(overrides);
            expect(await isolateWithServiceWorker(host)).toBe(false);
            expect(reload).not.toHaveBeenCalled();
        }
    });

    it("draws the page when the worker fails or never starts", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        try {
            const failing = makeHost();
            failing.register.mockRejectedValueOnce(new Error("blocked"));
            expect(await isolateWithServiceWorker(failing.host)).toBe(false);
            expect(warn).toHaveBeenCalled();

            const stalled = makeHost();
            stalled.host.serviceWorker = {
                register: stalled.register,
                ready: new Promise<ServiceWorkerRegistration>(() => {}),
            };
            expect(await isolateWithServiceWorker(stalled.host, 10)).toBe(false);
            expect(stalled.reload).not.toHaveBeenCalled();
        } finally {
            warn.mockRestore();
        }
    });
});

describe("coi-serviceworker.js", () => {
    const ORIGIN = "https://example.github.io";

    // Runs the worker's script with a stand-in for its global scope
    function loadWorker(fetchStub: (request: Request) => Promise<Response>) {
        const listeners = new Map<string, (event: any) => void>();
        const self = {
            location: new URL(`${ORIGIN}/Run-Escape/coi-serviceworker.js`),
            addEventListener: (type: string, listener: (event: any) => void) =>
                listeners.set(type, listener),
            skipWaiting: vi.fn(),
            clients: { claim: vi.fn(async () => {}) },
        };
        const source = readFileSync(resolve(__dirname, "coi-serviceworker.js"), "utf8");
        new Function("self", "fetch", source)(self, fetchStub);
        return { self, listeners };
    }

    async function respond(listeners: Map<string, (event: any) => void>, url: string) {
        let answer: Promise<Response> | undefined;
        listeners.get("fetch")!({
            request: new Request(url),
            respondWith: (response: Promise<Response>) => (answer = response),
        });
        return answer;
    }

    it("takes over straight away", async () => {
        const { self, listeners } = loadWorker(async () => new Response());
        listeners.get("install")!({});
        expect(self.skipWaiting).toHaveBeenCalled();
        let claimed: Promise<unknown> | undefined;
        listeners.get("activate")!({
            waitUntil: (promise: Promise<unknown>) => (claimed = promise),
        });
        await claimed;
        expect(self.clients.claim).toHaveBeenCalled();
    });

    it("adds the two headers to the site's own answers, keeping the rest", async () => {
        const { listeners } = loadWorker(
            async () =>
                new Response("partial", {
                    status: 206,
                    statusText: "Partial Content",
                    headers: { "Content-Range": "bytes 0-6/100", "Cache-Control": "max-age=600" },
                }),
        );
        const response = (await respond(listeners, `${ORIGIN}/Run-Escape/caches/caches.json`))!;
        expect(response.status).toBe(206);
        expect(response.statusText).toBe("Partial Content");
        expect(response.headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
        expect(response.headers.get("Cross-Origin-Embedder-Policy")).toBe("require-corp");
        expect(response.headers.get("Content-Range")).toBe("bytes 0-6/100");
        expect(response.headers.get("Cache-Control")).toBe("max-age=600");
        expect(await response.text()).toBe("partial");
    });

    it("leaves other sites' answers and opaque ones alone", async () => {
        const opaque = Response.error();
        const fetchStub = vi.fn(async () => opaque);
        const { listeners } = loadWorker(fetchStub);
        expect(await respond(listeners, "https://relay.example.com/coop/status")).toBeUndefined();
        expect(fetchStub).not.toHaveBeenCalled();
        expect(await respond(listeners, `${ORIGIN}/Run-Escape/`)).toBe(opaque);
    });
});
