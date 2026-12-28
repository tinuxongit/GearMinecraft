import { runModule } from "./wasi.js";

const DIRECTIONS = 6;
const HEAD_WORDS = 6 + DIRECTIONS;

function createReader(wordsPerItem) {
    let pending = new Uint8Array(1 << 20);
    let length = 0;
    let paletteDone = false;

    const readWords = (at, count) => new Uint32Array(pending.slice(at, at + count * 4).buffer);

    const consume = (bytes) => {
        pending.copyWithin(0, bytes, length);
        length -= bytes;
    };

    const takePalette = () => {
        if (length < 4) {
            return false;
        }
        const bytes = 4 + readWords(0, 1)[0] * 4;
        if (length < bytes) {
            return false;
        }
        const palette = pending.slice(4, bytes);
        consume(bytes);
        paletteDone = true;
        postMessage({ palette });
        return true;
    };

    const takeChunk = () => {
        if (length < HEAD_WORDS * 4) {
            return false;
        }
        const [left, front, right, back, solid, water, ...counts] = readWords(0, HEAD_WORDS);
        const items = counts.reduce((sum, count) => sum + count, 0);
        const bytes = (HEAD_WORDS + items * wordsPerItem) * 4;
        if (length < bytes) {
            return false;
        }
        const data = pending.slice(HEAD_WORDS * 4, bytes);
        consume(bytes);
        postMessage({ chunk: { left, front, right, back, solid, water, counts, data } }, [data.buffer]);
        return true;
    };

    return {
        add(bytes) {
            if (length + bytes.length > pending.length) {
                const grown = new Uint8Array(Math.max(pending.length * 2, length + bytes.length));
                grown.set(pending.subarray(0, length));
                pending = grown;
            }
            pending.set(bytes, length);
            length += bytes.length;
            let found = true;
            while (found) {
                found = paletteDone ? takeChunk() : takePalette();
            }
        },
        finish() {
            if (length > 0 || !paletteDone) {
                throw new Error("world data is incomplete");
            }
        },
    };
}

addEventListener("message", async ({ data: { mode, world } }) => {
    try {
        const reader = createReader(mode === "surface" ? 2 : 1);
        const args = [mode, world.side, world.height, world.depth, world.relief].map(String);
        await runModule("world.wasm", args, reader.add);
        reader.finish();
        postMessage({ done: true });
    } catch (error) {
        postMessage({ error: error.message });
    }
});
