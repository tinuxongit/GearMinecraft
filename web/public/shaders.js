export const COLORS = 32;

const BLOCK = `
uniform mat4 camera;
uniform vec3 palette[${COLORS}];
uniform uvec2 place;
uvec3 placeOf(uint word) {
    return uvec3((word & 63u) + place.x, (word >> 12) & 1023u, ((word >> 6) & 63u) + place.y);
}
vec3 colorOf(uint word) {
    uvec3 at = placeOf(word);
    uint first = at.x * 0x1f123bb5u + at.y * 0x2c1b3c6du + at.z * 0x297a2d39u;
    uint second = (first ^ (first >> 16)) * 0x45d9f3bu;
    uint mixed = second ^ (second >> 15);
    return palette[word >> 22] * float(236u + mixed % 20u) / 255.0;
}`;

export const SURFACE_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in uvec2 face;
uniform vec3 origin;
uniform vec3 across;
uniform vec3 up;
uniform float light;
uniform float shadow;
invariant gl_Position;
out vec2 grainAt;
flat out vec3 tint;
centroid out float shade;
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
    tint = colorOf(face.x) * light;
    shade = mix(1.0, shades[corner], shadow);
    gl_Position = camera * vec4(vec3(placeOf(face.x)) + origin + across * r + up * t, 1.0);
}`;

export const CUBE_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec3 corner;
layout(location = 1) in vec2 uv;
layout(location = 2) in float side;
layout(location = 3) in uint block;
uniform float lights[6];
invariant gl_Position;
out vec2 grainAt;
flat out vec3 tint;
centroid out float shade;
${BLOCK}
void main() {
    grainAt = uv;
    tint = colorOf(block) * lights[int(side)];
    shade = 1.0;
    gl_Position = camera * vec4(corner + vec3(placeOf(block)), 1.0);
}`;

export const FRAGMENT = `#version 300 es
precision mediump float;
uniform sampler2D grain;
in vec2 grainAt;
flat in vec3 tint;
centroid in float shade;
out vec4 color;
void main() {
    color = vec4(tint * clamp(shade, 0.5, 1.0) * texture(grain, grainAt).r, 1.0);
}`;

export const STAR_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 star;
uniform mat4 camera;
uniform vec3 eye;
uniform float far;
uniform float scale;
out vec3 tint;
void main() {
    tint = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.88, 0.7), fract(star.w * 7.0)) * (0.45 + 0.55 * fract(star.w * 3.0));
    gl_Position = camera * vec4(eye + star.xyz * far * 0.9, 1.0);
    gl_PointSize = (1.0 + 2.0 * star.w * star.w) * scale;
}`;

export const STAR_FRAGMENT = `#version 300 es
precision mediump float;
in vec3 tint;
out vec4 color;
void main() {
    color = vec4(tint, 1.0);
}`;
