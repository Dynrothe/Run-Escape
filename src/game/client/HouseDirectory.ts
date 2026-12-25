import { HOUSE_TIP } from "../content/house";
import { SharedHouse, decodeHouse, encodeHouse } from "../core/houseCode";
import type { SaveData } from "../core/save";
import { REQUEST_TIMEOUT_MS } from "./CloudSave";

// The houses open to visitors: a list the cloud-save Worker keeps (server/cloud-saves/houses.mjs).
// Yours is only on it if you open it, under a key only your save has, and all it says is the house
// code. A game with no Worker, or one that doesn't keep a list, has codes, links and show houses.

// A house on the list
export type ListedHouse = { id: string; shared: SharedHouse; guests: number };

export type HouseDirectoryView = {
    // The Worker keeps a list
    available: boolean;
    working: boolean;
    // The last request didn't get through, or was turned away
    problem?: "offline" | "busy";
    popular: ListedHouse[];
    neighbours: ListedHouse[];
    // Everyone who's rested at yours, while it's open
    guests?: number;
};

export type HouseDirectoryHost = {
    save(): SaveData;
    // Whether this tab's writing the save: a key or tips it couldn't keep would be lost
    canWrite(): boolean;
    // Your house as others see it
    shared(): SharedHouse | undefined;
    persist(): void;
    onView(view: HouseDirectoryView): void;
    // Guests have left tips, already in the save
    onTips(guests: number, coins: number): void;
};

// The most guests paid for at once, whatever the Worker says: more than it credits in a month
const MAX_GUESTS_PAID = 1000;
const HOUSE_ID = /^[0-9a-f]{24}$/;
// Answers that say the house wasn't put up. Any other, or none, leaves it to the next look.
const REFUSED = [400, 401, 404, 413, 429, 503];

export function newHouseKey(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    return btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, "-")
        .replace(/\//g, "_");
}

const count = (n: unknown): number | undefined =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : undefined;

const readId = (answer: any): string | undefined =>
    typeof answer?.id === "string" ? answer.id : undefined;

// The houses in an answer that this game can read. Another player's game sent each.
export function readHouses(raw: unknown): ListedHouse[] {
    if (!Array.isArray(raw)) {
        return [];
    }
    return raw.slice(0, 50).flatMap((house) => {
        const { id, code, guests } = (house ?? {}) as Record<string, unknown>;
        const shared = typeof code === "string" ? decodeHouse(code) : undefined;
        return typeof id === "string" && HOUSE_ID.test(id) && shared
            ? [{ id, shared, guests: count(guests) ?? 0 }]
            : [];
    });
}

export class HouseDirectory {
    private view: HouseDirectoryView = {
        available: false,
        working: false,
        popular: [],
        neighbours: [],
    };
    private started?: Promise<void>;
    // One request at a time
    private queue: Promise<void> = Promise.resolve();
    // What the list has of yours, as this game last sent it, and its id there
    private sent?: string;
    private ownId?: string;

    constructor(
        readonly url: string,
        private readonly host: HouseDirectoryHost,
        private readonly fetcher: typeof fetch = (...args) => fetch(...args),
    ) {}

    // The House screen's open: finds out whether there's a list, sends your house if it's changed,
    // and banks what guests have left
    async open(): Promise<void> {
        this.started ??= this.start();
        await this.started;
        if (this.view.available) {
            await this.sync();
        }
    }

    private async start(): Promise<void> {
        try {
            const { data } = await this.call("GET", "health");
            this.update({ available: data?.houses === true });
        } catch {
            // Tried again the next time the screen's opened
            this.started = undefined;
        }
    }

    // Some of the most visited, and some at random
    refresh(): Promise<void> {
        return this.run(async () => {
            const { status, data } = await this.call("GET", "houses");
            if (!this.took(status)) {
                return;
            }
            const others = (raw: unknown) =>
                readHouses(raw).filter((house) => house.id !== this.ownId);
            const popular = others(data?.popular);
            const shown = new Set(popular.map((house) => house.id));
            this.update({
                popular,
                neighbours: others(data?.neighbours).filter((house) => !shown.has(house.id)),
            });
        });
    }

    // Opens your house to visitors
    list(): Promise<void> {
        return this.run(async () => {
            if (this.host.save().house?.listed?.closing) {
                await this.close();
            }
            const { house } = this.host.save();
            if (!house || house.listed || !this.host.canWrite()) {
                return;
            }
            // In the save before it's sent: with the answer lost, the house could be on the list
            // under a key nobody has. A look later on settles it either way.
            const key = newHouseKey();
            house.listed = { key, tips: 0 };
            this.host.persist();
            const answer = await this.send(key);
            if (answer.guests !== undefined) {
                this.bank(key, answer.guests);
            } else if (REFUSED.includes(answer.status)) {
                this.drop(key);
            }
        });
    }

    // Shuts it, with the last of its tips
    unlist(): Promise<void> {
        return this.run(async () => {
            const listed = this.host.save().house?.listed;
            if (!listed || !this.host.canWrite()) {
                return;
            }
            // Meant to be shut from now on, however long the list takes to hear of it
            listed.closing = true;
            this.host.persist();
            this.update({ guests: undefined });
            await this.close();
        });
    }

    // Yours as it is now, if it's open and it's changed, and the tips from it either way
    sync(): Promise<void> {
        const listed = this.host.save().house?.listed;
        if (!listed || !this.view.available) {
            return Promise.resolve();
        }
        return this.run(async () => {
            const now = this.host.save().house?.listed;
            if (!now || !this.host.canWrite()) {
                return;
            }
            const { key } = now;
            if (now.closing) {
                await this.close();
                return;
            }
            const shared = this.host.shared();
            if (shared && encodeHouse(shared) !== this.sent) {
                const { guests } = await this.send(key);
                if (guests !== undefined) {
                    this.bank(key, guests);
                    return;
                }
                // Changed twice in a minute: it goes the next time, and nobody has to know
                if (this.view.problem === "busy") {
                    this.update({ problem: undefined });
                }
            }
            if (this.host.save().house?.listed?.key !== key) {
                return;
            }
            const { status, data } = await this.call("GET", "house", key);
            if (status === 404) {
                // Gone, for nobody having looked in for months: up it goes again
                this.sent = undefined;
                this.bank(key, (await this.send(key)).guests);
            } else if (!this.wasClosed(key, status, data) && this.took(status)) {
                this.ownId = readId(data);
                this.bank(key, count(data?.guests));
            }
        });
    }

    // Takes a house that's to be shut off the list. The answer's the same each time it's asked.
    private async close(): Promise<void> {
        const listed = this.host.save().house?.listed;
        if (!listed?.closing || !this.host.canWrite()) {
            return;
        }
        const { status, data } = await this.call("DELETE", "house", listed.key);
        if (this.took(status)) {
            this.bank(listed.key, count(data?.guests));
            this.drop(listed.key);
        }
    }

    // Whether an answer says the house was shut: this save's an older copy of one that did it, or
    // another device's. It has its last tips, and isn't open here either.
    private wasClosed(key: string, status: number, data: any): boolean {
        if (status !== 410) {
            return false;
        }
        this.update({ problem: undefined });
        this.bank(key, count(data?.guests));
        this.drop(key);
        return true;
    }

    // The house isn't on the list any more. A save imported meanwhile has a listing of its own.
    private drop(key: string): void {
        const { house } = this.host.save();
        if (house?.listed?.key === key) {
            delete house.listed;
            this.host.persist();
        }
        this.sent = undefined;
        this.ownId = undefined;
        this.update({ guests: undefined });
    }

    // A rest taken at a house on the list: its owner's paid for it
    async rested(id: string): Promise<void> {
        try {
            await this.call("POST", "house/rest", undefined, { id });
        } catch {
            // The rest's still yours
        }
    }

    // Puts the house on the list. How many guests it's had there, or undefined if it wasn't put up.
    private async send(key: string): Promise<{ status: number; guests?: number }> {
        const shared = this.host.shared();
        if (!shared) {
            return { status: 0 };
        }
        const code = encodeHouse(shared);
        const { status, data } = await this.call("PUT", "house", key, { code });
        if (this.wasClosed(key, status, data) || !this.took(status)) {
            return { status };
        }
        this.sent = code;
        this.ownId = readId(data);
        return { status, guests: count(data?.guests) ?? 0 };
    }

    // Pays you for the guests since last time. The Worker only counts them: a save knows how many
    // it's been paid for, so an answer that's lost loses nothing.
    private bank(key: string, guests: number | undefined): void {
        const save = this.host.save();
        const listed = save.house?.listed;
        if (guests === undefined || listed?.key !== key) {
            return;
        }
        // Fewer than before: it went from the list, and is up there again from none
        const paid = Math.min(Math.max(0, guests - listed.tips), MAX_GUESTS_PAID);
        if (guests !== listed.tips) {
            listed.tips = guests;
            save.coins += paid * HOUSE_TIP;
            this.host.persist();
        }
        this.update({ guests });
        if (paid > 0) {
            this.host.onTips(paid, paid * HOUSE_TIP);
        }
    }

    // Whether a request was done, or why not
    private took(status: number): boolean {
        const ok = status === 200;
        this.update({ problem: ok ? undefined : status === 429 ? "busy" : "offline" });
        return ok;
    }

    private update(changes: Partial<HouseDirectoryView>): void {
        this.view = { ...this.view, ...changes };
        this.host.onView(this.view);
    }

    private run(task: () => Promise<void>): Promise<void> {
        const next = this.queue.then(async () => {
            this.update({ working: true });
            try {
                await task();
            } catch (e) {
                console.warn("The list of houses couldn't be reached", e);
                this.update({ problem: "offline" });
            }
            this.update({ working: false });
        });
        this.queue = next;
        return next;
    }

    private async call(
        method: string,
        path: string,
        key?: string,
        body?: unknown,
    ): Promise<{ status: number; data: any }> {
        const timeout = new AbortController();
        const timer = setTimeout(() => timeout.abort(), REQUEST_TIMEOUT_MS);
        try {
            const response = await this.fetcher(`${this.url}/v1/${path}`, {
                method,
                cache: "no-store",
                credentials: "omit",
                headers: {
                    ...(key && { Authorization: `Bearer ${key}` }),
                    ...(body !== undefined && { "Content-Type": "application/json" }),
                },
                body: body === undefined ? undefined : JSON.stringify(body),
                signal: timeout.signal,
            });
            const data = await response.json().catch(() => undefined);
            return { status: response.status, data };
        } finally {
            clearTimeout(timer);
        }
    }
}
