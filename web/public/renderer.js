import { FACES } from "./faces.js";
import { createGpuTimer, readGpuName } from "./gpu.js";
import { faceLights } from "./lighting.js";
import { buildProgram } from "./program.js";
import {
    blockFragment,
    COLORS,
    FLAKE_FRAGMENT,
    FLAKE_VERTEX,
    STAR_FRAGMENT,
    STAR_VERTEX,
    SURFACE_VERTEX,
} from "./shaders.js";
import { createShadows } from "./shadows.js";
import { uploadTextures } from "./textures.js";

const FACE_BYTES = 8;
const STARS = 900;
const SHADOWS_UNIT = 1;
const FINE = { shadows: 4096, edge: "wide" };
const LIGHT = { shadows: 2048, edge: "narrow" };
const FLAKES = 1500;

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
    const shaded = buildProgram(gl, SURFACE_VERTEX, blockFragment(quality.edge));
    const unshaded = buildProgram(gl, SURFACE_VERTEX, blockFragment("none"));
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    const textureBytes = uploadTextures(gl, textures);
    gl.activeTexture(gl.TEXTURE0 + SHADOWS_UNIT);
    const shadows = createShadows(gl, quality.shadows);
    gl.useProgram(shaded.program);
    gl.uniform1i(shaded.at.shadows, SHADOWS_UNIT);
    const pixel = new Uint8Array(4);
    const starProgram = buildProgram(gl, STAR_VERTEX, STAR_FRAGMENT);
    const stars = uploadStars(gl);
    const flakeProgram = buildProgram(gl, FLAKE_VERTEX, FLAKE_FRAGMENT);
    let world = null;
    let lights = [];
    let colors = null;
    const look = { shadows: true, textures: true };
    let chunks = [];
    let chunkBytes = 0;
    const drawn = { triangles: 0, calls: 0 };
    const timer = createGpuTimer(gl);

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

    const drawSurface = (at, eye) => {
        gl.uniform1f(at.corners, world.shading.corners);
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
                    drawn.triangles += part.count * 2;
                    drawn.calls++;
                }
            }
        });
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
        drawn.calls++;
        gl.depthMask(true);
    };

    const drawFlakes = ({ matrix }) => {
        const { program, at } = flakeProgram;
        gl.useProgram(program);
        gl.uniformMatrix4fv(at.camera, false, matrix);
        gl.uniform3f(at.room, world.side, world.height, world.side);
        gl.uniform1f(at.time, performance.now() / 1000);
        gl.uniform1f(at.scale, canvas.height);
        gl.bindVertexArray(null);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.drawArrays(gl.POINTS, 0, FLAKES);
        drawn.calls++;
        gl.depthMask(true);
        gl.disable(gl.BLEND);
    };

    const paint = () => {
        const palette = new Float32Array(COLORS * 4);
        const glows = Float32Array.from({ length: COLORS }, (_, block) => colors[block * 4 + 3]);
        for (let block = 0; block < COLORS; block++) {
            const plain = [...colors.slice(block * 4, block * 4 + 3), 1];
            palette.set(look.textures && textures.isTextured(block) ? [1, 1, 1, 0] : plain, block * 4);
        }
        const layers = look.textures ? textures.layers : new Uint32Array(textures.layers.length);
        for (const { program, at } of [shaded, unshaded]) {
            gl.useProgram(program);
            gl.uniform4fv(at.palette, palette);
            gl.uniform1fv(at.glows, glows);
            gl.uniform3uiv(at.layers, layers);
        }
    };

    const distanceTo = (chunk, eye) =>
        Math.hypot((chunk.left + chunk.right) / 2 - eye[0], (chunk.front + chunk.back) / 2 - eye[2]);

    return {
        reset(nextWorld) {
            for (const { buffer, parts } of chunks) {
                gl.deleteBuffer(buffer);
                for (const { vao } of parts) {
                    gl.deleteVertexArray(vao);
                }
            }
            chunks = [];
            chunkBytes = 0;
            world = nextWorld;
            lights = faceLights(world.shading);
            shadows.begin(world);
            gl.clearColor(...world.sky.color, 1);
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
            chunkBytes += data.byteLength;
            const chunk = {
                ...bounds,
                buffer,
                parts: addSurface(counts),
            };
            chunks.push(chunk);
            shadows.add(chunk);
        },
        gpuName: readGpuName(gl),
        takeGpuTime: timer.take,
        gpuBytes: () => chunkBytes + textureBytes + shadows.bytes,
        ranOutOfMemory: () => gl.getError() === gl.OUT_OF_MEMORY,
        draw(camera) {
            const { matrix, eye } = camera;
            timer.begin();
            drawn.triangles = 0;
            drawn.calls = 0;
            const { program, at } = look.shadows ? shaded : unshaded;
            if (look.shadows) {
                shadows.update();
            }
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            if (world.sky.stars) {
                drawStars(camera);
            }
            gl.useProgram(program);
            gl.uniformMatrix4fv(at.camera, false, matrix);
            if (look.shadows) {
                shadows.apply(at);
            }
            chunks.sort((a, b) => distanceTo(a, eye) - distanceTo(b, eye));
            drawSurface(at, eye);
            if (world.sky.flakes) {
                drawFlakes(camera);
            }
            timer.end();
            return drawn;
        },
        waitForGpu() {
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        },
    };
}
