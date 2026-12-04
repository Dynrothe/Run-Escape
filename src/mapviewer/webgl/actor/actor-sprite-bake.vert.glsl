#version 300 es

// A quad over the whole viewport at one depth, for what ActorSprites.bake does to a sprite
// after its faces are drawn (actor-sprite-solid.frag.glsl, actor-sprite-resolve.frag.glsl)

precision highp float;

uniform float u_z;

layout(location = 0) in vec2 a_corner;

void main() {
    gl_Position = vec4(a_corner, u_z, 1.0);
}
