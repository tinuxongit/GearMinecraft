const MAX_WORKERS = 16;
const COARSE_WORKERS = 6;

async function get(url, read) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`${url}: ${response.status}`);
    }
    return read(response);
}

const compiled = get("world.wasm", async (response) => WebAssembly.compile(await response.arrayBuffer()));
compiled.catch(() => {});

const limit = matchMedia("(pointer: coarse)").matches ? COARSE_WORKERS : MAX_WORKERS;
export const threadCount = navigator.hardwareConcurrency || 2;
const workerCount = Math.min(Math.max(threadCount - 1, 1), limit);
const createWorker = () => new Worker("world-worker.js", { type: "module" });
const idle = Array.from({ length: workerCount }, createWorker);

export function loadWorld(world, { onPalette, onChunk, onDone, onError }) {
    const busy = new Set();
    const cost = { threads: 0, cpu: 0, memory: 0 };
    let stopped = false;
    const stop = () => {
        stopped = true;
        for (const worker of busy) {
            worker.terminate();
            idle.push(createWorker());
        }
        busy.clear();
    };
    const fail = (message) => {
        if (!stopped) {
            stop();
            onError(message);
        }
    };
    const receive = (worker, data) => {
        if (stopped) {
            return;
        }
        if (data.error) {
            fail(data.error);
        } else if (data.palette) {
            onPalette(data.palette);
        } else if (data.chunk) {
            onChunk(data.chunk);
        } else {
            cost.cpu += data.done.cpu;
            cost.memory += data.done.memory;
            busy.delete(worker);
            idle.push(worker);
            if (busy.size === 0) {
                stopped = true;
                onDone(cost);
            }
        }
    };
    const begin = async () => {
        const settings = world.kind === "island" ? [world.side, world.height, world.depth, world.relief] : [];
        const model = world.kind === "model" ? await get(world.file, (response) => response.text()) : null;
        const module = await compiled;
        if (stopped) {
            return;
        }
        const count = Math.min(workerCount, world.chunks);
        cost.threads = count;
        const taken = globalThis.crossOriginIsolated ? new Int32Array(new SharedArrayBuffer(4)) : null;
        for (const [index, worker] of idle.splice(0, count).entries()) {
            busy.add(worker);
            worker.onmessage = ({ data }) => receive(worker, data);
            worker.onerror = () => fail("The world could not be loaded.");
            worker.postMessage({
                module,
                args: [world.kind, ...settings].map(String),
                work: { model, chunks: world.chunks, taken, index, count },
            });
        }
    };
    begin().catch((error) => fail(error.message));
    return { stop };
}
