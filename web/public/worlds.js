const LIMITS = { side: [64, 1024], height: [32, 256], depth: [0, 232], relief: [50, 400] };
export const CHUNK = 64;
const SPARE_HEIGHT = 16;

function validate(world) {
    if (typeof world.name !== "string" || world.name === "") {
        throw new Error("worlds.json: a world has no name");
    }
    for (const [field, [low, high]] of Object.entries(LIMITS)) {
        const value = world[field];
        if (!Number.isInteger(value) || value < low || value > high) {
            throw new Error(`worlds.json: ${world.name} needs ${field} from ${low} to ${high}`);
        }
    }
    return { ...world, top: world.height - SPARE_HEIGHT, chunks: Math.ceil(world.side / CHUNK) ** 2 };
}

export async function readWorlds() {
    const response = await fetch("worlds.json");
    if (!response.ok) {
        throw new Error(`worlds.json: ${response.status}`);
    }
    return (await response.json()).map(validate);
}
