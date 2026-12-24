// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";

import type { GameClient } from "../client/GameClient";
import type { UiSnapshot } from "../client/GameStore";
import type { HouseDirectoryView } from "../client/HouseDirectory";
import { HousePreview, HouseSession } from "../client/HouseSession";
import { HOUSE_DEED_COST, HOUSE_REST_COST, HOUSE_STYLES, houseName } from "../content/house";
import { SHOW_HOUSES } from "../content/showHouses";
import { buyHouse, buyPiece, buyRoom, getHousePlan } from "../core/house";
import { decodeHouse, encodeHouse, getSharedHouse } from "../core/houseCode";
import { SaveData, createSave } from "../core/save";
import { HouseBuild } from "./HouseBuild";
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
    show: (client: GameClient, save: SaveData, preview?: HousePreview) => JSX.Element,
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
        previewPiece(next: HousePreview | undefined) {
            preview = next;
            update();
        },
        restAtHouse: vi.fn(),
        getHouseLink: (code: string) => `https://game.example/?house=${code}`,
        getSharedHouse: () => save.house && getSharedHouse(save, save.house, "wizard"),
        ...calls,
        ...parts,
    } as unknown as GameClient;
    function Host() {
        const [, setCount] = useState(0);
        update = () => setCount((n) => n + 1);
        return show(client, save, preview);
    }
    render(<Host />);
    return { client, save, redraw: () => act(() => update()), ...calls };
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
        buyPiece(save, room, "bed", "wooden");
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
        return setUp(save, (client, save, preview) => {
            const session = new HouseSession();
            session.preview = preview;
            const view = {
                plan: getHousePlan(save.house!),
                building: false,
                window: "build" as const,
                preview,
                cell,
            };
            return <HouseBuild save={save} house={view} client={client} />;
        });
    }

    it("tries a piece out before it's bought, and puts an owned one up at once", () => {
        const save = owner();
        const plan = getHousePlan(save.house!);
        const parlour = plan.rooms.find(({ room }) => room.id === "parlour")!;
        build(save, [parlour.x, parlour.y]);
        const slot = parlour.room.slots[0];
        press(new RegExp(`^${slot.name}`));
        const [first, second] = slot.pieces;
        const { coins } = save;
        press(new RegExp(`^${second.name}`));
        expect(save.coins).toBe(coins);
        press("Cancel");
        expect(screen.queryByRole("button", { name: /^Buy for/ })).toBeNull();
        for (const piece of [first, second]) {
            press(new RegExp(`^${piece.name}`));
            press(/^Buy for/);
        }
        expect(save.coins).toBe(coins - first.cost - second.cost);
        const shown = () => save.house!.rooms.find(({ id }) => id === "parlour")!.slots![slot.id];
        expect(shown()).toBe(second.id);
        press(new RegExp(`^${first.name}`));
        expect(shown()).toBe(first.id);
        expect(save.coins).toBe(coins - first.cost - second.cost);
    });

    it("leaves a piece being tried behind in its room", () => {
        const save = owner();
        const bedrooms = [
            [4, 3],
            [2, 3],
        ] as const;
        for (const at of bedrooms) {
            expect(buyRoom(save, "bedroom", at)).toBeGreaterThan(0);
        }
        const cell: [number, number] = [...bedrooms[0]];
        const { redraw } = build(save, cell);
        press(/^Bed/);
        press(/^Oak bed/);
        expect(screen.getByRole("button", { name: /^Buy for/ })).toBeInTheDocument();
        [cell[0], cell[1]] = bedrooms[1];
        redraw();
        expect(screen.queryByRole("button", { name: /^Buy for/ })).toBeNull();
        press(/^Bed/);
        expect(screen.queryByRole("button", { name: /^Buy for/ })).toBeNull();
    });

    it("keeps the highlight by what was last pressed, for the keyboard and a controller", async () => {
        const save = owner();
        const room = buyRoom(save, "bedroom", [4, 3]);
        build(save, [4, 3]);
        // As a key or a pad presses it: with the focus on it
        const use = async (name: string | RegExp) => {
            const button = screen.getByRole("button", { name });
            button.focus();
            fireEvent.click(button);
            await act(async () => {});
        };
        await use(/^Bed/);
        expect(document.activeElement).toHaveTextContent(/^Wooden bed/);
        await use(/^Oak bed/);
        await use(/^Buy for/);
        expect(save.house!.rooms[room].slots!.bed).toBe("oak");
        expect(document.activeElement).toHaveTextContent(/^Oak bed/);
        await use(/^. All furniture/);
        expect(document.activeElement).toHaveTextContent(/^Bed/);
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
        press(/^Buy for/);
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
