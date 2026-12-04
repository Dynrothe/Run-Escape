// The frame's depth, for a filter that draws lines where it jumps (ScreenFilterDef.depth)
uniform highp sampler2D u_depth;

// Camera.update's near and far planes
const float NEAR = 0.1;
const float FAR = 4096.0;

// One over the distance from the camera. Along any flat surface it changes evenly across the
// screen, so its second difference is nothing there and large only where one thing stands in
// front of another.
float inverseDepth(vec2 uv) {
    float d = textureLod(u_depth, uv, 0.0).r * 2.0 - 1.0;
    return (FAR + NEAR - d * (FAR - NEAR)) / (2.0 * NEAR * FAR);
}

// From 0 to 1, how much an outline belongs here: the depth's second difference across `spacing`
// device pixels, against its own size so far and near are drawn alike
float depthEdge(vec2 uv, float spacing) {
    vec2 dx = vec2(spacing / u_resolution.x, 0.0);
    vec2 dy = vec2(0.0, spacing / u_resolution.y);
    float centre = inverseDepth(uv);
    float across = abs(inverseDepth(uv - dx) + inverseDepth(uv + dx) - 2.0 * centre);
    float down = abs(inverseDepth(uv - dy) + inverseDepth(uv + dy) - 2.0 * centre);
    return smoothstep(0.012, 0.04, max(across, down) / centre);
}

// From 0 to 1, how sharply the colour changes here: a Sobel filter over `spacing` device pixels,
// on the half-size mipmap, so a texture's speckle doesn't count but a path's edge on grass does
float colourEdge(vec2 uv, float spacing) {
    vec2 dx = vec2(spacing / u_resolution.x, 0.0);
    vec2 dy = vec2(0.0, spacing / u_resolution.y);
    vec3 tl = frameAt(uv - dx + dy, 1.0);
    vec3 t = frameAt(uv + dy, 1.0);
    vec3 tr = frameAt(uv + dx + dy, 1.0);
    vec3 l = frameAt(uv - dx, 1.0);
    vec3 r = frameAt(uv + dx, 1.0);
    vec3 bl = frameAt(uv - dx - dy, 1.0);
    vec3 b = frameAt(uv - dy, 1.0);
    vec3 br = frameAt(uv + dx - dy, 1.0);
    vec3 gx = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
    vec3 gy = (tl + 2.0 * t + tr) - (bl + 2.0 * b + br);
    return smoothstep(0.25, 0.55, sqrt(dot(gx, gx) + dot(gy, gy)));
}
