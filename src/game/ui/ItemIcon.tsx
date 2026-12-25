import { useEffect, useState } from "react";

import {
    ICON_HEIGHT,
    ICON_WIDTH,
    ItemIcon as ItemIconData,
    ItemIconInput,
    ItemIconLoader,
    ItemIconRequest,
    MAX_ICON_SCALE,
    STANDING_LOC,
} from "../../mapviewer/worker/ItemIconLoader";
import {
    HEAD_SIZE,
    NpcHead as NpcHeadData,
    NpcHeadInput,
    NpcHeadLoader,
    NpcHeadRequest,
} from "../../mapviewer/worker/NpcHeadLoader";
import { RenderDataWorkerPool } from "../../mapviewer/worker/RenderDataWorkerPool";
import {
    SpriteDataInput,
    SpriteDataLoader,
    SpriteImage,
} from "../../mapviewer/worker/SpriteDataLoader";
import { pixelRatio } from "../../util/DeviceUtil";

// A failed batch is tried again after this long, a second longer each time,
// this many times in a row
const ICON_RETRIES = 3;
const ICON_RETRY_MS = 1000;

// An interface sprite to draw: padded out to an item icon (no frame), or one
// frame of it at its own size (a flag)
type SpriteRequest = { id: number; frame?: number };

// Item icons are drawn in a worker from the item's model and kept as data
// URLs. Requests made in the same frame go to the worker together. Some icons
// are interface sprites instead (Piety's prayer icon), padded out to an item
// icon's size so they line up with the rest. A frame of a sprite (a flag) is
// kept at its own size.
export class IconCache {
    private workerPool?: RenderDataWorkerPool;
    private readonly urls = new Map<string, string>();
    private readonly waiting = new Map<string, ((url: string) => void)[]>();
    private queued: ItemIconRequest[] = [];
    private queuedSprites: SpriteRequest[] = [];
    private queuedHeads: NpcHeadRequest[] = [];
    private flushScheduled = false;
    // Batches that failed in a row, for how long to wait before trying again
    private failures = 0;

    setWorkerPool(workerPool: RenderDataWorkerPool): void {
        this.workerPool = workerPool;
        this.scheduleFlush();
    }

    // Coins and other stackables have a model per stack size, the customisable max cape an
    // icon for each set of colours (recolors), and a large drawing (scale) is its own
    static key(objId: number, count: number, recolors?: readonly number[], scale = 1): string {
        const repaint = recolors && recolors.length > 0 ? `:${recolors.join(",")}` : "";
        return `${objId}:${count}${repaint}` + (scale === 1 ? "" : `@${scale}`);
    }

    static spriteKey(spriteId: number): string {
        return `sprite:${spriteId}`;
    }

    // A portrait's framing is part of the key: two enemies can share an NPC, framed differently
    static headKey({ npcId, portrait }: NpcHeadRequest): string {
        return portrait ? `head:${npcId}:${JSON.stringify(portrait)}` : `head:${npcId}`;
    }

    static frameKey(spriteId: number, frame: number): string {
        return `frame:${spriteId}:${frame}`;
    }

    private static requestKey({ id, frame }: SpriteRequest): string {
        return frame === undefined ? IconCache.spriteKey(id) : IconCache.frameKey(id, frame);
    }

    get(objId: number, count: number, recolors?: readonly number[], scale = 1): string | undefined {
        return this.urls.get(IconCache.key(objId, count, recolors, scale));
    }

    // "" for a sprite the cache hasn't got
    getSprite(spriteId: number): string | undefined {
        return this.urls.get(IconCache.spriteKey(spriteId));
    }

    // "" for a frame the cache hasn't got
    getFrame(spriteId: number, frame: number): string | undefined {
        return this.urls.get(IconCache.frameKey(spriteId, frame));
    }

    // "" for an NPC with no model
    getHead(request: NpcHeadRequest): string | undefined {
        return this.urls.get(IconCache.headKey(request));
    }

    requestHead(request: NpcHeadRequest, callback: (url: string) => void): void {
        if (this.wait(IconCache.headKey(request), callback)) {
            this.queuedHeads.push(request);
            this.scheduleFlush();
        }
    }

    request(
        objId: number,
        count: number,
        callback: (url: string) => void,
        recolors?: readonly number[],
        scale = 1,
    ): void {
        if (this.wait(IconCache.key(objId, count, recolors, scale), callback)) {
            const repaint = recolors && recolors.length > 0 ? { recolors: [...recolors] } : {};
            this.queued.push({ objId, count, scale, ...repaint });
            this.scheduleFlush();
        }
    }

    requestSprite(spriteId: number, callback: (url: string) => void): void {
        this.queueSprite({ id: spriteId }, callback);
    }

    requestFrame(spriteId: number, frame: number, callback: (url: string) => void): void {
        this.queueSprite({ id: spriteId, frame }, callback);
    }

    private queueSprite(request: SpriteRequest, callback: (url: string) => void): void {
        if (this.wait(IconCache.requestKey(request), callback)) {
            this.queuedSprites.push(request);
            this.scheduleFlush();
        }
    }

    // Calls back now if the icon is drawn already. Otherwise whether it still
    // has to be asked for (it hasn't been yet).
    private wait(key: string, callback: (url: string) => void): boolean {
        const url = this.urls.get(key);
        if (url !== undefined) {
            callback(url);
            return false;
        }
        const callbacks = this.waiting.get(key);
        if (callbacks) {
            callbacks.push(callback);
            return false;
        }
        this.waiting.set(key, [callback]);
        return true;
    }

    private resolve(key: string, url: string): void {
        this.urls.set(key, url);
        for (const callback of this.waiting.get(key) ?? []) {
            callback(url);
        }
        this.waiting.delete(key);
    }

    private scheduleFlush(): void {
        if (
            this.flushScheduled ||
            !this.workerPool ||
            (this.queued.length === 0 &&
                this.queuedSprites.length === 0 &&
                this.queuedHeads.length === 0)
        ) {
            return;
        }
        this.flushScheduled = true;
        setTimeout(() => this.flush(), 0);
    }

    private async flush(): Promise<void> {
        this.flushScheduled = false;
        const workerPool = this.workerPool;
        if (!workerPool) {
            return;
        }
        const requests = this.queued;
        this.queued = [];
        const spriteRequests = this.queuedSprites;
        this.queuedSprites = [];
        const headRequests = this.queuedHeads;
        this.queuedHeads = [];
        let icons: ItemIconData[];
        let sprites: SpriteImage[];
        let heads: NpcHeadData[];
        try {
            [icons, sprites, heads] = await Promise.all([
                requests.length > 0
                    ? workerPool.queueLoad<ItemIconInput, ItemIconData[], ItemIconLoader>(
                          new ItemIconLoader(),
                          { requests },
                      )
                    : [],
                spriteRequests.length > 0
                    ? workerPool.queueLoad<SpriteDataInput, SpriteImage[], SpriteDataLoader>(
                          new SpriteDataLoader(),
                          {
                              spriteIds: spriteRequests.map((request) => request.id),
                              frames: spriteRequests.map((request) => request.frame ?? 0),
                          },
                      )
                    : [],
                headRequests.length > 0
                    ? workerPool.queueLoad<NpcHeadInput, NpcHeadData[], NpcHeadLoader>(
                          new NpcHeadLoader(),
                          { heads: headRequests },
                      )
                    : [],
            ]);
        } catch (e) {
            // Nothing's left waiting on this batch (a worker that failed), so
            // the next render asks for its icons again; and the icons on
            // screen now are asked for again in a moment, a few times, so they
            // don't stay blank until something redraws them
            console.error("Loading icons failed", e);
            const again: (() => void)[] = [];
            for (const { objId, count, recolors, scale } of requests) {
                const key = IconCache.key(objId, count, recolors, scale);
                const callbacks = this.waiting.get(key) ?? [];
                this.waiting.delete(key);
                again.push(() =>
                    callbacks.forEach((cb) => this.request(objId, count, cb, recolors, scale)),
                );
            }
            for (const request of spriteRequests) {
                const key = IconCache.requestKey(request);
                const callbacks = this.waiting.get(key) ?? [];
                this.waiting.delete(key);
                again.push(() => callbacks.forEach((cb) => this.queueSprite(request, cb)));
            }
            for (const request of headRequests) {
                const key = IconCache.headKey(request);
                const callbacks = this.waiting.get(key) ?? [];
                this.waiting.delete(key);
                again.push(() => callbacks.forEach((cb) => this.requestHead(request, cb)));
            }
            if (this.failures < ICON_RETRIES) {
                this.failures++;
                setTimeout(() => again.forEach((retry) => retry()), ICON_RETRY_MS * this.failures);
            }
            return;
        }
        this.failures = 0;
        for (const icon of icons) {
            const scale = icon.scale ?? 1;
            this.resolve(
                IconCache.key(icon.objId, icon.count, icon.recolors, scale),
                toDataUrl(icon.pixels, ICON_WIDTH * scale, ICON_HEIGHT * scale),
            );
        }
        // The worker answers in the order it was asked
        heads.forEach((head, i) => {
            const empty = head.pixels.every((pixel) => pixel === 0);
            this.resolve(
                IconCache.headKey(headRequests[i]),
                empty ? "" : toDataUrl(head.pixels, HEAD_SIZE, HEAD_SIZE),
            );
        });
        // The worker answers in the order it was asked
        sprites.forEach((sprite, i) => {
            const request = spriteRequests[i];
            this.resolve(
                IconCache.requestKey(request),
                request.frame === undefined ? spriteToDataUrl(sprite) : frameToDataUrl(sprite),
            );
        });
    }
}

function toDataUrl(argb: Int32Array, width = ICON_WIDTH, height = ICON_HEIGHT): string {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(width, height);
    for (let i = 0; i < argb.length; i++) {
        const pixel = argb[i];
        image.data[i * 4] = (pixel >> 16) & 0xff;
        image.data[i * 4 + 1] = (pixel >> 8) & 0xff;
        image.data[i * 4 + 2] = pixel & 0xff;
        image.data[i * 4 + 3] = (pixel >>> 24) & 0xff;
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL();
}

// An interface sprite in the middle of an item icon sized canvas, or "" for one
// the cache hasn't got, so that the item's shown instead
function spriteToDataUrl(sprite: SpriteImage): string {
    if (sprite.width <= 0 || sprite.height <= 0) {
        return "";
    }
    const argb = new Int32Array(ICON_WIDTH * ICON_HEIGHT);
    const offsetX = Math.floor((ICON_WIDTH - sprite.width) / 2);
    const offsetY = Math.floor((ICON_HEIGHT - sprite.height) / 2);
    for (let y = 0; y < sprite.height; y++) {
        for (let x = 0; x < sprite.width; x++) {
            const toX = x + offsetX;
            const toY = y + offsetY;
            if (toX >= 0 && toX < ICON_WIDTH && toY >= 0 && toY < ICON_HEIGHT) {
                argb[toX + toY * ICON_WIDTH] = sprite.pixels[x + y * sprite.width];
            }
        }
    }
    return toDataUrl(argb);
}

// A sprite's frame as it is, or "" for one the cache hasn't got
function frameToDataUrl(sprite: SpriteImage): string {
    return sprite.width > 0 && sprite.height > 0
        ? toDataUrl(sprite.pixels, sprite.width, sprite.height)
        : "";
}

export const iconCache = new IconCache();

// The stack model shown for a coin amount, like the client's
function coinStackCount(count: number): number {
    if (count >= 10000) return 10000;
    if (count >= 1000) return 1000;
    if (count >= 250) return 250;
    if (count >= 100) return 100;
    if (count >= 25) return 25;
    if (count >= 5) return 5;
    return Math.max(count, 1);
}

type Props = (
    | {
          objId: number;
          // An interface sprite to show instead of the item (Piety's prayer
          // icon), unless the cache hasn't got it
          spriteId?: number;
      }
    // A sprite on its own (an empty gear slot's), or nothing if the cache
    // hasn't got it
    | { objId?: undefined; spriteId: number }
    // A loc's model from above (a floor symbol), drawn as an item is, or `standing`, as you'd see it
    // in a room
    | { objId?: undefined; spriteId?: undefined; locId: number; standing?: boolean }
) & {
    // Display height in pixels (icons are 36x32)
    size?: number;
    count?: number;
    // Colours repainted on the item, as pairs of from and to: the customisable max cape's
    recolors?: readonly number[];
    // Drawn from the item's model at the size it's shown (a card's picture), smooth, rather than
    // the client's small icon blown up. Not for a sprite or a floor symbol, which stay as they are.
    large?: boolean;
};

export function ItemIcon(props: Props): JSX.Element {
    const { spriteId, size = 32, count = 1, recolors, large = false } = props;
    // A loc's icon goes through as a negative item (ItemIconLoader.renderLocIcon)
    const objId = "locId" in props ? -props.locId : props.objId;
    const standing = "locId" in props && props.standing === true;
    const stack = standing ? STANDING_LOC : objId === 995 ? coinStackCount(count) : 1;
    const sprite =
        spriteId !== undefined && (objId === undefined || iconCache.getSprite(spriteId) !== "")
            ? spriteId
            : undefined;
    // A large drawing's scale: enough for the screen's pixels at the size it's shown
    const scale =
        large && sprite === undefined && (standing || objId! >= 0)
            ? Math.max(1, Math.min(MAX_ICON_SCALE, Math.ceil((size * pixelRatio) / ICON_HEIGHT)))
            : 1;
    const key =
        sprite !== undefined
            ? IconCache.spriteKey(sprite)
            : IconCache.key(objId!, stack, recolors, scale);
    const cached = (): string | undefined =>
        sprite !== undefined
            ? iconCache.getSprite(sprite)
            : iconCache.get(objId!, stack, recolors, scale);
    const [loaded, setLoaded] = useState(() => ({ key, url: cached() }));
    // When the item changes (a reroll), never the last item's icon while the
    // new one is drawn
    const previousCoin =
        key.startsWith("995:") && loaded.key.startsWith("995:") ? loaded.url : undefined;
    const url = loaded.key === key ? loaded.url : (cached() ?? previousCoin);
    useEffect(() => {
        let cancelled = false;
        const callback = (url: string) => {
            if (!cancelled) {
                setLoaded({ key, url });
            }
        };
        if (sprite !== undefined) {
            iconCache.requestSprite(sprite, callback);
        } else {
            iconCache.request(objId!, stack, callback, recolors, scale);
        }
        return () => {
            cancelled = true;
        };
        // (recolors goes by the key, which has them in it)
    }, [key, objId, stack, sprite, scale]);
    const width = Math.round((size * ICON_WIDTH) / ICON_HEIGHT);
    // Nearest neighbour keeps the client's crisp pixels when scaling up, but
    // scaling down that way drops whole rows and columns (and with them bits of
    // the outline), so icons shown smaller than they are get smoothed instead
    const smooth = scale > 1 || size * pixelRatio < ICON_HEIGHT;
    return url ? (
        <img
            className={smooth ? "ui-icon ui-icon-smooth" : "ui-icon"}
            src={url}
            width={width}
            height={size}
            alt=""
            draggable={false}
        />
    ) : (
        <span className="ui-icon" style={{ width, height: size, display: "inline-block" }} />
    );
}

// An NPC's chathead, drawn in a worker as the icons are, in a portrait's framing if it has one
// (EnemyHead's). Nothing at all for one with no model.
export function NpcHead({
    npcId,
    portrait,
    size = 48,
}: NpcHeadRequest & { size?: number }): JSX.Element {
    const key = IconCache.headKey({ npcId, portrait });
    const [loaded, setLoaded] = useState(() => ({
        key,
        url: iconCache.getHead({ npcId, portrait }),
    }));
    const url = loaded.key === key ? loaded.url : iconCache.getHead({ npcId, portrait });
    useEffect(() => {
        let cancelled = false;
        iconCache.requestHead({ npcId, portrait }, (url) => {
            if (!cancelled) {
                setLoaded({ key, url });
            }
        });
        return () => {
            cancelled = true;
        };
        // The key stands for the portrait, which can be a new object each render
    }, [key]);
    return url ? (
        <img
            className="ui-icon ui-npc-head"
            src={url}
            width={size}
            height={size}
            alt=""
            draggable={false}
        />
    ) : (
        <span
            className="ui-npc-head"
            style={{ width: size, height: size, display: "inline-block" }}
        />
    );
}
