import { getEnemy } from "../content/enemies";
import { OCELLUS_ID } from "../content/ocellus";
import { windupVoidSpots } from "./BossFightView";

// Ocellus's Blade swings lay the real fight's void over what they hit (BossAttackDef.voids, H6):
// what's drawn is what's hit, so every pool's middle is inside the swing's wedge or strip, and the
// wedge or strip is covered end to end
describe("the Blade's void", () => {
    const attacks = getEnemy(OCELLUS_ID).boss!.attacks;
    const named = (name: string) => attacks.find((a) => a.name === name)!;

    test("is laid on Shadow Slash, Cleave and the Beam, and nothing else of his", () => {
        expect(attacks.filter((a) => a.voids).map((a) => a.name)).toEqual([
            "Shadow Slash",
            "Cleave",
            "The Beam",
        ]);
    });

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
