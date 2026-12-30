// @vitest-environment jsdom
import { HOUSE_BONUS_MAX, HOUSE_REST_COST, HOUSE_RUN_SECONDS } from "../content/house";
import { HOUSE_MAP } from "../content/houseMap";
import { SHOW_HOUSES } from "../content/showHouses";
import { StatKey, emptyStats } from "../content/types";
import { Sim, TICKS_PER_SECOND } from "../core/Sim";
import { buyHouse, buyRoom, getHouseStats, putPiece, toggleComfort } from "../core/house";
import { SaveData, createSave } from "../core/save";
import { makeGrid } from "../core/world/testGrid";
import { getCellCorner } from "../scaperune/house";
import { DamageMeter } from "./DamageMeter";
import { getDefaultDisplaySettings } from "./DisplaySettings";
import { GameClient, cleanLoadout } from "./GameClient";
import { GameStore } from "./GameStore";
import { HouseSession } from "./HouseSession";
import { makeLoadout } from "./coop/CoopLobby";

// The client's side of the player-owned house: what it brings to a run, and when that's used up

function owner(): SaveData {
    const save = createSave();
    save.coins = 1_000_000;
    buyHouse(save, [0, 0]);
    const room = buyRoom(save, "bedroom", [4, 3]);
    putPiece(save, room, ["bed.wooden", 1, 1]);
    toggleComfort(save.house!, "bed");
    return save;
}

function createSim(options: { houseStats?: ReturnType<typeof emptyStats>; mapId?: string } = {}) {
    return new Sim({
        grid: makeGrid(Array(40).fill(".".repeat(40)), 1000, 1000),
        mapId: options.mapId ?? "lumbridge",
        characterId: "warrior",
        metaStats: emptyStats(),
        houseStats: options.houseStats,
        seed: 5,
        spawnX: 1020.5,
        spawnY: 1020.5,
    });
}

function createClient(save: SaveData, sim?: Sim) {
    const persist = vi.fn();
    const client: GameClient = Object.create(GameClient.prototype);
    Object.assign(client, {
        sim,
        save,
        store: new GameStore(save),
        paused: false,
        damageMeter: new DamageMeter(),
        display: { ...getDefaultDisplaySettings(), menuSpin: false },
        coopPlayerIds: ["hero-0"],
        sounds: { onEvents() {}, playerDied() {}, buy: vi.fn(), denied: vi.fn() },
        view: { onEvents() {} },
        coop: { setMe: vi.fn() },
        persist,
    });
    return { client, persist };
}

describe("a house's bonuses in a run", () => {
    it("are the hero's own, and named as the house's where a stat's size is explained", () => {
        const houseStats = getHouseStats(owner());
        expect(houseStats.growth).toBeGreaterThan(0);
        const plain = createSim();
        const sim = createSim({ houseStats });
        expect(sim.stats.growth).toBeCloseTo(plain.stats.growth + houseStats.growth);
        expect(plain.getStatSources().growth?.some(({ kind }) => kind === "house")).toBeFalsy();
        expect(sim.getStatSources().growth).toContainEqual(
            expect.objectContaining({
                kind: "house",
                iconObjId: HOUSE_MAP.iconObjId,
                value: houseStats.growth,
            }),
        );
    });

    it("go to a co-op run no bigger than a house can give, whatever's sent", () => {
        const mine = getHouseStats(owner());
        const make = (house: Record<string, number>) => {
            const none = undefined;
            return makeLoadout({}, [], {}, none, none, none, none, none, none, none, house);
        };
        expect(make(mine).house).toEqual({ growth: mine.growth });
        expect(make(emptyStats()).house).toBeUndefined();
        expect(cleanLoadout(make(mine)).houseStats).toEqual(mine);
        const sent = cleanLoadout(
            make({ might: 1e9, maxHp: -4, growth: NaN, constructor: 3, revivals: 5 }),
        ).houseStats!;
        expect(sent.might).toBe(HOUSE_BONUS_MAX.might);
        expect(sent.growth).toBe(0);
        expect(sent.maxHp).toBe(0);
        for (const [key, value] of Object.entries(sent)) {
            expect(value).toBeLessThanOrEqual(HOUSE_BONUS_MAX[key as StatKey]);
        }
    });
});

describe("a feast and a rest", () => {
    function finish(seconds: number, changes: object = {}, mapId?: string) {
        const save = owner();
        save.house!.feast = { id: "stew", runs: 2 };
        save.houseRest = { comfort: "ring", grade: 1, runs: 1 };
        const sim = createSim({ mapId });
        sim.tick = Math.round(seconds * TICKS_PER_SECOND);
        const { client } = createClient(save, sim);
        Object.assign(client, changes);
        client.quitRun();
        return { feast: save.house!.feast?.runs, rest: save.houseRest?.runs };
    }

    it("are used up by a run, but not one that ended as it began", () => {
        expect(finish(HOUSE_RUN_SECONDS + 1)).toEqual({ feast: 1, rest: undefined });
        expect(finish(HOUSE_RUN_SECONDS - 1)).toEqual({ feast: 2, rest: 1 });
    });

    it("are left by the Vault, which they do nothing in", () => {
        expect(finish(HOUSE_RUN_SECONDS + 1, { runVault: "2026-W52" })).toEqual({
            feast: 2,
            rest: 1,
        });
    });
});

describe("the house in the client", () => {
    it("keeps what's changed, tells the room, and says no to what can't be done", () => {
        const save = owner();
        const { client, persist } = createClient(save);
        const { sounds, coop } = client as unknown as {
            sounds: Record<string, ReturnType<typeof vi.fn>>;
            coop: { room?: object; setMe: ReturnType<typeof vi.fn> };
        };
        expect(client.changeHouse(() => false)).toBe(false);
        expect(sounds.denied).toHaveBeenCalledTimes(1);
        expect(persist).not.toHaveBeenCalled();
        expect(client.changeHouse((save) => buyRoom(save, "chapel", [3, 4]) >= 0)).toBe(true);
        expect(sounds.buy).toHaveBeenCalledTimes(1);
        expect(persist).toHaveBeenCalledTimes(1);
        expect(coop.setMe).not.toHaveBeenCalled();
        coop.room = {};
        Object.assign(client, { getLoadout: () => "loadout" });
        client.changeHouse(({ house }) => toggleComfort(house!, "bed"));
        expect(coop.setMe).toHaveBeenCalledWith({ loadout: "loadout" });
    });

    it("tells the list of a rest at a house from it, once, and at no other", () => {
        const { shared } = SHOW_HOUSES[SHOW_HOUSES.length - 1];
        const rested = vi.fn();
        const visit = (session: HouseSession) => {
            const save = createSave();
            save.coins = HOUSE_REST_COST * 2;
            const { client } = createClient(save);
            Object.assign(client, { house: session, houses: { rested } });
            return [client.restAtHouse("bed"), client.restAtHouse("bed"), save.coins];
        };
        expect(visit(new HouseSession(shared))).toEqual([true, false, HOUSE_REST_COST]);
        expect(rested).not.toHaveBeenCalled();
        expect(visit(new HouseSession(shared, "id"))).toEqual([true, false, HOUSE_REST_COST]);
        expect(rested.mock.calls).toEqual([["id"]]);
        // Your own
        expect(visit(new HouseSession())).toEqual([false, false, HOUSE_REST_COST * 2]);
    });

    it("goes back from the furniture's screens to the house, or on without one", () => {
        for (const save of [owner(), createSave()]) {
            const { client } = createClient(save);
            const enterHouse = vi.fn();
            const showScreen = vi.fn();
            Object.assign(client, { menuHome: "house", houseSpot: {}, enterHouse, showScreen });
            client.leaveMenu();
            expect(enterHouse).toHaveBeenCalledTimes(save.house ? 1 : 0);
            expect(showScreen.mock.calls).toEqual(save.house ? [] : [["title"]]);
        }
    });

    it("leaves its keys to the panel that says nothing's being saved", () => {
        const { client } = createClient(owner());
        const [openHouseWindow, leaveHouse] = [vi.fn(), vi.fn()];
        const house = new HouseSession();
        Object.assign(client, { house, openHouseWindow, leaveHouse });
        const press = (code: string) =>
            (client as unknown as Record<string, (...args: unknown[]) => void>).onHouseKey(
                house,
                code,
            );
        client.store.set({ saveBlock: "otherTab" as never, saveBlockClosed: false });
        press("Escape");
        press("KeyB");
        expect(leaveHouse).not.toHaveBeenCalled();
        expect(openHouseWindow).not.toHaveBeenCalled();
        client.store.set({ saveBlockClosed: true });
        press("KeyB");
        expect(openHouseWindow).toHaveBeenCalledWith("build");
        press("Escape");
        expect(leaveHouse).toHaveBeenCalledTimes(1);
    });

    it("goes from room to room, undoes, and gives up a try-out with the keys, while building", () => {
        const save = owner();
        const { client } = createClient(save);
        const house = new HouseSession();
        const [goToRoom, furnish, openHouseWindow] = [vi.fn(), vi.fn(), vi.fn()];
        const previewHouse = vi.fn(() => {
            house.preview = undefined;
        });
        const player = { x: 0, y: 0 };
        const stand = (x: number, y: number) => {
            const corner = getCellCorner(x, y);
            Object.assign(player, { x: corner.x + 4, y: corner.y + 4 });
        };
        Object.assign(client, {
            house,
            sim: { player },
            goToRoom,
            furnish,
            openHouseWindow,
            previewHouse,
        });
        const press = (code: string) =>
            (client as unknown as Record<string, (...args: unknown[]) => void>).onHouseKey(
                house,
                code,
            );
        // The garden (3,2), the parlour (3,3) and the bedroom (4,3)
        stand(3, 3);
        press("KeyE");
        expect(goToRoom).not.toHaveBeenCalled();
        house.window = "build";
        press("KeyE");
        expect(goToRoom).toHaveBeenLastCalledWith(4, 3);
        press("KeyQ");
        expect(goToRoom).toHaveBeenLastCalledWith(3, 2);
        // Round to the first from the last
        stand(4, 3);
        press("KeyE");
        expect(goToRoom).toHaveBeenLastCalledWith(3, 2);
        // From outside, the first or the last
        stand(0, 0);
        press("KeyE");
        expect(goToRoom).toHaveBeenLastCalledWith(3, 2);
        press("KeyQ");
        expect(goToRoom).toHaveBeenLastCalledWith(4, 3);
        furnish.mockClear();
        press("KeyZ");
        const undo = vi.fn();
        furnish.mock.calls[0][0]({ undo });
        expect(undo).toHaveBeenCalledTimes(1);
        // What's tried out goes before the panel does
        house.preview = { kind: "style", id: "stone" };
        press("Escape");
        expect(previewHouse).toHaveBeenCalledWith(undefined);
        expect(openHouseWindow).not.toHaveBeenCalled();
        press("Escape");
        expect(openHouseWindow).toHaveBeenCalledTimes(1);
    });

    it("shows a room or more land that's being tried, and leaves the save as it is", () => {
        const save = owner();
        const house = new HouseSession();
        const before = JSON.stringify(save.house);
        house.preview = { kind: "room", id: "kitchen", x: 2, y: 3, turn: 1 };
        const kitchen = house.getPlan(save).rooms.find(({ room }) => room.id === "kitchen")!;
        expect(kitchen).toMatchObject({ x: 2, y: 3, turn: 1 });
        expect(kitchen.pieces.length).toBeGreaterThan(0);
        house.preview = { kind: "plot", id: 5 };
        expect(house.getPlan(save).plot).toBe(5);
        expect(JSON.stringify(save.house)).toBe(before);
    });

    it("gives a link to a house on the website, with nothing else of the page's address", () => {
        const { client } = createClient(createSave());
        window.history.replaceState(null, "", "/play?autostart=wizard&house=old#top");
        expect(client.getHouseLink("CODE")).toBe(`${window.location.origin}/play?house=CODE`);
        window.history.replaceState(null, "", "/");
    });
});
