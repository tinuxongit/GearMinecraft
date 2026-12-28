import { COLORS, CUBE_VERTEX, FRAGMENT, SURFACE_VERTEX } from "./shaders.js";

const LIGHT = [0.436, 0.873, 0.218];
const FACE_BYTES = 8;
const CUBE_BYTES = 4;

const FACES = [
    { normal: [0, 1, 0], across: [1, 0, 0], up: [0, 0, -1], origin: [0, 1, 1] },
    { normal: [0, -1, 0], across: [1, 0, 0], up: [0, 0, 1], origin: [0, 0, 0] },
    { normal: [0, 0, 1], across: [1, 0, 0], up: [0, 1, 0], origin: [0, 0, 1] },
    { normal: [0, 0, -1], across: [-1, 0, 0], up: [0, 1, 0], origin: [1, 0, 0] },
    { normal: [1, 0, 0], across: [0, 0, -1], up: [0, 1, 0], origin: [1, 0, 1] },
    { normal: [-1, 0, 0], across: [0, 0, 1], up: [0, 1, 0], origin: [0, 0, 0] },
].map((face) => ({
    ...face,
    light: 0.5 + 0.5 * Math.max(face.normal[0] * LIGHT[0] + face.normal[1] * LIGHT[1] + face.normal[2] * LIGHT[2], 0),
}));

function buildProgram(gl, vertex) {
    const program = gl.createProgram();
    for (const [type, source] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, FRAGMENT],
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
    const at = {};
    for (const name of ["camera", "palette", "origin", "across", "up", "light"]) {
        at[name] = gl.getUniformLocation(program, name);
    }
    return { program, at };
}

function uploadCorners(gl) {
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
            vertices.push(...corner, right, 1 - top, face.light);
        }
        indices.push(...[0, 1, 2, 0, 2, 3].map((step) => number * 4 + step));
    });
    const [corners, order] = [gl.createBuffer(), gl.createBuffer()];
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    return { corners, order };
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

function faces(chunk, direction, eye) {
    const [x, , z] = eye;
    return [true, eye[1] < 0, z > chunk.front, z < chunk.back, x > chunk.left, x < chunk.right][direction];
}

export function createRenderer(canvas) {
    const gl = canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance" });
    if (!gl) {
        throw new Error("WebGL 2 is not available");
    }
    const programs = { surface: buildProgram(gl, SURFACE_VERTEX), cubes: buildProgram(gl, CUBE_VERTEX) };
    const { corners, order } = uploadCorners(gl);
    uploadGrain(gl);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0.62, 0.72, 0.86, 1);
    const pixel = new Uint8Array(4);
    let mode = "surface";
    let chunks = [];

    const addSurface = (counts) => {
        let start = 0;
        return counts.map((count) => {
            const vao = gl.createVertexArray();
            gl.bindVertexArray(vao);
            gl.enableVertexAttribArray(0);
            gl.vertexAttribIPointer(0, 2, gl.UNSIGNED_INT, FACE_BYTES, start);
            gl.vertexAttribDivisor(0, 1);
            start += count * FACE_BYTES;
            return { vao, count };
        });
    };

    const addCubes = (count, buffer) => {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
        gl.bindBuffer(gl.ARRAY_BUFFER, corners);
        [3, 2, 1].reduce((offset, size, index) => {
            gl.enableVertexAttribArray(index);
            gl.vertexAttribPointer(index, size, gl.FLOAT, false, 24, offset);
            return offset + size * 4;
        }, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(3);
        gl.vertexAttribIPointer(3, 1, gl.UNSIGNED_INT, CUBE_BYTES, 0);
        gl.vertexAttribDivisor(3, 1);
        return [{ vao, count }];
    };

    const drawSurface = (eye) => {
        const { at } = programs.surface;
        let triangles = 0;
        FACES.forEach((face, direction) => {
            gl.uniform3fv(at.origin, face.origin);
            gl.uniform3fv(at.across, face.across);
            gl.uniform3fv(at.up, face.up);
            gl.uniform1f(at.light, face.light);
            for (const chunk of chunks) {
                const part = chunk.parts[direction];
                if (part.count > 0 && faces(chunk, direction, eye)) {
                    gl.bindVertexArray(part.vao);
                    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, part.count);
                    triangles += part.count * 2;
                }
            }
        });
        return triangles;
    };

    const drawCubes = () => {
        let triangles = 0;
        for (const { parts } of chunks) {
            gl.bindVertexArray(parts[0].vao);
            gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, parts[0].count);
            triangles += parts[0].count * 12;
        }
        return triangles;
    };

    const distanceTo = (chunk, eye) =>
        Math.hypot((chunk.left + chunk.right) / 2 - eye[0], (chunk.front + chunk.back) / 2 - eye[2]);

    return {
        reset(nextMode) {
            for (const { buffer, parts } of chunks) {
                gl.deleteBuffer(buffer);
                for (const { vao } of parts) {
                    gl.deleteVertexArray(vao);
                }
            }
            chunks = [];
            mode = nextMode;
        },
        setPalette(bytes) {
            if (bytes.length !== COLORS * 4) {
                throw new Error("the palette has the wrong size");
            }
            const colors = new Float32Array(COLORS * 3);
            for (let i = 0; i < colors.length; i++) {
                colors[i] = bytes[Math.floor(i / 3) * 4 + (i % 3)] / 255;
            }
            for (const { program, at } of Object.values(programs)) {
                gl.useProgram(program);
                gl.uniform3fv(at.palette, colors);
            }
        },
        addChunk({ data, counts, ...bounds }) {
            const buffer = gl.createBuffer();
            gl.bindVertexArray(null);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
            chunks.push({
                ...bounds,
                buffer,
                parts: mode === "surface" ? addSurface(counts) : addCubes(counts[0], buffer),
            });
        },
        ranOutOfMemory: () => gl.getError() === gl.OUT_OF_MEMORY,
        draw({ matrix, eye }) {
            const { program, at } = programs[mode];
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.useProgram(program);
            gl.uniformMatrix4fv(at.camera, false, matrix);
            chunks.sort((a, b) => distanceTo(a, eye) - distanceTo(b, eye));
            return mode === "surface" ? drawSurface(eye) : drawCubes();
        },
        waitForGpu() {
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        },
    };
}
