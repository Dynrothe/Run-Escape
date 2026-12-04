#version 300 es

precision highp float;

#include "./common.glsl";

// Night vision: a green phosphor's picture, turned right up (a dark map's easier to see), with a
// glow round what's bright, noise, faint lines, and the round edge of the goggles

void main() {
    vec2 frag = gl_FragCoord.xy;
    vec2 uv = frag / u_resolution;
    float px = u_pixelRatio;

    float l = luma(frameAt(uv, 0.5));
    // A lot of gain, the darks most of all
    l = 1.0 - exp(-l * 3.4);
    // Bright things bloom
    float glow = luma(frameAt(uv, 4.0));
    l += glow * glow * 0.6;
    // Noise, 30 times a second
    l += (hash12(floor(frag / px) + floor(u_time * 30.0) * 7.0) - 0.5) * 0.16;
    // Faint lines
    l *= 0.93 + 0.07 * sin(frag.y / px * PI * 0.5);

    vec3 col = vec3(0.12, 1.0, 0.3) * l;
    col = mix(col, vec3(0.8, 1.0, 0.85), smoothstep(0.9, 1.3, l));
    col += vec3(0.0, 0.03, 0.0);

    // The goggles' edge: clear across the middle, dark into the corners
    float goggles = smoothstep(1.48, 0.95, length((uv - 0.5) * 2.0));
    col *= mix(0.06, 1.0, goggles);

    fragColor = vec4(col, 1.0);
}
