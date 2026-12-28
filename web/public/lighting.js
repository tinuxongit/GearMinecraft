import { FACES } from "./faces.js";

export function faceLights({ sun, sunlight, sky, ground }) {
    return FACES.map(({ normal }) => {
        const facing = Math.max(normal[0] * sun[0] + normal[1] * sun[1] + normal[2] * sun[2], 0);
        const height = (normal[1] + 1) / 2;
        return {
            ambient: ground.map((low, channel) => low + (sky[channel] - low) * height),
            sunlight: sunlight.map((channel) => channel * facing),
        };
    });
}
