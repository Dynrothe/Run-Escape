import { COSINE, SINE } from "../../rs/MathConstants";
import { LocModelType } from "../../rs/config/loctype/LocModelType";
import { Rasterizer2D } from "../../rs/graphics/Rasterizer2D";
import { Rasterizer3D } from "../../rs/graphics/Rasterizer3D";
import { Model } from "../../rs/model/Model";
import { ModelData } from "../../rs/model/ModelData";
import { RenderDataLoader, RenderDataResult } from "./RenderDataLoader";
import { WorkerState } from "./RenderDataWorker";

// Inventory icons drawn the way the client draws them: the item's model posed
// by its 2D view angles and zoom, rasterized in software with painter's
// ordering, then outlined in black with a drop shadow.

export const ICON_WIDTH = 36;
export const ICON_HEIGHT = 32;

// A negative objId is a loc's model instead (-locId), seen from above: a floor symbol, for a
// screen that shows what's on the ground (renderLocIcon). recolors: colours repainted on the
// item, as pairs of from and to (the customisable max cape's, ObjModelLoader.getModel).
// `scale` draws an item's model that many times the icon's size, for a picture shown large (a
// card's), smooth rather than a small icon blown up; 1 unless set. A loc's is always 1.
export type ItemIconRequest = {
    objId: number;
    count: number;
    recolors?: number[];
    scale?: number;
};

export type ItemIconInput = { requests: ItemIconRequest[] };

export type ItemIcon = {
    objId: number;
    count: number;
    recolors?: number[];
    scale?: number;
    // ARGB, ICON_WIDTH x ICON_HEIGHT times its scale; empty when the item has no model
    pixels: Int32Array;
};

const OUTLINE_RGB = 0x010101;
const SHADOW_RGB = 0x302020;

const INVALID_HSL_COLOR = -2;

// Heads and inventory items are small, but a monster's portrait can be a whole boss's model. Keep enough room for the cache's largest single model.
export const screenX = new Int32Array(65536);
export const screenY = new Int32Array(65536);
// Depth from the model's origin
const viewZ = new Int32Array(65536);
// Depth from the eye, as each vertex was divided by: a texture's perspective
const eyeZ = new Int32Array(65536);

// A texture's pixels, ARGB, TEXTURE_SIZE square (TextureLoader.getPixelsArgb), or undefined to
// draw its faces in its average colour
export type TexturePixels = (id: number) => Int32Array | undefined;
export const TEXTURE_SIZE = 128;

export function projectModel(
    model: Model,
    yan2d: number,
    zan2d: number,
    xan2d: number,
    xOffset: number,
    yOffset: number,
    zOffset: number,
    scale = 1,
): boolean {
    if (model.verticesCount > screenX.length) {
        return false;
    }
    const centerX = Rasterizer3D.centerX;
    const centerY = Rasterizer3D.centerY;
    const sinY = SINE[yan2d & 2047];
    const cosY = COSINE[yan2d & 2047];
    const sinZ = SINE[zan2d & 2047];
    const cosZ = COSINE[zan2d & 2047];
    const sinX = SINE[xan2d & 2047];
    const cosX = COSINE[xan2d & 2047];
    const originZ = (yOffset * sinX + zOffset * cosX) >> 16;
    for (let i = 0; i < model.verticesCount; i++) {
        let x = model.verticesX[i];
        let y = model.verticesY[i];
        let z = model.verticesZ[i];
        // Roll, then yaw, then move out along the view; the pitch comes last so
        // it also turns the offset back onto the view axis
        if (zan2d !== 0) {
            const t = (y * sinZ + x * cosZ) >> 16;
            y = (y * cosZ - x * sinZ) >> 16;
            x = t;
        }
        if (yan2d !== 0) {
            const t = (z * sinY + x * cosY) >> 16;
            z = (z * cosY - x * sinY) >> 16;
            x = t;
        }
        x += xOffset;
        y += yOffset;
        z += zOffset;
        const t = (y * cosX - z * sinX) >> 16;
        z = (y * sinX + z * cosX) >> 16;
        y = t;
        viewZ[i] = z - originZ;
        if (z <= 0) {
            z = 1;
        }
        eyeZ[i] = z;
        screenX[i] = (centerX + ((x << 9) * scale) / z) | 0;
        screenY[i] = (centerY + ((y << 9) * scale) / z) | 0;
    }
    return true;
}

// The colour of a textured face without its texture, as the client draws it
// when the texture isn't loaded: the texture's average colour, shaded
function shadeTextureAverage(averageHsl: number, lightness: number): number {
    lightness = ((averageHsl & 0x7f) * lightness) >> 7;
    if (lightness < 2) {
        lightness = 2;
    } else if (lightness > 126) {
        lightness = 126;
    }
    return (averageHsl & 0xff80) + lightness;
}

function drawFace(
    model: Model,
    f: number,
    textureAverageHsl: (id: number) => number,
    texturePixels?: TexturePixels,
): void {
    const a = model.indices1[f];
    const b = model.indices2[f];
    const c = model.indices3[f];
    // Lit colours keep extra bits above the 16 bit HSL value
    let hslA = model.faceColors1[f] & 0xffff;
    let hslB = model.faceColors2[f] & 0xffff;
    let hslC = model.faceColors3[f] & 0xffff;
    if (model.faceColors3[f] === -1) {
        hslB = hslC = hslA;
    }
    const textureId = model.faceTextures ? model.faceTextures[f] : -1;
    const texture = textureId !== -1 && model.uvs ? texturePixels?.(textureId) : undefined;
    if (texture) {
        drawTexturedFace(model, f, texture, hslA & 0x7f, hslB & 0x7f, hslC & 0x7f);
        return;
    }
    if (textureId !== -1) {
        // Textured faces store only lighting
        const average = textureAverageHsl(textureId);
        hslA = shadeTextureAverage(average, hslA & 0x7f);
        hslB = shadeTextureAverage(average, hslB & 0x7f);
        hslC = shadeTextureAverage(average, hslC & 0x7f);
    }
    const xa = screenX[a];
    const xb = screenX[b];
    const xc = screenX[c];
    const endX = Rasterizer3D.endX;
    const endY = Rasterizer3D.endY;
    Rasterizer3D.rasterClipEnable =
        xa < 0 || xb < 0 || xc < 0 || xa > endX || xb > endX || xc > endX;
    if (screenY[a] < 0 && screenY[b] < 0 && screenY[c] < 0) {
        return;
    }
    if (screenY[a] > endY && screenY[b] > endY && screenY[c] > endY) {
        return;
    }
    Rasterizer3D.rasterAlpha = model.faceAlphas ? model.faceAlphas[f] & 0xff : 0;
    Rasterizer3D.rasterGouraud(screenY[a], screenY[b], screenY[c], xa, xb, xc, hslA, hslB, hslC);
    Rasterizer3D.rasterAlpha = 0;
}

// A textured face from its texture, as the client draws one: perspective-correct, each texel
// shaded by the face's lighting (a textured face's colours are only that), and its see-through
// texels left out (a sparkle's, round its glints). Without this a face is its texture's average
// colour all over: an imbued bow's sparkles came out as solid blocks.
function drawTexturedFace(
    model: Model,
    f: number,
    texture: Int32Array,
    lightA: number,
    lightB: number,
    lightC: number,
): void {
    const uvs = model.uvs!;
    const a = model.indices1[f];
    const b = model.indices2[f];
    const c = model.indices3[f];
    const xa = screenX[a];
    const ya = screenY[a];
    const xb = screenX[b];
    const yb = screenY[b];
    const xc = screenX[c];
    const yc = screenY[c];
    const area = (xb - xa) * (yc - ya) - (yb - ya) * (xc - xa);
    if (area === 0) {
        return;
    }
    // Interpolated over the screen divided by depth, then multiplied back
    const wa = 1 / eyeZ[a];
    const wb = 1 / eyeZ[b];
    const wc = 1 / eyeZ[c];
    const ua = uvs[f * 6] * wa;
    const va = uvs[f * 6 + 1] * wa;
    const ub = uvs[f * 6 + 2] * wb;
    const vb = uvs[f * 6 + 3] * wb;
    const uc = uvs[f * 6 + 4] * wc;
    const vc = uvs[f * 6 + 5] * wc;
    const alpha = model.faceAlphas ? model.faceAlphas[f] & 0xff : 0;
    const pixels = Rasterizer2D.pixels;
    const width = Rasterizer2D.width;
    const minX = Math.max(Rasterizer2D.xClipStart, Math.min(xa, xb, xc));
    const maxX = Math.min(Rasterizer2D.xClipEnd - 1, Math.max(xa, xb, xc));
    const minY = Math.max(Rasterizer2D.yClipStart, Math.min(ya, yb, yc));
    const maxY = Math.min(Rasterizer2D.yClipEnd - 1, Math.max(ya, yb, yc));
    const mask = TEXTURE_SIZE - 1;
    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            // Barycentric weights of the pixel's middle, inside when all share the area's sign
            const px = x + 0.5;
            const py = y + 0.5;
            const l0 = ((xb - px) * (yc - py) - (yb - py) * (xc - px)) / area;
            const l1 = ((xc - px) * (ya - py) - (yc - py) * (xa - px)) / area;
            const l2 = 1 - l0 - l1;
            if (l0 < 0 || l1 < 0 || l2 < 0) {
                continue;
            }
            const w = l0 * wa + l1 * wb + l2 * wc;
            const u = (l0 * ua + l1 * ub + l2 * uc) / w;
            const v = (l0 * va + l1 * vb + l2 * vc) / w;
            const tx = Math.floor(u * TEXTURE_SIZE) & mask;
            const ty = Math.floor(v * TEXTURE_SIZE) & mask;
            const texel = texture[tx + ty * TEXTURE_SIZE];
            if (texel >>> 24 === 0) {
                continue;
            }
            // A face's light runs to 127, full: the texel as it is
            const light = (l0 * lightA + l1 * lightB + l2 * lightC) / 127;
            const r = Math.min(255, ((texel >> 16) & 0xff) * light) | 0;
            const g = Math.min(255, ((texel >> 8) & 0xff) * light) | 0;
            const bl = Math.min(255, (texel & 0xff) * light) | 0;
            const i = x + y * width;
            let rgb = (r << 16) | (g << 8) | bl;
            if (alpha !== 0) {
                const under = pixels[i];
                const keep = alpha;
                const put = 256 - alpha;
                rgb =
                    ((((under & 0xff00ff) * keep + (rgb & 0xff00ff) * put) & 0xff00ff00) |
                        (((under & 0xff00) * keep + (rgb & 0xff00) * put) & 0xff0000)) >>>
                    8;
            }
            pixels[i] = rgb === 0 ? 1 : rgb;
        }
    }
}

// Draws the faces that face the camera far to near, the way the client does:
// faces are ordered by average depth, then by render priority, with the
// priority 10 and 11 faces (decals and the like) slotted in between the others
// by depth.
export function drawModel(
    model: Model,
    textureAverageHsl: (id: number) => number,
    texturePixels?: TexturePixels,
): void {
    const faceCount = model.faceCount;
    const faces: number[] = [];
    const depth = new Int32Array(faceCount);
    for (let f = 0; f < faceCount; f++) {
        if (model.faceColors3[f] === INVALID_HSL_COLOR) {
            continue;
        }
        const a = model.indices1[f];
        const b = model.indices2[f];
        const c = model.indices3[f];
        // Front faces wind the other way round on screen; back faces aren't drawn
        const cross =
            (screenX[b] - screenX[a]) * (screenY[c] - screenY[a]) -
            (screenY[b] - screenY[a]) * (screenX[c] - screenX[a]);
        if (cross >= 0) {
            continue;
        }
        depth[f] = Math.trunc((viewZ[a] + viewZ[b] + viewZ[c]) / 3) + model.radius;
        faces.push(f);
    }
    faces.sort((fa, fb) => depth[fb] - depth[fa] || fa - fb);

    const priorities = model.faceRenderPriorities;
    if (!priorities) {
        for (const f of faces) {
            drawFace(model, f, textureAverageHsl, texturePixels);
        }
        return;
    }

    const byPriority: number[][] = [];
    const depthSums = new Array<number>(12).fill(0);
    for (let p = 0; p < 12; p++) {
        byPriority.push([]);
    }
    for (const f of faces) {
        const p = Math.min(priorities[f] & 0xff, 11);
        byPriority[p].push(f);
        depthSums[p] += depth[f];
    }
    const averageDepth = (p1: number, p2: number): number => {
        const count = byPriority[p1].length + byPriority[p2].length;
        return count > 0 ? Math.trunc((depthSums[p1] + depthSums[p2]) / count) : 0;
    };
    const depth12 = averageDepth(1, 2);
    const depth34 = averageDepth(3, 4);
    const depth68 = averageDepth(6, 8);

    const late = byPriority[10].concat(byPriority[11]);
    let next = 0;
    const nextDepth = (): number => (next < late.length ? depth[late[next]] : -1000);
    for (let p = 0; p < 10; p++) {
        const before = p === 0 ? depth12 : p === 3 ? depth34 : p === 5 ? depth68 : undefined;
        if (before !== undefined) {
            while (nextDepth() > before) {
                drawFace(model, late[next++], textureAverageHsl, texturePixels);
            }
        }
        for (const f of byPriority[p]) {
            drawFace(model, f, textureAverageHsl, texturePixels);
        }
    }
    while (next < late.length) {
        drawFace(model, late[next++], textureAverageHsl, texturePixels);
    }
}

// The client's finishing touches: a black outline around the item, then a
// shadow one pixel down and right.
function outlineAndShadow(pixels: Int32Array, width: number, height: number): void {
    const copy = pixels.slice();
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = x + y * width;
            if (copy[i] !== 0) {
                continue;
            }
            if (
                (x > 0 && copy[i - 1] !== 0) ||
                (y > 0 && copy[i - width] !== 0) ||
                (x < width - 1 && copy[i + 1] !== 0) ||
                (y < height - 1 && copy[i + width] !== 0)
            ) {
                pixels[i] = OUTLINE_RGB;
            }
        }
    }
    for (let y = height - 1; y > 0; y--) {
        for (let x = width - 1; x > 0; x--) {
            const i = x + y * width;
            if (pixels[i] === 0 && pixels[i - width - 1] !== 0) {
                pixels[i] = SHADOW_RGB;
            }
        }
    }
}

type ItemRenderState = Pick<WorkerState, "objTypeLoader" | "objModelLoader" | "textureLoader">;

// Stacks like coins have their own item (model and view) per stack size
function getStackObjId(state: ItemRenderState, objId: number, count: number): number {
    const objType = state.objTypeLoader.load(objId);
    let stackId = objId;
    if (objType.countObj && count > 1) {
        for (let i = 0; i < 10; i++) {
            if (count >= objType.countCo[i] && objType.countCo[i] !== 0) {
                stackId = objType.countObj[i];
            }
        }
    }
    return stackId;
}

// How far off a loc's icon is drawn: a tile's flat symbol filling the icon
const LOC_ICON_ZOOM = 2000;

// A loc's model as it lies, from straight above, filling the icon
export function renderLocIcon(state: WorkerState, locId: number): Int32Array {
    const pixels = new Int32Array(ICON_WIDTH * ICON_HEIGHT);
    const locType = state.locTypeLoader.load(locId);
    const type = locType.types?.[0] ?? LocModelType.NORMAL;
    let model = state.locModelLoader.getModel(locType, type, 0);
    if (model instanceof ModelData) {
        model = model.light(state.textureLoader, model.ambient, model.contrast, -50, -10, -50);
    }
    if (!model) {
        return pixels;
    }
    Rasterizer2D.setRaster(pixels, ICON_WIDTH, ICON_HEIGHT);
    Rasterizer2D.setClip(0, 0, ICON_WIDTH, ICON_HEIGHT);
    Rasterizer3D.setClip();
    Rasterizer3D.setViewport(ICON_WIDTH / 2, ICON_HEIGHT / 2);
    Rasterizer3D.rasterGouraudLowRes = false;
    Rasterizer3D.rasterAlpha = 0;
    model.calculateBoundsCylinder();
    // Looking straight down (a pitch of a quarter turn), north up
    const pitch = 512;
    const sin = (SINE[pitch] * LOC_ICON_ZOOM) >> 16;
    const cos = (COSINE[pitch] * LOC_ICON_ZOOM) >> 16;
    if (projectModel(model, 0, 0, pitch, 0, sin, cos)) {
        drawModel(model, (id) => state.textureLoader.getAverageHsl(id));
    }
    for (let i = 0; i < pixels.length; i++) {
        if (pixels[i] !== 0) {
            pixels[i] |= 0xff000000;
        }
    }
    return pixels;
}

// Textures as icons draw them, made once each (making one is a procedural texture's whole
// generation), and undefined for one the cache hasn't got: its average colour instead
const texturePixelCache = new Map<number, Int32Array | undefined>();
function getTexturePixels(state: ItemRenderState, id: number): Int32Array | undefined {
    if (!texturePixelCache.has(id)) {
        let pixels: Int32Array | undefined;
        try {
            pixels = state.textureLoader.getPixelsArgb(id, TEXTURE_SIZE, false, 1);
        } catch {
            pixels = undefined;
        }
        texturePixelCache.set(id, pixels);
    }
    return texturePixelCache.get(id);
}

// The largest scale an icon's drawn at (a card's picture on a sharp phone screen)
export const MAX_ICON_SCALE = 6;

export function renderItemIcon(
    state: WorkerState,
    objId: number,
    count: number,
    scale = 1,
    recolors?: readonly number[],
): Int32Array {
    if (objId < 0) {
        return renderLocIcon(state, -objId);
    }
    scale = Math.max(1, Math.min(MAX_ICON_SCALE, Math.round(scale)));
    // The client centers item models at (16, 16) in a 36 × 32 sprite. Only an icon at its own
    // size gets the client's outline and shadow; a large one keeps its smooth edges.
    return renderItemModel(
        state,
        objId,
        count,
        ICON_WIDTH * scale,
        ICON_HEIGHT * scale,
        16 * scale,
        16 * scale,
        scale,
        scale === 1,
        recolors,
    );
}

// Card art uses the same inventory pose and lighting on a larger, padded raster. The client's
// outline and shadow are always asked for, never assumed: they're for an icon at its own size.
export function renderItemModel(
    state: ItemRenderState,
    objId: number,
    count: number,
    width: number,
    height: number,
    centerX: number,
    centerY: number,
    scale: number,
    outline: boolean,
    // Colours repainted on the item, as pairs of from and to (ItemIconRequest)
    recolors?: readonly number[],
): Int32Array {
    const pixels = new Int32Array(width * height);
    const stackId = getStackObjId(state, objId, count);
    const objType = state.objTypeLoader.load(stackId);
    const model = state.objModelLoader.getModel(stackId, 1, recolors);
    if (!model) {
        return pixels;
    }

    Rasterizer2D.setRaster(pixels, width, height);
    Rasterizer2D.setClip(0, 0, width, height);
    Rasterizer3D.setClip();
    Rasterizer3D.setViewport(centerX, centerY);
    Rasterizer3D.rasterGouraudLowRes = false;
    Rasterizer3D.rasterAlpha = 0;

    model.calculateBoundsCylinder();
    const zoom = objType.zoom2d;
    const sin = (SINE[objType.xan2d & 2047] * zoom) >> 16;
    const cos = (COSINE[objType.xan2d & 2047] * zoom) >> 16;
    if (
        projectModel(
            model,
            objType.yan2d,
            objType.zan2d,
            objType.xan2d,
            objType.offsetX2d,
            ((model.height / 2) | 0) + sin + objType.offsetY2d,
            cos + objType.offsetY2d,
            scale,
        )
    ) {
        drawModel(
            model,
            (id) => state.textureLoader.getAverageHsl(id),
            (id) => getTexturePixels(state, id),
        );
    }

    // The client's outline and shadow (not on the in-game cards' large pictures)
    if (outline) {
        outlineAndShadow(pixels, width, height);
    }
    // The rasterizer writes plain RGB; mark everything drawn as opaque
    for (let i = 0; i < pixels.length; i++) {
        if (pixels[i] !== 0) {
            pixels[i] |= 0xff000000;
        }
    }
    return pixels;
}

export class ItemIconLoader implements RenderDataLoader<ItemIconInput, ItemIcon[]> {
    __type = "itemIconLoader" as const;

    init(): void {}

    async load(state: WorkerState, input: ItemIconInput): Promise<RenderDataResult<ItemIcon[]>> {
        const icons = input.requests.map(({ objId, count, recolors, scale = 1 }) => {
            // A loc's is only drawn at its own size
            scale = objId < 0 ? 1 : Math.max(1, Math.min(MAX_ICON_SCALE, Math.round(scale)));
            let pixels: Int32Array;
            try {
                pixels = renderItemIcon(state, objId, count, scale, recolors);
            } catch (e) {
                console.error("Failed drawing item icon", objId, e);
                pixels = new Int32Array(ICON_WIDTH * ICON_HEIGHT * scale * scale);
            }
            return { objId, count, recolors, scale, pixels };
        });
        return { data: icons, transferables: icons.map((icon) => icon.pixels.buffer) };
    }

    reset(): void {}
}
