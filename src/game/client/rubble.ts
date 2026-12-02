import type { FloorRubblePieceDef } from "../content/types";

// Where a piece of a floor's rubble (FloorDef.rubble) is drawn so its model covers exactly its
// footprint, which is what blocks (Sim.rubbleBoxes): its model's extent (unturned, model tiles
// east and north of its origin) stretched along x and z to the footprint, turned its quarter
// turns, its origin put so the turned extent's middle is the footprint's. Turned as the actor
// shader turns a model (yaw in RS units, 512 a quarter): x' = x cos + z sin, z' = z cos - x sin.
export type RubblePlacement = {
    x: number;
    y: number;
    yaw: number;
    stretchX: number;
    stretchZ: number;
};

export function rubblePlacement(piece: FloorRubblePieceDef): RubblePlacement {
    const turn = (piece.turn ?? 0) & 3;
    const { extent } = piece;
    const w = piece.x1 - piece.x0;
    const h = piece.y1 - piece.y0;
    const odd = (turn & 1) === 1;
    // An odd turn lays the model's x along the world's y, and its z along x
    const stretchX = (odd ? h : w) / (extent.x1 - extent.x0);
    const stretchZ = (odd ? w : h) / (extent.z1 - extent.z0);
    const mx = (stretchX * (extent.x0 + extent.x1)) / 2;
    const mz = (stretchZ * (extent.z0 + extent.z1)) / 2;
    const [cos, sin] = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
    ][turn];
    return {
        x: (piece.x0 + piece.x1) / 2 - (mx * cos + mz * sin),
        y: (piece.y0 + piece.y1) / 2 - (mz * cos - mx * sin),
        yaw: turn * 512,
        stretchX,
        stretchZ,
    };
}

// The box a piece's model covers where it's drawn (world tiles): its extent's corners, stretched,
// turned and moved as rubblePlacement has it
export function rubbleDrawnBox(
    piece: FloorRubblePieceDef,
    at: RubblePlacement = rubblePlacement(piece),
): { x0: number; y0: number; x1: number; y1: number } {
    const { extent } = piece;
    const angle = (at.yaw / 2048) * Math.PI * 2;
    const cos = Math.round(Math.cos(angle));
    const sin = Math.round(Math.sin(angle));
    const xs: number[] = [];
    const ys: number[] = [];
    for (const ex of [extent.x0, extent.x1]) {
        for (const ez of [extent.z0, extent.z1]) {
            const mx = ex * at.stretchX;
            const mz = ez * at.stretchZ;
            xs.push(at.x + mx * cos + mz * sin);
            ys.push(at.y + mz * cos - mx * sin);
        }
    }
    return {
        x0: Math.min(...xs),
        y0: Math.min(...ys),
        x1: Math.max(...xs),
        y1: Math.max(...ys),
    };
}
