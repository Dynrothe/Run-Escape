import { mat4 } from "gl-matrix";
import PicoGL, {
    DrawCall,
    Framebuffer,
    App as PicoApp,
    Program,
    Texture,
    UniformBuffer,
    VertexArray,
    VertexBuffer,
} from "picogl";

import { readsLightMap } from "../shaders/ShaderUtil";
import type { ActorAnim, ActorModel, ActorSegment } from "./ActorRenderer";
import {
    ActorSpriteSettings,
    DEFAULT_ATLAS_SIZE,
    DEFAULT_BAKES_PER_FRAME,
    DEFAULT_SAMPLES,
    MAX_BAKES_PER_FRAME,
    SCRATCH_SIZE,
    ShelfAtlas,
    Slot,
    SpriteView,
    bucketPitch,
    bucketScale,
    bucketYaw,
    pitchBucket,
    sampleCount,
    scaleBucket,
    spriteCell,
    spriteKey,
    spriteView,
    yawBucket,
} from "./SpriteAtlas";

// Sprite mode (a prototype, ?sprites): actors drawn as flat sprites made from their own
// models. Each (frame, way round from the camera, camera pitch, scale) is baked once on the
// GPU, with the actor program, into a cell of an atlas, its colour and its depth; then the
// actor's drawn as a quad facing the camera that shows its cell and writes the depth the model
// had at each texel, so it's hidden by the world and hides it as the model would.
// ActorRenderer.draw hands what a sprite can show here, and draws the rest as models.

const RS_TO_RADIANS = (Math.PI * 2) / 2048;

// Per sprite: anchor (x, y, z, tiles a texel as it's drawn), cell (x, y, width, height), origin
// (x and y in the cell, half the depth it's drawn over in tiles, 0), look (tint, flash, alpha,
// unlit), ground (a silhouette's depth bias and ground rise, 0, 0)
const FLOATS_PER_SPRITE = 20;

// The bake's actor data texture (actor.vert.glsl's ACTOR_DATA_WIDTH), one row, and what each
// bake has of it (its TEXELS_PER_INSTANCE)
const BAKE_DATA_WIDTH = 512;
const FLOATS_PER_BAKE = 5 * 4;

// Which of a sprite's texels a list draws (u_pass, actor-sprite.frag.glsl): the solid ones,
// the see-through ones, or the solid ones in a flat colour
const PASS_SOLID = 0;
const PASS_CLEAR = 1;
const PASS_FLAT = 2;

// When the atlas is full, sprites give their cells up a few at a time, the longest undrawn
// first, until there's room; but never one drawn this frame or the one before (it's likely
// about to be drawn again)
const EVICT_IDLE_FRAMES = 2;
const EVICT_BATCH = 8;

// The quad a sprite's solid faces are made whole with is this deep (NDC): behind every face
const SOLID_Z = 0.9999;

// Brightness is baked in steps this fine. A gaze's light eases it every frame for seconds
// (GameClient's gazeLight), and each change bakes every sprite again
const BRIGHTNESS_STEPS = 32;

const NO_FLAT = new Float32Array([0, 0, 0, 0]);

// The programs sprite mode draws and bakes with (GameWebGLRenderer.setActorSprites): a
// sprite's, without lights and with (its LIGHTS), and the two a bake finishes with
export type ActorSpritePrograms = {
    unlit: Program;
    lit: Program;
    resolve: Program;
    solid: Program;
};

// What of ActorDrawOptions a sprite's drawn with (ActorRenderer.draw)
export type SpriteLook = {
    scale: number;
    flash: number;
    tint: number;
    alpha: number;
    unlit: number;
    // A silhouette, with its depth bias (tiles) and the ground's rise under its feet (-1 for
    // none), as a model's (actor.vert.glsl)
    silhouette: boolean;
    silhouetteBias: number;
    groundRise: number;
    outline: number;
    glow: readonly number[] | undefined;
    glowColor: number;
    glowAlpha: number;
};

type Cell = {
    // In the atlas, in texels
    x: number;
    y: number;
    width: number;
    height: number;
    // Where in it the model's origin is, in texels; half the depth it's baked over, in tiles;
    // and the scale it was baked at
    originX: number;
    originY: number;
    depthHalf: number;
    scale: number;
    // Whether it has solid texels, and see-through ones
    solid: boolean;
    clear: boolean;
    // The frame it was last drawn
    lastUsed: number;
    slot: Slot;
    // What it's kept in, and under
    owner: Map<number, Cell>;
    key: number;
};

type Bake = {
    segment: ActorSegment;
    // The page's frames' positions, for a frame that shares a mesh, and where its own start
    positions: Texture | undefined;
    positionStart: number;
    // How much nearer each of a player's layers is drawn (ActorRenderer's LAYER_DEPTH)
    layerDepth: number;
    cell: Cell;
    yaw: number;
    solidOffset: number;
    solidCount: number;
    clearOffset: number;
    clearCount: number;
};

class SpriteList {
    count = 0;
    data = new Float32Array(64 * FLOATS_PER_SPRITE);
    private buffer!: VertexBuffer;
    private vertexArray!: VertexArray;
    private drawCall!: DrawCall;
    private capacity = 0;

    constructor(
        private readonly sprites: ActorSprites,
        private readonly pass: number,
        private readonly flatColor: Float32Array,
    ) {
        this.build(64);
    }

    private build(capacity: number): void {
        this.vertexArray?.delete();
        this.buffer?.delete();
        this.capacity = capacity;
        const app = this.sprites.app;
        this.buffer = app.createVertexBuffer(
            PicoGL.FLOAT,
            4,
            new Float32Array(capacity * FLOATS_PER_SPRITE),
            PicoGL.DYNAMIC_DRAW,
        );
        const stride = FLOATS_PER_SPRITE * 4;
        this.vertexArray = app
            .createVertexArray()
            .vertexAttributeBuffer(0, this.sprites.quad)
            .instanceAttributeBuffer(1, this.buffer, { size: 4, stride, offset: 0 })
            .instanceAttributeBuffer(2, this.buffer, { size: 4, stride, offset: 16 })
            .instanceAttributeBuffer(3, this.buffer, { size: 4, stride, offset: 32 })
            .instanceAttributeBuffer(4, this.buffer, { size: 4, stride, offset: 48 })
            .instanceAttributeBuffer(5, this.buffer, { size: 4, stride, offset: 64 });
        this.createDrawCall();
    }

    // Again when the program changes (a map goes dark or light)
    createDrawCall(): void {
        const sprites = this.sprites;
        const program = sprites.program;
        this.drawCall = sprites.app
            .createDrawCall(program, this.vertexArray)
            .uniformBlock("SceneUniforms", sprites.sceneUniformBuffer)
            .texture("u_atlas", sprites.atlas)
            .texture("u_atlasDepth", sprites.atlasDepth)
            .uniform("u_pass", this.pass)
            .uniform("u_flatColor", this.flatColor);
        if (sprites.lightMap && readsLightMap(program)) {
            this.drawCall.texture("u_lightMap", sprites.lightMap);
        }
        const dc = this.drawCall as any;
        dc.drawCountsFromVertexArray = false;
        dc.numDraws = 1;
        dc.offsets[0] = 0;
        dc.numElements[0] = 6;
    }

    reset(): void {
        this.count = 0;
    }

    // over: how much bigger it's drawn than it was baked
    push(
        x: number,
        y: number,
        z: number,
        over: number,
        cell: Cell,
        tint: number,
        flash: number,
        alpha: number,
        unlit: number,
        depthBias = 0,
        groundRise = -1,
    ): void {
        if ((this.count + 1) * FLOATS_PER_SPRITE > this.data.length) {
            const data = new Float32Array(this.data.length * 2);
            data.set(this.data);
            this.data = data;
        }
        const o = this.count++ * FLOATS_PER_SPRITE;
        const d = this.data;
        d[o] = x;
        d[o + 1] = y;
        d[o + 2] = z;
        d[o + 3] = over / this.sprites.settings.texelsPerTile;
        d[o + 4] = cell.x;
        d[o + 5] = cell.y;
        d[o + 6] = cell.width;
        d[o + 7] = cell.height;
        d[o + 8] = cell.originX;
        d[o + 9] = cell.originY;
        d[o + 10] = cell.depthHalf * over;
        d[o + 11] = 0;
        d[o + 12] = tint;
        d[o + 13] = flash;
        d[o + 14] = alpha;
        d[o + 15] = unlit;
        d[o + 16] = depthBias;
        d[o + 17] = groundRise;
        d[o + 18] = 0;
        d[o + 19] = 0;
    }

    upload(): void {
        if (this.count === 0) {
            return;
        }
        if (this.count > this.capacity) {
            this.build(Math.max(this.count, this.capacity * 2));
        }
        this.buffer.data(this.data.subarray(0, this.count * FLOATS_PER_SPRITE));
    }

    draw(): void {
        if (this.count === 0) {
            return;
        }
        (this.drawCall as any).numInstances[0] = this.count;
        this.drawCall.draw();
    }

    delete(): void {
        this.vertexArray.delete();
        this.buffer.delete();
    }
}

export class ActorSprites {
    readonly atlas: Texture;
    readonly atlasDepth: Texture;
    readonly quad: VertexBuffer;
    private readonly framebuffer: Framebuffer;
    private readonly slots: ShelfAtlas;
    // The biggest cell there can be: what fits the atlas and the scratch
    private readonly maxCell: number;
    private readonly bakesPerFrame: number;
    private readonly samples: number;

    // What a sprite's faces are drawn into, at several samples a texel, before they're
    // brought down to its cell (actor-sprite-resolve.frag.glsl)
    private readonly scratch: Texture;
    private readonly scratchDepth: Texture;
    private readonly scratchFramebuffer: Framebuffer;
    private readonly bakeQuad: VertexArray;
    private readonly resolveCall: DrawCall;
    private readonly solidCall: DrawCall;
    private readonly cellUniform = new Float32Array(2);
    private readonly cellSizeUniform = new Float32Array(2);

    // Each animation's frames' sprites, by spriteKey, and all of them
    private cells = new WeakMap<Int32Array, Map<number, Cell>>();
    private readonly live = new Set<Cell>();
    private frameNo = 0;
    // The sprites that can give their cells up this frame, the longest undrawn first, and how
    // far through them it's got
    private readonly idle: Cell[] = [];
    private idleAt = 0;
    private idleFrame = -1;

    private readonly bakes: Bake[] = [];
    private readonly bakeDrawCalls = new WeakMap<ActorSegment, DrawCall>();
    private readonly bakeUniforms: UniformBuffer;
    private readonly bakeData: Float32Array;
    private readonly bakeDataTexture: Texture;
    private readonly bakeView = mat4.create();
    private readonly bakeProjection = mat4.create();
    private readonly bakeViewProjection = mat4.create();

    private readonly main: SpriteList;
    private readonly clear: SpriteList;
    private readonly silhouettes: SpriteList;
    private readonly outlines: SpriteList;
    private readonly glows: SpriteList;
    private readonly lists: SpriteList[];

    // This frame's camera, and how its pitch's view takes a model in (spriteView)
    private cameraYaw = 0;
    private pitchIndex = -1;
    private view!: SpriteView;
    private look = { brightness: -1, colorBanding: -1, newTextureAnim: -1 };

    // Sprites drawn and baked this frame, and models drawn because a sprite couldn't be; and
    // sprites that have given their cells up since the start
    drawn = 0;
    baked = 0;
    fellBack = 0;
    evicted = 0;

    constructor(
        readonly app: PicoApp,
        readonly settings: ActorSpriteSettings,
        private readonly programs: ActorSpritePrograms,
        // The unlit actor program, which bakes
        private readonly bakeProgram: Program,
        readonly sceneUniformBuffer: UniformBuffer,
        private readonly textureArray: Texture,
        private readonly textureMaterials: Texture,
        // What a frame that shares no mesh has bound for its positions (ActorRenderer's)
        private readonly noPositions: Texture,
        private readonly hasMultiDraw: boolean,
        silhouetteColor: Float32Array,
        outlineColor: Float32Array,
        glowColor: Float32Array,
        // A lit map's light map, which its sprites are lit by (setLightMap)
        public lightMap: Texture | undefined,
    ) {
        const size = settings.atlasSize ?? DEFAULT_ATLAS_SIZE;
        this.maxCell = Math.min(size, SCRATCH_SIZE);
        this.bakesPerFrame = Math.max(
            1,
            Math.min(settings.bakesPerFrame ?? DEFAULT_BAKES_PER_FRAME, MAX_BAKES_PER_FRAME),
        );
        this.samples = settings.samples ?? DEFAULT_SAMPLES;
        this.slots = new ShelfAtlas(size, size);
        const nearest = {
            minFilter: PicoGL.NEAREST,
            magFilter: PicoGL.NEAREST,
            wrapS: PicoGL.CLAMP_TO_EDGE,
            wrapT: PicoGL.CLAMP_TO_EDGE,
        };
        const color = { ...nearest, internalFormat: PicoGL.RGBA8 };
        const depth = { ...nearest, internalFormat: PicoGL.DEPTH_COMPONENT32F };
        this.atlas = app.createTexture2D(size, size, color);
        // 16 bits over a cell's depth, a few tiles, is finer than anything it's tested against
        this.atlasDepth = app.createTexture2D(size, size, {
            ...nearest,
            internalFormat: PicoGL.DEPTH_COMPONENT16,
        });
        this.framebuffer = app
            .createFramebuffer()
            .colorTarget(0, this.atlas)
            .depthTarget(this.atlasDepth);
        this.scratch = app.createTexture2D(SCRATCH_SIZE, SCRATCH_SIZE, color);
        this.scratchDepth = app.createTexture2D(SCRATCH_SIZE, SCRATCH_SIZE, depth);
        this.scratchFramebuffer = app
            .createFramebuffer()
            .colorTarget(0, this.scratch)
            .depthTarget(this.scratchDepth);

        this.quad = app.createVertexBuffer(
            PicoGL.FLOAT,
            2,
            new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]),
        );
        this.bakeQuad = app.createVertexArray().vertexAttributeBuffer(0, this.quad);
        const rim = settings.rimColor;
        this.resolveCall = app
            .createDrawCall(programs.resolve, this.bakeQuad)
            .texture("u_color", this.scratch)
            .texture("u_depth", this.scratchDepth)
            .uniform("u_z", 0)
            .uniform(
                "u_rimColor",
                rim === undefined
                    ? NO_FLAT
                    : new Float32Array([
                          ((rim >> 16) & 0xff) / 255,
                          ((rim >> 8) & 0xff) / 255,
                          (rim & 0xff) / 255,
                          1,
                      ]),
            );
        this.solidCall = app.createDrawCall(programs.solid, this.bakeQuad).uniform("u_z", SOLID_Z);

        // As the scene's (WebGLMapViewerRenderer, scene-uniforms.glsl)
        this.bakeUniforms = app.createUniformBuffer([
            PicoGL.FLOAT_MAT4,
            PicoGL.FLOAT_MAT4,
            PicoGL.FLOAT_MAT4,
            PicoGL.FLOAT_VEC4,
            PicoGL.FLOAT_VEC2,
            PicoGL.FLOAT,
            PicoGL.FLOAT,
            PicoGL.FLOAT,
            PicoGL.FLOAT,
            PicoGL.FLOAT,
            PicoGL.FLOAT,
            PicoGL.FLOAT_VEC4,
            PicoGL.FLOAT_VEC4,
            PicoGL.FLOAT_VEC4,
            PicoGL.FLOAT_VEC4,
        ]);
        // No fog (a render distance nothing's past, about the origin, where it's baked), the play
        // area wide open, no wash, full ambient
        this.bakeUniforms
            .set(3, new Float32Array([0, 0, 0, 0]))
            .set(4, new Float32Array([0, 0]))
            .set(5, 1e6 as any)
            .set(6, 1 as any)
            .set(7, 0 as any)
            .set(11, new Float32Array([-1e6, -1e6, 1e6, 1e6]))
            .set(12, new Float32Array([1, 1, 1, 1]))
            .set(13, new Float32Array([1, 1, 1, 0]))
            .set(14, new Float32Array([0, 0, 0, 0]));

        // One neutral instance a bake: at the origin, no flash or tint, alpha 1, no edge light
        // or stretch, no depth bias or ground rise; its yaw, scale, positions and layers are
        // set for each
        this.bakeData = new Float32Array(BAKE_DATA_WIDTH * 4);
        for (let i = 0; i < MAX_BAKES_PER_FRAME; i++) {
            this.bakeData.set(
                [0, 0, 0, 0, 1, 0, 0xffffff, 1, 0, 0.001, 0xffffff, 0, 1, 1, 0, 0, -1, 0, 0, -1],
                i * FLOATS_PER_BAKE,
            );
        }
        this.bakeDataTexture = app.createTexture2D(this.bakeData, BAKE_DATA_WIDTH, 1, {
            internalFormat: PicoGL.RGBA32F,
            type: PicoGL.FLOAT,
            ...nearest,
        });

        this.main = new SpriteList(this, PASS_SOLID, NO_FLAT);
        this.clear = new SpriteList(this, PASS_CLEAR, NO_FLAT);
        this.silhouettes = new SpriteList(this, PASS_FLAT, silhouetteColor);
        this.outlines = new SpriteList(this, PASS_FLAT, outlineColor);
        this.glows = new SpriteList(this, PASS_FLAT, glowColor);
        this.lists = [this.main, this.clear, this.silhouettes, this.outlines, this.glows];
    }

    // What sprites are drawn with: a lit map's program while there's a light map
    get program(): Program {
        return this.lightMap ? this.programs.lit : this.programs.unlit;
    }

    // A map's gone dark, with this light map, or light again (ActorRenderer.setProgram). The
    // sprites are as they were: they're baked unlit, and lit as they're drawn.
    setLightMap(lightMap: Texture | undefined): void {
        if (lightMap === this.lightMap) {
            return;
        }
        this.lightMap = lightMap;
        for (const list of this.lists) {
            list.createDrawCall();
        }
    }

    // Sprites kept in the atlas
    get cellCount(): number {
        return this.live.size;
    }

    // What sprites are baked like this frame: the camera's yaw and pitch (RS units), and the
    // scene's brightness and colour banding, which are baked in (changing them bakes again)
    beginFrame(
        cameraYaw: number,
        cameraPitch: number,
        brightness: number,
        colorBanding: number,
        newTextureAnim: number,
    ): void {
        brightness = Math.round(brightness * BRIGHTNESS_STEPS) / BRIGHTNESS_STEPS;
        const look = this.look;
        if (
            look.brightness !== brightness ||
            look.colorBanding !== colorBanding ||
            look.newTextureAnim !== newTextureAnim
        ) {
            look.brightness = brightness;
            look.colorBanding = colorBanding;
            look.newTextureAnim = newTextureAnim;
            this.bakeUniforms
                .set(8, brightness as any)
                .set(9, colorBanding as any)
                .set(10, newTextureAnim as any);
            this.cells = new WeakMap();
            this.live.clear();
            this.slots.reset();
        }
        this.frameNo++;
        this.cameraYaw = cameraYaw;
        const pitchIndex = pitchBucket(cameraPitch);
        if (pitchIndex !== this.pitchIndex) {
            this.pitchIndex = pitchIndex;
            // The camera's turns (Camera.update) at yaw 1024, about the origin
            const camera = this.bakeView;
            mat4.identity(camera);
            mat4.rotateZ(camera, camera, Math.PI);
            mat4.rotateX(camera, camera, bucketPitch(pitchIndex) * RS_TO_RADIANS);
            mat4.invert(this.bakeView, camera);
            this.bakeUniforms.set(1, this.bakeView as Float32Array);
            this.view = spriteView(this.bakeView);
        }
        this.bakes.length = 0;
        for (const list of this.lists) {
            list.reset();
        }
        this.drawn = 0;
        this.baked = 0;
        this.fellBack = 0;
    }

    // Draws a frame as a sprite if it can: false if its sprite isn't baked and can't be this
    // frame, or never can be (ActorRenderer draws the model then).
    draw(
        model: ActorModel,
        anim: ActorAnim,
        frame: number,
        segment: ActorSegment,
        x: number,
        y: number,
        z: number,
        yaw: number,
        // How much nearer each of a player's layers is drawn, 0 for none
        layerDepth: number,
        look: SpriteLook,
    ): boolean {
        const ranges = anim.ranges;
        const r = frame * 4;
        const solidCount = ranges[r + 1];
        const clearCount = ranges[r + 3];
        if (solidCount === 0 && clearCount === 0) {
            return true;
        }
        const scale = look.scale;
        const directions = this.settings.directions;
        const bucket = yawBucket(yaw, this.cameraYaw, directions);
        const scaleIndex = scaleBucket(scale);
        const key = spriteKey(frame, bucket, this.pitchIndex, scaleIndex, directions);
        let frames = this.cells.get(ranges);
        let cell = frames?.get(key);
        if (!cell) {
            if (this.bakes.length >= this.bakesPerFrame) {
                this.fellBack++;
                return false;
            }
            const bakedScale = bucketScale(scaleIndex);
            // Cut to this frame's bounds; without them, as big as the model's reach every way
            const bounds = anim.bounds;
            const b = frame * 3;
            const { width, height, originX, originY, depthHalf } = spriteCell(
                bounds ? bounds[b] : model.reach,
                bounds ? bounds[b + 1] : -model.reach,
                bounds ? bounds[b + 2] : model.reach,
                bakedScale,
                this.settings.texelsPerTile,
                this.view,
            );
            if (width > this.maxCell || height > this.maxCell) {
                // Never fits: a model, always
                this.fellBack++;
                return false;
            }
            let slot = this.slots.allocate(width, height);
            while (!slot && this.evict()) {
                slot = this.slots.allocate(width, height);
            }
            if (!slot) {
                this.fellBack++;
                return false;
            }
            if (!frames) {
                frames = new Map();
                this.cells.set(ranges, frames);
            }
            cell = {
                x: slot.x,
                y: slot.y,
                width,
                height,
                originX,
                originY,
                depthHalf,
                scale: bakedScale,
                solid: solidCount > 0,
                clear: clearCount > 0,
                lastUsed: this.frameNo,
                slot,
                owner: frames,
                key,
            };
            frames.set(key, cell);
            this.live.add(cell);
            this.bakes.push({
                segment,
                positions: model.page.positions,
                positionStart: anim.positionStarts[frame],
                layerDepth,
                cell,
                yaw: bucketYaw(bucket, directions),
                solidOffset: ranges[r],
                solidCount,
                clearOffset: ranges[r + 2],
                clearCount,
            });
        }
        cell.lastUsed = this.frameNo;
        this.drawn++;
        // Its scale is within a step of the one it was baked at
        const over = scale / cell.scale;
        const { tint, flash, alpha, unlit } = look;
        if (cell.solid) {
            this.main.push(x, y, z, over, cell, tint, flash, alpha, unlit);
            if (look.silhouette) {
                this.silhouettes.push(
                    x,
                    y,
                    z,
                    over,
                    cell,
                    0xffffff,
                    0,
                    1,
                    0,
                    look.silhouetteBias,
                    look.groundRise,
                );
            }
            if (look.outline) {
                this.outlines.push(x, y, z, over * look.outline, cell, 0xffffff, 0, 1, 0);
            }
            if (look.glow) {
                // Shells of it, bigger, in the glow's colour at its alpha
                const glowAlpha = look.glowAlpha * alpha;
                for (const glowScale of look.glow) {
                    this.glows.push(
                        x,
                        y,
                        z,
                        over * glowScale,
                        cell,
                        look.glowColor,
                        0,
                        glowAlpha,
                        0,
                    );
                }
            }
        }
        if (cell.clear) {
            this.clear.push(x, y, z, over, cell, tint, flash, alpha, unlit);
        }
        return true;
    }

    // The atlas is full: the next few sprites not drawn lately give their cells up, the
    // longest undrawn first. True if any did.
    private evict(): boolean {
        const idle = this.idle;
        if (this.idleFrame !== this.frameNo) {
            this.idleFrame = this.frameNo;
            this.idleAt = 0;
            idle.length = 0;
            for (const cell of this.live) {
                if (this.frameNo - cell.lastUsed >= EVICT_IDLE_FRAMES) {
                    idle.push(cell);
                }
            }
            idle.sort((a, b) => a.lastUsed - b.lastUsed);
        }
        let freed = 0;
        while (freed < EVICT_BATCH && this.idleAt < idle.length) {
            const cell = idle[this.idleAt++];
            // Drawn since the list was made: kept
            if (cell.lastUsed === this.frameNo) {
                continue;
            }
            this.live.delete(cell);
            cell.owner.delete(cell.key);
            this.slots.free(cell.slot);
            this.evicted++;
            freed++;
        }
        return freed > 0;
    }

    upload(): void {
        for (const list of this.lists) {
            list.upload();
        }
    }

    // Bakes this frame's new sprites. Leaves the atlas's framebuffer bound, its viewport set and
    // blending off when it's baked any (true): the caller binds its own again.
    bake(): boolean {
        const bakes = this.bakes;
        if (bakes.length === 0) {
            return false;
        }
        const app = this.app;
        for (let i = 0; i < bakes.length; i++) {
            const o = i * FLOATS_PER_BAKE;
            this.bakeData[o + 3] = bakes[i].yaw;
            this.bakeData[o + 4] = bakes[i].cell.scale;
            this.bakeData[o + 16] = bakes[i].positionStart;
            this.bakeData[o + 17] = bakes[i].layerDepth;
        }
        this.bakeDataTexture.data(this.bakeData);

        app.enable(PicoGL.DEPTH_TEST);
        app.enable(PicoGL.SCISSOR_TEST);
        app.clearColor(0, 0, 0, 0);
        app.clearMask(PicoGL.COLOR_BUFFER_BIT | PicoGL.DEPTH_BUFFER_BIT);
        for (let i = 0; i < bakes.length; i++) {
            const { segment, cell, solidOffset, solidCount, clearOffset, clearCount } = bakes[i];
            const samples = sampleCount(Math.max(cell.width, cell.height), this.samples);
            const wide = cell.width * samples;
            const high = cell.height * samples;

            // Its faces, at several samples a texel, into the scratch
            app.drawFramebuffer(this.scratchFramebuffer);
            app.viewport(0, 0, wide, high);
            app.scissor(0, 0, wide, high);
            app.disable(PicoGL.BLEND);
            app.depthFunc(PicoGL.LEQUAL);
            app.depthMask(true);
            app.clear();
            // The cell about the model's origin, in tiles, at the texel size asked for
            const texel = 1 / this.settings.texelsPerTile;
            const d = cell.depthHalf;
            mat4.ortho(
                this.bakeProjection,
                -cell.originX * texel,
                (cell.width - cell.originX) * texel,
                -cell.originY * texel,
                (cell.height - cell.originY) * texel,
                -d,
                d,
            );
            mat4.multiply(this.bakeViewProjection, this.bakeProjection, this.bakeView);
            this.bakeUniforms
                .set(0, this.bakeViewProjection as Float32Array)
                .set(2, this.bakeProjection as Float32Array)
                .update();
            const drawCall = this.bakeDrawCall(segment, bakes[i].positions);
            drawCall.uniform("u_instanceOffset", i);
            const dc = drawCall as any;
            if (solidCount > 0) {
                dc.offsets[0] = solidOffset;
                dc.numElements[0] = solidCount;
                drawCall.draw();
                // Every sample a solid face covers is whole, whatever alpha a texture's edge
                // left there: only where they've put depth, and only the alpha
                app.colorMask(false, false, false, true);
                app.depthFunc(PicoGL.GREATER);
                app.depthMask(false);
                this.solidCall.draw();
                app.colorMask(true, true, true, true);
                app.depthFunc(PicoGL.LEQUAL);
                app.depthMask(true);
            }
            if (clearCount > 0) {
                // The see-through faces over them, as the alpha pass draws a model's, keeping
                // how see-through what's left is
                app.enable(PicoGL.BLEND);
                app.blendFuncSeparate(
                    PicoGL.SRC_ALPHA,
                    PicoGL.ONE_MINUS_SRC_ALPHA,
                    PicoGL.ONE,
                    PicoGL.ONE_MINUS_SRC_ALPHA,
                );
                dc.offsets[0] = clearOffset;
                dc.numElements[0] = clearCount;
                drawCall.draw();
                app.disable(PicoGL.BLEND);
            }

            // Down to its cell of the atlas, colour and depth
            app.drawFramebuffer(this.framebuffer);
            app.viewport(cell.x, cell.y, cell.width, cell.height);
            app.scissor(cell.x, cell.y, cell.width, cell.height);
            app.depthFunc(PicoGL.ALWAYS);
            this.cellUniform[0] = cell.x;
            this.cellUniform[1] = cell.y;
            this.cellSizeUniform[0] = cell.width;
            this.cellSizeUniform[1] = cell.height;
            this.resolveCall
                .uniform("u_samples", samples)
                .uniform("u_cell", this.cellUniform)
                .uniform("u_cellSize", this.cellSizeUniform)
                .draw();
        }
        app.blendFunc(PicoGL.SRC_ALPHA, PicoGL.ONE_MINUS_SRC_ALPHA);
        app.depthFunc(PicoGL.LEQUAL);
        app.disable(PicoGL.SCISSOR_TEST);
        app.clearColor(0, 0, 0, 1);
        this.baked = bakes.length;
        return true;
    }

    private bakeDrawCall(segment: ActorSegment, positions: Texture | undefined): DrawCall {
        let drawCall = this.bakeDrawCalls.get(segment);
        if (!drawCall) {
            drawCall = this.app
                .createDrawCall(this.bakeProgram, segment.vertexArray)
                .uniformBlock("SceneUniforms", this.bakeUniforms)
                .texture("u_textures", this.textureArray)
                .texture("u_textureMaterials", this.textureMaterials)
                .texture("u_actorData", this.bakeDataTexture)
                .texture("u_positions", positions ?? this.noPositions);
            if (!this.hasMultiDraw) {
                drawCall.uniform("u_drawId", 0);
            }
            const dc = drawCall as any;
            dc.drawCountsFromVertexArray = false;
            dc.numDraws = 1;
            dc.numInstances[0] = 1;
            this.bakeDrawCalls.set(segment, drawCall);
        }
        return drawCall;
    }

    // Expects depth test on, LEQUAL with writes, blending off (the opaque actor pass)
    renderOpaque(): void {
        this.main.draw();
    }

    // Expects blending on (the alpha actor pass): the sprites' see-through texels
    renderAlpha(): void {
        this.clear.draw();
    }

    // As ActorRenderer.renderOutlines: bigger, flat, writing no depth
    renderOutlines(): void {
        if (this.outlines.count === 0) {
            return;
        }
        this.app.depthMask(false);
        this.outlines.draw();
        this.app.depthMask(true);
    }

    // As ActorRenderer.renderGlows: bigger, in the glow's colour, blended, writing no depth
    renderGlows(): void {
        if (this.glows.count === 0) {
            return;
        }
        this.app.enable(PicoGL.BLEND);
        this.app.depthMask(false);
        this.glows.draw();
        this.app.depthMask(true);
        this.app.disable(PicoGL.BLEND);
    }

    // As ActorRenderer.renderSilhouettes: what's behind the world, in a flat colour
    renderSilhouettes(): void {
        if (this.silhouettes.count === 0) {
            return;
        }
        this.app.enable(PicoGL.BLEND);
        this.app.depthFunc(PicoGL.GREATER);
        this.app.depthMask(false);
        this.silhouettes.draw();
        this.app.depthFunc(PicoGL.LEQUAL);
        this.app.depthMask(true);
        this.app.disable(PicoGL.BLEND);
    }

    delete(): void {
        for (const list of this.lists) {
            list.delete();
        }
        this.framebuffer.delete();
        this.atlas.delete();
        this.atlasDepth.delete();
        this.scratchFramebuffer.delete();
        this.scratch.delete();
        this.scratchDepth.delete();
        this.bakeQuad.delete();
        this.quad.delete();
        this.bakeDataTexture.delete();
        this.bakeUniforms.delete();
    }
}
