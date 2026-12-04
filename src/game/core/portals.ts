import type { PortalMouthDef } from "../content/types";
import { fm } from "./fmath";

// Portals: pairs of mouths, each a line across the way it faces (PortalMouthDef). What crosses one
// from in front comes out of its twin's front, turned with it: a hero walking in, a hero's bolt, a
// boss's bullet. Ocellus's gates to the islands (ArenaFeatures.gates) and his rifts
// (BossAttackDef.rift) are both. The sim keeps them (Sim.portals); this is their geometry alone.

export type Portal = {
    uid: number;
    kind: "gate" | "rift";
    a: PortalMouthDef;
    b: PortalMouthDef;
    // Open from, and shut at (gates: never, while their phase lasts)
    openTick: number;
    closeTick: number;
    // A rift's: the boss that opened it and the attack it's for (BossAttackDef.rift)
    enemyUid?: number;
    // A gate's: the floor group behind b (ArenaFeatures.gates island)
    island?: string;
    // Only drawn, taking nothing through (a chase's way out of a place: BossChaseDef)
    shown?: boolean;
};

// How far in front of a mouth (along its face) a point is, and how far along it from its middle
export function mouthFront(mouth: PortalMouthDef, x: number, y: number): number {
    return (x - mouth.x) * mouth.nx + (y - mouth.y) * mouth.ny;
}

export function mouthAlong(mouth: PortalMouthDef, x: number, y: number): number {
    return (x - mouth.x) * -mouth.ny + (y - mouth.y) * mouth.nx;
}

// Where along a mouth a step from x0, y0 to x1, y1 crosses it from in front, or undefined when it
// doesn't (from behind, beside it or not at all)
export function crossesMouth(
    mouth: PortalMouthDef,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
): number | undefined {
    const before = mouthFront(mouth, x0, y0);
    const after = mouthFront(mouth, x1, y1);
    if (before < 0 || after >= 0) {
        return undefined;
    }
    const t = before / (before - after);
    const along = mouthAlong(mouth, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    return Math.abs(along) <= mouth.half ? along : undefined;
}

// A point and a heading through from one mouth to the other: as far behind from's face as it's
// gone becomes as far in front of to's, the same side along it as it was (turned, not mirrored),
// and the heading turned as much as the mouths are, so going straight in is coming straight out
export function throughMouth(
    from: PortalMouthDef,
    to: PortalMouthDef,
    x: number,
    y: number,
    vx: number,
    vy: number,
): { x: number; y: number; vx: number; vy: number } {
    // Into from is along -n; out of to is along its n: the turn takes one to the other
    const angle = fm.atan2(to.ny, to.nx) - fm.atan2(-from.ny, -from.nx);
    const cos = fm.cos(angle);
    const sin = fm.sin(angle);
    const dx = x - from.x;
    const dy = y - from.y;
    return {
        x: to.x + dx * cos - dy * sin,
        y: to.y + dx * sin + dy * cos,
        vx: vx * cos - vy * sin,
        vy: vx * sin + vy * cos,
    };
}

// Whether a portal's open now
export function portalOpen(portal: Portal, tick: number): boolean {
    return tick >= portal.openTick && tick < portal.closeTick;
}

// Each way through a portal, in from one mouth and out of the other
export function portalWays(portal: Portal): [PortalMouthDef, PortalMouthDef][] {
    return [
        [portal.a, portal.b],
        [portal.b, portal.a],
    ];
}
