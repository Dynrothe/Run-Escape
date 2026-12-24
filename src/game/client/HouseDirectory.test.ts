import { HOUSE_TIP } from "../content/house";
import { SHOW_HOUSES } from "../content/showHouses";
import { buyHouse } from "../core/house";
import { encodeHouse, getSharedHouse } from "../core/houseCode";
import { SaveData, createSave } from "../core/save";
import { HouseDirectory, HouseDirectoryView, newHouseKey, readHouses } from "./HouseDirectory";

const id = (n: number) => String(n).padStart(24, "a");
const code = (n: number) => encodeHouse(SHOW_HOUSES[n].shared);

// The Worker, as far as the game sees it (its own tests are server/cloud-saves/worker.test.ts)
function fakeWorker() {
    const houses = new Map<string, { code: string; guests: number; closed?: boolean }>();
    const worker = {
        houses,
        down: false,
        // Does what's asked, but its answer never comes
        mute: false,
        status: undefined as number | undefined,
        requests: [] as string[],
        listed: { popular: [] as unknown, neighbours: [] as unknown },
        health: { service: "run-escape-cloud-saves", houses: true } as unknown,
        fetch: (async (url: string, init: RequestInit) => {
            const path = new URL(url).pathname.replace("/v1/", "");
            worker.requests.push(`${init.method} ${path}`);
            if (worker.down) throw new TypeError("Failed to fetch");
            const reply = (data: unknown, status = 200) =>
                new Response(JSON.stringify(data), { status });
            if (path === "health") return reply(worker.health);
            if (worker.status) return reply({ error: "No" }, worker.status);
            if (path === "houses") return reply(worker.listed);
            if (path === "house/rest") return reply({ counted: true });
            const key = (init.headers as Record<string, string>).Authorization.slice(7);
            const answer = worker.answer(key, init);
            if (worker.mute) throw new TypeError("Failed to fetch");
            return reply(...answer);
        }) as unknown as typeof fetch,
        answer(key: string, init: RequestInit): [unknown, number?] {
            const house = houses.get(key);
            const guests = house?.guests ?? 0;
            if (init.method === "DELETE") {
                if (house) house.closed = true;
                return [{ closed: true, guests }];
            }
            if (house?.closed) return [{ closed: true, guests }, 410];
            if (init.method === "GET") {
                return house ? [{ id: id(0), guests }] : [{}, 404];
            }
            houses.set(key, { code: JSON.parse(String(init.body)).code, guests });
            return [{ id: id(0), guests }];
        },
        open: () => [...houses.values()].filter((house) => !house.closed).length,
    };
    return worker;
}

function setUp() {
    let save: SaveData = createSave();
    save.coins = 5000;
    expect(buyHouse(save, [0, 0])).toBe(true);
    const worker = fakeWorker();
    let view: HouseDirectoryView | undefined;
    const tips: number[] = [];
    const lock = { held: true };
    const directory = new HouseDirectory(
        "https://saves.example",
        {
            save: () => save,
            canWrite: () => lock.held,
            shared: () => save.house && getSharedHouse(save, save.house, "wizard"),
            persist: () => {},
            onView: (v) => (view = v),
            onTips: (guests) => tips.push(guests),
        },
        worker.fetch,
    );
    return {
        worker,
        directory,
        tips,
        lock,
        get save() {
            return save;
        },
        set save(next: SaveData) {
            save = next;
        },
        get view() {
            return view!;
        },
    };
}

describe("the list of open houses", () => {
    beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
    afterEach(() => vi.restoreAllMocks());

    it("is only offered by a Worker that keeps one, and nothing's sent unasked", async () => {
        const old = setUp();
        old.worker.health = { service: "run-escape-cloud-saves" };
        await old.directory.open();
        expect(old.view.available).toBe(false);

        const run = setUp();
        run.worker.down = true;
        await run.directory.open();
        expect(run.worker.requests).toEqual(["GET health"]);
        // Asked again the next time
        run.worker.down = false;
        await run.directory.open();
        expect(run.view.available).toBe(true);
        expect(run.worker.requests).toEqual(["GET health", "GET health"]);
        expect(run.worker.houses.size).toBe(0);
    });

    it("puts your house up when you open it, and again once it's changed", async () => {
        const run = setUp();
        await run.directory.open();
        await run.directory.list();
        const { key, tips } = run.save.house!.listed!;
        expect(tips).toBe(0);
        expect(key).toMatch(/^[A-Za-z0-9_-]{32}$/);
        const before = run.worker.houses.get(key)!.code;
        // Opened again: only a look, as it's the same
        run.worker.requests.length = 0;
        await run.directory.open();
        expect(run.worker.requests).toEqual(["GET house"]);
        run.save.house!.name = [3, 3];
        await run.directory.open();
        expect(run.worker.houses.get(key)!.code).not.toBe(before);
        await run.directory.unlist();
        expect(run.worker.open()).toBe(0);
        expect(run.save.house!.listed).toBeUndefined();
    });

    it("keeps its key though the answer's lost, so it's never on the list with no owner", async () => {
        const run = setUp();
        await run.directory.open();
        run.worker.mute = true;
        await run.directory.list();
        const { key } = run.save.house!.listed!;
        expect(run.worker.houses.has(key)).toBe(true);
        expect(run.view.problem).toBe("offline");
        run.worker.mute = false;
        // The next look finds it there, and it can be shut
        await run.directory.open();
        expect(run.view).toMatchObject({ guests: 0, problem: undefined });
        expect(run.worker.houses.size).toBe(1);
        await run.directory.unlist();
        expect(run.worker.open()).toBe(0);
    });

    it("stays shut once it's been shut, with its last tips paid, however that goes", async () => {
        const run = setUp();
        await run.directory.open();
        await run.directory.list();
        const { listed } = run.save.house!;
        const copy = structuredClone(run.save);
        run.worker.houses.get(listed!.key)!.guests = 2;
        const { coins } = run.save;
        run.worker.mute = true;
        await run.directory.unlist();
        expect(run.save.house!.listed).toMatchObject({ key: listed!.key, closing: true });
        run.worker.mute = false;
        await run.directory.open();
        expect(run.save.house!.listed).toBeUndefined();
        expect(run.save.coins).toBe(coins + 2 * HOUSE_TIP);
        expect(run.worker.open()).toBe(0);
        // An older copy of the save, from a file or another device, doesn't open it again
        run.save = copy;
        run.worker.requests.length = 0;
        await run.directory.open();
        expect(run.save.house!.listed).toBeUndefined();
        expect(run.worker.open()).toBe(0);
        // Opened once more, it's as a new house
        await run.directory.list();
        expect(run.save.house!.listed!.key).not.toBe(listed!.key);
        expect(run.worker.open()).toBe(1);
    });

    it("finishes shutting it before it's opened again", async () => {
        const run = setUp();
        await run.directory.open();
        await run.directory.list();
        run.worker.down = true;
        await run.directory.unlist();
        await run.directory.list();
        expect(run.save.house!.listed!.closing).toBe(true);
        run.worker.down = false;
        await run.directory.list();
        expect(run.save.house!.listed!.closing).toBeUndefined();
        expect(run.worker.houses.size).toBe(2);
        expect(run.worker.open()).toBe(1);
    });

    it("still asks after its guests when it can't be changed", async () => {
        const run = setUp();
        await run.directory.open();
        await run.directory.list();
        run.worker.houses.get(run.save.house!.listed!.key)!.guests = 3;
        run.save.house!.name = [2, 2];
        const { answer } = run.worker;
        run.worker.answer = (key, init) =>
            init.method === "PUT" ? [{ error: "Too many" }, 429] : answer(key, init);
        const { coins } = run.save;
        await run.directory.open();
        expect(run.save.coins).toBe(coins + 3 * HOUSE_TIP);
        expect(run.view.problem).toBeUndefined();
    });

    it("pays for each guest once, whatever goes missing", async () => {
        const run = setUp();
        await run.directory.open();
        await run.directory.list();
        const house = run.worker.houses.get(run.save.house!.listed!.key)!;
        const { coins } = run.save;
        house.guests = 3;
        run.worker.down = true;
        await run.directory.open();
        expect(run.view.problem).toBe("offline");
        expect(run.save.coins).toBe(coins);
        run.worker.down = false;
        await run.directory.open();
        await run.directory.open();
        expect(run.save.coins).toBe(coins + 3 * HOUSE_TIP);
        expect(run.tips).toEqual([3]);
        expect(run.view).toMatchObject({ guests: 3, problem: undefined, working: false });
        // The last of them as it's shut
        house.guests = 5;
        await run.directory.unlist();
        expect(run.save.coins).toBe(coins + 5 * HOUSE_TIP);
    });

    it("puts a house that's gone from the list up again, from no guests", async () => {
        const run = setUp();
        await run.directory.open();
        await run.directory.list();
        const { listed } = run.save.house!;
        listed!.tips = 9;
        run.worker.houses.clear();
        const { coins } = run.save;
        await run.directory.open();
        expect(run.worker.houses.has(listed!.key)).toBe(true);
        expect(run.save.house!.listed!.tips).toBe(0);
        expect(run.save.coins).toBe(coins);
    });

    it("doesn't pay a save that came in while it asked", async () => {
        const run = setUp();
        await run.directory.open();
        await run.directory.list();
        run.worker.houses.get(run.save.house!.listed!.key)!.guests = 4;
        const other = createSave();
        other.coins = 5000;
        buyHouse(other, [1, 1]);
        other.house!.listed = { key: newHouseKey(), tips: 0 };
        const asked = run.directory.sync();
        run.save = other;
        const { coins } = other;
        await asked;
        expect(other.coins).toBe(coins);
    });

    it("does nothing in a tab that isn't saving", async () => {
        const run = setUp();
        await run.directory.open();
        run.lock.held = false;
        await run.directory.list();
        expect(run.worker.houses.size).toBe(0);
        run.lock.held = true;
        await run.directory.list();
        run.worker.houses.get(run.save.house!.listed!.key)!.guests = 2;
        run.lock.held = false;
        const { coins } = run.save;
        await run.directory.sync();
        await run.directory.unlist();
        expect(run.save.coins).toBe(coins);
        expect(run.worker.houses.size).toBe(1);
    });

    it("stays shut when the Worker turns it away", async () => {
        const run = setUp();
        await run.directory.open();
        run.worker.status = 429;
        await run.directory.list();
        expect(run.save.house!.listed).toBeUndefined();
        expect(run.view.problem).toBe("busy");
    });

    it("leaves out your own, repeats, and anything that isn't a house", async () => {
        const run = setUp();
        await run.directory.open();
        await run.directory.list();
        run.worker.listed = {
            popular: [{ id: id(1), code: code(0), guests: 7 }],
            neighbours: [
                { id: id(0), code: code(1), guests: 0 },
                { id: id(1), code: code(0), guests: 7 },
                { id: id(2), code: code(2), guests: "lots" },
                { id: id(3), code: "AAAAAAAAAAAAAAAA", guests: 0 },
                { id: "<b>", code: code(2), guests: 0 },
                null,
                "house",
            ],
        };
        await run.directory.refresh();
        expect(run.view.popular.map((h) => [h.id, h.guests])).toEqual([[id(1), 7]]);
        expect(run.view.neighbours.map((h) => [h.id, h.guests])).toEqual([[id(2), 0]]);
        expect(readHouses("nope")).toEqual([]);
        expect(readHouses(Array(500).fill({ id: id(1), code: code(0) }))).toHaveLength(50);
    });
});
