// What every screen filter has (ScreenFilterPass): the frame as the world was drawn, with its
// mipmaps, its size in device pixels, how many of those make a CSS pixel, and the time in seconds
uniform highp sampler2D u_frame;
uniform vec2 u_resolution;
uniform float u_pixelRatio;
uniform float u_time;

out vec4 fragColor;

const float PI = 3.14159265;

vec3 frameAt(vec2 uv, float lod) {
    return textureLod(u_frame, uv, lod).rgb;
}

float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
}

// More colour than there was (over 1), or less
vec3 saturation(vec3 c, float amount) {
    return mix(vec3(luma(c)), c, amount);
}

// The whole frame's average brightness, from its last mipmap
float sceneLuma() {
    return luma(textureLod(u_frame, vec2(0.5), 20.0).rgb);
}

// Brightness from 0 to 1, with the frame's average at about a half, as a camera's exposure would
// set it. The world's mostly dim, and a dark map's darker: a filter of a few shades would
// otherwise have nearly everything in its darkest one.
float exposed(float l) {
    return 1.0 - exp(-l / (clamp(sceneLuma(), 0.04, 0.4) * 1.45));
}

// A random number from 0 to 1 for a point, without sin's precision troubles on phones
float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

float hash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
}

// Smooth noise from 0 to 1
float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
        mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
        u.y
    );
}

// Ordered dithering's thresholds, from 0 to 1, for a 4 by 4 and an 8 by 8 tile: an 8's is the
// 4's four times over, each offset by the 2 by 2's
const float BAYER4[16] = float[16](
    0.0, 8.0, 2.0, 10.0,
    12.0, 4.0, 14.0, 6.0,
    3.0, 11.0, 1.0, 9.0,
    15.0, 7.0, 13.0, 5.0
);
const float BAYER2[4] = float[4](0.0, 2.0, 3.0, 1.0);

float bayer4(ivec2 p) {
    return (BAYER4[(p.y & 3) * 4 + (p.x & 3)] + 0.5) / 16.0;
}

float bayer8(ivec2 p) {
    float inner = BAYER4[(p.y & 3) * 4 + (p.x & 3)];
    float outer = BAYER2[((p.y >> 2) & 1) * 2 + ((p.x >> 2) & 1)];
    return (inner * 4.0 + outer + 0.5) / 64.0;
}

// Darker towards the corners: 1 in the middle, 1 - amount in a corner
float vignette(vec2 uv, float amount) {
    vec2 p = (uv - 0.5) * 2.0;
    return 1.0 - amount * smoothstep(0.4, 1.45, length(p));
}

// The centre of a square of `size` device pixels that this pixel's in, in uv
vec2 blockCentre(float size) {
    return (floor(gl_FragCoord.xy / size) + 0.5) * size / u_resolution;
}
