import { FACES } from "./faces.js";
import { faceLights } from "./lighting.js";
import { buildProgram } from "./program.js";
import { blockFragment, COLORS, CUBE_VERTEX, STAR_FRAGMENT, STAR_VERTEX, SURFACE_VERTEX } from "./shaders.js";
import { createShadows } from "./shadows.js";
import { uploadTextures } from "./textures.js";

const FACE_BYTES = 8;
const CUBE_BYTES = 4;
const STARS = 900;
const SHADOWS_UNIT = 1;
const FINE = { shadows: 4096, edge: "wide" };
const LIGHT = { shadows: 2048, edge: "narrow" };
const DAY = [0.62, 0.72, 0.86];
const SPACE = [0.055, 0.05, 0.13];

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
            vertices.push(...corner, right, 1 - top, number);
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

function uploadStars(gl) {
    const stars = new Float32Array(STARS * 4);
    let seed = 11;
    const next = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    };
    for (let i = 0; i < STARS; i++) {
        const [height, angle] = [next() * 2 - 1, next() * Math.PI * 2];
        const flat = Math.sqrt(1 - height * height);
        stars.set([Math.cos(angle) * flat, height, Math.sin(angle) * flat, next()], i * 4);
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, stars, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return vao;
}

function faces(chunk, direction, [x, y, z], top) {
    return [y > 0, y < top, z > chunk.front, z < chunk.back, x > chunk.left, x < chunk.right][direction];
}

export function createRenderer(canvas, textures) {
    const gl = canvas.getContext("webgl2", { antialias: true, powerPreference: "high-performance" });
    if (!gl) {
        throw new Error("WebGL 2 is not available");
    }
    const quality = matchMedia("(pointer: coarse)").matches ? LIGHT : FINE;
    const buildPair = (edge) => ({
        surface: buildProgram(gl, SURFACE_VERTEX, blockFragment(edge)),
        cubes: buildProgram(gl, CUBE_VERTEX, blockFragment(edge)),
    });
    const shaded = buildPair(quality.edge);
    const unshaded = buildPair("none");
    const everyProgram = [shaded, unshaded].flatMap((pair) => Object.values(pair));
    const { corners, order } = uploadCorners(gl);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    uploadTextures(gl, textures);
    gl.activeTexture(gl.TEXTURE0 + SHADOWS_UNIT);
    const shadows = createShadows(gl, quality.shadows);
    for (const { program, at } of everyProgram) {
        gl.useProgram(program);
        gl.uniform1i(at.shadows ?? null, SHADOWS_UNIT);
    }
    for (const { program, at } of [shaded.cubes, unshaded.cubes]) {
        gl.useProgram(program);
        gl.uniform3fv(
            at.normals ?? null,
            FACES.flatMap(({ normal }) => normal),
        );
    }
    const pixel = new Uint8Array(4);
    const starProgram = buildProgram(gl, STAR_VERTEX, STAR_FRAGMENT);
    const stars = uploadStars(gl);
    let mode = "surface";
    let world = null;
    let lights = [];
    let colors = null;
    const look = { shadows: true, textures: true };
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

    const drawSurface = (at, eye) => {
        gl.uniform1f(at.corners, world.shading.corners);
        let triangles = 0;
        FACES.forEach((face, direction) => {
            gl.uniform3fv(at.origin, face.origin);
            gl.uniform3fv(at.across, face.across);
            gl.uniform3fv(at.up, face.up);
            gl.uniform3fv(at.ambient, lights[direction].ambient);
            gl.uniform3fv(at.sunlight, lights[direction].sunlight);
            gl.uniform1i(at.part, face.part);
            for (const chunk of chunks) {
                const part = chunk.parts[direction];
                if (part.count > 0 && faces(chunk, direction, eye, world.top)) {
                    gl.uniform2ui(at.place, chunk.left, chunk.front);
                    gl.bindVertexArray(part.vao);
                    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, part.count);
                    triangles += part.count * 2;
                }
            }
        });
        return triangles;
    };

    const drawCubes = (at) => {
        gl.uniform3fv(
            at.ambients,
            lights.flatMap(({ ambient }) => ambient),
        );
        gl.uniform3fv(
            at.sunlights,
            lights.flatMap(({ sunlight }) => sunlight),
        );
        let triangles = 0;
        for (const { parts, left, front } of chunks) {
            gl.uniform2ui(at.place, left, front);
            gl.bindVertexArray(parts[0].vao);
            gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, parts[0].count);
            triangles += parts[0].count * 12;
        }
        return triangles;
    };

    const drawStars = ({ matrix, eye, far }) => {
        const { program, at } = starProgram;
        gl.useProgram(program);
        gl.uniformMatrix4fv(at.camera, false, matrix);
        gl.uniform3fv(at.eye, eye);
        gl.uniform1f(at.far, far);
        gl.uniform1f(at.scale, Math.max(canvas.height / 900, 1));
        gl.bindVertexArray(stars);
        gl.depthMask(false);
        gl.drawArrays(gl.POINTS, 0, STARS);
        gl.depthMask(true);
    };

    const paint = () => {
        const palette = new Float32Array(COLORS * 4);
        for (let block = 0; block < COLORS; block++) {
            const plain = [...colors.slice(block * 4, block * 4 + 3), 1];
            palette.set(look.textures && textures.isTextured(block) ? [1, 1, 1, 0] : plain, block * 4);
        }
        const layers = look.textures ? textures.layers : new Uint32Array(textures.layers.length);
        for (const { program, at } of everyProgram) {
            gl.useProgram(program);
            gl.uniform4fv(at.palette, palette);
            gl.uniform3uiv(at.layers, layers);
        }
    };

    const distanceTo = (chunk, eye) =>
        Math.hypot((chunk.left + chunk.right) / 2 - eye[0], (chunk.front + chunk.back) / 2 - eye[2]);

    return {
        reset(nextWorld, nextMode) {
            for (const { buffer, parts } of chunks) {
                gl.deleteBuffer(buffer);
                for (const { vao } of parts) {
                    gl.deleteVertexArray(vao);
                }
            }
            chunks = [];
            mode = nextMode;
            world = nextWorld;
            lights = faceLights(world.shading);
            shadows.begin(world);
            gl.clearColor(...(world.space ? SPACE : DAY), 1);
        },
        setPalette(bytes) {
            if (bytes.length !== COLORS * 4) {
                throw new Error("the palette has the wrong size");
            }
            colors = Array.from(bytes, (part) => part / 255);
            paint();
        },
        show(part, shown) {
            look[part] = shown;
            if (colors) {
                paint();
            }
        },
        addChunk({ data, counts, ...bounds }) {
            const buffer = gl.createBuffer();
            gl.bindVertexArray(null);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
            const chunk = {
                ...bounds,
                buffer,
                parts: mode === "surface" ? addSurface(counts) : addCubes(counts[0], buffer),
            };
            chunks.push(chunk);
            shadows.add(chunk);
        },
        ranOutOfMemory: () => gl.getError() === gl.OUT_OF_MEMORY,
        draw(camera) {
            const { matrix, eye } = camera;
            const { program, at } = (look.shadows ? shaded : unshaded)[mode];
            if (look.shadows) {
                shadows.update(mode);
            }
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            if (world.space) {
                drawStars(camera);
            }
            gl.useProgram(program);
            gl.uniformMatrix4fv(at.camera, false, matrix);
            if (look.shadows) {
                shadows.apply(at);
            }
            chunks.sort((a, b) => distanceTo(a, eye) - distanceTo(b, eye));
            return mode === "surface" ? drawSurface(at, eye) : drawCubes(at);
        },
        waitForGpu() {
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        },
    };
}
