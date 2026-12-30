import { ModelData } from "../../model/ModelData";
import { WallCut, hideWallFaces } from "./wallFaces";

const SIDES = ["outer", "inner", "south end", "north end", "top", "bottom"] as const;

// A plain wall as the cache has one: on its tile's west side, the tile long and 200 high (up is
// below 0), two faces to each of its sides, every one facing out of it
function wall(): ModelData {
    const model = new ModelData();
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    for (const x of [-64, -48]) {
        for (const y of [-200, 0]) {
            for (const z of [-64, 64]) {
                xs.push(x);
                ys.push(y);
                zs.push(z);
            }
        }
    }
    // Each side's corners, in turn round it
    const quads = [
        [0, 1, 3, 2],
        [4, 6, 7, 5],
        [0, 2, 6, 4],
        [1, 5, 7, 3],
        [0, 4, 5, 1],
        [2, 3, 7, 6],
    ];
    const faces = quads.flatMap(([a, b, c, d]) => [
        [a, b, c],
        [a, c, d],
    ]);
    model.verticesCount = xs.length;
    model.verticesX = Int32Array.from(xs);
    model.verticesY = Int32Array.from(ys);
    model.verticesZ = Int32Array.from(zs);
    model.faceCount = faces.length;
    model.indices1 = Int32Array.from(faces.map((f) => f[0]));
    model.indices2 = Int32Array.from(faces.map((f) => f[1]));
    model.indices3 = Int32Array.from(faces.map((f) => f[2]));
    return model;
}

// Which sides of a wall are hidden, both of their faces
function hidden(cut: WallCut, change: (model: ModelData) => void = () => {}): string[] {
    const model = wall();
    change(model);
    hideWallFaces(model, cut);
    const alphas = [...model.faceAlphas!];
    expect(alphas).toHaveLength(model.faceCount);
    return SIDES.filter((_, side) => alphas[side * 2] === -1 && alphas[side * 2 + 1] === -1);
}

it("hides what other walls stand against, and nothing that's seen", () => {
    expect(hidden({})).toEqual([]);
    expect(hidden({ outer: true })).toEqual(["outer"]);
    expect(hidden({ ends: true })).toEqual(["south end", "north end"]);
    expect(hidden({ ends: true, outer: true })).toEqual(["outer", "south end", "north end"]);
});

it("leaves an end that stops short of its tile's edge, where there's a gap to see it through", () => {
    const short = (model: ModelData) => {
        model.verticesZ = model.verticesZ.map((z) => (z > 0 ? 56 : z));
    };
    expect(hidden({ ends: true }, short)).toEqual(["south end"]);
});

it("keeps how clear the rest of its faces already are", () => {
    const model = wall();
    model.faceAlphas = new Int8Array(model.faceCount).fill(40);
    hideWallFaces(model, { outer: true });
    expect([...model.faceAlphas]).toEqual([-1, -1, ...Array(10).fill(40)]);
});
