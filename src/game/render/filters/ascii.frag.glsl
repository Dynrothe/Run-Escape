#version 300 es

precision highp float;
// The glyphs are 25 bits: a phone's mediump int can be only 16
precision highp int;

#include "./common.glsl";

// ASCII art: the picture as characters on black, a denser one where it's brighter, each in its
// own patch's colour

// " .:-+=*@#", from least ink to most: 5 by 5 pixels each, a bit a pixel, row by row from the top
// left
const int GLYPHS[9] = int[9](0, 4194304, 131200, 14336, 145536, 459200, 4897444, 31520430, 11512810);

void main() {
    vec2 frag = gl_FragCoord.xy;
    // A character's pixel is 2 CSS pixels, and its cell 6 of those: the 5 of the character and a
    // gap to the right and underneath
    float glyphPx = max(1.0, floor(2.0 * u_pixelRatio + 0.5));
    float cellSize = glyphPx * 6.0;

    vec2 centre = blockCentre(cellSize);
    vec3 c = frameAt(centre, log2(cellSize));
    float l = exposed(luma(c));
    // Against what's round it, or a field of grass is one character over and over
    l = clamp(l + (l - exposed(luma(frameAt(centre, log2(cellSize) + 2.0)))) * 1.5, 0.0, 1.0);
    int glyph = GLYPHS[int(min(l * 9.0, 8.0))];

    ivec2 inCell = ivec2(mod(frag, cellSize) / glyphPx);
    int x = inCell.x;
    int y = 5 - inCell.y;
    bool ink = x < 5 && y < 5 && ((glyph >> (y * 5 + x)) & 1) == 1;

    // The patch's colour at full strength, a little paler, brighter where it's brighter
    vec3 hue = c / max(max(c.r, max(c.g, c.b)), 1e-3);
    vec3 col = mix(hue, vec3(1.0), 0.25) * (0.45 + 0.75 * l);

    fragColor = vec4(ink ? col : vec3(0.0), 1.0);
}
