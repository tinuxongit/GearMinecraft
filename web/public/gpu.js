export function readGpuName(gl) {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    const device = /^ANGLE \([^,]+, (?:ANGLE Metal Renderer: )?(.+?)(?: \(0x|, | Direct3D)/.exec(name);
    return device ? device[1] : name;
}

export function createGpuTimer(gl) {
    const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    if (!timer) {
        return { begin() {}, end() {}, take: () => null };
    }
    const query = gl.createQuery();
    let state = "idle";
    let total = 0;
    let count = 0;

    const collect = () => {
        if (state !== "waiting" || !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
            return;
        }
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) {
            total += gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
            count++;
        }
        state = "idle";
    };

    return {
        begin() {
            collect();
            if (state === "idle") {
                gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
                state = "running";
            }
        },
        end() {
            if (state === "running") {
                gl.endQuery(timer.TIME_ELAPSED_EXT);
                state = "waiting";
            }
        },
        take() {
            const average = count > 0 ? total / count : null;
            total = 0;
            count = 0;
            return average;
        },
    };
}
