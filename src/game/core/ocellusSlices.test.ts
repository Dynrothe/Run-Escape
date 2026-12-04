import { describe, expect, it } from "vitest";

import { createOcellusSlicesFloor } from "../content/ocellusSlices";
import { OCELLUS_SLICES_MIDDLE } from "../content/ocellusSlicesLayout";
import { ArenaFloor } from "./ArenaFloor";
import { Rng } from "./Rng";
import { floorGrid, lintFloor } from "./floorLint";

// The Archive slices prototype (content/ocellusSlices.ts): its pieces sit on groups of its floor,
// and a piece's fall takes its tiles as its parts break away
const RECT = { x0: 100, y0: 100, x1: 136, y1: 136 };
const T = 50;

describe("the Archive slices prototype", () => {
    const def = createOcellusSlicesFloor(RECT);

    it("lays every piece over tiles of its own, each part over some of them", () => {
        const floor = new ArenaFloor(def, floorGrid(def), new Rng(1), T);
        const seen = new Set<number>();
        for (const piece of def.pieces!) {
            const tiles = floor.layout.groups.get(piece.group) ?? [];
            expect(tiles.length, piece.group).toBeGreaterThan(0);
            for (const i of tiles) {
                expect(seen.has(i), `${piece.group} shares a tile`).toBe(false);
                seen.add(i);
            }
            const parts = new Set(piece.parts.flatMap((p) => floor.layout.groups.get(p.group)!));
            if (piece.parts.length > 0) {
                expect([...parts].sort(), piece.group).toEqual([...tiles].sort());
            }
        }
    });

    it("is one piece, walked from the plateau to every quadrant by its bridges", () => {
        const lint = lintFloor(def, { x: OCELLUS_SLICES_MIDDLE.x, y: OCELLUS_SLICES_MIDDLE.y - 3 });
        expect(lint.warnings.filter((w) => /pieces|start/i.test(w))).toEqual([]);
    });

    it("drops a quadrant's inner part first and its outer parts as their pieces fall", () => {
        const floor = new ArenaFloor(def, floorGrid(def), new Rng(1), T);
        const piece = def.pieces!.find((p) => p.group === "quadrant_ne")!;
        for (const action of piece.fall!) {
            floor.act(action, 0, () => ({ x: 0, y: 0 }));
        }
        for (let tick = 0; tick < 4 * T; tick++) {
            floor.step(tick, () => ({ x: 0, y: 0 }));
        }
        const dropOf = (group: string) => {
            const i = floor.layout.groups.get(group)![0];
            return floor.dropAt[i];
        };
        const [inner, outer] = piece.parts;
        const gap = (outer.fall.at - inner.fall.at) * T;
        expect(dropOf(outer.group) - dropOf(inner.group)).toBe(Math.round(gap));
        expect(dropOf(inner.group)).toBe(def.drop.warn * T);
        // every tile of it gone by then
        for (const i of floor.layout.groups.get(piece.group)!) {
            expect(floor.isGone(i, 4 * T)).toBe(true);
        }
    });
});
