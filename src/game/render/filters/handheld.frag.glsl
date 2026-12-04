#version 300 es

precision highp float;

#include "./common.glsl";

// An old handheld's green LCD: big square dots in four shades, dithered between them, with a
// faint grid where the dots meet

const vec3 SHADES[4] = vec3[4](
    vec3(0.059, 0.220, 0.059),
    vec3(0.188, 0.384, 0.188),
    vec3(0.545, 0.675, 0.059),
    vec3(0.608, 0.737, 0.059)
);

void main() {
    float size = max(2.0, floor(3.0 * u_pixelRatio + 0.5));
    ivec2 cell = ivec2(gl_FragCoord.xy / size);
    // The dot's average, and its detail brought out a little against what's round it
    float l = exposed(luma(frameAt(blockCentre(size), log2(size))));
    l += (l - exposed(luma(frameAt(blockCentre(size), log2(size) + 3.0)))) * 0.7;
    int shade = int(clamp(floor(l * 3.0 + bayer4(cell)), 0.0, 3.0));
    vec3 col = SHADES[shade];

    // The grid between the dots
    if (size >= 3.0) {
        vec2 inDot = mod(gl_FragCoord.xy, size);
        if (inDot.x < 1.0 || inDot.y < 1.0) {
            col = mix(col, SHADES[3], 0.22);
        }
    }

    fragColor = vec4(col, 1.0);
}
