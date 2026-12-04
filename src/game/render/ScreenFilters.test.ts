import { describe, expect, it } from "vitest";

import { SCREEN_FILTERS, drawOrder } from "./ScreenFilters";

describe("drawOrder", () => {
    it("draws every filter, each once", () => {
        expect(drawOrder(SCREEN_FILTERS).sort()).toEqual([...SCREEN_FILTERS].sort());
    });

    it("puts what's painted first and the screen it's shown on last, whatever order they're in", () => {
        expect(drawOrder(["crt", "film", "painting", "crt"])).toEqual(["painting", "film", "crt"]);
    });

    it("leaves out any this game hasn't got", () => {
        expect(drawOrder(["hologram", "noir"])).toEqual(["noir"]);
    });
});
