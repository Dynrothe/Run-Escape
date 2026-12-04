#version 300 es

precision highp float;

#include "./common.glsl";

// Noir: hard black and white with grain, but whatever's red stays red

void main() {
    vec2 frag = gl_FragCoord.xy;
    vec2 uv = frag / u_resolution;
    vec3 c = frameAt(uv, 0.0);
    float e = exposed(luma(c));

    float l = smoothstep(0.12, 0.95, e);
    l += (hash12(floor(frag / u_pixelRatio) + floor(u_time * 24.0) * 9.0) - 0.5) * 0.08;

    // How red it is: a hue near red, with colour enough to call it red
    float high = max(c.r, max(c.g, c.b));
    float low = min(c.r, min(c.g, c.b));
    float chroma = high - low;
    float saturated = chroma / max(high, 1e-3);
    float hue = 0.0;
    if (chroma > 1e-3) {
        if (high == c.r) {
            hue = mod((c.g - c.b) / chroma, 6.0) / 6.0;
        } else if (high == c.g) {
            hue = ((c.b - c.r) / chroma + 2.0) / 6.0;
        } else {
            hue = ((c.r - c.g) / chroma + 4.0) / 6.0;
        }
    }
    float fromRed = min(hue, 1.0 - hue);
    float red = smoothstep(0.075, 0.035, fromRed)
        * smoothstep(0.3, 0.5, saturated)
        * smoothstep(0.04, 0.12, high);

    vec3 kept = clamp(saturation(c * (e / max(luma(c), 0.02)), 1.3), 0.0, 1.0);
    vec3 col = mix(vec3(l), kept, red);
    col *= vignette(uv, 0.5);

    fragColor = vec4(col, 1.0);
}
