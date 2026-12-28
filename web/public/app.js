import { createBenchmark } from "./benchmark.js";
import { placeCamera } from "./camera.js";
import { createRenderer } from "./renderer.js";
import { readWorlds } from "./worlds.js";

const TURN_PER_MS = 0.0002;
const DRAG_TURN = 0.006;
const TILT_RANGE = [-1.35, -0.3];
const MAX_PIXEL_RATIO = 2;

const element = (id) => document.getElementById(id);
const format = (value) => value.toLocaleString("en");
const canvas = element("view");
const state = { mode: "surface", world: null, angle: 0.6, tilt: -0.66, dragging: false, loader: null, benchmark: null };

function showStatus(message) {
    element("status").textContent = message;
    element("status").hidden = message === "";
}

function fail(message) {
    state.loader?.terminate();
    state.loader = null;
    showStatus(message);
}

function resize() {
    const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
    canvas.width = Math.max(Math.round(canvas.clientWidth * ratio), 1);
    canvas.height = Math.max(Math.round(canvas.clientHeight * ratio), 1);
}

function updateButtons() {
    for (const button of document.querySelectorAll("[data-world]")) {
        button.setAttribute("aria-pressed", String(button.dataset.world === state.world.name));
    }
    for (const button of document.querySelectorAll("[data-mode]")) {
        button.setAttribute("aria-pressed", String(button.dataset.mode === state.mode));
    }
    for (const button of document.querySelectorAll("button")) {
        button.disabled = state.benchmark !== null;
    }
    element("benchmark").disabled = state.benchmark !== null || state.loader !== null;
}

function load(renderer, world, mode) {
    state.loader?.terminate();
    state.world = world;
    state.mode = mode;
    renderer.reset(mode);
    const loader = new Worker("world-worker.js", { type: "module" });
    state.loader = loader;
    let chunks = 0;
    let blocks = 0;
    element("blocks").textContent = "0";
    element("result").textContent = "Not run";
    showStatus("Loading 0%");
    updateButtons();
    loader.onmessage = ({ data }) => {
        if (loader !== state.loader) {
            return;
        }
        if (data.error) {
            fail(data.error);
        } else if (data.palette) {
            renderer.setPalette(data.palette);
        } else if (data.chunk) {
            renderer.addChunk(data.chunk);
            chunks++;
            blocks += data.chunk.solid;
            element("blocks").textContent = format(blocks);
            showStatus(`Loading ${Math.floor((chunks * 100) / world.chunks)}%`);
        } else {
            loader.terminate();
            state.loader = null;
            showStatus(renderer.ranOutOfMemory() ? "Not enough GPU memory." : "");
            updateButtons();
        }
    };
    loader.onerror = () => fail("The world could not be loaded.");
    loader.postMessage({ mode, world });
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

function listenToPointer() {
    canvas.addEventListener("pointerdown", (event) => {
        state.dragging = true;
        canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
        if (state.dragging) {
            state.angle += event.movementX * DRAG_TURN;
            state.tilt = Math.min(Math.max(state.tilt - event.movementY * DRAG_TURN, TILT_RANGE[0]), TILT_RANGE[1]);
        }
    });
    for (const name of ["pointerup", "pointercancel"]) {
        canvas.addEventListener(name, () => {
            state.dragging = false;
        });
    }
}

function runLoop(renderer) {
    let before = performance.now();
    let counted = before;
    let frames = 0;
    let lost = false;
    canvas.addEventListener("webglcontextlost", () => {
        lost = true;
        fail("The GPU stopped. Reload the page.");
        element("controls").hidden = true;
    });
    const drawFrame = () =>
        renderer.draw(placeCamera(state.world, state.angle, state.tilt, canvas.width / canvas.height));
    element("benchmark").addEventListener("click", () => {
        element("result").textContent = "Running";
        state.benchmark = createBenchmark(
            () => {
                drawFrame();
                renderer.waitForGpu();
            },
            (fps) => {
                element("result").textContent = `${format(fps < 10 ? Number(fps.toFixed(1)) : Math.round(fps))} FPS`;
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
        if (!state.dragging) {
            state.angle += Math.min(now - before, 100) * TURN_PER_MS;
        }
        before = now;
        if (state.benchmark) {
            state.benchmark.step();
            frames = 0;
            counted = performance.now();
            return;
        }
        const triangles = drawFrame();
        frames++;
        if (now - counted >= 500) {
            element("fps").textContent = Math.round((frames * 1000) / (now - counted));
            element("triangles").textContent = format(triangles);
            frames = 0;
            counted = now;
        }
    };
    requestAnimationFrame(tick);
}

async function start() {
    const worlds = await readWorlds();
    const renderer = createRenderer(canvas);
    addEventListener("resize", resize);
    resize();
    listenToPointer();
    addWorldButtons(worlds, (world) => load(renderer, world, state.mode));
    for (const button of document.querySelectorAll("[data-mode]")) {
        button.addEventListener("click", () => load(renderer, state.world, button.dataset.mode));
    }
    load(renderer, worlds[0], state.mode);
    element("numbers").hidden = false;
    element("controls").hidden = false;
    runLoop(renderer);
}

start().catch((error) => fail(error.message));
