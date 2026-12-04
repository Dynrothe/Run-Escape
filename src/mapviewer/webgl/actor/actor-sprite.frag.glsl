#version 300 es

// An actor's sprite (ActorSprites.ts): its baked colour, with the tint, flash, light and fog
// the bake left out, at the depth the model had there, so it meets the world as the model
// would

precision highp float;

layout(std140, column_major) uniform;

#include "../shaders/includes/scene-uniforms.glsl";
#ifdef LIGHTS
#include "../shaders/includes/lights.glsl";
#endif

// Which of the sprite's texels this draws (ActorSprites.ts): the solid ones; the see-through
// ones, blended; or the solid ones in a flat colour (an outline, a silhouette, a glow)
#define PASS_CLEAR 1
#define PASS_FLAT 2

uniform highp sampler2D u_atlas;
uniform highp sampler2D u_atlasDepth;
uniform int u_pass;
// The flat colour; with a negative alpha, the sprite's own (its tint at its alpha: a glow), as
// actor-silhouette.frag.glsl's
uniform vec4 u_flatColor;

in vec2 v_texel;
in vec3 v_viewPos;
flat in vec4 v_cell;
flat in float v_depthHalf;
flat in vec3 v_anchorView;
flat in vec3 v_up;
flat in vec2 v_ground;
flat in vec3 v_tint;
flat in float v_flash;
flat in float v_alpha;
flat in float v_fogAmount;
#ifdef LIGHTS
flat in vec3 v_lightPos;
#endif

layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 interactId;

void main() {
    ivec2 texel = ivec2(v_cell.xy) + clamp(ivec2(floor(v_texel)), ivec2(0), ivec2(v_cell.zw) - 1);
    vec4 color = texelFetch(u_atlas, texel, 0);
    // A solid texel is whole (the bake sees to it), a see-through one has its own alpha
    bool solid = color.a > 0.99;
    bool wanted = u_pass == PASS_CLEAR ? (!solid && color.a > 0.0) : solid;
    // As a model's faces are drawn: unless faded right out
    if (!wanted || v_alpha < 0.01) {
        discard;
    }

    // The bake's orthographic depth, 0 nearest, over the cell's half depth either way: how far
    // towards the camera the model was here, from the quad
    float depth = texelFetch(u_atlasDepth, texel, 0).r;
    float towardsCamera = v_depthHalf * (1.0 - 2.0 * depth);
    // The bake looked straight down the camera's axis, but this pixel's ray leans off it, the
    // more the further it is from the middle of the screen: taken as it is, that depth puts
    // the near half of what lies on the ground (a shadow, a foot) under the ground there. So
    // the depth is where this pixel's ray is as high as the model's point was, which is on
    // the ground when that was. A ray that's nearly level never gets there, and takes the
    // depth as it is.
    float along = dot(v_up, v_viewPos);
    float steep = abs(along) / length(v_viewPos);
    float onRay = abs(along) > 0.001 ? 1.0 + v_up.z * towardsCamera / along : 1.0;
    float viewZ = mix(
        v_viewPos.z + towardsCamera,
        v_viewPos.z * onRay,
        smoothstep(0.15, 0.35, steep)
    );
    // A silhouette's: a little nearer, so a boot dipping into the ground isn't taken for one
    // behind it; and what's under the ground its feet are on is tested at the ground, as
    // actor.vert.glsl does a model's
    float lift = v_ground.x;
    if (v_ground.y >= 0.0) {
        float height = dot(v_up, v_viewPos - v_anchorView) + v_up.z * towardsCamera;
        float burial = v_ground.y - height;
        if (burial > 0.0) {
            vec3 toEye = u_projectionMatrix[3][3] == 0.0 ? v_viewPos / v_viewPos.z : vec3(0.0, 0.0, 1.0);
            float risePerDepth = dot(v_up, toEye);
            if (risePerDepth > 0.0) {
                lift += min(burial / risePerDepth, max(0.0, -viewZ * 0.5));
            }
        }
    }
    viewZ += lift;
    vec4 clip = u_projectionMatrix * vec4(v_viewPos.xy, viewZ, 1.0);
    gl_FragDepth = clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 1.0);

    interactId = vec4(0.0);
    if (u_pass == PASS_FLAT) {
        fragColor = u_flatColor.a < 0.0 ? vec4(v_tint, v_alpha) : u_flatColor;
        return;
    }
    // As actor.vert.glsl does it to a vertex's colour
    vec3 flashColor = v_flash < 0.0 ? v_tint : vec3(1.0);
    vec3 rgb = mix(color.rgb * v_tint, flashColor, abs(v_flash));
#ifdef LIGHTS
    rgb = applyLight(rgb, v_lightPos.xy, v_lightPos.z);
#endif
    fragColor = vec4(rgb, solid ? 1.0 : color.a * v_alpha);
    fragColor = mix(fragColor, u_skyColor, v_fogAmount);
    fragColor.rgb *= u_wash.rgb;
}
