const MAX_WORKERS = 8;
const COARSE_WORKERS = 4;

async function get(url, read) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`${url}: ${response.status}`);
    }
    return read(response);
}

const compiled = get("world.wasm", async (response) => WebAssembly.compile(await response.arrayBuffer()));
compiled.catch(() => {});

function countWorkers() {
    const limit = matchMedia("(pointer: coarse)").matches ? COARSE_WORKERS : MAX_WORKERS;
    return Math.min(Math.max((navigator.hardwareConcurrency || 2) - 1, 1), limit);
}

export function loadWorld(world, mode, { onPalette, onChunk, onDone, onError }) {
    const workers = [];
    let stopped = false;
    const stop = () => {
        stopped = true;
        for (const worker of workers) {
            worker.terminate();
        }
    };
    const fail = (message) => {
        if (!stopped) {
            stop();
            onError(message);
        }
    };
    const begin = async () => {
        const settings = world.kind === "island" ? [world.side, world.height, world.depth, world.relief] : [];
        const input = world.kind === "model" ? await get(world.file, (response) => response.text()) : "";
        const module = await compiled;
        if (stopped) {
            return;
        }
        const count = Math.min(countWorkers(), world.chunks);
        let running = count;
        const receive = ({ data }) => {
            if (stopped) {
                return;
            }
            if (data.error) {
                fail(data.error);
            } else if (data.palette) {
                onPalette(data.palette);
            } else if (data.chunk) {
                onChunk(data.chunk);
            } else if (--running === 0) {
                stop();
                onDone();
            }
        };
        for (let index = 0; index < count; index++) {
            const worker = new Worker("world-worker.js", { type: "module" });
            worker.onmessage = receive;
            worker.onerror = () => fail("The world could not be loaded.");
            worker.postMessage({
                module,
                mode,
                input,
                args: [mode, index, count, world.kind, ...settings].map(String),
            });
            workers.push(worker);
        }
    };
    begin().catch((error) => fail(error.message));
    return { stop };
}
