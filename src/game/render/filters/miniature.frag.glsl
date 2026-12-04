#version 300 es

precision highp float;

#include "./common.glsl";

// A miniature, as a tilt-shift lens shows one: sharp in a band across the middle, where the
// player is, and blurrier further above or below it, with strong colour, so the world looks like
// a model of itself

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;

    float blur = smoothstep(0.1, 0.45, abs(uv.y - 0.5));
    float lod = blur * 4.5;
    // A ring of samples round the pixel, so the mipmaps' squares don't show
    float radius = exp2(lod) * 0.6;
    vec3 sum = frameAt(uv, lod);
    for (int i = 0; i < 8; i++) {
        float angle = float(i) * PI / 4.0 + 0.4;
        sum += frameAt(uv + vec2(cos(angle), sin(angle)) * radius / u_resolution, lod);
    }
    vec3 col = sum / 9.0;

    col = saturation(col, 1.4);
    col = (col - 0.5) * 1.1 + 0.52;

    fragColor = vec4(col, 1.0);
}
