#version 300 es

precision highp float;

#include "./common.glsl";

// One bit: ink or paper and nothing between, the shades made of an ordered dither, as an old
// black and white computer's screen

const vec3 INK = vec3(0.075, 0.07, 0.1);
const vec3 PAPER = vec3(0.93, 0.9, 0.82);

void main() {
    float size = max(1.0, floor(2.0 * u_pixelRatio + 0.5));
    ivec2 pixel = ivec2(gl_FragCoord.xy / size);
    vec2 at = blockCentre(size);
    float l = exposed(luma(frameAt(at, log2(size))));
    // Detail brought out against what's round it, or the dither hides it
    l += (l - exposed(luma(frameAt(at, log2(size) + 3.0)))) * 0.9;
    l = smoothstep(0.08, 0.92, l);
    fragColor = vec4(l > bayer8(pixel) ? PAPER : INK, 1.0);
}
