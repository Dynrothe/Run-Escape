// The pure part of sprite mode (ActorSprites.ts): which way a sprite's baked, what it's kept
// under, how big its cell is and where in the atlas that goes. Nothing here touches the GPU.

// Sprite mode's settings (GameWebGLRenderer.setActorSprites)
export type ActorSpriteSettings = {
    // A sprite's resolution, in its texels a tile, whatever the zoom: low is chunky
    texelsPerTile: number;
    // How many ways round a sprite can face, relative to the camera (8 is the usual)
    directions: number;
    // The atlas's side in texels (default 2048), and how many sprites are baked a frame at most
    // (default 24); what's past that is drawn as a model that frame
    atlasSize?: number;
    bakesPerFrame?: number;
    // How many samples a side each texel's made from (1 to 4, default 3): at 1 a leg thinner
    // than a texel comes and goes, with more it's kept
    samples?: number;
    // A rim a texel wide round each sprite's solid part, in this colour (0xRRGGBB); none
    // unless it's given
    rimColor?: number;
};

// Sprite mode's usual look, as Settings turns it on
export const DEFAULT_SPRITES: ActorSpriteSettings = { texelsPerTile: 24, directions: 8 };

export const DEFAULT_ATLAS_SIZE = 2048;
export const DEFAULT_BAKES_PER_FRAME = 24;
// The most a frame can bake: one row of the bake's actor data texture (512 texels, 5 a bake)
export const MAX_BAKES_PER_FRAME = 96;
export const DEFAULT_SAMPLES = 3;
export const MAX_SAMPLES = 4;
// The side of what a sprite's baked into before it's brought down to its cell: a cell's as big
// as this at most, and what's bigger is drawn as a model
export const SCRATCH_SIZE = 1024;

// Camera pitch (RS units, -512 to 512) is baked in steps of this
export const PITCH_STEP = 16;
const PITCH_BUCKETS = 1024 / PITCH_STEP + 1;

// An actor's scale is baked in steps of an eighth of a doubling, from 1/16 to 16, so that a
// sprite's texels are the same size whatever its scale (within 5%)
const SCALE_STEPS = 8;
const SCALE_RANGE = 4 * SCALE_STEPS;
export const SCALE_BUCKETS = SCALE_RANGE * 2 + 1;

// Tiles added round a frame's bounds for rounding
export const SPRITE_MARGIN = 0.06;
// And to the depth it's baked over, either way: for the depth nudge in actor.vert.glsl, and the
// layers a player's faces are drawn in, each nearer the camera than the last (its MAX_LAYER
// times ActorRenderer's LAYER_DEPTH), which would otherwise be cut off at the near plane
export const DEPTH_MARGIN = 0.25;

// Which of `directions` ways round an actor faces, seen from the camera: 0 is facing as the
// model is baked with yaw 0 from a camera facing north (yaw 1024). The view of a model turned
// by yaw from a camera at cameraYaw is the view of it turned by yaw - cameraYaw + 1024 from one
// at 1024, which is what a bake uses.
export function yawBucket(yaw: number, cameraYaw: number, directions: number): number {
    const relative = (((Math.round(yaw - cameraYaw + 1024) % 2048) + 2048) % 2048) / 2048;
    return Math.round(relative * directions) % directions;
}

// The yaw (RS units, 0-2047) a bucket's sprite is baked with, from a camera at yaw 1024
export function bucketYaw(bucket: number, directions: number): number {
    return Math.round((bucket * 2048) / directions) & 2047;
}

// The step of camera pitch a sprite's baked at, and that step's pitch
export function pitchBucket(pitch: number): number {
    const clamped = Math.max(-512, Math.min(512, pitch));
    return Math.round((clamped + 512) / PITCH_STEP);
}

export function bucketPitch(bucket: number): number {
    return bucket * PITCH_STEP - 512;
}

// The step of scale a sprite's baked at, and that step's scale
export function scaleBucket(scale: number): number {
    const steps = Math.round(Math.log2(Math.max(scale, 1e-6)) * SCALE_STEPS);
    return Math.max(-SCALE_RANGE, Math.min(SCALE_RANGE, steps)) + SCALE_RANGE;
}

export function bucketScale(bucket: number): number {
    return Math.pow(2, (bucket - SCALE_RANGE) / SCALE_STEPS);
}

// What a frame's sprite is kept under, among one animation's (whose frame ranges are the
// outer key, ActorSprites)
export function spriteKey(
    frame: number,
    yawBucketIndex: number,
    pitchBucketIndex: number,
    scaleBucketIndex: number,
    directions: number,
): number {
    return (
        ((frame * PITCH_BUCKETS + pitchBucketIndex) * SCALE_BUCKETS + scaleBucketIndex) *
            directions +
        yawBucketIndex
    );
}

// How the bake's view takes a model in, whichever way it's turned: along each of the view's
// axes (x across, y up the screen, z towards the camera), what a unit out over the ground
// adds at most, and what a unit of height adds (signed, world up)
export type SpriteView = {
    acrossGround: number;
    acrossUp: number;
    upGround: number;
    upUp: number;
    nearGround: number;
    nearUp: number;
};

// From the bake's view matrix (gl-matrix's, column by column); only its turn matters
export function spriteView(m: ArrayLike<number>): SpriteView {
    // World y is down, so a unit up is -1 along it
    return {
        acrossGround: Math.hypot(m[0], m[8]),
        acrossUp: -m[4],
        upGround: Math.hypot(m[1], m[9]),
        upUp: -m[5],
        nearGround: Math.hypot(m[2], m[10]),
        nearUp: -m[6],
    };
}

function snapUp(value: number, step: number): number {
    return Math.ceil(value / step) * step;
}

export type SpriteCell = {
    // The cell's size in texels, each 1/texelsPerTile of a tile
    width: number;
    height: number;
    // Where in it the model's origin is, in whole texels from its bottom left, so every frame
    // of an actor is on the same grid
    originX: number;
    originY: number;
    // Half the depth it's baked over, in tiles, about the origin
    depthHalf: number;
};

// A frame's sprite cell at a scale: cut to the frame's bounds (model units: how far out over
// the ground, its lowest and its highest, BakedAnim.bounds), as the view sees them at any yaw.
export function spriteCell(
    radius: number,
    lowest: number,
    highest: number,
    scale: number,
    texelsPerTile: number,
    view: SpriteView,
): SpriteCell {
    const k = scale / 128;
    const out = radius * k;
    const lo = lowest * k;
    const hi = highest * k;
    const across =
        out * view.acrossGround +
        Math.max(Math.abs(lo * view.acrossUp), Math.abs(hi * view.acrossUp)) +
        SPRITE_MARGIN;
    const below = Math.min(lo * view.upUp, hi * view.upUp) - out * view.upGround - SPRITE_MARGIN;
    const above = Math.max(lo * view.upUp, hi * view.upUp) + out * view.upGround + SPRITE_MARGIN;
    const depthHalf =
        out * view.nearGround +
        Math.max(Math.abs(lo * view.nearUp), Math.abs(hi * view.nearUp)) +
        DEPTH_MARGIN;
    const width = snapUp(Math.max(2, 2 * Math.ceil(across * texelsPerTile)), 4);
    const originY = Math.ceil(-below * texelsPerTile);
    const height = snapUp(Math.max(2, Math.ceil(above * texelsPerTile) + originY), 4);
    return { width, height, originX: width / 2, originY, depthHalf };
}

// How many samples a side a cell this big is baked with: what's asked for, or as many as fit
// in the scratch
export function sampleCount(cellSide: number, wanted: number): number {
    const fits = Math.floor(SCRATCH_SIZE / cellSide);
    return Math.max(1, Math.min(Math.round(wanted), MAX_SAMPLES, fits));
}

// Rows are a few heights only, each about a quarter taller than the last, so that cells of
// nearly the same height share a row
export function shelfHeight(height: number): number {
    let shelf = 16;
    while (shelf < height) {
        shelf = snapUp(shelf * 1.26, 4);
    }
    return shelf;
}

export type Slot = { x: number; y: number; width: number; shelf: number };

type Shelf = {
    y: number;
    // How tall it is, and the height of cell it's for now (less, once an emptied row's been
    // taken for a shorter one)
    height: number;
    kind: number;
    // Where its cells that have never been handed out begin, and the ones given back
    next: number;
    free: { x: number; width: number }[];
    used: number;
};

// The atlas, in rows. A cell goes in a row of its height's kind: where one was given back
// that's wide enough, or at the row's end. With no such row, an empty one that's tall enough
// takes it, or a new one; and with no room for that, any taller row with room does. A row with
// nothing left in it starts again, and goes altogether if it's the last.
export class ShelfAtlas {
    private shelves: Shelf[] = [];
    private top = 0;
    // Cells in use
    used = 0;

    constructor(
        readonly width: number,
        readonly height: number,
    ) {}

    allocate(width: number, height: number): Slot | undefined {
        if (width > this.width || height > this.height) {
            return undefined;
        }
        const kind = Math.min(shelfHeight(height), this.height);
        const shelves = this.shelves;
        for (let i = 0; i < shelves.length; i++) {
            const shelf = shelves[i];
            if (shelf.kind === kind && shelf.used > 0) {
                const slot = this.take(shelf, i, width);
                if (slot) {
                    return slot;
                }
            }
        }
        // An empty row, the lowest that's tall enough
        let best = -1;
        for (let i = 0; i < shelves.length; i++) {
            const shelf = shelves[i];
            if (
                shelf.used === 0 &&
                shelf.height >= height &&
                (best === -1 || shelf.height < shelves[best].height)
            ) {
                best = i;
            }
        }
        if (best === -1) {
            // A new row of its kind, or of just its height where that's all there's room for
            const tall = this.top + kind <= this.height ? kind : height;
            if (this.top + tall <= this.height) {
                shelves.push({ y: this.top, height: tall, kind, next: 0, free: [], used: 0 });
                this.top += tall;
                best = shelves.length - 1;
            }
        }
        if (best !== -1) {
            const shelf = shelves[best];
            shelf.kind = Math.min(kind, shelf.height);
            return this.take(shelf, best, width);
        }
        // No row of its own to be had: room in a taller one, the least tall
        best = -1;
        let found: Slot | undefined;
        for (let i = 0; i < shelves.length; i++) {
            const shelf = shelves[i];
            if (shelf.height >= height && (best === -1 || shelf.height < shelves[best].height)) {
                if (this.fits(shelf, width)) {
                    best = i;
                }
            }
        }
        if (best !== -1) {
            found = this.take(shelves[best], best, width);
        }
        return found;
    }

    private fits(shelf: Shelf, width: number): boolean {
        return shelf.next + width <= this.width || shelf.free.some((gap) => gap.width >= width);
    }

    private take(shelf: Shelf, index: number, width: number): Slot | undefined {
        // The narrowest gap it fits in, and what's left of that stays a gap
        let best = -1;
        for (let i = 0; i < shelf.free.length; i++) {
            const gap = shelf.free[i];
            if (gap.width >= width && (best === -1 || gap.width < shelf.free[best].width)) {
                best = i;
            }
        }
        let x: number;
        if (best !== -1) {
            const gap = shelf.free[best];
            x = gap.x;
            if (gap.width > width) {
                gap.x += width;
                gap.width -= width;
            } else {
                shelf.free.splice(best, 1);
            }
        } else if (shelf.next + width <= this.width) {
            x = shelf.next;
            shelf.next += width;
        } else {
            return undefined;
        }
        shelf.used++;
        this.used++;
        return { x, y: shelf.y, width, shelf: index };
    }

    free(slot: Slot): void {
        const shelf = this.shelves[slot.shelf];
        shelf.used--;
        this.used--;
        if (shelf.used > 0) {
            // Its room joins the gaps either side of it, and the row's unused end if it's there
            let x = slot.x;
            let width = slot.width;
            const gaps = shelf.free;
            for (let i = gaps.length - 1; i >= 0; i--) {
                const gap = gaps[i];
                if (gap.x + gap.width === x) {
                    x = gap.x;
                    width += gap.width;
                    gaps.splice(i, 1);
                } else if (x + width === gap.x) {
                    width += gap.width;
                    gaps.splice(i, 1);
                }
            }
            if (x + width === shelf.next) {
                shelf.next = x;
            } else {
                gaps.push({ x, width });
            }
            return;
        }
        shelf.next = 0;
        shelf.free.length = 0;
        // The last rows, with nothing in them, go: what's above them is free for any height
        const shelves = this.shelves;
        while (shelves.length > 0 && shelves[shelves.length - 1].used === 0) {
            this.top = shelves.pop()!.y;
        }
    }

    reset(): void {
        this.shelves = [];
        this.top = 0;
        this.used = 0;
    }
}
