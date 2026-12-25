import { vec4 } from "gl-matrix";
import { describe, expect, it } from "vitest";

import { Camera } from "../../mapviewer/Camera";
import { castToLevel } from "./CameraRig";

describe("castToLevel", () => {
    it("finds the spot that's drawn at a point of the screen", () => {
        // The house's view, turned and not, and one that's nearly level
        for (const [pitch, yaw] of [
            [-400, 0],
            [-400, 700],
            [-150, 1500],
        ]) {
            const camera = new Camera(100, -14, 200, pitch, yaw);
            camera.fov = 45;
            camera.update(1280, 800);
            for (const level of [0, -1.4]) {
                for (const [x, y] of [
                    [0, 0],
                    [0.5, -0.6],
                    [-0.8, -0.2],
                ]) {
                    const spot = castToLevel(camera, x, y, level)!;
                    const at = vec4.fromValues(spot.x, level, spot.y, 1);
                    vec4.transformMat4(at, at, camera.viewProjMatrix);
                    expect(at[0] / at[3]).toBeCloseTo(x, 3);
                    expect(at[1] / at[3]).toBeCloseTo(y, 3);
                }
            }
        }
    });

    it("finds nothing over the horizon", () => {
        const camera = new Camera(100, -14, 200, -100, 0);
        camera.fov = 45;
        camera.update(1280, 800);
        expect(castToLevel(camera, 0, 0.95, 0)).toBeUndefined();
        expect(castToLevel(camera, 0, -0.95, 0)).toBeDefined();
    });
});
