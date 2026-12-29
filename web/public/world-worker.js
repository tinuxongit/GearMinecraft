import { runModule } from "./wasi.js";

const DIRECTIONS = 6;
const HEAD_WORDS = 6 + DIRECTIONS;
const FACE_BYTES = 8;

function createReader() {
    let target = null;
    let filled = 0;
    let onFull = null;

    const expect = (bytes, next) => {
        target = new Uint8Array(bytes);
        filled = 0;
        onFull = next;
    };

    const readWords = () => new Uint32Array(target.buffer);

    const takePalette = () => {
        postMessage({ palette: target });
        expect(HEAD_WORDS * 4, takeHead);
    };

    const takeHead = () => {
        const [left, front, right, back, solid, water, ...counts] = readWords();
        const items = counts.reduce((sum, count) => sum + count, 0);
        const send = () => {
            const data = target;
            expect(HEAD_WORDS * 4, takeHead);
            postMessage({ chunk: { left, front, right, back, solid, water, counts, data } }, [data.buffer]);
        };
        expect(items * FACE_BYTES, send);
        if (items === 0) {
            send();
        }
    };

    expect(4, () => expect(readWords()[0] * 4, takePalette));

    return {
        add(bytes) {
            let read = 0;
            while (read < bytes.length) {
                const part = bytes.subarray(read, read + target.length - filled);
                target.set(part, filled);
                filled += part.length;
                read += part.length;
                if (filled === target.length) {
                    onFull();
                }
            }
        },
        finish() {
            if (filled > 0 || onFull !== takeHead) {
                throw new Error("world data is incomplete");
            }
        },
    };
}

function createInput({ model, chunks, taken, index, count }) {
    let next = index;
    let started = false;
    const take = () => {
        if (taken) {
            return Atomics.add(taken, 0, 1);
        }
        next += count;
        return next - count;
    };
    return () => {
        if (!started && model !== null) {
            started = true;
            return `${model}\nend\n`;
        }
        const chunk = take();
        return chunk < chunks ? `${chunk}\n` : "";
    };
}

addEventListener("message", async ({ data: { module, args, work } }) => {
    try {
        const started = performance.now();
        const reader = createReader();
        const memory = await runModule(module, args, createInput(work), reader.add);
        reader.finish();
        postMessage({ done: { cpu: performance.now() - started, memory } });
    } catch (error) {
        postMessage({ error: error.message });
    }
});
