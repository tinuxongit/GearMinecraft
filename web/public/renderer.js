const LIGHT = "const vec3 LIGHT = vec3(0.436, 0.873, 0.218);";

const SURFACE_VERTEX = `#version 300 es
uniform mat4 camera;
uniform vec2 place;
layout(location = 0) in vec3 position;
layout(location = 1) in vec2 uv;
layout(location = 2) in vec4 color;
out highp vec3 where;
out vec2 grainAt;
out vec3 tint;
void main() {
    where = position + vec3(place.x, 0.0, place.y);
    grainAt = uv / 256.0;
    tint = color.rgb;
    gl_Position = camera * vec4(where, 1.0);
}`;

const SURFACE_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D grain;
in highp vec3 where;
in vec2 grainAt;
in vec3 tint;
out vec4 color;
${LIGHT}
void main() {
    vec3 normal = normalize(cross(dFdx(where), dFdy(where)));
    float light = 0.5 + 0.5 * max(dot(normal, LIGHT), 0.0);
    color = vec4(tint * texture(grain, grainAt).r * light, 1.0);
}`;

const CUBE_VERTEX = `#version 300 es
uniform mat4 camera;
layout(location = 0) in vec3 corner;
layout(location = 1) in vec2 uv;
layout(location = 2) in vec3 normal;
layout(location = 3) in vec4 block;
layout(location = 4) in vec4 color;
out vec2 grainAt;
out vec3 tint;
${LIGHT}
void main() {
    grainAt = uv;
    tint = color.rgb * (0.5 + 0.5 * max(dot(normal, LIGHT), 0.0));
    gl_Position = camera * vec4(corner + block.xyz, 1.0);
}`;

const CUBE_FRAGMENT = `#version 300 es
precision mediump float;
uniform sampler2D grain;
in vec2 grainAt;
in vec3 tint;
out vec4 color;
void main() {
    color = vec4(tint * texture(grain, grainAt).r, 1.0);
}`;

const FACES = [
    { normal: [0, 1, 0], across: [1, 0, 0], up: [0, 0, -1], origin: [0, 1, 1] },
    { normal: [0, -1, 0], across: [1, 0, 0], up: [0, 0, 1], origin: [0, 0, 0] },
    { normal: [0, 0, 1], across: [1, 0, 0], up: [0, 1, 0], origin: [0, 0, 1] },
    { normal: [0, 0, -1], across: [-1, 0, 0], up: [0, 1, 0], origin: [1, 0, 0] },
    { normal: [1, 0, 0], across: [0, 0, -1], up: [0, 1, 0], origin: [1, 0, 1] },
    { normal: [-1, 0, 0], across: [0, 0, 1], up: [0, 1, 0], origin: [0, 0, 0] },
];

function buildProgram(gl, vertex, fragment) {
    const program = gl.createProgram();
    for (const [type, source] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
    ]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || "shader failed");
    }
    return {
        program,
        camera: gl.getUniformLocation(program, "camera"),
        place: gl.getUniformLocation(program, "place"),
    };
}

function upload(gl, target, data) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, gl.STATIC_DRAW);
}

function attribute(gl, index, size, type, normalized, stride, offset, perInstance) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, type, normalized, stride, offset);
    gl.vertexAttribDivisor(index, perInstance ? 1 : 0);
}

function uploadChunk(gl, world, chunk) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    upload(gl, gl.ARRAY_BUFFER, new Uint8Array(world.buffer, chunk.vertexStart, chunk.vertexBytes));
    upload(gl, gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(world.buffer, chunk.indexStart, chunk.indexCount * 4));
    attribute(gl, 0, 3, gl.SHORT, false, 16, 0, false);
    attribute(gl, 1, 2, gl.SHORT, false, 16, 8, false);
    attribute(gl, 2, 4, gl.UNSIGNED_BYTE, true, 16, 12, false);
    return { vao, count: chunk.indexCount, x: chunk.x, z: chunk.z };
}

function uploadCubes(gl, world) {
    const vertices = [];
    const indices = [];
    FACES.forEach((face, number) => {
        for (const [right, top] of [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ]) {
            const corner = face.origin.map((start, axis) => start + face.across[axis] * right + face.up[axis] * top);
            vertices.push(...corner, right, 1 - top, ...face.normal);
        }
        indices.push(...[0, 1, 2, 0, 2, 3].map((step) => number * 4 + step));
    });
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    upload(gl, gl.ARRAY_BUFFER, new Float32Array(vertices));
    attribute(gl, 0, 3, gl.FLOAT, false, 32, 0, false);
    attribute(gl, 1, 2, gl.FLOAT, false, 32, 12, false);
    attribute(gl, 2, 3, gl.FLOAT, false, 32, 20, false);
    upload(gl, gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices));
    upload(gl, gl.ARRAY_BUFFER, new Uint8Array(world.buffer, world.cubeStart, world.cubeCount * 8));
    attribute(gl, 3, 4, gl.UNSIGNED_BYTE, false, 8, 0, true);
    attribute(gl, 4, 4, gl.UNSIGNED_BYTE, true, 8, 4, true);
    return { vao, count: world.cubeCount };
}

function uploadGrain(gl) {
    const size = 16;
    const pixels = new Uint8Array(size * size);
    let seed = 7;
    for (let i = 0; i < pixels.length; i++) {
        seed = (seed * 16807) % 2147483647;
        const [x, y] = [i % size, Math.floor(i / size)];
        const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1;
        pixels[i] = 226 + (seed % 30) - (edge ? 22 : 0);
    }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, pixels);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
}

export function createRenderer(canvas, world) {
    const gl = canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance" });
    if (!gl) {
        throw new Error("WebGL 2 is not available");
    }
    const surface = buildProgram(gl, SURFACE_VERTEX, SURFACE_FRAGMENT);
    const cube = buildProgram(gl, CUBE_VERTEX, CUBE_FRAGMENT);
    uploadGrain(gl);
    const chunks = world.chunks.map((chunk) => uploadChunk(gl, world, chunk));
    const cubes = uploadCubes(gl, world);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0.62, 0.72, 0.86, 1);
    const pixel = new Uint8Array(4);

    return {
        triangles: {
            surface: chunks.reduce((sum, chunk) => sum + chunk.count / 3, 0),
            cubes: cubes.count * 12,
        },
        draw(mode, matrix) {
            const shader = mode === "surface" ? surface : cube;
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.useProgram(shader.program);
            gl.uniformMatrix4fv(shader.camera, false, matrix);
            if (mode === "cubes") {
                gl.bindVertexArray(cubes.vao);
                gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, cubes.count);
                return;
            }
            for (const chunk of chunks) {
                gl.uniform2f(shader.place, chunk.x, chunk.z);
                gl.bindVertexArray(chunk.vao);
                gl.drawElements(gl.TRIANGLES, chunk.count, gl.UNSIGNED_INT, 0);
            }
        },
        waitForGpu() {
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        },
    };
}
