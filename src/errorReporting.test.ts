// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { keepReport } from "./errorReporting";
import { getDefaultDisplaySettings, saveDisplaySettings } from "./game/client/DisplaySettings";

// A storage of its own: Node 25 and later hide jsdom's
beforeEach(() => {
    const items = new Map<string, string>();
    vi.stubGlobal("localStorage", {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => items.set(key, value),
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

test("a crash report goes out only while Share run stats is on", () => {
    const event = { message: "boom" };
    expect(keepReport(event)).toBe(event);
    saveDisplaySettings({ ...getDefaultDisplaySettings(), runStats: false });
    expect(keepReport(event)).toBeNull();
    saveDisplaySettings({ ...getDefaultDisplaySettings(), runStats: true });
    expect(keepReport(event)).toBe(event);
});
