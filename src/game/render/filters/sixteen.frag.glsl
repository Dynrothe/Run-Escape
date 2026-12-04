#version 300 es

precision highp float;

#include "./common.glsl";

// An old PC's 16 colours: chunky pixels, each the nearest of the 16 to the picture's, with an
// ordered dither between them

const vec3 PALETTE[16] = vec3[16](
    vec3(0.0, 0.0, 0.0),
    vec3(0.0, 0.0, 0.667),
    vec3(0.0, 0.667, 0.0),
    vec3(0.0, 0.667, 0.667),
    vec3(0.667, 0.0, 0.0),
    vec3(0.667, 0.0, 0.667),
    vec3(0.667, 0.333, 0.0),
    vec3(0.667, 0.667, 0.667),
    vec3(0.333, 0.333, 0.333),
    vec3(0.333, 0.333, 1.0),
    vec3(0.333, 1.0, 0.333),
    vec3(0.333, 1.0, 1.0),
    vec3(1.0, 0.333, 0.333),
    vec3(1.0, 0.333, 1.0),
    vec3(1.0, 1.0, 0.333),
    vec3(1.0, 1.0, 1.0)
);

void main() {
    float size = max(2.0, floor(3.0 * u_pixelRatio + 0.5));
    ivec2 pixel = ivec2(gl_FragCoord.xy / size);
    vec3 c = frameAt(blockCentre(size), log2(size));
    float l = luma(c);
    c *= exposed(l) / max(l, 1e-3);
    // The world's colours are soft: more of them, or everything's grey
    c = clamp(saturation(c, 1.5), 0.0, 1.0);
    // Pushed by up to half the palette's step either way, so neighbouring pixels pick either side
    c += (bayer4(pixel) - 0.5) * 0.3;

    // Nearest by brightness and by colour apart, so a green goes to a green, not a grey as bright
    float cLuma = luma(c);
    vec3 cChroma = c - cLuma;
    vec3 best = PALETTE[0];
    float bestDistance = 1e9;
    for (int i = 0; i < 16; i++) {
        float pLuma = luma(PALETTE[i]);
        vec3 chromaGap = PALETTE[i] - pLuma - cChroma;
        float gap = (pLuma - cLuma) * (pLuma - cLuma) * 1.5 + dot(chromaGap, chromaGap);
        if (gap < bestDistance) {
            bestDistance = gap;
            best = PALETTE[i];
        }
    }

    fragColor = vec4(best, 1.0);
}
