import { COLORS } from "./shaders.js";

const SIZE = 16;
const PARTS = 3;

async function readImage(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`${url}: ${response.status}`);
    }
    return createImageBitmap(await response.blob());
}

export async function readTextures() {
    const response = await fetch("textures.json");
    if (!response.ok) {
        throw new Error(`textures.json: ${response.status}`);
    }
    const { image, credits, blocks } = await response.json();
    const picture = image ? await readImage(image) : null;
    const count = picture ? picture.height / SIZE : 0;
    if (picture && (picture.width !== SIZE || !Number.isInteger(count))) {
        throw new Error(`textures.json: ${image} must be a column of ${SIZE} x ${SIZE} tiles`);
    }
    const layers = new Uint32Array(COLORS * PARTS);
    for (const { block, tiles } of blocks) {
        const known = Number.isInteger(block) && block > 0 && block < COLORS;
        if (!known || tiles.length !== PARTS || !tiles.every((tile) => tile >= 0 && tile < count)) {
            throw new Error(`textures.json: block ${block} is wrong`);
        }
        layers.set(
            tiles.map((tile) => tile + 1),
            block * PARTS,
        );
    }
    return { picture, count, layers, credits, isTextured: (block) => layers[block * PARTS] > 0 };
}

function drawGrain() {
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    let seed = 7;
    for (let i = 0; i < SIZE * SIZE; i++) {
        seed = (seed * 16807) % 2147483647;
        const [x, y] = [i % SIZE, Math.floor(i / SIZE)];
        const edge = x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1;
        pixels.fill(226 + (seed % 30) - (edge ? 22 : 0), i * 4, i * 4 + 4);
    }
    return pixels;
}

export function uploadTextures(gl, { picture, count }) {
    const target = gl.TEXTURE_2D_ARRAY;
    gl.bindTexture(target, gl.createTexture());
    gl.texStorage3D(target, Math.log2(SIZE) + 1, gl.RGBA8, SIZE, SIZE, count + 1);
    gl.texSubImage3D(target, 0, 0, 0, 0, SIZE, SIZE, 1, gl.RGBA, gl.UNSIGNED_BYTE, drawGrain());
    if (picture) {
        gl.texSubImage3D(target, 0, 0, 0, 1, SIZE, SIZE, count, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    }
    gl.generateMipmap(target);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    let texels = 0;
    for (let size = SIZE; size >= 1; size /= 2) {
        texels += size * size;
    }
    return texels * (count + 1) * 4;
}
