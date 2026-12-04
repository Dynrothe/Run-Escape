#version 300 es

precision highp float;

#include "./common.glsl";

// An oil painting: each pixel takes the average of the calmest of the four squares round it (a
// Kuwahara filter), so strokes come out flat with their edges kept, on a canvas's weave. The
// heaviest filter: 49 samples a pixel, from the half-size mipmap 2 CSS pixels apart, so its
// squares are wide enough to show.

const int R = 3;

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    float px = u_pixelRatio;
    vec2 texel = 2.0 * px / u_resolution;

    vec3 sums[4] = vec3[4](vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
    vec3 squares[4] = vec3[4](vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
    for (int j = -R; j <= R; j++) {
        for (int i = -R; i <= R; i++) {
            vec3 c = frameAt(uv + vec2(i, j) * texel, 1.0);
            vec3 c2 = c * c;
            if (i <= 0 && j <= 0) {
                sums[0] += c;
                squares[0] += c2;
            }
            if (i >= 0 && j <= 0) {
                sums[1] += c;
                squares[1] += c2;
            }
            if (i <= 0 && j >= 0) {
                sums[2] += c;
                squares[2] += c2;
            }
            if (i >= 0 && j >= 0) {
                sums[3] += c;
                squares[3] += c2;
            }
        }
    }

    float count = float((R + 1) * (R + 1));
    vec3 col = vec3(0.0);
    float calmest = 1e9;
    for (int k = 0; k < 4; k++) {
        vec3 mean = sums[k] / count;
        vec3 variance = abs(squares[k] / count - mean * mean);
        float spread = variance.r + variance.g + variance.b;
        if (spread < calmest) {
            calmest = spread;
            col = mean;
        }
    }

    col = saturation(col, 1.2);
    // The canvas's weave
    vec2 p = gl_FragCoord.xy / px;
    float weave = 0.5 + 0.25 * (sin(p.x * 1.7) + sin(p.y * 1.7));
    col *= 0.95 + 0.07 * weave * (0.6 + 0.4 * valueNoise(p * 0.3));

    fragColor = vec4(col, 1.0);
}
