#version 300 es

precision highp float;

#include "./common.glsl";

// A worn VHS tape: soft, its colour smeared along each line and lagging behind the picture,
// lines that wobble, a band of tracking noise drifting up the screen, the head switch's ragged
// strip along the bottom, and tape noise

vec3 rgbToYiq(vec3 c) {
    return vec3(
        dot(c, vec3(0.299, 0.587, 0.114)),
        dot(c, vec3(0.596, -0.274, -0.322)),
        dot(c, vec3(0.211, -0.523, 0.312))
    );
}

vec3 yiqToRgb(vec3 c) {
    return vec3(
        c.x + 0.956 * c.y + 0.621 * c.z,
        c.x - 0.272 * c.y - 0.647 * c.z,
        c.x - 1.106 * c.y + 1.703 * c.z
    );
}

void main() {
    vec2 frag = gl_FragCoord.xy;
    vec2 uv = frag / u_resolution;
    float px = u_pixelRatio;
    float t = u_time;
    // The tape's lines, 2 CSS pixels each, and its frames, 30 a second
    float line = floor(frag.y / (2.0 * px));
    float frame = floor(t * 30.0);

    // Every line wobbles a little; in the tracking band, a lot
    float band = fract(t * 0.045);
    float inBand = smoothstep(0.05, 0.0, abs(uv.y - band));
    float shift = (hash12(vec2(line, frame)) - 0.5) * (0.7 + 10.0 * inBand) * px;
    // The head switch pulls the bottom few lines sideways
    float head = smoothstep(0.022, 0.012, uv.y);
    shift += head * (14.0 + 10.0 * hash11(line + frame)) * px;
    vec2 at = vec2(frag.x - shift, frag.y) / u_resolution;
    vec2 onePx = vec2(px / u_resolution.x, 0.0);

    // Brightness, a little soft along the line
    float y = 0.0;
    y += luma(frameAt(at - onePx, 0.8)) * 0.25;
    y += luma(frameAt(at, 0.8)) * 0.5;
    y += luma(frameAt(at + onePx, 0.8)) * 0.25;

    // Colour, smeared far to the right of where it was, and late
    vec2 chroma = vec2(0.0);
    float weight = 0.0;
    for (int i = 0; i < 8; i++) {
        float w = 1.0 - float(i) / 8.0;
        chroma += rgbToYiq(frameAt(at - onePx * (3.0 + float(i) * 2.4), 1.5)).yz * w;
        weight += w;
    }
    chroma /= weight;

    vec3 col = yiqToRgb(vec3(y, chroma * 0.8));

    // Tape noise, and white specks in the tracking band and the head switch
    float grain = hash12(floor(frag / px) + vec2(frame * 13.0, frame * 7.0));
    col += (grain - 0.5) * 0.07;
    float speckSeed = hash12(vec2(floor(frag.x / (3.0 * px)), line + frame * 31.0));
    float speck = step(0.985 - 0.06 * (inBand + head), speckSeed);
    col = mix(col, vec3(0.85), speck * max(inBand, head) * 0.8);

    // Washed-out blacks, a warm cast, and a soft edge
    col = col * 0.9 + 0.045;
    col *= vec3(1.03, 1.0, 0.95);
    col *= vignette(uv, 0.25);

    fragColor = vec4(col, 1.0);
}
