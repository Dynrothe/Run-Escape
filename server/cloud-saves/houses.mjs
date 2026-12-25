// The houses open to visitors: a list of house codes (src/game/core/houseCode.ts), each put up by
// its owner's game. Nothing here goes by a sync code: a house has a key of its own, which only its
// owner's save has.
//
// The Worker checks a code's shape only. The game reads each one strictly, and leaves out any it
// can't, so a newer game's houses need no redeploy.
import { HOUSE_CODE, HOUSE_KEY } from "./schema.mjs";

const DAY_MS = 86_400_000;
const utcDay = (time) => new Date(time).toISOString().slice(0, 10);
const dayOf = (time) => Math.floor(time / DAY_MS);

const DEFAULTS = {
    // Houses put up or changed, and rests taken, a day at most, whoever sends them. Each is above
    // what one address can send in a day at its rate limit (1,440).
    MAX_HOUSES_PER_DAY: 2000,
    MAX_HOUSE_GUESTS_PER_DAY: 2000,
    // Rests a house is credited with a day, which its owner's paid for
    MAX_GUESTS_PER_HOUSE_PER_DAY: 20,
    // A house its owner's game hasn't sent for this long is off the list, until it's sent again
    HOUSE_DAYS: 30,
    // And after this long it goes, with the count of its guests, as does one that was closed
    HOUSE_KEPT_DAYS: 180,
};
// A house's state: on the list, off it as nobody's looked in, or closed by its owner. One that's
// closed is kept for a while, so that an older copy of its owner's save can't open it again.
const OPEN = 0;
const AWAY = 1;
const CLOSED = 2;
// The game sends an open house again each time it's looked at. The same one again is only written
// this often, to keep it on the list.
const REFRESH_MS = 7 * DAY_MS;
// Houses in each half of the list
const LIST = 12;

const setting = (env, name) => {
    const n = Number(env[name] ?? DEFAULTS[name]);
    return Number.isInteger(n) && n >= 1 && n <= 10_000_000 ? n : DEFAULTS[name];
};

export const housesOpen = (env) => env.HOUSES !== "off";

const all = async (env, sql, ...args) =>
    (
        await env.DB.prepare(sql)
            .bind(...args)
            .all()
    ).results;

// Some of the most visited, and some at random: ids are a hash's, so the ones from a random id
// up are as good as any, and an index finds them without reading the rest
async function list(env) {
    const from = [...crypto.getRandomValues(new Uint8Array(12))]
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    const columns = "SELECT id, code, guests FROM houses";
    const [popular, after] = await Promise.all([
        all(env, `${columns} WHERE state = 0 AND guests > 0 ORDER BY guests DESC LIMIT ?`, LIST),
        all(env, `${columns} WHERE state = 0 AND id >= ? ORDER BY id LIMIT ?`, from, LIST),
    ]);
    const before =
        after.length < LIST
            ? await all(
                  env,
                  `${columns} WHERE state = 0 AND id < ? ORDER BY id LIMIT ?`,
                  from,
                  LIST - after.length,
              )
            : [];
    return { popular, neighbours: [...after, ...before] };
}

// What its owner's game is told of a house that's closed
const closed = (house) => ({ error: "Closed", closed: true, guests: house.guests });

// Puts the owner's house up, or as it is now. Undefined past the day's cap.
async function put(env, id, code, now) {
    const [current] = await all(
        env,
        "SELECT code, guests, updated_at, state FROM houses WHERE id = ?",
        id,
    );
    if (current?.state === CLOSED) return closed(current);
    if (current?.code === code && current.state === OPEN && now - current.updated_at < REFRESH_MS) {
        return { id, guests: current.guests };
    }
    const { meta } = await env.DB.prepare(
        `INSERT INTO houses (id, code, created_at, updated_at) SELECT ?, ?, ?, ?
        WHERE COALESCE((SELECT houses FROM daily_intake WHERE day = ?), 0) < ?
        ON CONFLICT(id) DO UPDATE SET code = excluded.code, updated_at = excluded.updated_at,
            state = 0
        WHERE state <> 2`,
    )
        .bind(id, code, now, now, utcDay(now), setting(env, "MAX_HOUSES_PER_DAY"))
        .run();
    return meta?.changes ? { id, guests: current?.guests ?? 0 } : undefined;
}

// A rest taken at a house: false once it's had its day's, or everyone has
async function rest(env, id, now) {
    const today = dayOf(now);
    const { meta } = await env.DB.prepare(
        `UPDATE houses SET guests = guests + 1,
            guests_today = CASE WHEN guests_day = ? THEN guests_today + 1 ELSE 1 END,
            guests_day = ?
        WHERE id = ? AND state = 0 AND (guests_day <> ? OR guests_today < ?)
        AND COALESCE((SELECT guests FROM daily_intake WHERE day = ?), 0) < ?`,
    )
        .bind(
            today,
            today,
            id,
            today,
            setting(env, "MAX_GUESTS_PER_HOUSE_PER_DAY"),
            utcDay(now),
            setting(env, "MAX_HOUSE_GUESTS_PER_DAY"),
        )
        .run();
    return Boolean(meta?.changes);
}

// A request to /v1/house, /v1/house/rest or /v1/houses, past the checks every request gets
export async function handleHouses({ request, env, now, path, respond, limit, ip, tools }) {
    if (path === "/v1/houses") return respond(await list(env));
    const readJson = async () => {
        if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") {
            return undefined;
        }
        try {
            return await tools.readBody(request);
        } catch {
            return undefined;
        }
    };
    if (path === "/v1/house/rest") {
        const id = (await readJson())?.id;
        if (typeof id !== "string" || !/^[0-9a-f]{24}$/.test(id)) {
            return respond({ error: "Not a house" }, 400);
        }
        // The game lets a player rest once a day
        if (!(await limit(env.ACCOUNT_LIMITER, `rest:${ip}`))) {
            return respond({ error: "Too many requests" }, 429);
        }
        return respond({ counted: await rest(env, id, now) });
    }
    const header = request.headers.get("Authorization") ?? "";
    const key = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!HOUSE_KEY.test(key)) return respond({ error: "Not a house's key" }, 401);
    const id = (await tools.sha256(key)).slice(0, 24);
    if (request.method === "GET") {
        const [house] = await all(env, "SELECT guests, state FROM houses WHERE id = ?", id);
        if (!house) return respond({ error: "Not open" }, 404);
        return house.state === CLOSED
            ? respond(closed(house), 410)
            : respond({ id, guests: house.guests });
    }
    if (request.method === "DELETE") {
        // The same answer however often it's asked, as one can be lost on its way
        const [house] = await all(
            env,
            `UPDATE houses SET state = ${CLOSED}, code = '', updated_at = ? WHERE id = ?
            RETURNING guests`,
            now,
            id,
        );
        return respond({ closed: true, guests: house?.guests ?? 0 });
    }
    const code = (await readJson())?.code;
    if (typeof code !== "string" || !HOUSE_CODE.test(code)) {
        return respond({ error: "Not a house" }, 400);
    }
    if (!(await limit(env.ACCOUNT_LIMITER, `house:${ip}`))) {
        return respond({ error: "Too many requests" }, 429);
    }
    const house = await put(env, id, code, now);
    if (!house) return respond({ error: "No more houses today" }, 503);
    return respond(house, house.closed ? 410 : 200);
}

export async function pruneHouses(env, now) {
    const before = (name) => now - setting(env, name) * DAY_MS;
    await env.DB.batch([
        env.DB.prepare(
            `UPDATE houses SET state = ${AWAY} WHERE state = ${OPEN} AND updated_at < ?`,
        ).bind(before("HOUSE_DAYS")),
        env.DB.prepare("DELETE FROM houses WHERE updated_at < ?").bind(before("HOUSE_KEPT_DAYS")),
    ]);
}
