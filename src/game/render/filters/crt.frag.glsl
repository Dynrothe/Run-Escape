#version 300 es

precision highp float;

#include "./common.glsl";

// A CRT: the picture in lines of a beam that's wider where it's brighter, through an aperture
// grille, with a glow round what's bright, its colours a little apart, a hum bar rolling slowly
// up, and darkened, rounded corners. Nothing's bent: the overlay's tells and hitsplats are drawn
// flat over the world and have to stay over what they mark.
void main() {
    vec2 frag = gl_FragCoord.xy;
    vec2 uv = frag / u_resolution;
    float px = u_pixelRatio;

    // A line every 3 CSS pixels, each one colour down its height (sampled at its middle)
    float period = 3.0 * px;
    float y = (floor(frag.y / period) + 0.5) * period / u_resolution.y;
    vec2 fringe = vec2(0.7 * px / u_resolution.x, 0.0);
    vec3 col = vec3(
        frameAt(vec2(uv.x, y) - fringe, 0.6).r,
        frameAt(vec2(uv.x, y), 0.6).g,
        frameAt(vec2(uv.x, y) + fringe, 0.6).b
    );

    // The beam across its line, from -0.5 to 0.5: wider where it's brighter, so bright lines
    // nearly meet and dark ones are thin. Its average over the line is put back, so the picture
    // is as bright as it was.
    float f = fract(frag.y / period) - 0.5;
    vec3 width = mix(vec3(0.18), vec3(0.34), sqrt(clamp(col, 0.0, 1.0)));
    vec3 beam = exp(-(f * f) / (2.0 * width * width));
    vec3 mean = 0.4484 + (width - 0.18) * 1.771;
    col *= beam / mean;

    // An aperture grille: red, green and blue phosphor stripes a CSS pixel each
    int stripe = int(mod(floor(frag.x / px), 3.0));
    vec3 mask = stripe == 0
        ? vec3(1.2, 0.85, 0.85)
        : stripe == 1
            ? vec3(0.85, 1.2, 0.85)
            : vec3(0.85, 0.85, 1.2);
    col *= mask;

    // The glass glows round what's bright
    vec3 glow = frameAt(uv, 3.5) * 0.6 + frameAt(uv, 5.5) * 0.4;
    col += glow * glow * 0.35;

    // A faint bar of hum, rolling up the screen every dozen seconds
    float hum = sin((uv.y - u_time * 0.08) * 2.0 * PI);
    col *= 1.0 + 0.025 * smoothstep(0.6, 1.0, hum);

    col = saturation(col, 1.12);

    // Darker towards the edges, and the tube's rounded corners
    vec2 aspect = vec2(u_resolution.x / u_resolution.y, 1.0);
    vec2 p = (uv - 0.5) * aspect;
    vec2 box = 0.5 * aspect;
    float radius = 0.06;
    vec2 q = abs(p) - (box - radius);
    float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
    col *= smoothstep(0.0, -3.0 * px / u_resolution.y, edge);
    col *= vignette(uv, 0.35);

    fragColor = vec4(col, 1.0);
}
