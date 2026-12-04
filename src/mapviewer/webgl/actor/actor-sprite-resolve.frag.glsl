#version 300 es

// A baked sprite brought down to its cell of the atlas (ActorSprites.bake): each texel from
// its u_samples by u_samples samples of the scratch, so that what's thinner than a texel (a
// spider's legs) isn't lost between them. A texel is solid, see-through or empty, never
// partly covered: a sprite's edge stays hard.

precision highp float;

// The scratch: colour (see-through samples' premultiplied) and depth
uniform highp sampler2D u_color;
uniform highp sampler2D u_depth;
uniform int u_samples;
// The cell's corner in the atlas, and its size
uniform vec2 u_cell;
uniform vec2 u_cellSize;
// A rim round the sprite's solid part, when its alpha's over 0
uniform vec4 u_rimColor;

layout(location = 0) out vec4 fragColor;

// A texel is drawn when this much of it's covered
#define COVERAGE 0.25

void resolveTexel(ivec2 texel, out vec4 color, out float depth) {
    vec3 solidSum = vec3(0.0);
    float solidCount = 0.0;
    float solidDepth = 1.0;
    vec3 clearSum = vec3(0.0);
    float clearAlpha = 0.0;
    float clearCount = 0.0;
    float clearDepth = 1.0;
    for (int y = 0; y < u_samples; y++) {
        for (int x = 0; x < u_samples; x++) {
            ivec2 at = texel * u_samples + ivec2(x, y);
            vec4 c = texelFetch(u_color, at, 0);
            if (c.a <= 0.0) {
                continue;
            }
            float d = texelFetch(u_depth, at, 0).r;
            if (c.a > 0.99) {
                solidSum += c.rgb;
                solidCount += 1.0;
                solidDepth = min(solidDepth, d);
            } else {
                clearSum += c.rgb;
                clearAlpha += c.a;
                clearCount += 1.0;
                clearDepth = min(clearDepth, d);
            }
        }
    }
    float covered = solidCount + clearCount;
    if (covered < COVERAGE * float(u_samples * u_samples)) {
        color = vec4(0.0);
        depth = 1.0;
    } else if (solidCount * 2.0 >= covered) {
        color = vec4(solidSum / solidCount, 1.0);
        depth = solidDepth;
    } else {
        // Straight alpha, to be blended as a model's see-through faces are; never quite 1,
        // which is a solid texel's
        color = vec4(clearSum / clearAlpha, min(clearAlpha / clearCount, 0.98));
        depth = clearDepth;
    }
}

void main() {
    ivec2 texel = ivec2(gl_FragCoord.xy) - ivec2(u_cell);
    vec4 color;
    float depth;
    resolveTexel(texel, color, depth);

    if (color.a == 0.0 && u_rimColor.a > 0.0) {
        // Empty, beside a solid texel: the rim, as near as the nearest of them
        ivec2 size = ivec2(u_cellSize);
        float nearest = 2.0;
        for (int i = 0; i < 4; i++) {
            ivec2 beside = texel + ivec2(i == 0 ? -1 : i == 1 ? 1 : 0, i == 2 ? -1 : i == 3 ? 1 : 0);
            if (beside.x < 0 || beside.y < 0 || beside.x >= size.x || beside.y >= size.y) {
                continue;
            }
            vec4 c;
            float d;
            resolveTexel(beside, c, d);
            if (c.a >= 1.0) {
                nearest = min(nearest, d);
            }
        }
        if (nearest < 2.0) {
            color = vec4(u_rimColor.rgb, 1.0);
            depth = nearest;
        }
    }

    fragColor = color;
    gl_FragDepth = depth;
}
