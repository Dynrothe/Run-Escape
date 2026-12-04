import { mat4 } from "gl-matrix";
import { describe, expect, test } from "vitest";

import {
    DEPTH_MARGIN,
    PITCH_STEP,
    SCALE_BUCKETS,
    SCRATCH_SIZE,
    SPRITE_MARGIN,
    ShelfAtlas,
    Slot,
    SpriteView,
    bucketPitch,
    bucketScale,
    bucketYaw,
    pitchBucket,
    sampleCount,
    scaleBucket,
    shelfHeight,
    spriteCell,
    spriteKey,
    spriteView,
    yawBucket,
} from "./SpriteAtlas";

// The bake's view at a camera pitch (RS units), as ActorSprites makes it
function bakeView(pitch: number): SpriteView {
    const camera = mat4.create();
    mat4.rotateZ(camera, camera, Math.PI);
    mat4.rotateX(camera, camera, (pitch * Math.PI * 2) / 2048);
    return spriteView(mat4.invert(mat4.create(), camera)!);
}

describe("yawBucket", () => {
    test("is relative to the camera", () => {
        // A camera facing north (1024) sees a model's yaw as it is
        expect(yawBucket(0, 1024, 8)).toBe(0);
        expect(yawBucket(512, 1024, 8)).toBe(2);
        // Turning the camera and the model alike changes nothing
        expect(yawBucket(512 + 300, 1024 + 300, 8)).toBe(2);
        expect(yawBucket(100, 1124, 8)).toBe(0);
    });

    test("snaps to the nearest direction and wraps", () => {
        expect(yawBucket(127, 1024, 8)).toBe(0);
        expect(yawBucket(129, 1024, 8)).toBe(1);
        expect(yawBucket(2047, 1024, 8)).toBe(0);
        expect(yawBucket(-1, 1024, 8)).toBe(0);
        expect(yawBucket(1980, 1024, 4)).toBe(0);
        expect(yawBucket(1500, 1024, 4)).toBe(3);
        expect(yawBucket(4096 + 512, 1024, 4)).toBe(1);
    });

    test("every bucket's yaw falls back in its bucket", () => {
        for (const directions of [4, 8, 16]) {
            for (let b = 0; b < directions; b++) {
                expect(yawBucket(bucketYaw(b, directions), 1024, directions)).toBe(b);
            }
        }
    });
});

describe("pitch buckets", () => {
    test("round to their step and clamp", () => {
        expect(bucketPitch(pitchBucket(0))).toBe(0);
        expect(bucketPitch(pitchBucket(PITCH_STEP * 3 + 2))).toBe(PITCH_STEP * 3);
        expect(bucketPitch(pitchBucket(-9999))).toBe(-512);
        expect(bucketPitch(pitchBucket(9999))).toBe(512);
    });
});

describe("scale buckets", () => {
    test("keep a scale within 5%, and 1 as it is", () => {
        expect(bucketScale(scaleBucket(1))).toBe(1);
        expect(bucketScale(scaleBucket(2))).toBe(2);
        for (let scale = 0.1; scale < 12; scale *= 1.037) {
            const baked = bucketScale(scaleBucket(scale));
            expect(Math.abs(scale / baked - 1)).toBeLessThan(0.05);
        }
    });

    test("clamp to their range", () => {
        expect(scaleBucket(0)).toBe(0);
        expect(scaleBucket(1e9)).toBe(SCALE_BUCKETS - 1);
        expect(bucketScale(0)).toBeCloseTo(1 / 16);
        expect(bucketScale(SCALE_BUCKETS - 1)).toBeCloseTo(16);
    });
});

describe("spriteKey", () => {
    test("is unique across frames, pitches, scales and directions", () => {
        const seen = new Set<number>();
        const pitches = 1024 / PITCH_STEP + 1;
        for (let frame = 0; frame < 6; frame++) {
            for (let p = 0; p < pitches; p++) {
                for (let s = 0; s < SCALE_BUCKETS; s++) {
                    for (let d = 0; d < 8; d++) {
                        seen.add(spriteKey(frame, d, p, s, 8));
                    }
                }
            }
        }
        expect(seen.size).toBe(6 * pitches * SCALE_BUCKETS * 8);
    });

    test("stays a whole number for a long animation", () => {
        const key = spriteKey(5000, 15, 1024 / PITCH_STEP, SCALE_BUCKETS - 1, 16);
        expect(Number.isSafeInteger(key)).toBe(true);
    });
});

describe("spriteView", () => {
    test("a level camera sees height up the screen and the ground across and away", () => {
        const view = bakeView(0);
        expect(view.upUp).toBeCloseTo(1);
        expect(view.upGround).toBeCloseTo(0);
        expect(view.acrossGround).toBeCloseTo(1);
        expect(view.acrossUp).toBeCloseTo(0);
        expect(view.nearGround).toBeCloseTo(1);
        expect(view.nearUp).toBeCloseTo(0);
    });

    test("a camera straight overhead sees the ground up the screen and height towards it", () => {
        const view = bakeView(-512);
        expect(view.upUp).toBeCloseTo(0);
        expect(view.upGround).toBeCloseTo(1);
        expect(view.nearUp).toBeCloseTo(1);
        expect(view.nearGround).toBeCloseTo(0);
    });

    test("a camera looking down sees what's higher further up the screen and nearer", () => {
        const view = bakeView(-320);
        expect(view.upUp).toBeGreaterThan(0);
        expect(view.nearUp).toBeGreaterThan(0);
    });
});

describe("spriteCell", () => {
    // Half a tile out, two tiles tall, standing on its origin
    const person = [64, 0, 256] as const;

    test("is cut to the frame, at the texel size asked for", () => {
        const cell = spriteCell(...person, 1, 24, bakeView(0));
        // Half a tile either side and a margin
        expect(cell.originX).toBe(Math.ceil((0.5 + SPRITE_MARGIN) * 24));
        expect(cell.width).toBe(cell.originX * 2);
        // Only the margin's under its feet, and two tiles over them
        expect(cell.originY).toBe(Math.ceil(SPRITE_MARGIN * 24));
        expect(cell.height - cell.originY).toBeGreaterThanOrEqual((2 + SPRITE_MARGIN) * 24);
        expect(cell.height - cell.originY).toBeLessThan((2 + SPRITE_MARGIN) * 24 + 5);
        expect(cell.depthHalf).toBeCloseTo(0.5 + DEPTH_MARGIN);
        // Far smaller than a square round its whole reach
        const reach = Math.hypot(64, 256) / 128;
        expect(cell.width * cell.height).toBeLessThan((2 * reach * 24) ** 2 / 4);
    });

    test("from above, takes in the ground it stands over on both sides", () => {
        const view = bakeView(-320);
        const cell = spriteCell(...person, 1, 24, view);
        // As far below its origin as its reach over the ground comes towards the camera
        expect(cell.originY).toBe(Math.ceil((0.5 * view.upGround + SPRITE_MARGIN) * 24));
        const above = 2 * view.upUp + 0.5 * view.upGround + SPRITE_MARGIN;
        expect(cell.height - cell.originY).toBeGreaterThanOrEqual(above * 24);
        expect(cell.depthHalf).toBeCloseTo(2 * view.nearUp + 0.5 * view.nearGround + DEPTH_MARGIN);
    });

    test("holds every point of the frame, whichever way it's turned", () => {
        for (const pitch of [-512, -430, -320, -100, 0, 200]) {
            const view = bakeView(pitch);
            const cell = spriteCell(...person, 1.5, 16, view);
            const camera = mat4.create();
            mat4.rotateZ(camera, camera, Math.PI);
            mat4.rotateX(camera, camera, (pitch * Math.PI * 2) / 2048);
            const m = mat4.invert(mat4.create(), camera)!;
            for (let turn = 0; turn < 16; turn++) {
                for (const up of [0, 256]) {
                    // A point at the frame's edge, in tiles, world y down
                    const angle = (turn / 16) * Math.PI * 2;
                    const x = ((64 * 1.5) / 128) * Math.cos(angle);
                    const y = (-up * 1.5) / 128;
                    const z = ((64 * 1.5) / 128) * Math.sin(angle);
                    const vx = m[0] * x + m[4] * y + m[8] * z;
                    const vy = m[1] * x + m[5] * y + m[9] * z;
                    const vz = m[2] * x + m[6] * y + m[10] * z;
                    expect(Math.abs(vx) * 16).toBeLessThanOrEqual(cell.originX);
                    expect(-vy * 16).toBeLessThanOrEqual(cell.originY);
                    expect(vy * 16).toBeLessThanOrEqual(cell.height - cell.originY);
                    expect(Math.abs(vz)).toBeLessThanOrEqual(cell.depthHalf);
                }
            }
        }
    });

    test("grows with the scale, its texels staying the same size", () => {
        const view = bakeView(-320);
        const small = spriteCell(...person, 1, 24, view);
        const big = spriteCell(...person, 2, 24, view);
        expect(big.width).toBeGreaterThan(small.width * 1.6);
        expect(big.height).toBeGreaterThan(small.height * 1.6);
    });

    test("can sit wholly above its origin", () => {
        // Something that flies a tile up
        const cell = spriteCell(32, 128, 160, 1, 24, bakeView(0));
        expect(cell.originY).toBeLessThan(0);
        expect(cell.height).toBeGreaterThan(0);
    });
});

describe("sampleCount", () => {
    test("is what's asked for while it fits the scratch", () => {
        expect(sampleCount(64, 3)).toBe(3);
        expect(sampleCount(64, 1)).toBe(1);
        expect(sampleCount(64, 99)).toBe(4);
        expect(sampleCount(SCRATCH_SIZE / 2, 3)).toBe(2);
        expect(sampleCount(SCRATCH_SIZE, 3)).toBe(1);
        expect(sampleCount(64, 0)).toBe(1);
    });
});

describe("shelfHeight", () => {
    test("is a few heights, never much taller than what's asked", () => {
        const heights = new Set<number>();
        for (let height = 1; height <= 1024; height++) {
            const shelf = shelfHeight(height);
            expect(shelf).toBeGreaterThanOrEqual(height);
            if (height > 32) {
                expect(shelf).toBeLessThan(height * 1.4);
            }
            heights.add(shelf);
        }
        expect(heights.size).toBeLessThan(24);
    });
});

describe("ShelfAtlas", () => {
    type Placed = Slot & { height: number };

    function apart(a: Placed, b: Placed): boolean {
        return (
            a.x + a.width <= b.x ||
            b.x + b.width <= a.x ||
            a.y + a.height <= b.y ||
            b.y + b.height <= a.y
        );
    }

    function expectApart(placed: Placed[], atlas: ShelfAtlas): void {
        for (const a of placed) {
            expect(a.x + a.width).toBeLessThanOrEqual(atlas.width);
            expect(a.y + a.height).toBeLessThanOrEqual(atlas.height);
            for (const b of placed) {
                expect(a === b || apart(a, b)).toBe(true);
            }
        }
    }

    test("packs cells of many sizes without overlap and says when it's full", () => {
        const atlas = new ShelfAtlas(256, 256);
        const placed: Placed[] = [];
        for (;;) {
            const width = 20 + (placed.length % 5) * 7;
            const height = 24 + (placed.length % 3) * 20;
            const slot = atlas.allocate(width, height);
            if (!slot) {
                break;
            }
            placed.push({ ...slot, height });
        }
        expect(placed.length).toBeGreaterThan(20);
        expect(atlas.used).toBe(placed.length);
        expectApart(placed, atlas);
        // Most of it's used
        const area = placed.reduce((sum, p) => sum + p.width * p.height, 0);
        expect(area).toBeGreaterThan(256 * 256 * 0.5);
        atlas.reset();
        expect(atlas.used).toBe(0);
        expect(atlas.allocate(20, 20)).toMatchObject({ x: 0, y: 0 });
    });

    test("refuses what can never fit", () => {
        expect(new ShelfAtlas(64, 64).allocate(65, 10)).toBeUndefined();
        expect(new ShelfAtlas(64, 64).allocate(10, 65)).toBeUndefined();
    });

    test("hands a freed cell's room to the next that fits it", () => {
        const atlas = new ShelfAtlas(64, 16);
        const slots = [0, 1, 2, 3].map(() => atlas.allocate(16, 16)!);
        expect(atlas.allocate(16, 16)).toBeUndefined();
        atlas.free(slots[1]);
        // Two narrower ones fit where one was
        expect(atlas.allocate(8, 16)).toMatchObject({ x: slots[1].x, y: 0 });
        expect(atlas.allocate(8, 16)).toMatchObject({ x: slots[1].x + 8, y: 0 });
        expect(atlas.allocate(8, 16)).toBeUndefined();
    });

    test("joins the room of cells freed side by side", () => {
        const atlas = new ShelfAtlas(64, 16);
        const slots = [0, 1, 2, 3].map(() => atlas.allocate(16, 16)!);
        // In any order: the two in the middle, then one wide cell where they were
        atlas.free(slots[2]);
        atlas.free(slots[1]);
        expect(atlas.allocate(32, 16)).toMatchObject({ x: 16, y: 0 });
        // And at the row's end, back into what's never been used
        atlas.free(slots[3]);
        expect(atlas.allocate(12, 16)).toMatchObject({ x: 48, y: 0 });
        expect(atlas.allocate(4, 16)).toMatchObject({ x: 60, y: 0 });
        expect(atlas.allocate(4, 16)).toBeUndefined();
    });

    test("gives an emptied row to cells of another height", () => {
        const atlas = new ShelfAtlas(64, 48);
        const tall = [atlas.allocate(32, 32)!, atlas.allocate(32, 32)!];
        const short = atlas.allocate(16, 16)!;
        expect(short.y).toBe(32);
        atlas.free(tall[0]);
        atlas.free(tall[1]);
        const placed: Placed[] = [{ ...short, height: 16 }];
        for (let i = 0; i < 2; i++) {
            const slot = atlas.allocate(24, 24)!;
            expect(slot.y).toBe(0);
            placed.push({ ...slot, height: 24 });
        }
        expectApart(placed, atlas);
    });

    test("puts a cell in a taller row when there's no room for a row of its own", () => {
        const atlas = new ShelfAtlas(64, 48);
        const tall = atlas.allocate(32, 48)!;
        expect(tall).toMatchObject({ x: 0, y: 0 });
        // No room under it for another row, but there is beside it
        const short = atlas.allocate(16, 16)!;
        expect(short).toMatchObject({ x: 32, y: 0 });
        expectApart(
            [
                { ...tall, height: 48 },
                { ...short, height: 16 },
            ],
            atlas,
        );
    });

    test("lets go of the last rows when they empty", () => {
        const atlas = new ShelfAtlas(64, 64);
        const first = atlas.allocate(16, 16)!;
        const last = atlas.allocate(32, 32)!;
        expect(last.y).toBe(16);
        expect(atlas.allocate(64, 48)).toBeUndefined();
        // Under the last row there's room for a taller one, once it's gone
        atlas.free(last);
        expect(atlas.allocate(64, 48)).toMatchObject({ x: 0, y: 16 });
        expect(first.y).toBe(0);
    });
});
