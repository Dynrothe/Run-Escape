import { describe, expect, it } from "vitest";

import { getCutWall, getWalkableLoc } from "../../../rs/config/loctype/LocOverrides";
import { InteractType } from "../InteractType";
import { ModelInfo, createModelInfoTextureData } from "./SceneBuffer";

// What the shader unpacks of a model's info (main.vert.glsl)
function pack(info: Partial<ModelInfo>) {
    const data = createModelInfoTextureData([
        {
            offset: 0,
            elements: 0,
            instances: [
                {
                    sceneX: 0,
                    sceneZ: 0,
                    heightOffset: 0,
                    level: 0,
                    contourGround: 0,
                    priority: 1,
                    interactType: InteractType.LOC,
                    interactId: 0,
                    ...info,
                },
            ],
        },
    ]);
    const [, , packed, low] = data.subarray(4, 8);
    return {
        id: low | (((packed >> 3) & 1) << 16),
        interactType: (packed >> 4) & 3,
        height: (packed >> 6) * 8,
    };
}

describe("a model's info", () => {
    it("keeps an id of 17 bits apart from its height", () => {
        expect(pack({ interactId: 0x1ffff, heightOffset: 96 })).toEqual({
            id: 0x1ffff,
            interactType: InteractType.LOC,
            height: 96,
        });
    });

    it("leaves our own locs on the ground, by the cache's ids", () => {
        const [wall, rope] = [13098, 13137];
        for (const [id, base] of [
            [getCutWall(wall, { outer: true }), wall],
            [getWalkableLoc(rope), rope],
        ]) {
            expect(id).toBeGreaterThan(0x1ffff);
            expect(pack({ interactId: id })).toMatchObject({ id: base, height: 0 });
        }
    });
});
