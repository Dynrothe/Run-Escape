#version 300 es

// Drawn behind a sprite's solid faces as it's baked, writing only alpha, where they've put
// depth: every sample they cover is whole, whatever alpha a texture's edge left there, so it
// can't be taken for a see-through one (ActorSprites.bake)

precision highp float;

layout(location = 0) out vec4 fragColor;

void main() {
    fragColor = vec4(1.0);
}
