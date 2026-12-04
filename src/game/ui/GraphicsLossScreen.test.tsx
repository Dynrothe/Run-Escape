// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { GraphicsLossReport, GraphicsLossScreen } from "./GraphicsLossScreen";

const report: GraphicsLossReport = {
    version: "0.39.0",
    build: "test-build",
    browser: "Test browser on test OS",
    screen: "run",
    mapId: "lumbridge",
    run: "solo",
    visibility: "visible",
    visibilityChangedSecondsAgo: 0,
    canvasWidth: 1920,
    canvasHeight: 1080,
    browserRestored: false,
};

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

it("copies only the diagnostic fields on demand and leaves Reload available", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const reload = vi.fn();
    render(<GraphicsLossScreen report={report} onReload={reload} />);

    expect(writeText).not.toHaveBeenCalled();
    expect(screen.getByText(/Your run is paused/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copy diagnostics" }));
    await screen.findByText(/Diagnostics copied/);
    expect(writeText).toHaveBeenCalledExactlyOnceWith(
        [
            "Run Escape — graphics lost",
            "Game version: 0.39.0 (test-build)",
            "Browser/OS (user agent): Test browser on test OS",
            "Screen: run",
            "Map: lumbridge",
            "Active run: solo",
            "Tab visibility at loss: visible",
            "Last visibility change: 0 s before loss",
            "Canvas backing size: 1920 x 1080",
            "Browser restored WebGL: not observed",
        ].join("\n"),
    );
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(reload).toHaveBeenCalledOnce();
});

it("offers selectable diagnostics when clipboard access is denied", async () => {
    vi.stubGlobal("navigator", {
        clipboard: { writeText: vi.fn().mockRejectedValue(new Error("Permission denied")) },
    });
    render(
        <GraphicsLossScreen
            report={{
                ...report,
                screen: "loading",
                mapId: undefined,
                loading: { text: "Travelling to Barrows", progress: 25 },
                run: "none",
                visibilityChangedSecondsAgo: undefined,
                browserRestored: true,
            }}
            onReload={vi.fn()}
        />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Copy diagnostics" }));
    const fallback = await screen.findByRole("textbox", { name: "Graphics loss diagnostics" });
    expect(screen.getByRole("status")).toHaveTextContent("Could not copy automatically");
    expect(fallback).toHaveAttribute("readonly");
    expect(fallback).toHaveDisplayValue(/Loading: Travelling to Barrows \(25%\)/);
    expect(fallback).toHaveDisplayValue(/Active run: none/);
    expect(fallback).toHaveDisplayValue(/Last visibility change: not observed/);
    expect(fallback).toHaveDisplayValue(/Browser restored WebGL: yes/);
});
