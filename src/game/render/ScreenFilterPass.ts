import PicoGL, { App, DrawCall, Framebuffer, Program, Texture, VertexArray } from "picogl";

import frameVertShader from "../../mapviewer/webgl/shaders/frame.vert.glsl";
import { SCREEN_FILTER_DEFS, ScreenFilter } from "./ScreenFilters";
import asciiFragShader from "./filters/ascii.frag.glsl";
import comicFragShader from "./filters/comic.frag.glsl";
import crtFragShader from "./filters/crt.frag.glsl";
import filmFragShader from "./filters/film.frag.glsl";
import handheldFragShader from "./filters/handheld.frag.glsl";
import miniatureFragShader from "./filters/miniature.frag.glsl";
import nightvisionFragShader from "./filters/nightvision.frag.glsl";
import noirFragShader from "./filters/noir.frag.glsl";
import onebitFragShader from "./filters/onebit.frag.glsl";
import paintingFragShader from "./filters/painting.frag.glsl";
import sixteenFragShader from "./filters/sixteen.frag.glsl";
import sketchFragShader from "./filters/sketch.frag.glsl";
import thermalFragShader from "./filters/thermal.frag.glsl";
import vhsFragShader from "./filters/vhs.frag.glsl";

const FRAGMENT_SHADERS: Record<ScreenFilter, string> = {
    crt: crtFragShader,
    vhs: vhsFragShader,
    handheld: handheldFragShader,
    sixteen: sixteenFragShader,
    onebit: onebitFragShader,
    film: filmFragShader,
    noir: noirFragShader,
    nightvision: nightvisionFragShader,
    thermal: thermalFragShader,
    comic: comicFragShader,
    sketch: sketchFragShader,
    painting: paintingFragShader,
    ascii: asciiFragShader,
    miniature: miniatureFragShader,
};

// Picogl binds a texture to a unit and keeps track of it, but doesn't type the method
type Bindable = { bind(unit: number): unknown };

// A picture the size of the canvas, with its mipmaps, to draw into and then read
type Picture = { framebuffer: Framebuffer; color: Texture };

// Screen filters' passes (ScreenFilters.ts): the world's drawn into a frame of this pass's own,
// colour and depth both textures, and the filters then draw one after another, each over the
// picture the one before it made, the last onto the canvas. Each filter's program is made the
// first time it's wanted, and the frames only while a filter's on.
export class ScreenFilterPass {
    // The world's frame
    private world?: Picture;
    private depth?: Texture;
    // What the filters before the last draw into, turn and turn about. Never the world's frame: a
    // filter that reads its depth can't draw into it.
    private readonly between: Picture[] = [];

    private width = 0;
    private height = 0;

    private readonly programs: Program[] = [];
    private readonly drawCalls = new Map<ScreenFilter, DrawCall>();
    // Being made, or failed to be (and not tried again)
    private readonly pending = new Set<ScreenFilter>();

    private readonly resolution = new Float32Array(2);

    constructor(
        private readonly app: App,
        private readonly quad: VertexArray,
    ) {}

    // Makes the filter's program, if it isn't made or being made
    prepare(filter: ScreenFilter): void {
        if (this.drawCalls.has(filter) || this.pending.has(filter)) {
            return;
        }
        this.pending.add(filter);
        this.app
            .createPrograms([frameVertShader, FRAGMENT_SHADERS[filter]])
            .then(([program]) => {
                this.programs.push(program);
                this.drawCalls.set(filter, this.app.createDrawCall(program, this.quad));
                this.pending.delete(filter);
            })
            .catch((e) => console.error(`Screen filter ${filter} failed`, e));
    }

    // The frame to draw the world into for these filters (in the order they're drawn), the size
    // of the canvas; or undefined with none, or while any of their programs is still being made
    // (the world's then drawn straight to the canvas)
    target(
        filters: readonly ScreenFilter[],
        width: number,
        height: number,
    ): Framebuffer | undefined {
        let ready = filters.length > 0;
        for (const filter of filters) {
            this.prepare(filter);
            ready &&= this.drawCalls.has(filter);
        }
        if (!ready) {
            return undefined;
        }
        if (!this.world) {
            // Depth can't be filtered, only read
            this.depth = this.app.createTexture2D(width, height, {
                internalFormat: PicoGL.DEPTH_COMPONENT24,
                minFilter: PicoGL.NEAREST,
                magFilter: PicoGL.NEAREST,
                wrapS: PicoGL.CLAMP_TO_EDGE,
                wrapT: PicoGL.CLAMP_TO_EDGE,
            });
            this.world = this.createPicture(width, height);
            this.world.framebuffer.depthTarget(this.depth);
        } else if (this.width !== width || this.height !== height) {
            this.world.framebuffer.resize(width, height);
            for (const picture of this.between) {
                picture.framebuffer.resize(width, height);
            }
        }
        this.width = width;
        this.height = height;
        // One between for two filters, two for more
        const between = Math.min(filters.length - 1, 2);
        while (this.between.length < between) {
            this.between.push(this.createPicture(width, height));
        }
        while (this.between.length > between) {
            this.deletePicture(this.between.pop()!);
        }
        return this.world.framebuffer;
    }

    // Draws the world's frame onto the canvas through the filters, in the order they're drawn,
    // as target was last given them; `time` in seconds, `pixelRatio` the device pixels to a CSS
    // pixel
    draw(filters: readonly ScreenFilter[], time: number, pixelRatio: number): void {
        const world = this.world;
        const depth = this.depth;
        if (!world || !depth) {
            return;
        }
        const app = this.app;
        app.disable(PicoGL.DEPTH_TEST);
        app.depthMask(false);
        app.disable(PicoGL.BLEND);
        this.resolution[0] = this.width;
        this.resolution[1] = this.height;

        let input = world.color;
        for (let i = 0; i < filters.length; i++) {
            const drawCall = this.drawCalls.get(filters[i])!;
            const output = i === filters.length - 1 ? undefined : this.between[i % 2];
            if (output) {
                app.drawFramebuffer(output.framebuffer);
            } else {
                app.defaultDrawFramebuffer();
            }
            app.defaultViewport();
            // Every filter blurs, or knows the picture's average brightness (its last mipmap)
            (input as unknown as Bindable).bind(0);
            app.gl.generateMipmap(PicoGL.TEXTURE_2D);
            drawCall
                .texture("u_frame", input)
                .uniform("u_resolution", this.resolution)
                .uniform("u_pixelRatio", pixelRatio)
                // Kept small, as a shader's floats lose their fractions on a big number
                .uniform("u_time", time % 3600);
            if (SCREEN_FILTER_DEFS[filters[i]].depth) {
                drawCall.texture("u_depth", depth);
            }
            drawCall.draw();
            if (output) {
                input = output.color;
            }
        }

        app.enable(PicoGL.DEPTH_TEST);
        app.depthMask(true);
        app.enable(PicoGL.BLEND);
    }

    // Gives the frames' memory back, with no filter on
    release(): void {
        if (this.world) {
            this.deletePicture(this.world);
            this.world = undefined;
        }
        this.depth?.delete();
        this.depth = undefined;
        while (this.between.length > 0) {
            this.deletePicture(this.between.pop()!);
        }
    }

    delete(): void {
        this.release();
        for (const program of this.programs) {
            program.delete();
        }
        this.programs.length = 0;
        this.drawCalls.clear();
    }

    private createPicture(width: number, height: number): Picture {
        const color = this.app.createTexture2D(width, height, {
            minFilter: PicoGL.LINEAR_MIPMAP_LINEAR,
            magFilter: PicoGL.LINEAR,
            wrapS: PicoGL.CLAMP_TO_EDGE,
            wrapT: PicoGL.CLAMP_TO_EDGE,
        });
        return { framebuffer: this.app.createFramebuffer().colorTarget(0, color), color };
    }

    private deletePicture(picture: Picture): void {
        picture.framebuffer.delete();
        picture.color.delete();
    }
}
