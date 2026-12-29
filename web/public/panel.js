const MEMORY_PAUSE_MS = 10000;
const MEGABYTE = 1024 * 1024;

const element = (id) => document.getElementById(id);

export const formatCount = (value) => value.toLocaleString("en");
export const formatMs = (value) => `${value.toFixed(value < 10 ? 2 : 1)} ms`;
export const formatSeconds = (ms) => `${(ms / 1000).toFixed(2)} s`;
export const formatBytes = (bytes) => `${formatCount(Number((bytes / MEGABYTE).toFixed(1)))} MB`;

export function setNumber(id, text) {
    const place = element(id);
    if (place.textContent !== text) {
        place.textContent = text;
    }
}

function hasRoom() {
    return matchMedia("(min-width: 481px) and (min-height: 700px)").matches;
}

async function watchPageMemory(isShown) {
    while (isShown()) {
        const { bytes } = await performance.measureUserAgentSpecificMemory();
        setNumber("page-memory", formatBytes(bytes));
        await new Promise((resolve) => setTimeout(resolve, MEMORY_PAUSE_MS));
    }
}

export function createDetails() {
    const button = element("stats");
    const canMeasure = globalThis.crossOriginIsolated && "measureUserAgentSpecificMemory" in performance;
    const pageMemory = element("page-memory").parentElement;
    pageMemory.hidden = !canMeasure;
    let shown = false;
    let watching = false;

    const watch = async () => {
        if (!canMeasure || watching) {
            return;
        }
        watching = true;
        try {
            await watchPageMemory(() => shown);
        } finally {
            watching = false;
        }
    };

    const show = (next) => {
        shown = next;
        element("details").hidden = !shown;
        button.setAttribute("aria-pressed", String(shown));
        if (shown) {
            watch().catch(() => {
                pageMemory.hidden = true;
            });
        }
    };

    button.addEventListener("click", () => show(!shown));
    show(hasRoom());
}
