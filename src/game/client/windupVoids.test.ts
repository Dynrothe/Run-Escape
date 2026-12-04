import { getEnemy } from "../content/enemies";
import { OCELLUS_ID } from "../content/ocellus";
import { handVoidSpots, ringVoidSpots, windupVoidSpots } from "./BossFightView";

// Ocellus's Blade swings lay the real fight's void over what they hit (BossAttackDef.voids, H6):
// what's drawn is what's hit, so every pool's middle is inside the swing's wedge or strip, and the
// wedge or strip is covered end to end
describe("the Blade's void", () => {
    const attacks = getEnemy(OCELLUS_ID).boss!.attacks;
    const named = (name: string) => attacks.find((a) => a.name === name)!;

    test("is laid on the Hand, the Discharge, Shadow Slash, Cleave, the Beam, his Void Shockwave and the Guardian's Thrash, and nothing else of his", () => {
        expect(attacks.filter((a) => a.voids).map((a) => a.name)).toEqual([
            "The Hand",
            "Discharge",
            "Shadow Slash",
            "Cleave",
            "The Beam",
            "Void Shockwave",
            "Thrash",
        ]);
    });

    // H8 (Dynny: phase 2's hand and ring were colourful boxes): what's drawn is what's hit
    test("along the Hand: every pool on its line, end to end, as wide as it hits", () => {
        const hand = named("The Hand");
        const def = hand.hand!;
        const voids = hand.voids!;
        // as wide as the strip, and no wider than it hits a hero (Archivist's 0.4) at its edge
        expect(voids.fit).toBeGreaterThanOrEqual(def.width);
        expect(voids.fit).toBeLessThanOrEqual(def.width + 0.4);
        for (const [from, to] of [
            [def.from, def.reach],
            [def.from, 7.3],
            [9.1, def.reach],
        ]) {
            const spots = handVoidSpots(from, to, voids.every);
            expect(spots[0] - from).toBeLessThanOrEqual(voids.every);
            expect(to - spots[spots.length - 1]).toBeLessThanOrEqual(voids.every);
            for (const at of spots) {
                expect(at).toBeGreaterThan(from);
                expect(at).toBeLessThan(to);
            }
            for (let k = 1; k < spots.length; k++) {
                expect(spots[k] - spots[k - 1]).toBeLessThanOrEqual(voids.every * 1.25);
            }
        }
        expect(handVoidSpots(5, 5.02, voids.every)).toEqual([]);
    });

    for (const name of ["Discharge", "Thrash", "Void Shockwave"]) {
        test(`round ${name}'s ring: none in its gaps, the rest of it covered`, () => {
            const attack = named(name);
            const def = attack.discharge!;
            const voids = attack.voids!;
            expect(voids.fit).toBeGreaterThanOrEqual(def.width);
            expect(voids.fit).toBeLessThanOrEqual(def.width + 0.4);
            const gaps = [0.3, 0.3 + Math.PI / 2, 0.3 + Math.PI, 0.3 + (3 * Math.PI) / 2];
            const half = (def.gapWidth * Math.PI) / 360;
            for (const radius of [def.from + 0.5, 6, def.to]) {
                const angles = ringVoidSpots(radius, gaps, def.gapWidth, voids.every);
                expect(angles.length).toBeGreaterThan(0);
                for (const a of angles) {
                    for (const gap of gaps) {
                        const off = Math.abs(Math.atan2(Math.sin(a - gap), Math.cos(a - gap)));
                        expect(off).toBeGreaterThan(half);
                    }
                }
                // no stretch of ring between two pools longer than one and a quarter of its step,
                // but across a gap
                const sorted = [...angles].sort((x, y) => x - y);
                for (let k = 1; k < sorted.length; k++) {
                    const step = (sorted[k] - sorted[k - 1]) * radius;
                    const across = gaps.some(
                        (g) =>
                            Math.atan2(Math.sin(g - sorted[k - 1]), Math.cos(g - sorted[k - 1])) >
                                0 &&
                            Math.atan2(Math.sin(sorted[k] - g), Math.cos(sorted[k] - g)) > 0,
                    );
                    if (!across) {
                        expect(step).toBeLessThanOrEqual(voids.every * 1.25);
                    }
                }
            }
        });
    }

    for (const angle of [0, 0.7, 2.4, -1.9]) {
        const dirX = Math.cos(angle);
        const dirY = Math.sin(angle);
        test(`inside each swing, turned ${angle}`, () => {
            const slash = named("Shadow Slash");
            const spots = windupVoidSpots(10, 20, { attack: slash, dirX, dirY });
            expect(spots.length).toBeGreaterThanOrEqual(3);
            for (const s of spots) {
                const d = Math.hypot(s.x - 10, s.y - 20);
                const off = Math.atan2(s.y - 20, s.x - 10) - angle;
                const wrapped = Math.atan2(Math.sin(off), Math.cos(off));
                expect(d).toBeLessThanOrEqual(slash.radius!);
                expect(Math.abs(wrapped)).toBeLessThanOrEqual(slash.cone! / 2);
            }
            for (const name of ["Cleave", "The Beam"]) {
                const attack = named(name);
                const line = attack.line!;
                const lay = windupVoidSpots(10, 20, { attack, dirX, dirY });
                const along = lay.map((s) => (s.x - 10) * dirX + (s.y - 20) * dirY);
                for (const [k, s] of lay.entries()) {
                    const side = -(s.x - 10) * dirY + (s.y - 20) * dirX;
                    expect(along[k]).toBeGreaterThan(0);
                    expect(along[k]).toBeLessThanOrEqual(line.length);
                    expect(Math.abs(side)).toBeLessThanOrEqual(line.width / 2);
                }
                // End to end: no gap between pools wider than one pool
                const sorted = [...along].sort((a, b) => a - b);
                expect(sorted[0]).toBeLessThanOrEqual(attack.voids!.fit + 0.5);
                expect(line.length - sorted[sorted.length - 1]).toBeLessThanOrEqual(
                    attack.voids!.fit * 1.5,
                );
                for (let k = 1; k < sorted.length; k++) {
                    expect(sorted[k] - sorted[k - 1]).toBeLessThanOrEqual(attack.voids!.fit * 2);
                }
            }
        });
    }
});
