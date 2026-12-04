#version 300 es

precision highp float;

#include "./common.glsl";

// Old film: sepia, with grain, a gentle flicker, scratches and dust that change 24 times a
// second, and a heavy vignette

void main() {
    vec2 frag = gl_FragCoord.xy;
    vec2 uv = frag / u_resolution;
    float px = u_pixelRatio;
    float frame = floor(u_time * 24.0);

    float l = luma(frameAt(uv, 0.7));
    l = (l - 0.45) * 1.2 + 0.5;
    // Flicker, a few percent either way
    l *= 1.0 + (hash11(frame) - 0.5) * 0.06;
    // Grain, a CSS pixel each
    l += (hash12(floor(frag / px) + frame * 17.0) - 0.5) * 0.12;

    // Up to two scratches down the film, each lasting a few frames
    for (int i = 0; i < 2; i++) {
        float seed = floor(frame / 4.0) * 3.7 + float(i) * 11.3;
        if (hash11(seed) < 0.55) {
            float x = hash11(seed + 1.7) + sin(uv.y * 9.0 + seed) * 0.003;
            float width = (0.5 + hash11(seed + 2.9)) * px / u_resolution.x;
            float scratch = smoothstep(width * 1.5, 0.0, abs(uv.x - x));
            l = mix(l, hash11(seed + 4.1) < 0.5 ? l * 0.45 : 0.95, scratch * 0.7);
        }
    }

    // Dust: now and then a speck in a square of 48 CSS pixels
    vec2 square = floor(frag / (48.0 * px));
    float dust = hash12(square + frame * 5.31);
    if (dust > 0.985) {
        vec2 centre = (square + vec2(hash12(square + frame), hash12(square - frame))) * 48.0 * px;
        float radius = (1.0 + 2.5 * hash12(square * 1.7 + frame)) * px;
        l = mix(l, 0.08, smoothstep(radius, radius * 0.5, length(frag - centre)));
    }

    l = clamp(l, 0.0, 1.0);
    vec3 col = mix(vec3(0.1, 0.065, 0.04), vec3(1.0, 0.92, 0.76), l);
    col *= vignette(uv, 0.6);

    fragColor = vec4(col, 1.0);
}
