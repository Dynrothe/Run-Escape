#version 300 es

// An actor drawn as a sprite (ActorSprites.ts): a quad facing the camera at the actor's
// position, showing its baked cell of the sprite atlas

precision highp float;

layout(std140, column_major) uniform;

#include "../shaders/includes/scene-uniforms.glsl";
#include "../shaders/includes/fog.glsl";

#define FOG_CORNER_ROUNDING 8.0

// -1 to 1 across the quad
layout(location = 0) in vec2 a_corner;
// World tiles x, y (up is negative), z, and tiles a texel as it's drawn
layout(location = 1) in vec4 a_anchor;
// The cell's corner in atlas texels, and its size
layout(location = 2) in vec4 a_cell;
// Where in the cell the model's origin is, in texels, and half the depth it's drawn over, in
// tiles
layout(location = 3) in vec4 a_origin;
// Tint (0xRRGGBB), flash (as ActorDrawOptions.flash), alpha, and how much it's drawn as if
// lit on a dark map
layout(location = 4) in vec4 a_look;
// A silhouette's: how much nearer the camera all of it's drawn, in tiles, and how high over
// the actor's origin the ground under its feet reaches (-1 to skip), as actor.vert.glsl's
layout(location = 5) in vec4 a_ground;

// Where in the cell this is, in its texels
out vec2 v_texel;
// View space (tiles), on the quad
out vec3 v_viewPos;
flat out vec4 v_cell;
flat out float v_depthHalf;
// The actor's origin in view space, and which way is up there
flat out vec3 v_anchorView;
flat out vec3 v_up;
flat out vec2 v_ground;
flat out vec3 v_tint;
flat out float v_flash;
flat out float v_alpha;
flat out float v_fogAmount;
#ifdef LIGHTS
// World tiles x and z, and how much it's drawn as if it were lit (lights.glsl): the actor's
// own spot for all of it, which is where a standing model's vertices are too
flat out vec3 v_lightPos;
#endif

void main() {
    vec3 anchorView = (u_viewMatrix * vec4(a_anchor.xyz, 1.0)).xyz;
    v_texel = (a_corner * 0.5 + 0.5) * a_cell.zw;
    v_viewPos = anchorView + vec3((v_texel - a_origin.xy) * a_anchor.w, 0.0);
    v_cell = a_cell;
    v_depthHalf = a_origin.z;
    v_anchorView = anchorView;
    // World y is down
    v_up = (u_viewMatrix * vec4(0.0, -1.0, 0.0, 0.0)).xyz;
    v_ground = a_ground.xy;

    int tint = int(a_look.x);
    v_tint = vec3(float((tint >> 16) & 0xFF), float((tint >> 8) & 0xFF), float(tint & 0xFF)) / 255.0;
    v_flash = a_look.y;
    v_alpha = a_look.z;

    // Fog at the actor's feet, as one: a sprite fades out whole
    float dist = -sdRoundedBox(
        vec2(a_anchor.x - u_cameraPos.x, a_anchor.z - u_cameraPos.y),
        vec2(u_renderDistance),
        FOG_CORNER_ROUNDING
    );
    float fogDepth = min(u_fogDepth, u_renderDistance);
    v_fogAmount = max(fogFactorLinear(dist, 0.0, fogDepth), playAreaFog(a_anchor.xz));

#ifdef LIGHTS
    // A flash shows in the dark too, as a model's does (actor.vert.glsl)
    v_lightPos = vec3(a_anchor.xz, max(a_look.w, abs(a_look.y)));
#endif

    gl_Position = u_projectionMatrix * vec4(v_viewPos, 1.0);
}
