import { fitDistance, viewProjection } from "./camera.js";
import { createRenderer } from "./renderer.js";

const TURN_PER_MS = 0.0002;
const DRAG_TURN = 0.006;
const TILT_RANGE = [-1.35, -0.3];
const MAX_PIXEL_RATIO = 2;
const BENCHMARK_MS = 5000;
const BURST_MS = 60;

const element = (id) => document.getElementById(id);
const canvas = element("view");
const state = { mode: "surface", angle: 0.6, tilt: -0.66, dragging: false, benchmark: null };

function fail(message) {
    element("status").hidden = false;
    element("status").textContent = message;
    element("controls").hidden = true;
}

function resize() {
    const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
    canvas.width = Math.max(Math.round(canvas.clientWidth * ratio), 1);
    canvas.height = Math.max(Math.round(canvas.clientHeight * ratio), 1);
}

function startBenchmark() {
    state.benchmark = { frames: 0, spent: 0, started: performance.now() };
    element("result").textContent = "Running";
    setBusy(true);
}

function setBusy(busy) {
    for (const button of element("controls").querySelectorAll("button")) {
        button.disabled = busy;
    }
}

function runBurst(drawFrame) {
    const { benchmark } = state;
    const start = performance.now();
    let now = start;
    while (now - start < BURST_MS) {
        drawFrame();
        benchmark.frames++;
        now = performance.now();
    }
    benchmark.spent += now - start;
    if (now - benchmark.started >= BENCHMARK_MS) {
        const fps = Math.round((benchmark.frames * 1000) / benchmark.spent);
        element("result").textContent = `${fps.toLocaleString("en")} FPS`;
        state.benchmark = null;
        setBusy(false);
    }
}

function listen(renderer) {
    const choose = (mode) => {
        state.mode = mode;
        element("surface").setAttribute("aria-pressed", String(mode === "surface"));
        element("cubes").setAttribute("aria-pressed", String(mode === "cubes"));
        element("triangles").textContent = renderer.triangles[mode].toLocaleString("en");
        element("result").textContent = "Not run";
    };
    element("surface").addEventListener("click", () => choose("surface"));
    element("cubes").addEventListener("click", () => choose("cubes"));
    element("benchmark").addEventListener("click", startBenchmark);
    canvas.addEventListener("pointerdown", (event) => {
        state.dragging = true;
        canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
        if (state.dragging) {
            state.angle -= event.movementX * DRAG_TURN;
            state.tilt = Math.min(Math.max(state.tilt - event.movementY * DRAG_TURN, TILT_RANGE[0]), TILT_RANGE[1]);
        }
    });
    for (const name of ["pointerup", "pointercancel"]) {
        canvas.addEventListener(name, () => {
            state.dragging = false;
        });
    }
    choose("surface");
}

function start(world) {
    const renderer = createRenderer(canvas, world);
    world.buffer = null;
    let lost = false;
    canvas.addEventListener("webglcontextlost", () => {
        lost = true;
        fail("The GPU stopped. Reload the page.");
    });
    addEventListener("resize", resize);
    resize();
    listen(renderer);
    element("blocks").textContent = world.solid.toLocaleString("en");
    element("status").hidden = true;
    element("numbers").hidden = false;
    element("controls").hidden = false;

    let before = performance.now();
    let counted = before;
    let frames = 0;
    const drawFrame = () => {
        const aspect = canvas.width / canvas.height;
        const distance = fitDistance(world, state.tilt, aspect);
        renderer.draw(state.mode, viewProjection(world, state.angle, state.tilt, aspect, distance));
    };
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
            runBurst(() => {
                drawFrame();
                renderer.waitForGpu();
            });
            frames = 0;
            counted = performance.now();
            return;
        }
        drawFrame();
        frames++;
        if (now - counted >= 500) {
            element("fps").textContent = Math.round((frames * 1000) / (now - counted));
            frames = 0;
            counted = now;
        }
    };
    requestAnimationFrame(tick);
}

const worker = new Worker("world-worker.js");
worker.onmessage = ({ data }) => {
    worker.terminate();
    if (data.error) {
        fail(data.error);
        return;
    }
    try {
        start(data.world);
    } catch (error) {
        fail(error.message);
    }
};
worker.onerror = () => fail("The world could not be loaded.");
