#version 300 es

precision highp float;

#include "./common.glsl";
#include "./depth.glsl";

// A comic: flat bands of strong colour, halftone dots in the shadows, and black ink wherever one
// thing stands in front of another or the colour changes sharply

void main() {
    vec2 frag = gl_FragCoord.xy;
    vec2 uv = frag / u_resolution;
    float px = u_pixelRatio;

    vec3 c = frameAt(uv, 0.0);
    float l = luma(c);
    float e = exposed(l);
    // Four bands of brightness, each colour kept
    float band = (floor(e * 4.0) + 0.55) / 4.0;
    vec3 col = clamp(saturation(c * (band / max(l, 0.02)), 1.25), 0.0, 1.0);

    // Halftone dots on a grid turned 45 degrees, 5 CSS pixels apart, bigger where it's darker
    vec2 grid = mat2(0.7071, -0.7071, 0.7071, 0.7071) * frag / (5.0 * px);
    float fromCentre = length(fract(grid) - 0.5);
    float radius = 0.42 * sqrt(smoothstep(0.5, 0.1, e));
    float dots = smoothstep(radius + 0.06, radius - 0.06, fromCentre) * step(0.02, radius);
    col *= 1.0 - dots * 0.35;

    float ink = max(depthEdge(uv, px), colourEdge(uv, px) * 0.8);
    col = mix(col, vec3(0.05, 0.04, 0.07), ink);

    fragColor = vec4(col, 1.0);
}
