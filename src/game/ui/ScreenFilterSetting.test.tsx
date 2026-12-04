// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SCREEN_FILTERS } from "../render/ScreenFilters";
import { ScreenFilterSetting } from "./ScreenFilterSetting";

afterEach(cleanup);

const dropdown = () => document.querySelector<HTMLButtonElement>(".ui-dropdown-current")!;
const option = (name: string) => screen.getByRole("option", { name });
const open = () => act(() => void fireEvent.click(dropdown()));

describe("ScreenFilterSetting", () => {
    it("names every filter and None, with those on marked", () => {
        render(<ScreenFilterSetting filters={["crt", "painting"]} onChange={() => {}} />);
        // Shut, those on in the order they're drawn
        expect(dropdown().textContent).toBe("Oil painting + CRT");
        open();
        expect(screen.getByRole("listbox").getAttribute("aria-multiselectable")).toBe("true");
        const options = screen.getAllByRole("option");
        expect(options).toHaveLength(SCREEN_FILTERS.length + 1);
        // Each has an English name, not its key
        for (const each of options) {
            expect(each.textContent).not.toMatch(/^settings\./);
        }
        expect(option("CRT").getAttribute("aria-selected")).toBe("true");
        expect(option("Oil painting").getAttribute("aria-selected")).toBe("true");
        expect(option("Comic").getAttribute("aria-selected")).toBe("false");
        expect(option("None").getAttribute("aria-selected")).toBe("false");
    });

    it("with none on, marks None", () => {
        render(<ScreenFilterSetting filters={[]} onChange={() => {}} />);
        expect(dropdown().textContent).toBe("None");
        open();
        expect(option("None").getAttribute("aria-selected")).toBe("true");
    });

    it("turns a filter on or off and stays open", () => {
        const onChange = vi.fn();
        render(<ScreenFilterSetting filters={["crt"]} onChange={onChange} />);
        open();
        act(() => void fireEvent.click(option("Comic")));
        // In Settings' order
        expect(onChange).toHaveBeenLastCalledWith(["crt", "comic"]);
        expect(screen.queryByRole("listbox")).not.toBeNull();
        act(() => void fireEvent.click(option("CRT")));
        expect(onChange).toHaveBeenLastCalledWith([]);
        expect(screen.queryByRole("listbox")).not.toBeNull();
    });

    it("turns them all off with None, and closes", () => {
        const onChange = vi.fn();
        render(<ScreenFilterSetting filters={["crt", "vhs"]} onChange={onChange} />);
        open();
        act(() => void fireEvent.click(option("None")));
        expect(onChange).toHaveBeenLastCalledWith([]);
        expect(screen.queryByRole("listbox")).toBeNull();
    });
});
