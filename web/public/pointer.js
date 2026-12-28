const DRAG_TURN = 0.006;
const WHEEL_ZOOM = 0.0015;
const ZOOMS = [1, 12];

const clamp = (value, [low, high]) => Math.min(Math.max(value, low), high);

export function listenToPointer(canvas, state) {
    const touches = new Map();
    const spread = () => {
        const [a, b] = [...touches.values()];
        return Math.hypot(a.x - b.x, a.y - b.y);
    };
    canvas.addEventListener("pointerdown", (event) => {
        touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
        canvas.setPointerCapture(event.pointerId);
        state.dragging = true;
    });
    canvas.addEventListener("pointermove", (event) => {
        const touch = touches.get(event.pointerId);
        if (!touch) {
            return;
        }
        const [moveX, moveY] = [event.clientX - touch.x, event.clientY - touch.y];
        const before = touches.size === 2 ? spread() : 0;
        touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (touches.size === 2) {
            state.zoom = clamp((state.zoom * spread()) / Math.max(before, 1), ZOOMS);
        } else if (touches.size === 1) {
            const turn = DRAG_TURN / Math.sqrt(state.zoom);
            state.angle += moveX * turn;
            state.tilt = clamp(state.tilt - moveY * turn, state.world.tilts);
        }
    });
    for (const name of ["pointerup", "pointercancel"]) {
        canvas.addEventListener(name, (event) => {
            touches.delete(event.pointerId);
            state.dragging = touches.size > 0;
        });
    }
    canvas.addEventListener(
        "wheel",
        (event) => {
            event.preventDefault();
            state.zoom = clamp(state.zoom * Math.exp(-event.deltaY * WHEEL_ZOOM), ZOOMS);
        },
        { passive: false },
    );
}
