import { createBenchmark } from "./benchmark.js";
import { placeCamera } from "./camera.js";
import { createFrameTimes } from "./frames.js";
import { loadWorld, threadCount } from "./loader.js";
import { createDetails, formatBytes, formatCount, formatMs, formatSeconds, setNumber } from "./panel.js";
import { listenToPointer } from "./pointer.js";
import { createRenderer } from "./renderer.js";
import { readTextures } from "./textures.js";
import { readWorlds } from "./worlds.js";

const TURN_PER_MS = 0.0002;
const MAX_PIXEL_RATIO = 2;
const REFRESH_MS = 500;

const element = (id) => document.getElementById(id);
const canvas = element("view");
const frameTimes = createFrameTimes();
const state = {
    world: null,
    angle: 0,
    tilt: 0,
    zoom: 1,
    frame: { aspect: 1, high: 1, low: -1 },
    dragging: false,
    loader: null,
    benchmark: null,
    fps: 0,
};

function showStatus(message) {
    element("status").textContent = message;
    element("status").hidden = message === "";
}

function fail(message) {
    state.loader?.stop();
    state.loader = null;
    showStatus(message);
}

function resize() {
    const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
    canvas.width = Math.max(Math.round(canvas.clientWidth * ratio), 1);
    canvas.height = Math.max(Math.round(canvas.clientHeight * ratio), 1);
    setNumber("resolution", `${canvas.width} x ${canvas.height}`);
    fitWorld();
}

function fitWorld() {
    const aspect = canvas.width / canvas.height;
    const tall = aspect < 1;
    const top = tall ? document.querySelector("main").getBoundingClientRect().bottom : 0;
    const bottom = tall ? element("controls").getBoundingClientRect().top : canvas.clientHeight;
    state.frame = {
        aspect,
        high: 1 - (2 * top) / canvas.clientHeight,
        low: 1 - (2 * bottom) / canvas.clientHeight,
    };
}

function updateButtons() {
    for (const button of document.querySelectorAll("[data-world]")) {
        button.setAttribute("aria-pressed", String(button.dataset.world === state.world.name));
    }
    for (const button of document.querySelectorAll("button")) {
        button.disabled = state.benchmark !== null;
    }
    element("benchmark").disabled = state.benchmark !== null || state.loader !== null;
}

function load(renderer, world) {
    state.loader?.stop();
    if (world !== state.world) {
        Object.assign(state, { world, angle: world.angle, tilt: world.tilt, zoom: 1 });
    }
    renderer.reset(world);
    const started = performance.now();
    let chunks = 0;
    let blocks = 0;
    setNumber("blocks", "0");
    setNumber("result", "Not tested");
    for (const id of ["load-time", "load-cpu", "threads", "gear-memory"]) {
        setNumber(id, "Loading");
    }
    showStatus("Loading 0%");
    state.loader = loadWorld(world, {
        onPalette: renderer.setPalette,
        onChunk(chunk) {
            renderer.addChunk(chunk);
            chunks++;
            blocks += chunk.solid;
            setNumber("blocks", formatCount(blocks));
            setNumber("chunks", formatCount(chunks));
            setNumber("gpu-memory", formatBytes(renderer.gpuBytes()));
            showStatus(`Loading ${Math.floor((chunks * 100) / world.chunks)}%`);
        },
        onDone({ threads, cpu, memory }) {
            state.loader = null;
            frameTimes.clear();
            setNumber("load-time", formatSeconds(performance.now() - started));
            setNumber("load-cpu", formatSeconds(cpu));
            setNumber("threads", `${threads} of ${threadCount}`);
            setNumber("gear-memory", formatBytes(memory));
            showStatus(renderer.ranOutOfMemory() ? "Not enough GPU memory." : "");
            updateButtons();
        },
        onError: fail,
    });
    updateButtons();
}

function addWorldButtons(worlds, choose) {
    for (const world of worlds) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = world.name;
        button.dataset.world = world.name;
        button.addEventListener("click", () => choose(world));
        element("worlds").append(button);
    }
}

function addCredits(credits) {
    for (const { text, url } of credits) {
        const link = document.createElement("a");
        link.textContent = text;
        link.href = url;
        element("credits").append(link);
    }
}

function showFrame(renderer, { triangles, calls }) {
    const { fps, low, frame, cpu } = frameTimes.take();
    const gpu = renderer.takeGpuTime();
    state.fps = fps;
    setNumber("fps", String(Math.round(fps)));
    setNumber("low", String(Math.round(low)));
    setNumber("frame", formatMs(frame));
    setNumber("cpu", formatMs(cpu));
    if (gpu !== null) {
        setNumber("gpu", formatMs(gpu));
    }
    setNumber("triangles", formatCount(triangles));
    setNumber("calls", formatCount(calls));
}

function runLoop(renderer) {
    let before = performance.now();
    let lost = false;
    canvas.addEventListener("webglcontextlost", () => {
        lost = true;
        fail("The GPU stopped. Reload the page.");
        element("controls").hidden = true;
    });
    const drawFrame = () => renderer.draw(placeCamera(state.world, state.angle, state.tilt, state.zoom, state.frame));
    element("benchmark").addEventListener("click", () => {
        setNumber("result", "Testing");
        state.benchmark = createBenchmark(
            () => {
                drawFrame();
                renderer.waitForGpu();
            },
            (measured) => {
                const fps = Math.max(measured, state.fps);
                setNumber("result", formatCount(fps < 10 ? Number(fps.toFixed(1)) : Math.round(fps)));
                state.benchmark = null;
                updateButtons();
            },
        );
        updateButtons();
    });
    const tick = (now) => {
        if (lost) {
            return;
        }
        requestAnimationFrame(tick);
        if (!state.dragging && !state.loader) {
            state.angle += Math.min(now - before, 100) * TURN_PER_MS;
        }
        const interval = now - before;
        before = now;
        if (state.benchmark) {
            state.benchmark.step();
            frameTimes.clear();
            return;
        }
        const start = performance.now();
        const drawn = drawFrame();
        frameTimes.add(interval, performance.now() - start);
        if (frameTimes.elapsed() >= REFRESH_MS) {
            showFrame(renderer, drawn);
        }
    };
    requestAnimationFrame(tick);
}

async function start() {
    const [worlds, textures] = await Promise.all([readWorlds(), readTextures()]);
    const renderer = createRenderer(canvas, textures);
    listenToPointer(canvas, state);
    addWorldButtons(worlds, (world) => load(renderer, world));
    for (const button of document.querySelectorAll("[data-look]")) {
        button.addEventListener("click", () => {
            const shown = button.getAttribute("aria-pressed") !== "true";
            button.setAttribute("aria-pressed", String(shown));
            renderer.show(button.dataset.look, shown);
        });
    }
    addCredits(textures.credits);
    setNumber("gpu-name", renderer.gpuName);
    createDetails();
    load(renderer, worlds[0]);
    element("numbers").hidden = false;
    element("controls").hidden = false;
    addEventListener("resize", resize);
    new ResizeObserver(fitWorld).observe(document.querySelector("main"));
    resize();
    runLoop(renderer);
}

start().catch((error) => fail(error.message));
