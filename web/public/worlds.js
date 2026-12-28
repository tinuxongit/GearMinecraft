const CHUNK = 64;
const SPARE_HEIGHT = 16;
const SIZE_LIMITS = { side: [64, 4096], height: [32, 1023] };

const SUN = {
    sun: [0.55, 0.75, 0.367],
    sunlight: [0.7, 0.62, 0.46],
    sky: [0.5, 0.56, 0.7],
    ground: [0.34, 0.32, 0.36],
    corners: 1,
};
const CARTOON = {
    sun: [0.447, 0.496, 0.744],
    sunlight: [0.62, 0.58, 0.48],
    sky: [0.62, 0.62, 0.74],
    ground: [0.5, 0.48, 0.6],
    corners: 0.4,
};

const DUSK = {
    sun: [0.53, 0.45, 0.719],
    sunlight: [0.74, 0.58, 0.42],
    sky: [0.6, 0.67, 0.84],
    ground: [0.42, 0.45, 0.62],
    corners: 0.75,
};

const SKIES = {
    day: { color: [0.62, 0.72, 0.86], stars: false, flakes: false, shading: SUN },
    space: { color: [0.055, 0.05, 0.13], stars: true, flakes: false, shading: CARTOON },
    snow: { color: [0.27, 0.32, 0.52], stars: false, flakes: true, shading: DUSK },
};

const KINDS = {
    island: {
        limits: { ...SIZE_LIMITS, depth: [0, 999], relief: [50, 400] },
        view: (world) => ({
            top: world.height - SPARE_HEIGHT,
            middle: (world.height - SPARE_HEIGHT) / 4,
            focus: (world.height - SPARE_HEIGHT) / 4,
            outline: [0, world.height - SPARE_HEIGHT].map((height) => [height, world.side / Math.SQRT2]),
            sky: SKIES.day,
            shading: SKIES.day.shading,
            raise: 0.2,
            angle: 0.6,
            tilt: -0.66,
            tilts: [-1.35, -0.3],
        }),
    },
    model: {
        limits: { ...SIZE_LIMITS, focus: [0, 1023], angle: [-180, 180], tilt: [-77, 51] },
        view: (world) => ({
            top: world.height,
            middle: world.height / 2,
            focus: world.focus,
            sky: SKIES[world.sky],
            shading: SKIES[world.sky].shading,
            raise: 0,
            angle: (world.angle * Math.PI) / 180,
            tilt: (world.tilt * Math.PI) / 180,
            tilts: [-1.35, 0.9],
        }),
    },
};

function isOutline(rings) {
    return (
        Array.isArray(rings) &&
        rings.length > 0 &&
        rings.every((ring) => ring.length === 2 && ring.every(Number.isFinite))
    );
}

function validate(world) {
    const kind = KINDS[world.kind];
    if (!kind || typeof world.name !== "string" || world.name === "") {
        throw new Error("worlds.json: a world needs a name and a known kind");
    }
    for (const [field, [low, high]] of Object.entries(kind.limits)) {
        const value = world[field];
        if (!Number.isInteger(value) || value < low || value > high) {
            throw new Error(`worlds.json: ${world.name} needs ${field} from ${low} to ${high}`);
        }
    }
    if (world.kind === "model" && (typeof world.file !== "string" || !SKIES[world.sky] || !isOutline(world.outline))) {
        throw new Error(`worlds.json: ${world.name} needs a file, a known sky and an outline`);
    }
    return { ...world, ...kind.view(world), chunks: Math.ceil(world.side / CHUNK) ** 2 };
}

export async function readWorlds() {
    const response = await fetch("worlds.json");
    if (!response.ok) {
        throw new Error(`worlds.json: ${response.status}`);
    }
    return (await response.json()).map(validate);
}
