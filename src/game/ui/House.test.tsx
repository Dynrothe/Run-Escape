// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";

import type { GameClient } from "../client/GameClient";
import type { UiSnapshot } from "../client/GameStore";
import { HouseBuilder } from "../client/HouseBuilder";
import type { HouseDirectoryView } from "../client/HouseDirectory";
import type { HousePreview, HouseView } from "../client/HouseSession";
import { HOUSE_DEED_COST, HOUSE_REST_COST, HOUSE_STYLES, houseName } from "../content/house";
import { HOUSE_ROOM_BY_ID } from "../content/houseRooms";
import { SHOW_HOUSES } from "../content/showHouses";
import {
    buyHouse,
    buyRoom,
    findRoomIndex,
    getFurnishCost,
    getHousePlan,
    putPiece,
} from "../core/house";
import { decodeHouse, encodeHouse, getSharedHouse } from "../core/houseCode";
import { SaveData, createSave } from "../core/save";
import { HouseBuild } from "./HouseBuild";
import { HouseHand } from "./HouseHand";
import { HouseScreen } from "./HouseScreen";
import { HouseGuest } from "./HouseVisit";

// Icons are drawn by the renderer's workers
vi.mock("./ItemIcon", () => ({ ItemIcon: () => null }));
afterEach(cleanup);

function owner(coins = 1_000_000): SaveData {
    const save = createSave();
    save.coins = coins + HOUSE_DEED_COST;
    buyHouse(save, [0, 0]);
    return save;
}

// The screen as the client has it: what's done to the house is in the save, and shown at once
function setUp(
    save: SaveData,
    show: (
        client: GameClient,
        save: SaveData,
        builder: HouseBuilder,
        preview?: HousePreview,
    ) => JSX.Element,
    parts: Partial<Record<keyof GameClient, unknown>> = {},
) {
    const calls = {
        enterHouse: vi.fn(),
        leaveMenu: vi.fn(),
        openHouseWindow: vi.fn(),
        goToRoom: vi.fn(),
        sounds: { click() {}, denied() {} },
    };
    let update = () => {};
    let preview: HousePreview | undefined;
    const client = {
        visitTab: false,
        changeHouse(change: (save: SaveData) => boolean) {
            const done = change(save);
            preview = undefined;
            update();
            return done;
        },
        furnish(act: (builder: HouseBuilder) => boolean) {
            const done = act(builder);
            update();
            return done;
        },
        placeFurniture: () => client.furnish((builder) => builder.place()),
        previewHouse(next: HousePreview | undefined) {
            preview = next;
            update();
        },
        restAtHouse: vi.fn(),
        getHouseLink: (code: string) => `https://game.example/?house=${code}`,
        getSharedHouse: () => save.house && getSharedHouse(save, save.house, "wizard"),
        ...calls,
        ...parts,
    } as unknown as GameClient;
    const builder = new HouseBuilder(
        () => save,
        (change) => client.changeHouse(change),
        () => {},
    );
    function Host() {
        const [, setCount] = useState(0);
        update = () => setCount((n) => n + 1);
        return show(client, save, builder, preview);
    }
    render(<Host />);
    return { client, save, builder, redraw: () => act(() => update()), ...calls };
}

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

function openScreen(save: SaveData, parts = {}, ui: Partial<UiSnapshot> = {}) {
    return setUp(
        save,
        (client, save) => (
            <HouseScreen ui={{ save, toasts: [], ...ui } as UiSnapshot} client={client} />
        ),
        parts,
    );
}

describe("the House screen", () => {
    it("sells the deed, and takes you in", () => {
        const save = createSave();
        save.coins = HOUSE_DEED_COST - 1;
        openScreen(save);
        expect(screen.getByRole("button", { name: "Buy the deed" })).toBeDisabled();
        cleanup();
        save.coins = HOUSE_DEED_COST;
        const { enterHouse } = openScreen(save);
        press("Buy the deed");
        expect(save.coins).toBe(0);
        expect(save.house).toBeDefined();
        expect(enterHouse).toHaveBeenCalledTimes(1);
    });

    it("puts comforts to use, and only ones the house has", () => {
        const save = owner();
        const room = buyRoom(save, "bedroom", [4, 3]);
        openScreen(save);
        expect(screen.queryByRole("button", { name: /^Well rested/ })).toBeNull();
        cleanup();
        putPiece(save, room, ["bed.wooden", 1, 1]);
        openScreen(save);
        press(/^Well rested/);
        expect(save.house!.comforts).toEqual(["bed"]);
        const card = screen.getByRole("button", { name: /^Well rested/ });
        expect(card).toHaveAttribute("aria-pressed", "true");
        press(/^Well rested/);
        expect(save.house!.comforts ?? []).toEqual([]);
    });

    it("visits a house by its code or a link to it, and says when it's neither", () => {
        const { enterHouse } = openScreen(owner(), { visitTab: true });
        const input = screen.getByRole("textbox", { name: "Visit with a code" });
        const { shared } = SHOW_HOUSES[1];
        fireEvent.change(input, { target: { value: "not a house" } });
        press("Visit");
        expect(enterHouse).not.toHaveBeenCalled();
        expect(screen.getByRole("alert")).toBeInTheDocument();
        const link = `https://game.example/?house=${encodeHouse(shared)}`;
        fireEvent.change(input, { target: { value: link } });
        press("Visit");
        expect(enterHouse.mock.calls[0][0]).toEqual(decodeHouse(encodeHouse(shared)));
    });

    it("has no link to give in the apps, but a code", () => {
        openScreen(owner(), { visitTab: true, getHouseLink: () => undefined });
        expect(screen.queryByRole("button", { name: "Copy link" })).toBeNull();
        expect(screen.getByRole("button", { name: "Copy code" })).toBeInTheDocument();
    });

    it("shows other players' houses only where there's a list of them", () => {
        const directory = { refresh: vi.fn(), list: vi.fn(), unlist: vi.fn() };
        const view: HouseDirectoryView = {
            available: false,
            working: false,
            popular: [{ id: "a", shared: SHOW_HOUSES[0].shared, guests: 7 }],
            neighbours: [{ id: "b", shared: SHOW_HOUSES[2].shared, guests: 0 }],
        };
        const parts = { visitTab: true, houses: directory };
        openScreen(owner(), parts, { houses: view });
        expect(screen.queryByText("Neighbours")).toBeNull();
        expect(directory.refresh).not.toHaveBeenCalled();
        cleanup();

        const save = owner();
        const houses = { ...view, available: true };
        const { enterHouse } = openScreen(save, parts, { houses });
        expect(directory.refresh).toHaveBeenCalledTimes(1);
        const popular = screen.getByText("Most visited").closest("section")!;
        expect(within(popular).getByText("7 guests")).toBeInTheDocument();
        fireEvent.click(within(popular).getByRole("button"));
        expect(enterHouse).toHaveBeenCalledWith(SHOW_HOUSES[0].shared, undefined, "a");
        press("Open to visitors");
        expect(directory.list).toHaveBeenCalledTimes(1);
        cleanup();

        save.house!.listed = { key: "k".repeat(32), tips: 3 };
        openScreen(save, parts, { houses: { ...houses, guests: 3 } });
        expect(screen.getByText("3 guests")).toBeInTheDocument();
        press("Close to visitors");
        expect(directory.unlist).toHaveBeenCalledTimes(1);
        cleanup();
        // Nothing to keep the key in
        openScreen(save, parts, { houses, saveBlock: "otherTab" as never });
        expect(screen.getByRole("button", { name: "Close to visitors" })).toBeDisabled();
    });
});

describe("a rest at someone's house", () => {
    const { shared } = SHOW_HOUSES[SHOW_HOUSES.length - 1];
    const visit = (save: SaveData) =>
        setUp(save, (client, save) => (
            <HouseGuest shared={shared} save={save} client={client} titleId="title" />
        ));
    const rests = () => screen.getAllByTitle(/^Rest: /);

    it("costs coins, and is there for one without a house of their own", () => {
        const save = createSave();
        save.coins = HOUSE_REST_COST - 1;
        visit(save);
        expect(rests()[0]).toBeDisabled();
        cleanup();
        save.coins = HOUSE_REST_COST;
        const { client } = visit(save);
        // Its price is read out with it
        expect(rests()[0]).toHaveAccessibleName(new RegExp(String(HOUSE_REST_COST)));
        act(() => rests()[0].click());
        expect(client.restAtHouse).toHaveBeenCalledTimes(1);
    });
});

describe("building", () => {
    function build(save: SaveData, cell: [number, number] = [3, 3]) {
        return setUp(save, (client, save, builder, preview) => {
            const view: HouseView = {
                plan: getHousePlan(save.house!),
                building: false,
                window: "build",
                preview,
                cell,
                hand: builder.getHandView(),
                picked: builder.picked,
                canUndo: builder.canUndo,
            };
            return (
                <>
                    <HouseBuild save={save} house={view} client={client} />
                    {view.hand && <HouseHand save={save} hand={view.hand} client={client} />}
                </>
            );
        });
    }

    // A new house's parlour, with nothing in it
    function parlour(save: SaveData) {
        const plan = getHousePlan(save.house!);
        const { x, y } = plan.rooms.find(({ room }) => room.id === "parlour")!;
        const index = findRoomIndex(save.house!, x, y)!;
        return { cell: [x, y] as [number, number], pieces: () => save.house!.rooms[index].pieces };
    }

    it("sells furniture a piece at a time, as it's put down", () => {
        const save = owner();
        const { cell, pieces } = parlour(save);
        const { builder } = build(save, cell);
        press("Add furniture");
        const { coins } = save;
        press(/^Oak chair/);
        // In hand, and not paid for
        expect(builder.hand!.key).toBe("chair.oak");
        expect(save.coins).toBe(coins);
        press(/^Place/);
        expect(pieces()).toHaveLength(1);
        expect(save.coins).toBe(coins - 400);
        // Another, which can't go where that one is
        expect(screen.getByRole("button", { name: /^Place/ })).toBeDisabled();
        act(() => void builder.step(1, 0));
        press(/^Turn/);
        press(/^Place/);
        expect(pieces()).toHaveLength(2);
        expect(pieces()![1][3]).toBe(4);
        expect(save.coins).toBe(coins - 800);
        press(/^Cancel/);
        expect(builder.hand).toBeUndefined();
        expect(save.coins).toBe(coins - 800);
    });

    it("says why a piece can't go somewhere, or be had", () => {
        const save = owner(100);
        const { cell } = parlour(save);
        const { builder, redraw } = build(save, cell);
        press("Add furniture");
        press(/^Oak chair/);
        expect(screen.getByRole("status")).toHaveTextContent("300 coins short");
        expect(screen.getByRole("button", { name: /^Place/ })).toBeDisabled();
        press(/^Cancel/);
        press(/^Crude wooden chair/);
        // Off the house
        act(() => builder.pointAt(0, 0));
        redraw();
        expect(screen.getByRole("status")).toHaveTextContent("one of your rooms");
        // Not sold until there's a room that comes with it
        expect(screen.queryByRole("button", { name: /^Bench/ })).toBeNull();
        expect(screen.getByText("Bench").closest(".ui-card")).toHaveTextContent(
            /^BenchComes with: /,
        );
    });

    it("moves, turns, swaps and puts away what's in the room, and takes it back", () => {
        const save = owner();
        const { cell, pieces } = parlour(save);
        putPiece(save, 1, ["chair.oak", 1, 1]);
        expect(pieces()).toEqual([["chair.oak", 1, 1]]);
        const { builder } = build(save, cell);
        press(/^Oak chair/);
        press("Turn");
        expect(pieces()).toEqual([["chair.oak", 1, 1, 4]]);
        press("Move");
        act(() => void builder.step(1, 0));
        press(/^Place/);
        expect(pieces()).toEqual([["chair.oak", 2, 1, 4]]);
        const { coins } = save;
        press("Swap");
        press(/^Teak armchair/);
        expect(save.coins).toBe(coins);
        press(/^Place/);
        expect(pieces()).toEqual([["chair.teak_armchair", 2, 1, 4]]);
        expect(save.coins).toBe(coins - 2_500);
        expect(save.house!.stored).toEqual({ "chair.oak": 1 });
        press("Put away");
        expect(pieces()).toBeUndefined();
        for (let i = 0; i < 4; i++) {
            press("Undo");
        }
        expect(pieces()).toEqual([["chair.oak", 1, 1]]);
        expect(save.coins).toBe(coins);
        expect(save.house!.stored).toBeUndefined();
        expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    });

    it("furnishes an empty room for you, and clears one", () => {
        const save = owner();
        const { cell, pieces } = parlour(save);
        build(save, cell);
        const room = HOUSE_ROOM_BY_ID.get("parlour")!;
        const { coins } = save;
        const cost = getFurnishCost(save.house!, room);
        press(/^Furnish it for/);
        expect(pieces()).toEqual(room.furnished);
        expect(save.coins).toBe(coins - cost);
        press("Put it all away");
        expect(pieces()).toBeUndefined();
        // All paid for already
        press("Furnish it");
        expect(save.coins).toBe(coins - cost);
        expect(pieces()).toEqual(room.furnished);
    });

    it("keeps the highlight by what was last pressed, for the keyboard and a controller", async () => {
        const save = owner();
        const room = buyRoom(save, "bedroom", [4, 3]);
        const { builder } = build(save, [4, 3]);
        // As a key or a pad presses it: with the focus on it
        const use = async (name: string | RegExp) => {
            const button = screen.getByRole("button", { name });
            button.focus();
            fireEvent.click(button);
            await act(async () => {});
        };
        await use("Add furniture");
        expect(document.activeElement).not.toBe(document.body);
        const chair = screen.getByRole("button", { name: /^Oak chair/ });
        await use(/^Oak chair/);
        // The keys are the piece's while it's in hand, and come back to the list after it
        (document.activeElement as HTMLElement).blur();
        press(/^Place/);
        await act(async () => {});
        expect(builder.hand).toBeDefined();
        expect(document.activeElement).toBe(document.body);
        press(/^Cancel/);
        await act(async () => {});
        expect(document.activeElement).toBe(chair);
        fireEvent.click(screen.getByRole("tab", { name: "Rooms" }));
        const cell = screen.getByRole("button", { name: /^Bedroom/ });
        await use(/^Bedroom/);
        await use("Put away");
        expect(save.house!.rooms[room].at).toBeUndefined();
        expect(document.activeElement).toBe(cell);
        // A click leaves nothing highlighted
        (document.activeElement as HTMLElement).blur();
        fireEvent.click(screen.getAllByRole("button", { name: /^Bedroom/ })[0], { detail: 1 });
        expect(document.activeElement).toBe(document.body);
    });

    it("sells a room empty, or with its furniture", () => {
        const save = owner();
        build(save);
        fireEvent.click(screen.getByRole("tab", { name: "Rooms" }));
        const free = () =>
            screen
                .getAllByRole("button", { name: "Empty plot" })
                .filter((cell) => !(cell as HTMLButtonElement).disabled);
        const { coins } = save;
        const kitchen = HOUSE_ROOM_BY_ID.get("kitchen")!;
        const cost = kitchen.cost + getFurnishCost(save.house!, kitchen);
        fireEvent.click(free()[0]);
        press(/^Kitchen/);
        press(/^Furnished, /);
        expect(save.coins).toBe(coins - cost);
        expect(save.house!.rooms.at(-1)!.pieces).toEqual(kitchen.furnished);
        const { coins: left } = save;
        fireEvent.click(free()[0]);
        press(/^Bedroom/);
        press(/^Empty, /);
        expect(save.coins).toBe(left - HOUSE_ROOM_BY_ID.get("bedroom")!.cost);
        expect(save.house!.rooms.at(-1)!.pieces).toBeUndefined();
    });

    it("buys, turns, moves and puts away rooms on the plan", () => {
        const save = owner();
        build(save);
        fireEvent.click(screen.getByRole("tab", { name: "Rooms" }));
        const free = () =>
            screen
                .getAllByRole("button", { name: "Empty plot" })
                .filter((cell) => !(cell as HTMLButtonElement).disabled);
        fireEvent.click(free()[0]);
        const { coins } = save;
        press(/^Kitchen/);
        expect(save.coins).toBe(coins);
        press(/^Empty, /);
        expect(save.coins).toBeLessThan(coins);
        const kitchen = () => save.house!.rooms.find(({ id }) => id === "kitchen")!;
        const at = kitchen().at;
        expect(at).toBeDefined();
        press("Turn");
        expect(kitchen().turn).toBe(1);
        press("Move");
        fireEvent.click(free()[0]);
        expect(kitchen().at).not.toEqual(at);
        press("Put away");
        expect(kitchen().at).toBeUndefined();
        expect(screen.getByText("Put away", { selector: "h3" })).toBeInTheDocument();
    });

    it("asks before it buys land, a style or a place", () => {
        const save = owner();
        build(save);
        fireEvent.click(screen.getByRole("tab", { name: "House" }));
        let { coins } = save;
        press(/^Extend it to 5/);
        expect(save.house!.plot).toBe(3);
        press("Cancel");
        press(/^Extend it to 5/);
        press("Buy for 25,000");
        expect(save.house!.plot).toBe(5);
        expect(save.coins).toBe(coins - 25_000);
        coins = save.coins;
        const [wood, stone] = HOUSE_STYLES;
        press(new RegExp(`^${stone.name}`));
        expect(save.house!.style).toBe(wood.id);
        press(/^Buy for/);
        expect(save.house!.style).toBe(stone.id);
        expect(save.coins).toBeLessThan(coins);
        coins = save.coins;
        // Owned now: back and forth for nothing
        press(new RegExp(`^${wood.name}`));
        expect(save.house!.style).toBe(wood.id);
        expect(save.coins).toBe(coins);
    });
});

it("names every house from the lists", () => {
    for (const { shared } of SHOW_HOUSES) {
        expect(houseName(shared.plan.name)).toMatch(/^The \S/);
    }
});
