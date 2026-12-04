import PicoGL, {
    DrawCall,
    App as PicoApp,
    Program,
    Texture,
    UniformBuffer,
    VertexArray,
    VertexBuffer,
} from "picogl";

import { Frustum } from "../../Frustum";
import { readsLightMap } from "../shaders/ShaderUtil";
import { POSITIONS_WIDTH } from "./ActorBakeFrames";
import { ActorBakeResult, BakedAnim } from "./ActorBakeTypes";
import { ActorSpritePrograms, ActorSprites, SpriteLook } from "./ActorSprites";
import { ActorSpriteSettings } from "./SpriteAtlas";

const DATA_WIDTH = 512;
const TEXELS_PER_INSTANCE = 5;
const FLOATS_PER_INSTANCE = TEXELS_PER_INSTANCE * 4;

// Tiles added to an actor's reach before it's culled, for the depth nudge in its
// shader and rounding
const CULL_MARGIN = 0.25;

// How much nearer the camera a layered actor's faces (a player's) are drawn for each priority, in
// tiles, seen from behind (actor.vert.glsl): enough for a cape to cover the platebody poking a few
// units through it
const LAYER_DEPTH = 3 / 128;

// A boot can dip a few model units into the ground during an animation. Only show the
// through-wall colour when the scenery is this far in front of the actor, in tiles.
const SILHOUETTE_DEPTH_BIAS = 8 / 128;

export const NO_TINT = 0xffffff;

export class ActorAnim {
    readonly frameCount: number;
    // Client tick each frame starts at, and the total length of one loop
    readonly frameStarts: Uint32Array;
    readonly totalTicks: number;

    constructor(
        readonly seqId: number,
        readonly ranges: Int32Array,
        // Each frame's segment of its page
        readonly segments: Uint16Array,
        readonly frameLengths: Uint16Array,
        readonly looping: boolean,
        // A frame of seqId over the run (BakedAnim.runPose), not seqId
        readonly runPose: boolean = false,
        // Where each frame's positions start in its page's (BakedAnim.positionStarts)
        readonly positionStarts: Int32Array = new Int32Array(frameLengths.length).fill(-1),
        // Each frame's bounds (BakedAnim.bounds), which sprite mode cuts its cells to
        readonly bounds?: Float32Array,
    ) {
        this.frameCount = frameLengths.length;
        this.frameStarts = new Uint32Array(this.frameCount);
        let ticks = 0;
        for (let i = 0; i < this.frameCount; i++) {
            this.frameStarts[i] = ticks;
            ticks += frameLengths[i];
        }
        this.totalTicks = Math.max(ticks, 1);
    }

    // Frame shown `ticks` client ticks after the animation started. Looping
    // animations wrap; others hold their last frame.
    getFrame(ticks: number, loop: boolean = true): number {
        if (ticks < 0) {
            return 0;
        }
        if (ticks >= this.totalTicks) {
            if (!loop) {
                return this.frameCount - 1;
            }
            ticks %= this.totalTicks;
        }
        // Frames are few, a linear scan is fine
        let frame = 0;
        while (frame + 1 < this.frameCount && this.frameStarts[frame + 1] <= ticks) {
            frame++;
        }
        return frame;
    }
}

export class ActorModel {
    readonly animIndices: Map<number, number> = new Map();
    // Attacks' poses over the run (BakedAnim.runPose), by the attack's seq
    readonly runPoses: Map<number, ActorAnim> = new Map();

    constructor(
        readonly page: ActorPage,
        readonly key: string,
        // Model units (1/128 tile)
        readonly height: number,
        readonly radius: number,
        // Furthest any frame gets from its origin
        readonly reach: number,
        readonly anims: ActorAnim[],
        // Its faces drawn in layers by priority (BakedSet.layered)
        readonly layered = false,
    ) {
        anims.forEach((anim, i) => {
            if (anim.runPose) {
                this.runPoses.set(anim.seqId, anim);
            } else if (!this.animIndices.has(anim.seqId)) {
                this.animIndices.set(anim.seqId, i);
            }
        });
    }

    getAnim(seqId: number): ActorAnim {
        return this.anims[this.animIndices.get(seqId) ?? 0];
    }

    // Whether this model was baked with the animation
    hasAnim(seqId: number): boolean {
        return this.animIndices.has(seqId);
    }

    // The animation, or another if this model wasn't baked with it: a form that has no such
    // move (another skeleton's) plays its own idle rather than whatever was baked first
    getAnimOr(seqId: number, otherSeqId: number): ActorAnim {
        return this.getAnim(this.animIndices.has(seqId) ? seqId : otherSeqId);
    }
}

export type ActorDrawOptions = {
    scale?: number;
    // 0 to 1, towards white; negative, towards the tint's own colour (a glow)
    flash?: number;
    tint?: number;
    alpha?: number;
    silhouette?: boolean;
    // Height in tiles above the actor's origin reached by the ground under its feet.
    silhouetteGroundRise?: number;
    // Drawn with an outline: the model this much bigger in a flat colour
    // (ActorRenderer.outlineColor) behind it
    outline?: number;
    // Drawn with a glow: see-through shells of the model this much bigger (each of glow's
    // scales), in glowColor at glowAlpha, blended behind it, so a soft rim of it shows round the
    // actor (an orb's awakened boss, client/GameView.ts)
    glow?: readonly number[];
    glowColor?: number;
    glowAlpha?: number;
    // Light along the edges of a tile-sized model (one tile across, centred), as if from under
    // it: 0 to 1, how strongly; how far in it reaches, of the way to the middle; and its colour
    // (the Wardens' floor, client/FloorView.ts)
    edge?: number;
    edgeWidth?: number;
    edgeColor?: number;
    // Stretched along x and z (a floor's slab of several tiles), and tipped over about x and z
    // before it's turned (RS angle units), from its origin
    stretchX?: number;
    stretchZ?: number;
    pitch?: number;
    roll?: number;
    // Drawn before the silhouettes (renderEarly), so what's behind it gets one as it would behind
    // the world: a floor's pillars and raised tiles, which hide the player as walls would
    early?: boolean;
    // On a lit map (MapDef.lighting), how much it's drawn at full brightness whatever the light,
    // 0 to 1: warnings and spells, which have to be seen in the dark. Elsewhere it does nothing.
    unlit?: number;
};

class InstanceList {
    count = 0;
    // Elements to draw in the alpha pass, over all of them
    alphaElements = 0;
    data = new Float32Array(64 * FLOATS_PER_INSTANCE);
    opaqueOffsets = new Int32Array(64);
    opaqueCounts = new Int32Array(64);
    alphaOffsets = new Int32Array(64);
    alphaCounts = new Int32Array(64);
    // Offset of this list's first instance in the shared data texture
    instanceOffset = 0;

    reset(): void {
        this.count = 0;
        this.alphaElements = 0;
    }

    push(
        ranges: Int32Array,
        positionStart: number,
        frame: number,
        x: number,
        y: number,
        z: number,
        yaw: number,
        scale: number,
        flash: number,
        tint: number,
        alpha: number,
        edge: number,
        edgeWidth: number,
        edgeColor: number,
        stretchX: number,
        stretchZ: number,
        pitch: number,
        roll: number,
        unlit: number,
        // Tiles nearer the camera for each priority (LAYER_DEPTH), 0 for none
        layerDepth = 0,
        // Tiles nearer the camera for the whole model (SILHOUETTE_DEPTH_BIAS), 0 for none
        depthBias = 0,
        groundRise = -1,
    ): void {
        if (this.count === this.opaqueOffsets.length) {
            this.grow(this.count * 2);
        }
        const i = this.count++;
        const r = frame * 4;
        this.opaqueOffsets[i] = ranges[r];
        this.opaqueCounts[i] = ranges[r + 1];
        this.alphaOffsets[i] = ranges[r + 2];
        this.alphaCounts[i] = ranges[r + 3];
        this.alphaElements += ranges[r + 3];

        const o = i * FLOATS_PER_INSTANCE;
        const data = this.data;
        data[o] = x;
        data[o + 1] = y;
        data[o + 2] = z;
        data[o + 3] = yaw;
        data[o + 4] = scale;
        data[o + 5] = flash;
        data[o + 6] = tint;
        data[o + 7] = alpha;
        data[o + 8] = edge;
        data[o + 9] = edgeWidth;
        data[o + 10] = edgeColor;
        data[o + 11] = unlit;
        data[o + 12] = stretchX;
        data[o + 13] = stretchZ;
        data[o + 14] = pitch;
        data[o + 15] = roll;
        data[o + 16] = positionStart;
        data[o + 17] = layerDepth;
        data[o + 18] = depthBias;
        data[o + 19] = groundRise;
    }

    grow(capacity: number): void {
        const data = new Float32Array(capacity * FLOATS_PER_INSTANCE);
        data.set(this.data);
        this.data = data;
        const growInt = (arr: Int32Array) => {
            const next = new Int32Array(capacity);
            next.set(arr);
            return next;
        };
        this.opaqueOffsets = growInt(this.opaqueOffsets);
        this.opaqueCounts = growInt(this.opaqueCounts);
        this.alphaOffsets = growInt(this.alphaOffsets);
        this.alphaCounts = growInt(this.alphaCounts);
    }

    // Puts the instances of each frame together, in the order they came, so
    // that without multi draw each frame is one instanced draw: a crowd of one
    // enemy shares a few frames
    sortByFrame(): void {
        const n = this.count;
        if (n < 2) {
            return;
        }
        if (sortOrder.length < n) {
            sortOrder = new Int32Array(this.opaqueOffsets.length);
        }
        const order = sortOrder.subarray(0, n);
        const { opaqueOffsets, opaqueCounts, alphaOffsets, alphaCounts } = this;
        let sorted = true;
        for (let i = 0; i < n; i++) {
            order[i] = i;
            if (i > 0 && compareFrames(this, i - 1, i) > 0) {
                sorted = false;
            }
        }
        if (sorted) {
            return;
        }
        order.sort((a, b) => compareFrames(this, a, b) || a - b);

        if (sortData.length < this.data.length) {
            sortData = new Float32Array(this.data.length);
            sortInts = new Int32Array(this.opaqueOffsets.length * 4);
        }
        const data = this.data;
        for (let i = 0; i < n; i++) {
            const from = order[i];
            for (let f = 0; f < FLOATS_PER_INSTANCE; f++) {
                sortData[i * FLOATS_PER_INSTANCE + f] = data[from * FLOATS_PER_INSTANCE + f];
            }
            sortInts[i * 4] = opaqueOffsets[from];
            sortInts[i * 4 + 1] = opaqueCounts[from];
            sortInts[i * 4 + 2] = alphaOffsets[from];
            sortInts[i * 4 + 3] = alphaCounts[from];
        }
        for (let f = 0; f < n * FLOATS_PER_INSTANCE; f++) {
            data[f] = sortData[f];
        }
        for (let i = 0; i < n; i++) {
            opaqueOffsets[i] = sortInts[i * 4];
            opaqueCounts[i] = sortInts[i * 4 + 1];
            alphaOffsets[i] = sortInts[i * 4 + 2];
            alphaCounts[i] = sortInts[i * 4 + 3];
        }
    }
}

// Scratch space for sorting, shared by every list
let sortOrder = new Int32Array(64);
let sortData = new Float32Array(64 * FLOATS_PER_INSTANCE);
let sortInts = new Int32Array(64 * 4);

function compareFrames(list: InstanceList, a: number, b: number): number {
    return (
        list.opaqueOffsets[a] - list.opaqueOffsets[b] ||
        list.opaqueCounts[a] - list.opaqueCounts[b] ||
        list.alphaOffsets[a] - list.alphaOffsets[b] ||
        list.alphaCounts[a] - list.alphaCounts[b]
    );
}

// The part of a page's vertices that its 16-bit indices reach, with a vertex
// array that starts at its first vertex, and draw calls whose sub-draws are
// rewritten each frame (one per instance, like the map squares' NPC draw calls)
export class ActorSegment {
    readonly instances = new InstanceList();
    readonly silhouettes = new InstanceList();
    readonly outlines = new InstanceList();
    readonly glows = new InstanceList();
    readonly early = new InstanceList();
    readonly lists = [this.instances, this.silhouettes, this.outlines, this.glows, this.early];

    constructor(
        readonly vertexArray: VertexArray,
        // Made again with the other program as lights come or go (ActorRenderer.setProgram)
        public drawCall: DrawCall,
        readonly drawCallSilhouette: DrawCall,
        readonly drawCallOutline: DrawCall,
        readonly drawCallGlow: DrawCall,
    ) {}

    setActorData(texture: Texture): void {
        this.drawCall.texture("u_actorData", texture);
        this.drawCallSilhouette.texture("u_actorData", texture);
        this.drawCallOutline.texture("u_actorData", texture);
        this.drawCallGlow.texture("u_actorData", texture);
    }
}

// One bake's geometry
export class ActorPage {
    constructor(
        readonly vertexBuffer: VertexBuffer,
        readonly indexBuffer: VertexBuffer,
        // Its frames' positions (ActorBakeResult.positions), if any frame keeps only those
        readonly positions: Texture | undefined,
        readonly segments: ActorSegment[],
    ) {}

    // Actors drawn this frame
    get instanceCount(): number {
        let count = 0;
        for (const segment of this.segments) {
            count += segment.instances.count + segment.early.count;
        }
        return count;
    }

    delete(): void {
        for (const segment of this.segments) {
            segment.vertexArray.delete();
        }
        this.vertexBuffer.delete();
        this.indexBuffer.delete();
        this.positions?.delete();
    }
}

// The sub-draw ranges are written straight into the draw call's arrays instead
// of going through drawRanges(), which would allocate every frame.
function ensureDrawCapacity(drawCall: DrawCall, count: number): void {
    const dc = drawCall as any;
    // Until drawRanges() is called picogl draws the whole vertex array once, and
    // its arrays start with zero instances.
    if (dc.drawCountsFromVertexArray || dc.offsets.length < count) {
        dc.drawCountsFromVertexArray = false;
        const capacity = Math.max(count, dc.offsets.length * 2, 16);
        dc.offsets = new Int32Array(capacity);
        dc.numElements = new Int32Array(capacity);
        dc.numInstances = new Int32Array(capacity).fill(1);
    }
}

export class ActorRenderer {
    pages: ActorPage[] = [];

    dataTexture: Texture;
    dataArray: Float32Array;
    // What a page with no positions texture has bound in its place: a sampler needs one there
    private readonly noPositions: Texture;

    private frustum?: Frustum;

    // Every draw's unlit (ActorDrawOptions.unlit) is at least this, while a caller's drawing only
    // warnings (a boss fight's view)
    unlitAtLeast = 0;

    silhouetteColor = new Float32Array([0.85, 0.85, 1.0, 0.45]);
    outlineColor = new Float32Array([1.0, 0.55, 0.1, 1.0]);
    // A negative alpha: each glow shell's own colour (actor-silhouette.frag.glsl)
    readonly glowColor = new Float32Array([0, 0, 0, -1]);

    constructor(
        readonly app: PicoApp,
        readonly hasMultiDraw: boolean,
        public program: Program,
        readonly silhouetteProgram: Program,
        readonly textureArray: Texture,
        readonly textureMaterials: Texture,
        readonly sceneUniformBuffer: UniformBuffer,
    ) {
        this.dataArray = new Float32Array(DATA_WIDTH * 4 * 4);
        this.dataTexture = this.createDataTexture(this.dataArray);
        this.noPositions = this.createPositionsTexture(new Int16Array(3), 1, 1);
        this.unlitProgram = program;
    }

    // The program it was made with, every map's, which bakes sprites
    private readonly unlitProgram: Program;

    // Sprite mode (ActorSprites, a prototype), when it's on: what a sprite can show is drawn
    // as one
    sprites?: ActorSprites;
    // What a draw's sprite is drawn with, filled in for each (draw)
    private readonly spriteLook: SpriteLook = {
        scale: 1,
        flash: 0,
        tint: NO_TINT,
        alpha: 1,
        unlit: 0,
        silhouette: false,
        silhouetteBias: SILHOUETTE_DEPTH_BIAS,
        groundRise: -1,
        outline: 0,
        glow: undefined,
        glowColor: NO_TINT,
        glowAlpha: 0.5,
    };

    // Turns sprite mode on with these settings and its programs (actor-sprite*.glsl), or off.
    // Every sprite's baked again.
    setSprites(settings: ActorSpriteSettings | undefined, programs?: ActorSpritePrograms): void {
        this.sprites?.delete();
        this.sprites = undefined;
        if (settings && programs) {
            this.sprites = new ActorSprites(
                this.app,
                settings,
                programs,
                this.unlitProgram,
                this.sceneUniformBuffer,
                this.textureArray,
                this.textureMaterials,
                this.noPositions,
                this.hasMultiDraw,
                this.silhouetteColor,
                this.outlineColor,
                this.glowColor,
                this.lightMap,
            );
        }
    }

    // Sprite mode's frame (ActorSprites.beginFrame), before the actors are drawn
    beginSpriteFrame(
        cameraYaw: number,
        cameraPitch: number,
        brightness: number,
        colorBanding: number,
        newTextureAnim: number,
    ): void {
        this.sprites?.beginFrame(cameraYaw, cameraPitch, brightness, colorBanding, newTextureAnim);
    }

    // Bakes the sprites this frame's new (ActorSprites.bake). True if it did, leaving the
    // atlas's framebuffer bound and its viewport set: bind the frame's own again.
    bakeSprites(): boolean {
        return !!this.sprites && this.sprites.bake();
    }

    // An integer texture of a page's positions, read texel by texel
    private createPositionsTexture(data: Int16Array, width: number, height: number): Texture {
        return this.app.createTexture2D(data, width, height, {
            internalFormat: PicoGL.RGB16I,
            minFilter: PicoGL.NEAREST,
            magFilter: PicoGL.NEAREST,
            wrapS: PicoGL.CLAMP_TO_EDGE,
            wrapT: PicoGL.CLAMP_TO_EDGE,
        });
    }

    createDataTexture(data: Float32Array): Texture {
        return this.app.createTexture2D(data, DATA_WIDTH, data.length / 4 / DATA_WIDTH, {
            internalFormat: PicoGL.RGBA32F,
            type: PicoGL.FLOAT,
            minFilter: PicoGL.NEAREST,
            magFilter: PicoGL.NEAREST,
            wrapS: PicoGL.CLAMP_TO_EDGE,
            wrapT: PicoGL.CLAMP_TO_EDGE,
        });
    }

    addBake(bake: ActorBakeResult): Map<string, ActorModel> {
        const app = this.app;
        const vertexBuffer = app.createInterleavedBuffer(12, bake.vertices);
        const wide = bake.indices instanceof Uint32Array;
        const indexBuffer = app.createIndexBuffer(
            wide ? PicoGL.UNSIGNED_INT : PicoGL.UNSIGNED_SHORT,
            bake.indices,
        );

        const positions =
            bake.positions.length > 0
                ? this.createPositionsTexture(
                      bake.positions,
                      POSITIONS_WIDTH,
                      bake.positions.length / 3 / POSITIONS_WIDTH,
                  )
                : undefined;
        const createDrawCall = (program: Program, vertexArray: VertexArray) =>
            this.createDrawCall(program, vertexArray, positions);

        const segments = Array.from(bake.segmentStarts, (start) => {
            const vertexArray = app
                .createVertexArray()
                .vertexAttributeBuffer(0, vertexBuffer, {
                    type: PicoGL.UNSIGNED_INT,
                    size: 3,
                    stride: 12,
                    offset: start * 12,
                    integer: true as any,
                })
                .indexBuffer(indexBuffer);
            return new ActorSegment(
                vertexArray,
                createDrawCall(this.program, vertexArray),
                createDrawCall(this.silhouetteProgram, vertexArray).uniform(
                    "u_silhouetteColor",
                    this.silhouetteColor,
                ),
                createDrawCall(this.silhouetteProgram, vertexArray).uniform(
                    "u_silhouetteColor",
                    this.outlineColor,
                ),
                createDrawCall(this.silhouetteProgram, vertexArray).uniform(
                    "u_silhouetteColor",
                    this.glowColor,
                ),
            );
        });
        const page = new ActorPage(vertexBuffer, indexBuffer, positions, segments);
        this.pages.push(page);

        const models = new Map<string, ActorModel>();
        for (const set of bake.sets) {
            const anims = set.anims.map(
                (anim: BakedAnim) =>
                    new ActorAnim(
                        anim.seqId,
                        anim.ranges,
                        anim.segments,
                        anim.frameLengths,
                        anim.looping,
                        anim.runPose,
                        anim.positionStarts,
                        anim.bounds,
                    ),
            );
            models.set(
                set.key,
                new ActorModel(
                    page,
                    set.key,
                    set.height,
                    set.radius,
                    set.reach,
                    anims,
                    set.layered ?? false,
                ),
            );
        }
        return models;
    }

    private createDrawCall(
        program: Program,
        vertexArray: VertexArray,
        positions: Texture | undefined,
    ): DrawCall {
        const drawCall = this.app
            .createDrawCall(program, vertexArray)
            .uniformBlock("SceneUniforms", this.sceneUniformBuffer)
            .texture("u_textures", this.textureArray)
            .texture("u_textureMaterials", this.textureMaterials)
            .texture("u_actorData", this.dataTexture)
            .texture("u_positions", positions ?? this.noPositions);
        if (this.lightMap && readsLightMap(program)) {
            drawCall.texture("u_lightMap", this.lightMap);
        }
        return drawCall;
    }

    // A lit map's light map (GameWebGLRenderer), for a program that reads it (setProgram)
    lightMap?: Texture;

    // Draws the actors with another program from now on (a lit map's, with its lights, or back)
    setProgram(program: Program, lightMap?: Texture): void {
        this.lightMap = lightMap;
        this.sprites?.setLightMap(lightMap);
        if (program === this.program) {
            return;
        }
        this.program = program;
        for (const page of this.pages) {
            for (const segment of page.segments) {
                segment.drawCall = this.createDrawCall(
                    program,
                    segment.vertexArray,
                    page.positions,
                );
            }
        }
    }

    removePage(page: ActorPage): void {
        const index = this.pages.indexOf(page);
        if (index !== -1) {
            this.pages.splice(index, 1);
            page.delete();
        }
    }

    // Whether a sphere (world tiles, y as draw's) is in this frame's view, for a caller that
    // knows better than a model's reach where it'll be (a model laid flat along a line)
    inView(x: number, y: number, z: number, radius: number): boolean {
        return !this.frustum || this.frustum.intersectsSphere(x, y, z, radius + CULL_MARGIN);
    }

    // Actors outside the frustum aren't drawn. Models are tested as a sphere,
    // which covers every frame at any yaw.
    beginFrame(frustum?: Frustum): void {
        this.frustum = frustum;
        for (const page of this.pages) {
            for (const segment of page.segments) {
                segment.instances.reset();
                segment.silhouettes.reset();
                segment.outlines.reset();
                segment.glows.reset();
                segment.early.reset();
            }
        }
    }

    // x/z in world tiles, y in world tiles with up negative (scene height / 128),
    // yaw in RS units (0 = south, 512 = west, 1024 = north, 1536 = east).
    draw(
        model: ActorModel,
        anim: ActorAnim,
        frame: number,
        x: number,
        y: number,
        z: number,
        yaw: number,
        options?: ActorDrawOptions,
    ): void {
        const scale = options?.scale ?? 1;
        const stretchX = options?.stretchX ?? 1;
        const stretchZ = options?.stretchZ ?? 1;
        if (this.frustum) {
            const glow = options?.glow;
            const biggest =
                scale *
                Math.max(options?.outline ?? 1, glow ? Math.max(...glow) : 1, 1) *
                Math.max(stretchX, stretchZ, 1);
            const reach = (model.reach * biggest) / 128 + CULL_MARGIN;
            if (!this.frustum.intersectsSphere(x, y, z, reach)) {
                return;
            }
        }
        const flash = options?.flash ?? 0;
        const tint = options?.tint ?? NO_TINT;
        const alpha = options?.alpha ?? 1;
        const edge = options?.edge ?? 0;
        const edgeWidth = options?.edgeWidth ?? 0;
        const edgeColor = options?.edgeColor ?? NO_TINT;
        // The silhouette, outline and glow turn with the model, or a rolled thrownaxe's outline
        // stands upright behind it
        const pitch = options?.pitch ?? 0;
        const roll = options?.roll ?? 0;
        const segment = model.page.segments[anim.segments[frame]];
        const positionStart = anim.positionStarts[frame];
        const unlit = Math.max(options?.unlit ?? 0, this.unlitAtLeast);
        // Sprite mode: what a sprite can't show (tipped, stretched, edge lit, drawn early: a
        // floor's tiles, a thrown axe) stays a model, as does one whose sprite isn't baked yet
        // and can't be this frame
        if (
            this.sprites &&
            !options?.early &&
            !pitch &&
            !roll &&
            !edge &&
            stretchX === 1 &&
            stretchZ === 1
        ) {
            const look = this.spriteLook;
            look.scale = scale;
            look.flash = flash;
            look.tint = tint;
            look.alpha = alpha;
            look.unlit = unlit;
            look.silhouette = !!options?.silhouette;
            look.groundRise = options?.silhouetteGroundRise ?? -1;
            look.outline = options?.outline ?? 0;
            look.glow = options?.glow;
            look.glowColor = options?.glowColor ?? NO_TINT;
            look.glowAlpha = options?.glowAlpha ?? 0.5;
            const layerDepth = model.layered ? LAYER_DEPTH : 0;
            if (this.sprites.draw(model, anim, frame, segment, x, y, z, yaw, layerDepth, look)) {
                return;
            }
        }
        (options?.early ? segment.early : segment.instances).push(
            anim.ranges,
            positionStart,
            frame,
            x,
            y,
            z,
            yaw,
            scale,
            flash,
            tint,
            alpha,
            edge,
            edgeWidth,
            edgeColor,
            stretchX,
            stretchZ,
            pitch,
            roll,
            unlit,
            model.layered ? LAYER_DEPTH : 0,
        );
        if (options?.silhouette) {
            segment.silhouettes.push(
                anim.ranges,
                positionStart,
                frame,
                x,
                y,
                z,
                yaw,
                scale,
                0,
                NO_TINT,
                1,
                0,
                0,
                0,
                1,
                1,
                pitch,
                roll,
                0,
                0,
                SILHOUETTE_DEPTH_BIAS,
                options.silhouetteGroundRise,
            );
        }
        if (options?.outline) {
            const outlineScale = scale * options.outline;
            segment.outlines.push(
                anim.ranges,
                positionStart,
                frame,
                x,
                y,
                z,
                yaw,
                outlineScale,
                0,
                NO_TINT,
                1,
                0,
                0,
                0,
                1,
                1,
                pitch,
                roll,
                0,
            );
        }
        if (options?.glow) {
            // A full negative flash: the vertex shader's colour is the tint itself, at the alpha
            const color = options.glowColor ?? NO_TINT;
            const glowAlpha = (options.glowAlpha ?? 0.5) * alpha;
            for (const glowScale of options.glow) {
                segment.glows.push(
                    anim.ranges,
                    positionStart,
                    frame,
                    x,
                    y,
                    z,
                    yaw,
                    scale * glowScale,
                    -1,
                    color,
                    glowAlpha,
                    0,
                    0,
                    0,
                    1,
                    1,
                    pitch,
                    roll,
                    0,
                );
            }
        }
    }

    upload(): void {
        this.sprites?.upload();
        let total = 0;
        for (const page of this.pages) {
            for (const segment of page.segments) {
                for (const list of segment.lists) {
                    list.instanceOffset = total;
                    total += list.count;
                }
            }
        }

        const requiredFloats = total * FLOATS_PER_INSTANCE;
        if (requiredFloats > this.dataArray.length) {
            const rows = Math.ceil(requiredFloats / 4 / DATA_WIDTH);
            const capacityRows = Math.max(rows, (this.dataArray.length / 4 / DATA_WIDTH) * 2);
            this.dataArray = new Float32Array(capacityRows * DATA_WIDTH * 4);
            this.dataTexture.delete();
            this.dataTexture = this.createDataTexture(this.dataArray);
            for (const page of this.pages) {
                for (const segment of page.segments) {
                    segment.setActorData(this.dataTexture);
                }
            }
        }

        if (total === 0) {
            return;
        }

        for (const page of this.pages) {
            for (const segment of page.segments) {
                for (const list of segment.lists) {
                    if (!this.hasMultiDraw) {
                        list.sortByFrame();
                    }
                    if (list.count > 0) {
                        this.dataArray.set(
                            list.data.subarray(0, list.count * FLOATS_PER_INSTANCE),
                            list.instanceOffset * FLOATS_PER_INSTANCE,
                        );
                    }
                }
            }
        }
        this.dataTexture.data(this.dataArray);
    }

    private drawList(
        drawCall: DrawCall,
        list: InstanceList,
        offsets: Int32Array,
        counts: Int32Array,
    ): void {
        if (list.count === 0) {
            return;
        }
        drawCall.uniform("u_instanceOffset", list.instanceOffset);
        ensureDrawCapacity(drawCall, list.count);
        const dc = drawCall as any;
        if (this.hasMultiDraw) {
            dc.offsets.set(offsets.subarray(0, list.count));
            dc.numElements.set(counts.subarray(0, list.count));
            dc.numDraws = list.count;
            drawCall.draw();
        } else {
            // A real draw call each, so a run of the same frame (sortByFrame) is
            // one, instanced
            dc.numDraws = 1;
            let i = 0;
            while (i < list.count) {
                const offset = offsets[i];
                const count = counts[i];
                let end = i + 1;
                while (end < list.count && offsets[end] === offset && counts[end] === count) {
                    end++;
                }
                if (count > 0) {
                    dc.offsets[0] = offset;
                    dc.numElements[0] = count;
                    dc.numInstances[0] = end - i;
                    drawCall.uniform("u_drawId", i);
                    drawCall.draw();
                }
                i = end;
            }
            dc.numInstances[0] = 1;
        }
    }

    // Expects depth test on, blending off.
    renderOpaque(): void {
        for (const page of this.pages) {
            for (const segment of page.segments) {
                const list = segment.instances;
                this.drawList(segment.drawCall, list, list.opaqueOffsets, list.opaqueCounts);
            }
        }
        this.sprites?.renderOpaque();
    }

    // Expects depth test on, blending off: what's drawn early (ActorDrawOptions.early), before
    // the silhouettes, so they show through it as through the world.
    renderEarly(): void {
        for (const page of this.pages) {
            for (const segment of page.segments) {
                const list = segment.early;
                this.drawList(segment.drawCall, list, list.opaqueOffsets, list.opaqueCounts);
            }
        }
    }

    // Expects blending on.
    renderAlpha(): void {
        for (const page of this.pages) {
            for (const segment of page.segments) {
                for (const list of [segment.early, segment.instances]) {
                    if (list.alphaElements > 0) {
                        this.drawList(segment.drawCall, list, list.alphaOffsets, list.alphaCounts);
                    }
                }
            }
        }
        this.sprites?.renderAlpha();
    }

    // Draw after the opaque world and before the actors themselves: the
    // outlined actors, bigger and in a flat colour, without writing depth, so
    // the actors drawn over them leave a rim of it showing. Leaves the depth
    // state as LEQUAL with writes on.
    renderOutlines(): void {
        this.sprites?.renderOutlines();
        if (!this.pages.some((page) => page.segments.some((s) => s.outlines.count > 0))) {
            return;
        }
        this.app.depthMask(false);
        // Only the solid parts: a see-through cloud or glow outlined would be
        // a flat blob
        for (const page of this.pages) {
            for (const segment of page.segments) {
                const list = segment.outlines;
                this.drawList(segment.drawCallOutline, list, list.opaqueOffsets, list.opaqueCounts);
            }
        }
        this.app.depthMask(true);
    }

    // Draw after the opaque world and before the actors themselves: the glowing
    // actors' see-through shells, blended without writing depth, so the actors
    // drawn over them leave a soft rim of it showing (ActorDrawOptions.glow).
    // Leaves blending off and depth writes on.
    renderGlows(): void {
        this.sprites?.renderGlows();
        if (!this.pages.some((page) => page.segments.some((s) => s.glows.count > 0))) {
            return;
        }
        this.app.enable(PicoGL.BLEND);
        this.app.depthMask(false);
        for (const page of this.pages) {
            for (const segment of page.segments) {
                const list = segment.glows;
                this.drawList(segment.drawCallGlow, list, list.opaqueOffsets, list.opaqueCounts);
            }
        }
        this.app.depthMask(true);
        this.app.disable(PicoGL.BLEND);
    }

    // Draw after the opaque world and before the actors themselves: fragments
    // behind world geometry get a flat colour, so the player stays visible under
    // trees. Leaves the depth state as LEQUAL with writes on.
    renderSilhouettes(): void {
        this.sprites?.renderSilhouettes();
        let any = false;
        for (const page of this.pages) {
            for (const segment of page.segments) {
                any ||= segment.silhouettes.count > 0;
            }
        }
        if (!any) {
            return;
        }
        this.app.enable(PicoGL.BLEND);
        this.app.depthFunc(PicoGL.GREATER);
        this.app.depthMask(false);
        for (const page of this.pages) {
            for (const segment of page.segments) {
                const list = segment.silhouettes;
                this.drawList(
                    segment.drawCallSilhouette,
                    list,
                    list.opaqueOffsets,
                    list.opaqueCounts,
                );
            }
        }
        this.app.depthFunc(PicoGL.LEQUAL);
        this.app.depthMask(true);
        this.app.disable(PicoGL.BLEND);
    }

    delete(): void {
        for (const page of this.pages) {
            page.delete();
        }
        this.pages = [];
        this.dataTexture.delete();
        this.noPositions.delete();
        this.sprites?.delete();
        this.sprites = undefined;
    }
}
