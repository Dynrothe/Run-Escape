#version 300 es

precision highp float;

#include "./common.glsl";
#include "./depth.glsl";

// A pencil sketch on paper: lines where one thing stands in front of another, hatching that's
// denser where it's darker, and a light wash of the colour. It's redrawn four times a second, a
// little differently each time, as hand-drawn animation boils.

// 1 on a pencil line drawn every `spacing` along `coord`, 0 between them
float hatch(float coord, float spacing) {
    float fromLine = abs(fract(coord / spacing) - 0.5) * spacing;
    return smoothstep(0.9, 0.3, fromLine);
}

void main() {
    vec2 frag = gl_FragCoord.xy;
    vec2 uv = frag / u_resolution;
    float px = u_pixelRatio;
    float boil = floor(u_time * 4.0);
    // In CSS pixels
    vec2 p = frag / px;

    // The hand's wobble
    vec2 wobble = vec2(valueNoise(p * 0.08 + boil * 3.1), valueNoise(p * 0.08 - boil * 1.7)) - 0.5;
    vec2 at = uv + wobble * 1.6 * px / u_resolution;

    vec3 c = frameAt(at, 1.0);
    float dark = 1.0 - smoothstep(0.1, 0.9, exposed(luma(c)));
    float n = valueNoise(p * 0.15 + boil) * 2.0;
    float shade = max(
        max(
            hatch(p.x + p.y + n, 4.5) * smoothstep(0.3, 0.5, dark),
            hatch(p.x - p.y + n, 4.5) * smoothstep(0.55, 0.7, dark)
        ),
        hatch(p.y + n * 0.5, 3.5) * smoothstep(0.75, 0.9, dark)
    ) * 0.6;
    float lines = max(depthEdge(at, px), colourEdge(at, px) * 0.7);
    lines *= 0.75 + 0.25 * valueNoise(p * 0.5 + boil);
    float graphite = clamp(max(shade, lines), 0.0, 1.0);

    vec3 paper = vec3(0.97, 0.95, 0.9) * (0.96 + 0.04 * valueNoise(p * 0.7));
    vec3 col = mix(paper, vec3(0.2, 0.2, 0.24), graphite);

    // The wash: the colour round about, without its brightness
    vec3 tint = saturation(frameAt(at, 3.0), 1.3);
    col *= clamp(mix(vec3(1.0), tint / max(luma(tint), 0.08), 0.3), 0.0, 1.25);

    fragColor = vec4(col, 1.0);
}
