import { readFileSync, readdirSync } from "node:fs";

import { SAVE_VERSION, createSave, exportSave } from "../../src/game/core/save";
import { MAX_SAVE_BYTES, MAX_STORED_BYTES, newCode, normalizeCode, readSave } from "./schema.mjs";
import * as workerModule from "./worker.mjs";
import worker, { handle, prune } from "./worker.mjs";

const origin = "https://game.example";
const now = Date.parse("2026-11-06T12:00:00Z");
const DAY = 86_400_000;
const saveText = (changes: Record<string, unknown> = {}, gameVersion = "0.28.0") =>
    JSON.stringify({ ...JSON.parse(exportSave(createSave(), gameVersion)), ...changes });

// workerd reads each name the Worker's module exports as an entrypoint, and won't start it if
// one is a number or a RegExp, so those live in schema.mjs
it("exports only functions from the Worker's module", () => {
    for (const [name, value] of Object.entries(workerModule)) {
        if (name !== "default") expect(typeof value, name).toBe("function");
    }
});

it("reads a save's shape and summary, not the game's rules", () => {
    const read = readSave(
        saveText({ runs: 12, victories: 3, totalCoins: 900, mapVictories: { a: 2, b: 0, z: 1 } }),
    );
    expect(read).toEqual({
        version: SAVE_VERSION,
        gameVersion: "0.28.0",
        summary: { gameVersion: "0.28.0", runs: 12, victories: 3, totalCoins: 900, mapsBeaten: 2 },
    });
    // Ids it's never heard of come through untouched, as the text is stored as it is
    expect(readSave(saveText({ unlockedMaps: ["a_map_from_next_year"] }))).toBeDefined();
    for (const bad of [
        "not json",
        "[]",
        "null",
        JSON.stringify({ gameVersion: "0.28.0" }),
        saveText({ version: "11" }),
        saveText({ version: 0 }),
        saveText({ runs: "3" }),
        saveText({ coins: undefined }),
        saveText({ runs: -1 }),
        saveText({ gameVersion: "latest" }),
        saveText({ gameVersion: undefined }),
        saveText({ padding: "x".repeat(MAX_SAVE_BYTES) }),
        42,
    ]) {
        expect(readSave(bad), String(bad).slice(0, 40)).toBeUndefined();
    }
});

it("makes sync codes that read back however they're typed", () => {
    const code = newCode();
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{24}$/);
    expect(new Set(Array.from({ length: 50 }, newCode)).size).toBe(50);
    const typed = code.toLowerCase().match(/.{4}/g)!.join(" - ");
    expect(normalizeCode(typed)).toBe(code);
    expect(normalizeCode("OOOO-IIII-LLLL-0000-1111-2222")).toBe("000011111111000011112222");
    expect(normalizeCode("ABCD")).toBeUndefined();
    expect(normalizeCode("UUUU-UUUU-UUUU-UUUU-UUUU-UUUU")).toBeUndefined();
});

// Wrangler and CI use Node 22+. The rest of the game also runs under Node 20.
const sqlite = process.getBuiltinModule?.("node:sqlite") as
    | typeof import("node:sqlite")
    | undefined;
describe.skipIf(!sqlite)("cloud-save Worker with the production SQLite migration", () => {
    let db: import("node:sqlite").DatabaseSync;
    let env: any;
    // When the requests are made: now, unless a test moves it on
    let clock = now;
    beforeEach(() => {
        clock = now;
        db = new sqlite!.DatabaseSync(":memory:");
        const migrations = new URL("./migrations/", import.meta.url);
        for (const name of readdirSync(migrations).sort()) {
            db.exec(readFileSync(new URL(name, migrations), "utf8"));
        }
        const allow = { limit: async () => ({ success: true }) };
        // D1 takes a BLOB as an ArrayBuffer and gives it back as an array of numbers
        const bindable = (v: unknown) => (v instanceof ArrayBuffer ? new Uint8Array(v) : v);
        const asD1 = (row: any) =>
            Object.fromEntries(
                Object.entries(row).map(([k, v]) => [k, v instanceof Uint8Array ? [...v] : v]),
            );
        env = {
            ALLOWED_ORIGINS: origin,
            KEEP_VERSIONS: "3",
            REQUEST_LIMITER: allow,
            ACCOUNT_LIMITER: allow,
            UPLOAD_LIMITER: allow,
            UPLOAD_IP_LIMITER: allow,
            DB: {
                prepare(sql: string) {
                    const stmt = db.prepare(sql);
                    return {
                        bind: (...args: any[]) => ({
                            all: () => ({ results: stmt.all(...args.map(bindable)).map(asD1) }),
                            run: () => ({
                                meta: { changes: Number(stmt.run(...args.map(bindable)).changes) },
                            }),
                        }),
                    };
                },
                batch: (statements: any[]) => {
                    db.exec("BEGIN");
                    try {
                        const results = statements.map((s) => s.run());
                        db.exec("COMMIT");
                        return results;
                    } catch (e) {
                        db.exec("ROLLBACK");
                        throw e;
                    }
                },
            },
        };
    });
    afterEach(() => db.close());

    const request = (method: string, path: string, code?: string, body?: unknown) =>
        handle(
            new Request(`https://saves.example/v1/${path}`, {
                method,
                headers: {
                    Origin: origin,
                    ...(code && { Authorization: `Bearer ${code}` }),
                    ...(body !== undefined && { "Content-Type": "application/json" }),
                },
                body: body === undefined ? undefined : JSON.stringify(body),
            }),
            env,
            clock,
        );
    const newAccount = async () => (await (await request("POST", "account")).json()).code;
    const put = (code: string, baseRevision: number, save = saveText(), force?: boolean) =>
        request("PUT", "save", code, { baseRevision, save, force });
    const count = (table: string) =>
        db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()!.n as number;

    it("keeps a save against a code, and gives it back as it was sent", async () => {
        const code = await newAccount();
        expect(code).toMatch(/^(\w{4}-){5}\w{4}$/);
        expect(await (await request("GET", "save/meta", code)).json()).toEqual({ revision: 0 });
        const text = saveText({ runs: 4, futureField: { kept: true } });
        const stored = await put(code, 0, text);
        expect(stored.status).toBe(200);
        expect(await stored.json()).toEqual({ revision: 1, updatedAt: now });
        const got = await (await request("GET", "save", code.toLowerCase())).json();
        expect(got).toMatchObject({ revision: 1, updatedAt: now, summary: { runs: 4 } });
        expect(got.save).toBe(text);
        // Stored gzipped, and nothing about the code but its hash
        expect(JSON.stringify(db.prepare("SELECT * FROM accounts").all())).not.toContain(
            code.replace(/-/g, ""),
        );
    });

    it("refuses an upload based on a revision another device has moved past", async () => {
        const code = await newAccount();
        await put(code, 0);
        await put(code, 1);
        const stale = await put(code, 1, saveText({ runs: 99 }));
        expect(stale.status).toBe(409);
        expect(await stale.json()).toMatchObject({ reason: "stale", revision: 2 });
        const ahead = await put(code, 7);
        expect(ahead.status).toBe(409);
    });

    it("keeps the newest few versions, and a device far behind can't write a pruned one", async () => {
        const code = await newAccount();
        for (let base = 0; base < 5; base++) {
            expect((await put(code, base)).status).toBe(200);
        }
        const revisions = db.prepare("SELECT revision FROM saves ORDER BY revision").all();
        expect(revisions.map((r) => r.revision)).toEqual([3, 4, 5]);
        // Revision 1 was based on 0, and 1 and 2 are gone: it mustn't go back in
        const behind = await put(code, 1);
        expect(behind.status).toBe(409);
        expect(count("saves")).toBe(3);
    });

    it("keeps each recent day's last version, so a flood of uploads can't wipe the history", async () => {
        const code = await newAccount();
        let revision = 0;
        const upload = async (day: number, times: number) => {
            clock = now + day * DAY;
            for (let i = 0; i < times; i++) {
                expect((await put(code, revision)).status).toBe(200);
                revision++;
            }
        };
        const kept = () =>
            db
                .prepare("SELECT revision FROM saves ORDER BY revision")
                .all()
                .map((row) => row.revision);
        await upload(0, 3);
        await upload(1, 3);
        // A flood: the newest 3 are all its own, but the days before keep their last
        await upload(2, 10);
        expect(kept()).toEqual([3, 6, 14, 15, 16]);
        // A week after the first day, its version goes
        await upload(7, 1);
        expect(kept()).toEqual([6, 15, 16, 17]);
    });

    it("never writes an older game's save over a newer one's unless told to", async () => {
        const code = await newAccount();
        await put(code, 0, saveText({}, "0.29.0"));
        const older = await put(code, 1, saveText({}, "0.28.0"));
        expect(older.status).toBe(409);
        expect(await older.json()).toMatchObject({
            reason: "newer",
            revision: 1,
            summary: { gameVersion: "0.29.0" },
        });
        const format = await put(code, 1, saveText({ version: 1 }, "0.30.0"));
        expect((await format.json()).reason).toBe("newer");
        // 0.10.0 is after 0.9.0
        expect((await put(code, 1, saveText({}, "0.100.0"))).status).toBe(200);
        expect((await put(code, 2, saveText({}, "0.28.0"), true)).status).toBe(200);
    });

    it("checks codes, origins, methods and sizes", async () => {
        const code = await newAccount();
        expect((await request("GET", "save", "0000-0000-0000-0000-0000-0000")).status).toBe(401);
        expect((await request("GET", "save")).status).toBe(401);
        expect((await request("POST", "save", code)).status).toBe(405);
        expect((await request("GET", "nope", code)).status).toBe(404);
        expect((await put(code, 0, "{}")).status).toBe(400);
        expect((await put(code, -1)).status).toBe(400);
        const big = await put(code, 0, saveText({ padding: "\\".repeat(MAX_SAVE_BYTES) }));
        expect(big.status).toBe(413);
        const elsewhere = await handle(
            new Request("https://saves.example/v1/account", {
                method: "POST",
                headers: { Origin: "https://elsewhere.example" },
            }),
            env,
            now,
        );
        expect(elsewhere.status).toBe(403);
        const preflight = await handle(
            new Request("https://saves.example/v1/save", {
                method: "OPTIONS",
                headers: { Origin: origin },
            }),
            env,
            now,
        );
        expect(preflight.status).toBe(204);
        expect(preflight.headers.get("Access-Control-Allow-Methods")).toBe("GET, PUT");
        const health = await worker.fetch(
            new Request("https://saves.example/v1/health", { headers: { Origin: origin } }),
            { ALLOWED_ORIGINS: origin },
        );
        expect(await health.json()).toEqual({
            service: "run-escape-cloud-saves",
            houses: true,
        });
        expect(health.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    });

    it("rate limits, and caps what's stored a day", async () => {
        const code = await newAccount();
        env.UPLOAD_LIMITER = { limit: async () => ({ success: false }) };
        expect((await put(code, 0)).status).toBe(429);
        env.UPLOAD_LIMITER = { limit: async () => ({ success: true }) };
        env.MAX_SAVES_PER_DAY = "1";
        expect((await put(code, 0)).status).toBe(200);
        expect((await put(code, 1)).status).toBe(503);
        env.MAX_ACCOUNTS_PER_DAY = "1";
        expect((await request("POST", "account")).status).toBe(503);
        expect(count("accounts")).toBe(1);
        // The days before yesterday go
        await prune(env, now + 3 * 86_400_000);
        expect(count("daily_intake")).toBe(0);
    });

    it("keeps a deleted code's saves for a week, for the code to restore, then removes them", async () => {
        const code = await newAccount();
        const other = await newAccount();
        await put(code, 0);
        await put(code, 1);
        await put(other, 0);
        const deleted = await request("DELETE", "account", code);
        expect(await deleted.json()).toEqual({ deleted: true, restorableUntil: now + 7 * DAY });
        // Nothing but restoring works meanwhile, and nothing's gone
        for (const [method, path] of [
            ["GET", "save"],
            ["GET", "save/meta"],
            ["DELETE", "account"],
        ]) {
            const refused = await request(method, path, code);
            expect(refused.status, `${method} ${path}`).toBe(410);
            expect(await refused.json()).toMatchObject({ restorableUntil: now + 7 * DAY });
        }
        expect((await put(code, 2)).status).toBe(410);
        expect(count("saves")).toBe(3);
        expect(await (await request("POST", "account/restore", code)).json()).toEqual({
            restored: true,
        });
        expect(await (await request("GET", "save/meta", code)).json()).toMatchObject({
            revision: 2,
        });
        expect(await (await request("POST", "account/restore", other)).json()).toEqual({
            restored: false,
        });

        // Deleted again, and a week on: only then are they gone
        await request("DELETE", "account", code);
        await prune(env, now + 7 * DAY - 1);
        expect(count("saves")).toBe(3);
        await prune(env, now + 7 * DAY + 1);
        expect(count("saves")).toBe(1);
        expect(count("accounts")).toBe(1);
        expect((await request("GET", "save", code)).status).toBe(401);
        expect((await request("POST", "account/restore", code)).status).toBe(401);
        expect((await request("GET", "save", other)).status).toBe(200);
    });

    it("keeps any one code or address from using up the day's saves for everyone", async () => {
        const code = await newAccount();
        env.MAX_UPLOADS_PER_CODE_PER_DAY = "2";
        expect((await put(code, 0)).status).toBe(200);
        expect((await put(code, 1)).status).toBe(200);
        const capped = await put(code, 2);
        expect(capped.status).toBe(429);
        expect(await capped.json()).toEqual({ error: "No more uploads for this code today" });
        // Another code still uploads, and this one does again tomorrow
        expect((await put(await newAccount(), 0)).status).toBe(200);
        clock = now + DAY;
        expect((await put(code, 2)).status).toBe(200);
        // An address over its upload limit, whatever the code
        env.UPLOAD_IP_LIMITER = { limit: async () => ({ success: false }) };
        expect((await put(await newAccount(), 0)).status).toBe(429);
    });

    it("stores only what compresses like a save", async () => {
        const code = await newAccount();
        // Random text barely compresses: under the text limit, over the stored one
        const junk = Buffer.from(crypto.getRandomValues(new Uint8Array(45_000))).toString("base64");
        expect(junk.length).toBeLessThan(MAX_SAVE_BYTES);
        const refused = await put(code, 0, saveText({ junk }));
        expect(refused.status).toBe(413);
        expect(count("saves")).toBe(0);
        // A save that big that's like a real one compresses well under it
        const big = saveText({
            enemyKills: Object.fromEntries(
                Array.from({ length: 2500 }, (_, i) => [`enemy_${i}`, i]),
            ),
        });
        expect(big.length).toBeGreaterThan(MAX_STORED_BYTES);
        expect((await put(code, 0, big)).status).toBe(200);
    });

    it("lets codes nobody uses go, and those that never got a save", async () => {
        const used = await newAccount();
        const idle = await newAccount();
        const empty = await newAccount();
        await put(used, 0);
        await put(idle, 0);
        // A week on: the code that never got a save goes
        await prune(env, now + 8 * DAY);
        expect(count("accounts")).toBe(2);
        expect((await request("GET", "save/meta", empty)).status).toBe(401);
        // Reading counts as using, once a day at most
        clock = now + 20 * DAY;
        expect((await request("GET", "save/meta", used)).status).toBe(200);
        await prune(env, now + 26 * DAY);
        expect((await request("GET", "save/meta", idle)).status).toBe(401);
        expect(count("saves")).toBe(1);
        clock = now + 26 * DAY;
        expect((await request("GET", "save/meta", used)).status).toBe(200);
    });

    it("gives a code a new one, for the same saves, and the old one stops working", async () => {
        const old = await newAccount();
        await put(old, 0, saveText({ runs: 9 }));
        const rotated = await request("POST", "account/code", old);
        const { code } = await rotated.json();
        expect(code).toMatch(/^(\w{4}-){5}\w{4}$/);
        expect(code).not.toBe(old);
        expect((await request("GET", "save", old)).status).toBe(401);
        expect(await (await request("GET", "save/meta", code)).json()).toMatchObject({
            revision: 1,
            summary: { runs: 9 },
        });
        env.ACCOUNT_LIMITER = { limit: async () => ({ success: false }) };
        expect((await request("POST", "account/code", code)).status).toBe(429);
        // A deleted code can't get a new one
        env.ACCOUNT_LIMITER = { limit: async () => ({ success: true }) };
        await request("DELETE", "account", code);
        expect((await request("POST", "account/code", code)).status).toBe(410);
    });

    it("caps the day's deletes, restores and new codes, and limits them per address", async () => {
        const code = await newAccount();
        await put(code, 0);
        env.MAX_ACCOUNT_CHANGES_PER_DAY = "2";
        expect((await request("DELETE", "account", code)).status).toBe(200);
        expect((await request("POST", "account/restore", code)).status).toBe(200);
        // Taking turns at them stops writing once the day's are used up
        const capped = await request("DELETE", "account", code);
        expect(capped.status).toBe(503);
        expect(await capped.json()).toEqual({ error: "No more changes to cloud saves today" });
        expect((await request("POST", "account/code", code)).status).toBe(503);
        expect(db.prepare("SELECT deleted_at FROM accounts").get()!.deleted_at).toBeNull();
        expect((await request("GET", "save/meta", code)).status).toBe(200);
        // Tomorrow they can again
        clock = now + DAY;
        const rotated = await request("POST", "account/code", code);
        expect(rotated.status).toBe(200);
        const { code: next } = await rotated.json();
        expect((await request("DELETE", "account", next)).status).toBe(200);
        // Per address, as new codes are: a restore too
        env.ACCOUNT_LIMITER = { limit: async () => ({ success: false }) };
        expect((await request("POST", "account/restore", next)).status).toBe(429);
        env.ACCOUNT_LIMITER = { limit: async () => ({ success: true }) };
        expect((await request("POST", "account/restore", next)).status).toBe(503);
        clock = now + 2 * DAY;
        expect((await request("POST", "account/restore", next)).status).toBe(200);
        env.ACCOUNT_LIMITER = { limit: async () => ({ success: false }) };
        expect((await request("DELETE", "account", next)).status).toBe(429);
    });

    const houseKey = (n: number) => String(n).padStart(32, "k");
    const putHouse = (key: string, code = "A".repeat(40)) => request("PUT", "house", key, { code });

    it("puts a house up by its owner's key, and gives anyone its code and id only", async () => {
        const key = houseKey(1);
        const { id, guests } = await (await putHouse(key)).json();
        expect(id).toMatch(/^[0-9a-f]{24}$/);
        expect(guests).toBe(0);
        // As it is now, under the same id
        expect((await (await putHouse(key, "B".repeat(50))).json()).id).toBe(id);
        const { popular, neighbours } = await (await request("GET", "houses")).json();
        expect(popular).toEqual([]);
        expect(neighbours).toEqual([{ id, code: "B".repeat(50), guests: 0 }]);
        expect(JSON.stringify(db.prepare("SELECT * FROM houses").all())).not.toContain(key);
        // The same again writes nothing till it's a week old
        const intake = () => db.prepare("SELECT houses FROM daily_intake").all().at(-1)!.houses;
        expect(intake()).toBe(2);
        await putHouse(key, "B".repeat(50));
        expect(intake()).toBe(2);
        clock = now + 8 * DAY;
        await putHouse(key, "B".repeat(50));
        expect(intake()).toBe(1);
        expect((await request("GET", "house", houseKey(2))).status).toBe(404);
    });

    it("keeps a closed house closed, whoever has an older copy of its key", async () => {
        const key = houseKey(1);
        const { id } = await (await putHouse(key)).json();
        await request("POST", "house/rest", undefined, { id });
        // The same answer each time: one can be lost on its way
        for (let i = 0; i < 2; i++) {
            const shut = await request("DELETE", "house", key);
            expect(shut.status).toBe(200);
            expect(await shut.json()).toEqual({ closed: true, guests: 1 });
        }
        for (const response of [await putHouse(key), await request("GET", "house", key)]) {
            expect(response.status).toBe(410);
            expect(await response.json()).toMatchObject({ closed: true, guests: 1 });
        }
        expect(await (await request("GET", "houses")).json()).toEqual({
            popular: [],
            neighbours: [],
        });
        const rest = await request("POST", "house/rest", undefined, { id });
        expect(await rest.json()).toEqual({ counted: false });
        // What it was is gone, and shutting it wasn't one of the day's houses
        expect(db.prepare("SELECT code FROM houses").all()).toEqual([{ code: "" }]);
        expect(db.prepare("SELECT houses FROM daily_intake").all().at(-1)!.houses).toBe(1);
    });

    it("turns away what isn't a house's code, key or id", async () => {
        for (const code of ["", "short", "A".repeat(3201), "<b>not a code</b>", 5, undefined]) {
            expect((await request("PUT", "house", houseKey(1), { code })).status).toBe(400);
        }
        for (const key of [undefined, "nope", "k".repeat(33), "k".repeat(31) + "!"]) {
            expect((await request("PUT", "house", key, { code: "A".repeat(40) })).status).toBe(401);
        }
        for (const id of [undefined, 4, "' OR 1=1 --", "A".repeat(24)]) {
            expect((await request("POST", "house/rest", undefined, { id })).status).toBe(400);
        }
        expect(count("houses")).toBe(0);
    });

    it("counts a house's guests, so many a day, for its owner to be paid for", async () => {
        env.MAX_GUESTS_PER_HOUSE_PER_DAY = "2";
        const key = houseKey(1);
        const { id } = await (await putHouse(key)).json();
        const rest = async (house = id) =>
            (await (await request("POST", "house/rest", undefined, { id: house })).json()).counted;
        expect([await rest(), await rest(), await rest()]).toEqual([true, true, false]);
        expect(await rest("0".repeat(24))).toBe(false);
        clock = now + DAY;
        expect(await rest()).toBe(true);
        expect(await (await request("GET", "house", key)).json()).toEqual({ id, guests: 3 });
        // Changed, it keeps them
        expect(await (await putHouse(key, "C".repeat(40))).json()).toEqual({ id, guests: 3 });
        const { popular } = await (await request("GET", "houses")).json();
        expect(popular).toEqual([{ id, code: "C".repeat(40), guests: 3 }]);
        // Closing it says how many there were, for the last of the tips
        expect(await (await request("DELETE", "house", key)).json()).toEqual({
            closed: true,
            guests: 3,
        });
    });

    it("lists a dozen at random and the dozen most visited", async () => {
        for (let i = 0; i < 30; i++) {
            const { id } = await (await putHouse(houseKey(i))).json();
            for (let n = 0; n < i % 16; n++) {
                await request("POST", "house/rest", undefined, { id });
            }
        }
        const seen = new Set<string>();
        for (let i = 0; i < 40; i++) {
            const { popular, neighbours } = await (await request("GET", "houses")).json();
            expect(popular.map((h: any) => h.guests)).toEqual(
                [15, 14, 13, 13, 12, 12, 11, 11, 10, 10, 9, 9].slice(0, 12),
            );
            expect(new Set(neighbours.map((h: any) => h.id)).size).toBe(12);
            neighbours.forEach((h: any) => seen.add(h.id));
        }
        expect(seen.size).toBeGreaterThan(20);
    });

    it("caps the day's houses and guests, and limits each per address", async () => {
        env.MAX_HOUSES_PER_DAY = "2";
        env.MAX_HOUSE_GUESTS_PER_DAY = "1";
        const { id } = await (await putHouse(houseKey(1))).json();
        expect((await putHouse(houseKey(2))).status).toBe(200);
        expect((await putHouse(houseKey(3))).status).toBe(503);
        // Nor is one that's up changed
        expect((await putHouse(houseKey(1), "Z".repeat(40))).status).toBe(503);
        const rest = () => request("POST", "house/rest", undefined, { id });
        expect((await (await rest()).json()).counted).toBe(true);
        expect((await (await rest()).json()).counted).toBe(false);
        clock = now + DAY;
        expect((await putHouse(houseKey(3))).status).toBe(200);
        // On a count of their own: they don't use up the address's new sync codes
        const keys: string[] = [];
        env.ACCOUNT_LIMITER = {
            limit: async ({ key }: { key: string }) => (keys.push(key), { success: false }),
        };
        expect((await putHouse(houseKey(4))).status).toBe(429);
        expect((await rest()).status).toBe(429);
        expect(keys).toEqual(["house:unknown", "rest:unknown"]);
        // Taking a house down isn't held up
        expect((await request("DELETE", "house", houseKey(3))).status).toBe(200);
    });

    it("takes houses nobody's sent for a month off the list, with their guests kept", async () => {
        const { id } = await (await putHouse(houseKey(1))).json();
        await request("POST", "house/rest", undefined, { id });
        clock = now + 20 * DAY;
        await putHouse(houseKey(2));
        const listed = async () => {
            const { popular, neighbours } = await (await request("GET", "houses")).json();
            return [popular.length, neighbours.length];
        };
        expect(await listed()).toEqual([1, 2]);
        await prune(env, now + 31 * DAY);
        expect(await listed()).toEqual([0, 1]);
        expect((await (await request("GET", "house", houseKey(1))).json()).guests).toBe(1);
        // Back as it was once its owner's game sends it, though it's the same house
        expect((await (await putHouse(houseKey(1))).json()).guests).toBe(1);
        expect(await listed()).toEqual([1, 2]);
        // And gone altogether after half a year
        await prune(env, now + 202 * DAY);
        expect(count("houses")).toBe(0);
    });

    it("can be turned off", async () => {
        env.HOUSES = "off";
        expect((await request("GET", "houses")).status).toBe(404);
        expect((await putHouse(houseKey(3))).status).toBe(404);
        const health = await (await request("GET", "health")).json();
        expect(health.houses).toBeUndefined();
    });
});
