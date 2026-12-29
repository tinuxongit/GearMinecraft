const KEPT = 600;

export function createFrameTimes() {
    const intervals = new Float64Array(KEPT);
    let kept = 0;
    let next = 0;
    let frames = 0;
    let elapsed = 0;
    let busy = 0;

    const startCount = () => {
        frames = 0;
        elapsed = 0;
        busy = 0;
    };

    const slowestAverage = () => {
        const sorted = intervals.slice(0, kept).sort();
        const slowest = sorted.subarray(kept - Math.max(Math.floor(kept / 100), 1));
        return slowest.reduce((sum, time) => sum + time, 0) / slowest.length;
    };

    return {
        clear() {
            kept = 0;
            next = 0;
            startCount();
        },
        add(interval, cpu) {
            intervals[next] = interval;
            next = (next + 1) % KEPT;
            kept = Math.min(kept + 1, KEPT);
            frames++;
            elapsed += interval;
            busy += cpu;
        },
        elapsed: () => elapsed,
        take() {
            const summary = {
                fps: (frames * 1000) / elapsed,
                low: 1000 / slowestAverage(),
                frame: elapsed / frames,
                cpu: busy / frames,
            };
            startCount();
            return summary;
        },
    };
}
