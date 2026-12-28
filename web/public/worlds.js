const CHUNK = 64;
const SPARE_HEIGHT = 16;
const SIZE_LIMITS = { side: [64, 4096], height: [32, 1023] };

const SUN = { lights: [0.94, 0.5, 0.61, 0.5, 0.72, 0.5], shadow: 1 };
const CARTOON = { lights: [1, 0.66, 0.95, 0.74, 0.86, 0.8], shadow: 0.4 };

const KINDS = {
    island: {
        limits: { ...SIZE_LIMITS, depth: [0, 999], relief: [50, 400] },
        view: (world) => ({
            top: world.height - SPARE_HEIGHT,
            middle: (world.height - SPARE_HEIGHT) / 4,
            focus: (world.height - SPARE_HEIGHT) / 4,
            outline: [0, world.height - SPARE_HEIGHT].map((height) => [height, world.side / Math.SQRT2]),
            shading: SUN,
            raise: 0.2,
            angle: 0.6,
            tilt: -0.66,
            tilts: [-1.35, -0.3],
            space: false,
        }),
    },
    model: {
        limits: { ...SIZE_LIMITS, focus: [0, 1023] },
        view: (world) => ({
            top: world.height,
            middle: world.height / 2,
            focus: world.focus,
            shading: CARTOON,
            raise: 0,
            angle: -0.35,
            tilt: -0.1,
            tilts: [-1.35, 0.9],
            space: true,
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
    if (world.kind === "model" && (typeof world.file !== "string" || !isOutline(world.outline))) {
        throw new Error(`worlds.json: ${world.name} needs a file and an outline`);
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
