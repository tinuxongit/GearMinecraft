const TOTAL_MS = 5000;
const BURST_MS = 60;

export function createBenchmark(drawFrame, onDone) {
    const started = performance.now();
    let frames = 0;
    let spent = 0;
    return {
        step() {
            const start = performance.now();
            let now = start;
            while (now - start < BURST_MS) {
                drawFrame();
                frames++;
                now = performance.now();
            }
            spent += now - start;
            if (now - started >= TOTAL_MS) {
                onDone((frames * 1000) / spent);
            }
        },
    };
}
