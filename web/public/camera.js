const ZOOM = 1.45;
const MARGIN = 1.04;
const RAISE = 0.2;
const MIDDLE = 0.25;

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

function fitDistance(world, tilt, aspect) {
    let needed = 0;
    for (let step = 0; step < 48; step++) {
        const { right, up, ahead } = axes((step / 48) * Math.PI * 2, tilt);
        for (let corner = 0; corner < 8; corner++) {
            const offset = [
                ((corner & 1) - 0.5) * world.side,
                (corner & 2 ? world.top : 0) - world.top * MIDDLE,
                ((corner >> 2) - 0.5) * world.side,
            ];
            const wide = (Math.abs(dot(offset, right)) * ZOOM) / aspect;
            const height = dot(offset, up) * ZOOM;
            const tall = Math.max(height / (1 - RAISE), -height / (1 + RAISE));
            needed = Math.max(needed, Math.max(wide, tall) - dot(offset, ahead));
        }
    }
    return needed * MARGIN;
}

export function placeCamera(world, angle, tilt, aspect) {
    const { right, up, ahead } = axes(angle, tilt);
    const distance = fitDistance(world, tilt, aspect);
    const radius = Math.hypot(world.side, world.side, world.height * 2) / 2;
    const near = Math.max(distance - radius, 1);
    const far = distance + radius;
    const eye = [
        world.side / 2 - ahead[0] * distance,
        world.top * MIDDLE - ahead[1] * distance,
        world.side / 2 - ahead[2] * distance,
    ];
    const depth = (far + near) / (near - far);
    const shift = (2 * far * near) / (near - far);
    const rows = [
        [...right.map((v) => (v * ZOOM) / aspect), (-dot(right, eye) * ZOOM) / aspect],
        [...up.map((v, axis) => v * ZOOM + ahead[axis] * RAISE), -dot(up, eye) * ZOOM - dot(ahead, eye) * RAISE],
        [...ahead.map((v) => -v * depth), dot(ahead, eye) * depth + shift],
        [...ahead, -dot(ahead, eye)],
    ];
    const matrix = new Float32Array(16);
    for (let row = 0; row < 4; row++) {
        for (let column = 0; column < 4; column++) {
            matrix[column * 4 + row] = rows[row][column];
        }
    }
    return { matrix, eye };
}
