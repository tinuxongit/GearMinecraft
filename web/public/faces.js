const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const TOP = 0;
const BOTTOM = 1;
const SIDE = 2;

export const FACES = [
    { across: [1, 0, 0], up: [0, 0, -1], origin: [0, 1, 1], part: TOP },
    { across: [1, 0, 0], up: [0, 0, 1], origin: [0, 0, 0], part: BOTTOM },
    { across: [1, 0, 0], up: [0, 1, 0], origin: [0, 0, 1], part: SIDE },
    { across: [-1, 0, 0], up: [0, 1, 0], origin: [1, 0, 0], part: SIDE },
    { across: [0, 0, -1], up: [0, 1, 0], origin: [1, 0, 1], part: SIDE },
    { across: [0, 0, 1], up: [0, 1, 0], origin: [0, 0, 0], part: SIDE },
].map((face) => ({ ...face, normal: cross(face.across, face.up) }));
