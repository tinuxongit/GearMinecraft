export const COLORS = 11;

const BLOCK = `
uniform mat4 camera;
uniform vec3 palette[${COLORS}];
uvec3 placeOf(uint word) {
    return uvec3(word & 1023u, (word >> 20) & 255u, (word >> 10) & 1023u);
}
vec3 colorOf(uint word) {
    uvec3 at = placeOf(word);
    uint first = at.x * 0x1f123bb5u + at.y * 0x2c1b3c6du + at.z * 0x297a2d39u;
    uint second = (first ^ (first >> 16)) * 0x45d9f3bu;
    uint mixed = second ^ (second >> 15);
    return palette[word >> 28] * float(236u + mixed % 20u) / 255.0;
}`;

export const SURFACE_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in uvec2 face;
uniform vec3 origin;
uniform vec3 across;
uniform vec3 up;
uniform float light;
out vec2 grainAt;
out vec3 tint;
${BLOCK}
const float SHADE[4] = float[4](1.0, 0.851, 0.702, 0.502);
void main() {
    uvec4 corners = uvec4(face.y, face.y >> 2, face.y >> 4, face.y >> 6) & 3u;
    vec4 shades = vec4(SHADE[corners.x], SHADE[corners.y], SHADE[corners.z], SHADE[corners.w]);
    int turn = shades.x + shades.z < shades.y + shades.w ? 0 : 1;
    int corner = gl_VertexID == 2 ? (3 + turn) & 3 : gl_VertexID == 3 ? (2 + turn) & 3 : (gl_VertexID + turn) & 3;
    float r = corner == 1 || corner == 2 ? 1.0 : 0.0;
    float t = corner >= 2 ? 1.0 : 0.0;
    grainAt = vec2(r, 1.0 - t);
    tint = colorOf(face.x) * shades[corner] * light;
    gl_Position = camera * vec4(vec3(placeOf(face.x)) + origin + across * r + up * t, 1.0);
}`;

export const CUBE_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec3 corner;
layout(location = 1) in vec2 uv;
layout(location = 2) in float light;
layout(location = 3) in uint block;
out vec2 grainAt;
out vec3 tint;
${BLOCK}
void main() {
    grainAt = uv;
    tint = colorOf(block) * light;
    gl_Position = camera * vec4(corner + vec3(placeOf(block)), 1.0);
}`;

export const FRAGMENT = `#version 300 es
precision mediump float;
uniform sampler2D grain;
in vec2 grainAt;
in vec3 tint;
out vec4 color;
void main() {
    color = vec4(tint * texture(grain, grainAt).r, 1.0);
}`;
