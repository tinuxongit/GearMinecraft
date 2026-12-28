const BAD_DESCRIPTOR = 8;

function createHost(module, output) {
    let memory;
    const calls = {
        fd_write(descriptor, list, count, written) {
            const view = new DataView(memory.buffer);
            let total = 0;
            for (let i = 0; i < count; i++) {
                const start = view.getUint32(list + i * 8, true);
                const length = view.getUint32(list + i * 8 + 4, true);
                output[descriptor === 1 ? "data" : "errors"].push(new Uint8Array(memory.buffer, start, length).slice());
                total += length;
            }
            view.setUint32(written, total, true);
            return 0;
        },
        fd_prestat_get: () => BAD_DESCRIPTOR,
        random_get(start, length) {
            crypto.getRandomValues(new Uint8Array(memory.buffer, start, length));
            return 0;
        },
        proc_exit(code) {
            throw new Error(`exit ${code}`);
        },
        args_sizes_get: writeZeros,
        environ_sizes_get: writeZeros,
    };
    function writeZeros(first, second) {
        const view = new DataView(memory.buffer);
        view.setUint32(first, 0, true);
        view.setUint32(second, 0, true);
        return 0;
    }
    const imports = {};
    for (const { module: space, name } of WebAssembly.Module.imports(module)) {
        imports[space] ??= {};
        imports[space][name] = calls[name] ?? (() => 0);
    }
    return {
        imports,
        attach(instance) {
            memory = instance.exports.memory;
        },
    };
}

function join(parts) {
    const joined = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
        joined.set(part, at);
        at += part.length;
    }
    return joined;
}

function readWorld(bytes) {
    const view = new DataView(bytes.buffer);
    let at = 0;
    const next = () => {
        const value = view.getUint32(at, true);
        at += 4;
        return value;
    };
    const world = { side: next(), height: next(), solid: next(), water: next(), chunks: [], buffer: bytes.buffer };
    const count = next();
    for (let i = 0; i < count; i++) {
        const chunk = { x: next(), z: next(), vertexBytes: next(), indexCount: next() };
        chunk.vertexStart = at;
        at += chunk.vertexBytes;
        chunk.indexStart = at;
        at += chunk.indexCount * 4;
        world.chunks.push(chunk);
    }
    world.cubeStart = at;
    world.cubeCount = (bytes.length - at) / 8;
    if (world.cubeCount !== world.solid + world.water) {
        throw new Error("world data is incomplete");
    }
    return world;
}

async function run() {
    const response = await fetch("world.wasm");
    if (!response.ok) {
        throw new Error(`world.wasm: ${response.status}`);
    }
    const module = await WebAssembly.compile(await response.arrayBuffer());
    const output = { data: [], errors: [] };
    const host = createHost(module, output);
    const instance = await WebAssembly.instantiate(module, host.imports);
    host.attach(instance);
    try {
        instance.exports._start();
    } catch (error) {
        if (error.message !== "exit 0") {
            throw new Error(new TextDecoder().decode(join(output.errors)) || error.message);
        }
    }
    const world = readWorld(join(output.data));
    postMessage({ world }, [world.buffer]);
}

run().catch((error) => postMessage({ error: error.message }));
