export const COLORS = 48;

const PLACE = `
uniform mat4 camera;
uniform uvec2 place;
uvec3 placeOf(uint word) {
    return uvec3((word & 63u) + place.x, (word >> 12) & 1023u, ((word >> 6) & 63u) + place.y);
}`;

const LOOK = `
uniform vec4 palette[${COLORS}];
uniform uvec3 layers[${COLORS}];
uniform float glows[${COLORS}];
uniform mat4 sun;
uniform float lift;
invariant gl_Position;
out vec2 grainAt;
out vec3 sunAt;
flat out float layer;
flat out vec3 cool;
flat out vec3 warm;
centroid out float shade;
vec3 colorOf(uint word) {
    uvec3 at = placeOf(word);
    uint first = at.x * 0x1f123bb5u + at.y * 0x2c1b3c6du + at.z * 0x297a2d39u;
    uint second = (first ^ (first >> 16)) * 0x45d9f3bu;
    uint mixed = second ^ (second >> 15);
    vec4 paint = palette[word >> 22];
    return paint.rgb * mix(1.0, float(236u + mixed % 20u) / 255.0, paint.a);
}
void show(uint word, vec3 at, vec3 normal, int part, vec3 ambient, vec3 sunlight) {
    vec3 tint = colorOf(word);
    float glow = glows[word >> 22];
    cool = tint * mix(ambient, vec3(1.15), glow);
    warm = tint * sunlight * (1.0 - glow);
    layer = float(layers[word >> 22][part]);
    sunAt = (sun * vec4(at + normal * lift, 1.0)).xyz * 0.5 + 0.5;
    gl_Position = camera * vec4(at, 1.0);
}`;

export const SURFACE_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in uvec2 face;
uniform vec3 origin;
uniform vec3 across;
uniform vec3 up;
uniform vec3 ambient;
uniform vec3 sunlight;
uniform float corners;
uniform int part;
${PLACE}
${LOOK}
const float SHADE[4] = float[4](1.0, 0.851, 0.702, 0.502);
void main() {
    uvec4 levels = uvec4(face.y, face.y >> 2, face.y >> 4, face.y >> 6) & 3u;
    vec4 shades = vec4(SHADE[levels.x], SHADE[levels.y], SHADE[levels.z], SHADE[levels.w]);
    int turn = shades.x + shades.z < shades.y + shades.w ? 0 : 1;
    int corner = gl_VertexID == 2 ? (3 + turn) & 3 : gl_VertexID == 3 ? (2 + turn) & 3 : (gl_VertexID + turn) & 3;
    float r = corner == 1 || corner == 2 ? 1.0 : 0.0;
    float t = corner >= 2 ? 1.0 : 0.0;
    grainAt = vec2(r, 1.0 - t);
    shade = mix(1.0, shades[corner], corners);
    vec3 at = vec3(placeOf(face.x)) + origin + across * r + up * t;
    show(face.x, at, cross(across, up), part, ambient, sunlight);
}`;

const SOFT_EDGE = {
    none: `
float sunlit(vec3 at) {
    return 1.0;
}`,
    wide: `
float sunlit(vec3 at) {
    vec2 size = vec2(textureSize(shadows, 0));
    vec2 spot = at.xy * size + 0.5;
    vec2 base = floor(spot);
    vec2 s = spot - base;
    base -= 0.5;
    vec2 w0 = 4.0 - 3.0 * s;
    vec2 w2 = 1.0 + 3.0 * s;
    vec2 p0 = (base + (3.0 - 2.0 * s) / w0 - 2.0) / size;
    vec2 p1 = (base + (3.0 + s) / 7.0) / size;
    vec2 p2 = (base + s / w2 + 2.0) / size;
    float low = w0.x * w0.y * tap(p0.x, p0.y) + 7.0 * w0.y * tap(p1.x, p0.y) + w2.x * w0.y * tap(p2.x, p0.y);
    float mid = w0.x * tap(p0.x, p1.y) + 7.0 * tap(p1.x, p1.y) + w2.x * tap(p2.x, p1.y);
    float top = w0.x * w2.y * tap(p0.x, p2.y) + 7.0 * w2.y * tap(p1.x, p2.y) + w2.x * w2.y * tap(p2.x, p2.y);
    return (low + 7.0 * mid + top) / 144.0;
}`,
    narrow: `
float sunlit(vec3 at) {
    vec2 size = vec2(textureSize(shadows, 0));
    vec2 spot = at.xy * size + 0.5;
    vec2 base = floor(spot);
    vec2 s = spot - base;
    base -= 0.5;
    vec2 w0 = 3.0 - 2.0 * s;
    vec2 w1 = 1.0 + 2.0 * s;
    vec2 p0 = (base + (2.0 - s) / w0 - 1.0) / size;
    vec2 p1 = (base + s / w1 + 1.0) / size;
    float low = w0.x * w0.y * tap(p0.x, p0.y) + w1.x * w0.y * tap(p1.x, p0.y);
    float top = w0.x * w1.y * tap(p0.x, p1.y) + w1.x * w1.y * tap(p1.x, p1.y);
    return (low + top) / 16.0;
}`,
};

export const blockFragment = (edge) => `#version 300 es
precision highp float;
precision mediump sampler2DArray;
precision highp sampler2DShadow;
uniform sampler2DArray grain;
uniform sampler2DShadow shadows;
in vec2 grainAt;
in vec3 sunAt;
flat in float layer;
flat in vec3 cool;
flat in vec3 warm;
centroid in float shade;
out vec4 color;
#define tap(x, y) texture(shadows, vec3(x, y, at.z))
${SOFT_EDGE[edge]}
void main() {
    float corner = clamp(shade, 0.5, 1.0);
    vec3 light = cool * corner;
    if (warm.r > 0.0) {
        light += warm * sunlit(sunAt) * (0.5 + 0.5 * corner);
    }
    color = vec4(light * texture(grain, vec3(grainAt, layer)).rgb, 1.0);
}`;

export const SURFACE_SHADOW_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in uvec2 face;
uniform vec3 origin;
uniform vec3 across;
uniform vec3 up;
${PLACE}
void main() {
    vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
    gl_Position = camera * vec4(vec3(placeOf(face.x)) + origin + across * corner.x + up * corner.y, 1.0);
}`;

export const SHADOW_FRAGMENT = `#version 300 es
precision mediump float;
void main() {}`;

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

export const FLAKE_VERTEX = `#version 300 es
precision highp float;
uniform mat4 camera;
uniform vec3 room;
uniform float time;
uniform float scale;
float chance(float part) {
    return fract(sin(float(gl_VertexID) * 12.9898 + part * 78.233) * 43758.5453);
}
void main() {
    float sway = sin(time * (0.5 + chance(4.0)) + chance(5.0) * 6.28) * 0.012;
    vec3 spot = vec3(chance(1.0) + sway, chance(2.0) - time * (0.02 + 0.025 * chance(6.0)), chance(3.0) + sway);
    gl_Position = camera * vec4((fract(spot) * 1.3 - vec3(0.15, 0.1, 0.15)) * room, 1.0);
    gl_PointSize = clamp((1.0 + chance(7.0)) * scale * 1.1 / gl_Position.w, 1.5, 24.0);
}`;

export const FLAKE_FRAGMENT = `#version 300 es
precision mediump float;
out vec4 color;
void main() {
    float far = length(gl_PointCoord - 0.5);
    color = vec4(1.0, 1.0, 1.0, 0.85 * smoothstep(0.5, 0.2, far));
}`;
