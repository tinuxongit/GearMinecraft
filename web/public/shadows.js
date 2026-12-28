import { FACES } from "./faces.js";
import { buildProgram } from "./program.js";
import { CUBE_SHADOW_VERTEX, SHADOW_FRAGMENT, SURFACE_SHADOW_VERTEX } from "./shaders.js";

const PADDING = 3;
const KERNEL_REACH = 2.3;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function sunAxes([x, y, z]) {
    const flat = Math.hypot(x, z);
    return { right: [z / flat, 0, -x / flat], up: [(-x * y) / flat, flat, (-z * y) / flat], ahead: [-x, -y, -z] };
}

function extent(world, axis) {
    const size = [world.side, world.height, world.side];
    const box = [0, 0];
    axis.forEach((part, index) => {
        box[part > 0 ? 1 : 0] += part * size[index];
    });
    const reach = Math.hypot(axis[0], axis[2]);
    const middle = ((axis[0] + axis[2]) * world.side) / 2;
    const rings = world.outline.map(([height, radius]) => [middle + axis[1] * height, radius * reach]);
    const low = Math.max(box[0], Math.min(...rings.map(([center, radius]) => center - radius)));
    const high = Math.min(box[1], Math.max(...rings.map(([center, radius]) => center + radius)));
    return { low: low - PADDING, high: high + PADDING };
}

function placeSun(world) {
    const { right, up, ahead } = sunAxes(world.shading.sun);
    const matrix = new Float32Array(16);
    matrix[15] = 1;
    const spans = [right, up, ahead].map((axis, row) => {
        const { low, high } = extent(world, axis);
        const scale = 2 / (high - low);
        axis.forEach((part, column) => {
            matrix[column * 4 + row] = part * scale;
        });
        matrix[12 + row] = -(low + high) / (high - low);
        return high - low;
    });
    return { matrix, widest: Math.max(spans[0], spans[1]) };
}

function createMap(gl, size) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return target;
}

export function createShadows(gl, size) {
    const programs = {
        surface: buildProgram(gl, SURFACE_SHADOW_VERTEX, SHADOW_FRAGMENT),
        cubes: buildProgram(gl, CUBE_SHADOW_VERTEX, SHADOW_FRAGMENT),
    };
    const target = createMap(gl, size);
    let world = null;
    let sun = null;
    let waiting = [];
    let drawn = 0;

    const drawSurface = (at) => {
        for (const [direction, face] of FACES.entries()) {
            if (dot(face.normal, world.shading.sun) <= 0) {
                continue;
            }
            gl.uniform3fv(at.origin, face.origin);
            gl.uniform3fv(at.across, face.across);
            gl.uniform3fv(at.up, face.up);
            for (const { parts, left, front } of waiting) {
                gl.uniform2ui(at.place, left, front);
                gl.bindVertexArray(parts[direction].vao);
                gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, parts[direction].count);
            }
        }
    };

    const drawCubes = (at) => {
        for (const { parts, left, front } of waiting) {
            gl.uniform2ui(at.place, left, front);
            gl.bindVertexArray(parts[0].vao);
            gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, parts[0].count);
        }
    };

    return {
        begin(next) {
            waiting = [];
            if (next === world && drawn === world.chunks) {
                return;
            }
            world = next;
            sun = placeSun(world);
            drawn = 0;
            gl.bindFramebuffer(gl.FRAMEBUFFER, target);
            gl.clear(gl.DEPTH_BUFFER_BIT);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        },
        add(chunk) {
            if (drawn < world.chunks) {
                waiting.push(chunk);
            }
        },
        update(mode) {
            if (waiting.length === 0) {
                return;
            }
            const { program, at } = programs[mode];
            gl.bindFramebuffer(gl.FRAMEBUFFER, target);
            gl.viewport(0, 0, size, size);
            gl.useProgram(program);
            gl.uniformMatrix4fv(at.camera, false, sun.matrix);
            (mode === "surface" ? drawSurface : drawCubes)(at);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            drawn += waiting.length;
            waiting = [];
        },
        apply(at) {
            gl.uniformMatrix4fv(at.sun, false, sun.matrix);
            gl.uniform1f(at.lift, (sun.widest / size) * KERNEL_REACH);
        },
    };
}
