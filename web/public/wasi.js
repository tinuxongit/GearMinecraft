const BAD_DESCRIPTOR = 8;
const WRONG_EXIT = /^exit [1-9]/;

function createImports(module, args, readInput, onOutput, onError, getMemory) {
    let unread = new Uint8Array();
    const encoded = args.map((arg) => new TextEncoder().encode(`${arg}\0`));
    const view = () => new DataView(getMemory().buffer);
    const calls = {
        args_sizes_get(count, size) {
            view().setUint32(count, encoded.length, true);
            view().setUint32(
                size,
                encoded.reduce((sum, arg) => sum + arg.length, 0),
                true,
            );
            return 0;
        },
        args_get(list, start) {
            let at = start;
            encoded.forEach((arg, index) => {
                view().setUint32(list + index * 4, at, true);
                new Uint8Array(getMemory().buffer).set(arg, at);
                at += arg.length;
            });
            return 0;
        },
        environ_sizes_get(count, size) {
            view().setUint32(count, 0, true);
            view().setUint32(size, 0, true);
            return 0;
        },
        fd_write(descriptor, list, count, written) {
            let total = 0;
            for (let i = 0; i < count; i++) {
                const start = view().getUint32(list + i * 8, true);
                const length = view().getUint32(list + i * 8 + 4, true);
                (descriptor === 1 ? onOutput : onError)(new Uint8Array(getMemory().buffer, start, length));
                total += length;
            }
            view().setUint32(written, total, true);
            return 0;
        },
        fd_read(_descriptor, list, count, read) {
            if (unread.length === 0) {
                unread = new TextEncoder().encode(readInput());
            }
            let total = 0;
            for (let i = 0; i < count; i++) {
                const start = view().getUint32(list + i * 8, true);
                const part = unread.subarray(0, view().getUint32(list + i * 8 + 4, true));
                new Uint8Array(getMemory().buffer).set(part, start);
                unread = unread.subarray(part.length);
                total += part.length;
            }
            view().setUint32(read, total, true);
            return 0;
        },
        fd_prestat_get: () => BAD_DESCRIPTOR,
        random_get(start, length) {
            crypto.getRandomValues(new Uint8Array(getMemory().buffer, start, length));
            return 0;
        },
        proc_exit(code) {
            throw new Error(`exit ${code}`);
        },
    };
    const imports = {};
    for (const { module: space, name } of WebAssembly.Module.imports(module)) {
        imports[space] ??= {};
        imports[space][name] = calls[name] ?? (() => 0);
    }
    return imports;
}

export async function runModule(module, args, readInput, onOutput) {
    let memory;
    let problem = "";
    const imports = createImports(
        module,
        ["world", ...args],
        readInput,
        onOutput,
        (bytes) => {
            problem += new TextDecoder().decode(bytes.slice());
        },
        () => memory,
    );
    const instance = await WebAssembly.instantiate(module, imports);
    memory = instance.exports.memory;
    try {
        instance.exports._start();
    } catch (error) {
        if (WRONG_EXIT.test(error.message) || !error.message.startsWith("exit ")) {
            throw new Error(problem || error.message);
        }
    }
    return memory.buffer.byteLength;
}
