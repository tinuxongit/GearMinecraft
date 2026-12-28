const ZOOM = 1.45;
const MARGIN = 1.04;
const RING_STEPS = 48;
const FOCUSED_ZOOM = 2.5;

function axes(angle, tilt) {
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const [rise, flat] = [Math.sin(tilt), Math.cos(tilt)];
    return {
        right: [cos, 0, sin],
        up: [-sin * rise, flat, cos * rise],
        ahead: [sin * flat, rise, -cos * flat],
    };
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function fitDistance(world, tilt, frame, raise) {
    const { right, up, ahead } = axes(0, tilt);
    let needed = 0;
    for (const [height, radius] of world.outline) {
        for (let step = 0; step < RING_STEPS; step++) {
            const turn = (step / RING_STEPS) * Math.PI * 2;
            const offset = [Math.cos(turn) * radius, height - world.middle, Math.sin(turn) * radius];
            const wide = (Math.abs(dot(offset, right)) * ZOOM) / frame.aspect;
            const rise = dot(offset, up) * ZOOM;
            const tall = Math.max(rise / (frame.high - raise), rise / (frame.low - raise));
            needed = Math.max(needed, Math.max(wide, tall) - dot(offset, ahead));
        }
    }
    return needed * MARGIN;
}

export function placeCamera(world, angle, tilt, zoom, frame) {
    const { aspect, high, low } = frame;
    const center = (high + low) / 2;
    const lift = (world.raise * (high - low)) / 2;
    const { right, up, ahead } = axes(angle, tilt);
    const distance = fitDistance(world, tilt, frame, center + lift) / zoom;
    const closeness = Math.min((zoom - 1) / (FOCUSED_ZOOM - 1), 1);
    const target = world.middle + (world.focus - world.middle) * closeness;
    const raise = center + lift * (1 - closeness);
    const radius = Math.hypot(world.side / 2, world.side / 2, world.height);
    const near = Math.max(distance - radius, distance * 0.02, 1);
    const far = distance + radius;
    const eye = [
        world.side / 2 - ahead[0] * distance,
        target - ahead[1] * distance,
        world.side / 2 - ahead[2] * distance,
    ];
    const depth = (far + near) / (near - far);
    const shift = (2 * far * near) / (near - far);
    const rows = [
        [...right.map((v) => (v * ZOOM) / aspect), (-dot(right, eye) * ZOOM) / aspect],
        [...up.map((v, axis) => v * ZOOM + ahead[axis] * raise), -dot(up, eye) * ZOOM - dot(ahead, eye) * raise],
        [...ahead.map((v) => -v * depth), dot(ahead, eye) * depth + shift],
        [...ahead, -dot(ahead, eye)],
    ];
    const matrix = new Float32Array(16);
    for (let row = 0; row < 4; row++) {
        for (let column = 0; column < 4; column++) {
            matrix[column * 4 + row] = rows[row][column];
        }
    }
    return { matrix, eye, far };
}
