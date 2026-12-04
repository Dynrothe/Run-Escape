#version 300 es

precision highp float;

#include "./common.glsl";

// A thermal camera: what's bright, or warm in colour, glows hot, from black through blue,
// purple, red and orange to white, in a sensor's soft, noisy picture

vec3 heatColour(float heat) {
    const vec3 STOPS[6] = vec3[6](
        vec3(0.0, 0.0, 0.06),
        vec3(0.1, 0.06, 0.5),
        vec3(0.55, 0.05, 0.6),
        vec3(0.95, 0.2, 0.15),
        vec3(1.0, 0.65, 0.0),
        vec3(1.0, 1.0, 0.85)
    );
    float x = clamp(heat, 0.0, 1.0) * 5.0;
    int i = int(min(floor(x), 4.0));
    return mix(STOPS[i], STOPS[i + 1], x - float(i));
}

void main() {
    vec2 frag = gl_FragCoord.xy;
    vec2 uv = frag / u_resolution;

    vec3 c = frameAt(uv, 1.5);
    float warmth = clamp((c.r - c.b) * 1.1 + (c.r - c.g) * 0.5, 0.0, 1.0);
    float heat = exposed(luma(c)) * 0.75 + warmth * 0.4;
    heat = smoothstep(0.08, 1.0, heat);
    heat += (hash12(floor(frag / (2.0 * u_pixelRatio)) + floor(u_time * 15.0) * 3.0) - 0.5) * 0.04;

    vec3 col = heatColour(heat);
    col *= vignette(uv, 0.3);

    fragColor = vec4(col, 1.0);
}
