import { createBenchmark } from "./benchmark.js";
import { placeCamera } from "./camera.js";
import { loadWorld } from "./loader.js";
import { listenToPointer } from "./pointer.js";
import { createRenderer } from "./renderer.js";
import { readTextures } from "./textures.js";
import { readWorlds } from "./worlds.js";

const TURN_PER_MS = 0.0002;
const MAX_PIXEL_RATIO = 2;

const element = (id) => document.getElementById(id);
const format = (value) => value.toLocaleString("en");
const canvas = element("view");
const state = {
    mode: "surface",
    world: null,
    angle: 0,
    tilt: 0,
    zoom: 1,
    frame: { aspect: 1, high: 1, low: -1 },
    dragging: false,
    loader: null,
    benchmark: null,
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
    for (const button of document.querySelectorAll("[data-mode]")) {
        button.setAttribute("aria-pressed", String(button.dataset.mode === state.mode));
    }
    for (const button of document.querySelectorAll("button")) {
        button.disabled = state.benchmark !== null;
    }
    element("benchmark").disabled = state.benchmark !== null || state.loader !== null;
}

function load(renderer, world, mode) {
    state.loader?.stop();
    if (world !== state.world) {
        Object.assign(state, { world, angle: world.angle, tilt: world.tilt, zoom: 1 });
    }
    state.mode = mode;
    renderer.reset(world, mode);
    let chunks = 0;
    let blocks = 0;
    element("blocks").textContent = "0";
    element("result").textContent = "Not run";
    showStatus("Loading 0%");
    state.loader = loadWorld(world, mode, {
        onPalette: renderer.setPalette,
        onChunk(chunk) {
            renderer.addChunk(chunk);
            chunks++;
            blocks += chunk.solid;
            element("blocks").textContent = format(blocks);
            showStatus(`Loading ${Math.floor((chunks * 100) / world.chunks)}%`);
        },
        onDone() {
            state.loader = null;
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
    const drawFrame = () => renderer.draw(placeCamera(state.world, state.angle, state.tilt, state.zoom, state.frame));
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
        if (!state.dragging && !state.loader) {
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
    const [worlds, textures] = await Promise.all([readWorlds(), readTextures()]);
    const renderer = createRenderer(canvas, textures);
    listenToPointer(canvas, state);
    addWorldButtons(worlds, (world) => load(renderer, world, state.mode));
    for (const button of document.querySelectorAll("[data-mode]")) {
        button.addEventListener("click", () => load(renderer, state.world, button.dataset.mode));
    }
    for (const button of document.querySelectorAll("[data-look]")) {
        button.addEventListener("click", () => {
            const shown = button.getAttribute("aria-pressed") !== "true";
            button.setAttribute("aria-pressed", String(shown));
            renderer.show(button.dataset.look, shown);
        });
    }
    addCredits(textures.credits);
    load(renderer, worlds[0], state.mode);
    element("numbers").hidden = false;
    element("controls").hidden = false;
    addEventListener("resize", resize);
    resize();
    runLoop(renderer);
}

start().catch((error) => fail(error.message));
