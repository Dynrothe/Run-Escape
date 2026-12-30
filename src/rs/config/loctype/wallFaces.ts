import { ModelData } from "../../model/ModelData";

// The sides of a wall piece that other walls hide, whose faces needn't be drawn: a player-owned
// house's rooms each bring their own walls, so most stand back to back with the next room's.
export type WallCut = {
    // Its outer side: another wall stands against it
    outer?: boolean;
    // Its two ends: the wall goes on past both
    ends?: boolean;
};

const HIDDEN = -1;
// How far from the tile's middle its edge is, near enough (a model's edge can be a unit in)
const EDGE = 63;
const FACING = 0.02;
// Two walls that don't quite touch leave a gap a sixteenth of a tile wide: this far down it, only
// what faces up is seen
const DEEP = 56;
const FACING_UP = 0.3;

// Marks a wall's hidden faces, as fully clear ones. The model's as the cache has it, unturned: on
// its tile's west side. A corner is that drawn twice, for its two sides, and one end of each is on
// the other's outer side: cut its ends only with its outer side. The faces stay in the model, so
// the light on those round them is as it was.
export function hideWallFaces(model: ModelData, cut: WallCut): void {
    const { verticesX: vx, verticesY: vy, verticesZ: vz } = model;
    const onOuterEdge = (v: number) => vx[v] <= -EDGE;
    // Where the two walls touch, at their highest: some lean in above that, and the gap between
    // them is seen from above. Up is below 0.
    let touch = 0;
    let top = 0;
    for (let f = 0; f < model.faceCount; f++) {
        const face = [model.indices1[f], model.indices2[f], model.indices3[f]];
        const height = Math.min(...face.map((v) => vy[v]));
        top = Math.min(top, height);
        if (face.every(onOuterEdge)) {
            touch = Math.min(touch, height);
        }
    }
    const alphas = model.faceAlphas
        ? model.faceAlphas.slice(0, model.faceCount)
        : new Int8Array(model.faceCount);
    for (let f = 0; f < model.faceCount; f++) {
        const face = [model.indices1[f], model.indices2[f], model.indices3[f]];
        const [a, b, c] = face;
        const every = (test: (v: number) => boolean) => face.every(test);
        const [ux, uy, uz] = [vx[b] - vx[a], vy[b] - vy[a], vz[b] - vz[a]];
        const [wx, wy, wz] = [vx[c] - vx[a], vy[c] - vy[a], vz[c] - vz[a]];
        const nx = uy * wz - uz * wy;
        const ny = uz * wx - ux * wz;
        const nz = ux * wy - uy * wx;
        const size = Math.hypot(nx, ny, nz) || 1;
        const facesOut = nx / size < -FACING;
        const underTouch = every((v) => vy[v] > touch);
        const isDeep = ny / size > -FACING_UP && every((v) => vy[v] > top + DEEP);
        const isEnd =
            Math.abs(nz) / size > 0.9 &&
            (every((v) => vz[v] <= -EDGE) || every((v) => vz[v] >= EDGE));
        if (
            isEnd
                ? cut.ends
                : cut.outer && (every(onOuterEdge) || (facesOut && (underTouch || isDeep)))
        ) {
            alphas[f] = HIDDEN;
        }
    }
    model.faceAlphas = alphas;
}
