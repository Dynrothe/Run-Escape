// What a boss's shapes ask of the player, read off the sim as a person reads them, for both balance
// bots (simulate-run.ts's fights and tombsBot.ts's raid): a wall's gap, a closing ring's gap, orbs
// and aimed shots to step across, a tether's side, a pool or a blast to step out of, a lunge's
// strip to step off sideways (not back down it), the pocket between two strips, a long wedge to
// step out of sideways, a surge's lane, marks about to land, a sandstorm's shelter, the boss
// whose guard is down for the fight's button, a fight in the dark with a stun for a button
// (darkFightMove, stunPress), and a fight on a floor that falls with an anchor for a button: its
// spokes, earth and water (anchorFightMove, anchorPress). Each says which way to go (a unit step, or none to
// stand), or undefined when it has nothing to say. Nothing here touches the DOM or Node, so the
// dev console can use it too, as it does tombsBot.
import type { PortalMouthDef } from "../../src/game/content/types";
import { PLAYER_SPEED, type Sim, TICKS_PER_SECOND } from "../../src/game/core/Sim";
import { BossWindup, BulletEmitter, Enemy } from "../../src/game/core/entities";
import { canWalkStraight } from "../../src/game/core/world/FlowField";

type Point = { x: number; y: number };
// A wall of a boss's bullets (BulletPatternDef shape "wall") coming at it: across to the nearest
// spot in line with the way through (or past its end), as a person walks to the gap. Undefined
// when there's none coming, or it's in line with a way through already.
export function wallGap(
    sim: Sim,
    room: (x: number, y: number) => boolean = inSquare(sim),
): { x: number; y: number } | undefined {
    const player = sim.player;
    const { bullets } = sim;
    // The nearest rank on its way: its heading, and how far off it is
    let dirX = 0;
    let dirY = 0;
    let ahead = Infinity;
    const isWall = (slot: number) =>
        sim.bulletSources[bullets.source[slot]]?.attack.pattern?.shape === "wall";
    for (let i = 0; i < bullets.count; i++) {
        const slot = bullets.order[i];
        if (!isWall(slot)) {
            continue;
        }
        const speed = Math.hypot(bullets.vx[slot], bullets.vy[slot]);
        if (speed < 1e-6) {
            continue;
        }
        const ux = bullets.vx[slot] / speed;
        const uy = bullets.vy[slot] / speed;
        const along = (player.x - bullets.x[slot]) * ux + (player.y - bullets.y[slot]) * uy;
        if (along > -1 && along < 5 && along < ahead) {
            ahead = along;
            dirX = ux;
            dirY = uy;
        }
    }
    if (ahead === Infinity) {
        return undefined;
    }
    // Where along the rank its guards are, across the way it's going
    const blocked: { at: number; radius: number }[] = [];
    for (let i = 0; i < bullets.count; i++) {
        const slot = bullets.order[i];
        if (!isWall(slot)) {
            continue;
        }
        const dx = player.x - bullets.x[slot];
        const dy = player.y - bullets.y[slot];
        const along = dx * dirX + dy * dirY;
        const speed = Math.hypot(bullets.vx[slot], bullets.vy[slot]);
        const same = (bullets.vx[slot] * dirX + bullets.vy[slot] * dirY) / speed > 0.99;
        if (same && Math.abs(along - ahead) < 0.8) {
            blocked.push({ at: -(dx * -dirY + dy * dirX), radius: bullets.radius[slot] });
        }
    }
    const clear = (at: number) =>
        blocked.every((b) => Math.abs(b.at - at) > b.radius + player.radius + 0.25);
    if (clear(0)) {
        // In line with the way through: on through it, before anything else moves it off
        return ahead < 2 ? { x: -dirX, y: -dirY } : undefined;
    }
    const inside = (at: number) => room(player.x - dirY * at, player.y + dirX * at);
    for (let step = 1; step <= 120; step++) {
        for (const at of [step * 0.1, -step * 0.1]) {
            if (clear(at) && inside(at)) {
                const side = at > 0 ? 1 : -1;
                // Across, and back from it a little if it's close
                const back = ahead < 1.5 ? 0.5 : 0;
                const x = -dirY * side - dirX * back;
                const y = dirX * side - dirY * back;
                const length = Math.hypot(x, y);
                return { x: x / length, y: y / length };
            }
        }
    }
    return undefined;
}

// A closing ring of a boss's bullets round it (BulletPatternDef shape "closing"): towards the
// widest way between them, while it's inside. Undefined when there's none, or it's out.
export function cageGap(sim: Sim): { x: number; y: number } | undefined {
    const player = sim.player;
    const { bullets } = sim;
    const angles: number[] = [];
    for (let i = 0; i < bullets.count; i++) {
        const slot = bullets.order[i];
        if (sim.bulletSources[bullets.source[slot]]?.attack.pattern?.shape !== "closing") {
            continue;
        }
        angles.push(Math.atan2(bullets.y[slot] - player.y, bullets.x[slot] - player.x));
    }
    if (angles.length < 3) {
        return undefined;
    }
    angles.sort((a, b) => a - b);
    let widest = 0;
    let at = 0;
    angles.forEach((angle, i) => {
        const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2;
        if (next - angle > widest) {
            widest = next - angle;
            at = angle + (next - angle) / 2;
        }
    });
    // Over half the way round empty: it's out already
    if (widest > Math.PI) {
        return undefined;
    }
    return { x: Math.cos(at), y: Math.sin(at) };
}

// Orbs that follow it (a boss's projectiles with homing): across the way the nearest is going,
// once it's close, as a sharp turn beats one that turns slowly
// (reach: how close it's let come first; a slow turner, the Theatre's, is beaten from further off)
export function dodgeOrbs(
    sim: Sim,
    reach = 2.5,
    bossOnly = false,
): { x: number; y: number } | undefined {
    const player = sim.player;
    let nearest: (typeof sim.enemyProjectiles)[number] | undefined;
    let away = reach;
    for (const projectile of sim.enemyProjectiles) {
        if (projectile.homing <= 0 || projectile.hit || (bossOnly && projectile.crowd)) {
            continue;
        }
        const distance = Math.hypot(player.x - projectile.x, player.y - projectile.y);
        if (distance < away) {
            away = distance;
            nearest = projectile;
        }
    }
    if (!nearest) {
        return undefined;
    }
    const speed = Math.max(0.001, Math.hypot(nearest.vx, nearest.vy));
    const dx = player.x - nearest.x;
    const dy = player.y - nearest.y;
    const side = dx * nearest.vy - dy * nearest.vx >= 0 ? 1 : -1;
    // Across it, and away from it a little
    return openWay(
        sim,
        (nearest.vy / speed) * side * 0.8 + (dx / Math.max(away, 0.001)) * 0.6,
        (-nearest.vx / speed) * side * 0.8 + (dy / Math.max(away, 0.001)) * 0.6,
    );
}

// Off a boss's tether (BossAttackDef.tether), once it's about to hurt: straight out from the
// beam, on the side it's on, as a person keeps their side of it
export function offTether(sim: Sim): { x: number; y: number } | undefined {
    const player = sim.player;
    for (const tether of sim.tethers) {
        const ends = sim.tetherEnds(tether);
        if (!ends || sim.tick < tether.armTick - TICKS_PER_SECOND / 2) {
            continue;
        }
        const { boss, partner } = ends;
        const dx = partner.x - boss.x;
        const dy = partner.y - boss.y;
        const lengthSq = Math.max(0.001, dx * dx + dy * dy);
        const t = Math.max(
            0,
            Math.min(1, ((player.x - boss.x) * dx + (player.y - boss.y) * dy) / lengthSq),
        );
        const ox = player.x - (boss.x + dx * t);
        const oy = player.y - (boss.y + dy * t);
        const away = Math.hypot(ox, oy);
        if (away < tether.attack.tether!.width / 2 + player.radius + 0.7) {
            return away > 0.001 ? openWay(sim, ox / away, oy / away) : openWay(sim, -dy, dx);
        }
    }
    return undefined;
}

// Across a boss's aimed shot that's coming straight at it (not a homing one: dodgeOrbs), once
// it's close, as a person steps off a bolt's line
export function dodgeShots(sim: Sim, bossOnly = false): { x: number; y: number } | undefined {
    const player = sim.player;
    for (const projectile of sim.enemyProjectiles) {
        if (projectile.homing > 0 || projectile.hit || (bossOnly && projectile.crowd)) {
            continue;
        }
        const speed = Math.max(0.001, Math.hypot(projectile.vx, projectile.vy));
        const ux = projectile.vx / speed;
        const uy = projectile.vy / speed;
        const dx = player.x - projectile.x;
        const dy = player.y - projectile.y;
        const along = dx * ux + dy * uy;
        const side = dx * -uy + dy * ux;
        if (along > 0 && along < 3.5 && Math.abs(side) < projectile.radius + player.radius + 0.3) {
            const sign = side >= 0 ? 1 : -1;
            return openWay(sim, -uy * sign, ux * sign);
        }
    }
    return undefined;
}

// Out of a boss's pool (BossAttackDef.pool: the elder's sinking sand), the short way
export function outOfPool(sim: Sim): { x: number; y: number } | undefined {
    const player = sim.player;
    for (const pool of sim.pools) {
        const dx = player.x - pool.x;
        const dy = player.y - pool.y;
        const away = Math.hypot(dx, dy);
        if (pool.endTick > sim.tick && away < pool.radius + player.radius + 0.2) {
            return away > 0.001 ? openWay(sim, dx / away, dy / away) : { x: 1, y: 0 };
        }
    }
    return undefined;
}

// Off where another boss's blast will land than the one on the bar (two at once: the Scarab
// Mages), as fightMove does for that one's
export function otherBlasts(sim: Sim): { x: number; y: number } | undefined {
    const player = sim.player;
    for (const enemy of sim.enemies) {
        const windup = enemy.bossState?.windup;
        if (enemy.dead || enemy === sim.shownBoss || windup?.attack.kind !== "blast") {
            continue;
        }
        const reach = (windup.attack.radius ?? 1) + player.radius + 0.5;
        for (const spot of windup.targets) {
            const dx = player.x - spot.x;
            const dy = player.y - spot.y;
            const away = Math.hypot(dx, dy);
            if (away < reach) {
                return away > 0.001 ? { x: dx / away, y: dy / away } : { x: 1, y: 0 };
            }
        }
    }
    return undefined;
}

// Sidesteps what's about to reach it, the nearer the more. A person reads
// the arms of a spiral far sooner than this does. A wall's left to wallGap.
export function sidestepBullets(sim: Sim): { x: number; y: number } | undefined {
    const player = sim.player;
    let awayX = 0;
    let awayY = 0;
    const { bullets } = sim;
    for (let i = 0; i < bullets.count; i++) {
        const slot = bullets.order[i];
        if (sim.bulletSources[bullets.source[slot]]?.attack.pattern?.shape === "wall") {
            continue;
        }
        const dx = player.x - bullets.x[slot];
        const dy = player.y - bullets.y[slot];
        const distSq = dx * dx + dy * dy;
        // Only those coming this way
        if (distSq < 9 && dx * bullets.vx[slot] + dy * bullets.vy[slot] > 0) {
            const weight = 1 / Math.max(distSq, 0.1);
            // Across its path, to whichever side it's already nearer
            const side = dx * bullets.vy[slot] - dy * bullets.vx[slot] >= 0 ? 1 : -1;
            awayX += bullets.vy[slot] * side * weight;
            awayY += -bullets.vx[slot] * side * weight;
        }
    }
    if (awayX === 0 && awayY === 0) {
        return undefined;
    }
    const length = Math.hypot(awayX, awayY);
    return { x: awayX / length, y: awayY / length };
}

// Away that way, or as near it as there's room (round the side, not into a wall or the boss
// square's edge), as a person circles out rather than backing into a corner
export function openWay(
    sim: Sim,
    x: number,
    y: number,
    room: (x: number, y: number) => boolean = inSquare(sim),
): { x: number; y: number } {
    const player = sim.player;
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.6, -1.6, 2.2, -2.2]) {
        const cx = x * Math.cos(turn) - y * Math.sin(turn);
        const cy = x * Math.sin(turn) + y * Math.cos(turn);
        const tx = player.x + cx * 1.6;
        const ty = player.y + cy * 1.6;
        if (room(tx, ty) && openTo(sim, tx, ty)) {
            return { x: cx, y: cy };
        }
    }
    return { x, y };
}

// A read's move, or nothing when it would press the hero into a wall (openWay found no way round
// and fell back to straight on), so the next read has its turn
export function unlessWalled(
    sim: Sim,
    move: { x: number; y: number } | undefined,
): { x: number; y: number } | undefined {
    if (!move || (move.x === 0 && move.y === 0)) {
        return move;
    }
    const length = Math.hypot(move.x, move.y);
    const player = sim.player;
    const x = player.x + (move.x / length) * 1.6;
    const y = player.y + (move.y / length) * 1.6;
    // The way there too: a spot past a thin wall is open, but not to walk to
    return openTo(sim, x, y) && canWalkStraight(sim.grid, player.x, player.y, x, y)
        ? move
        : undefined;
}

export type Strip = {
    x: number;
    y: number;
    dirX: number;
    dirY: number;
    half: number;
    length: number;
};

// Every lunge's strip winding up: the boss's (BossAttackDef.line), and what's copying it from
// where it stands (EnemyDef.echoes)
export function lungeStrips(sim: Sim, boss: Enemy): Strip[] {
    const strips: Strip[] = [];
    const add = (enemy: Enemy, windup: BossWindup | undefined) => {
        const line = windup?.attack.line;
        if (windup && line) {
            const { dirX, dirY } = windup;
            strips.push({
                x: enemy.x,
                y: enemy.y,
                dirX,
                dirY,
                half: line.width / 2,
                length: line.length,
            });
        }
    };
    add(boss, boss.bossState?.windup);
    for (const enemy of sim.enemies) {
        if (!enemy.dead && enemy.echo) {
            add(enemy, enemy.echo);
        }
    }
    return strips;
}

// Out of two strips or more at once, to the nearest spot none reaches, as a person finds the
// pocket between them: nothing when it's in none already, or there's nowhere
export function sharedPocket(
    sim: Sim,
    strips: Strip[],
    room: (x: number, y: number) => boolean,
): { x: number; y: number } | undefined {
    const player = sim.player;
    const inAny = (x: number, y: number, margin: number) =>
        strips.some((strip) => {
            const along = (x - strip.x) * strip.dirX + (y - strip.y) * strip.dirY;
            const side = (x - strip.x) * -strip.dirY + (y - strip.y) * strip.dirX;
            return (
                along > -1 &&
                along < strip.length + 0.5 &&
                Math.abs(side) < strip.half + player.radius + margin
            );
        });
    if (!inAny(player.x, player.y, 0.3)) {
        return undefined;
    }
    for (const reach of [0.8, 1.4, 2, 2.6, 3.4]) {
        for (let i = 0; i < 16; i++) {
            const angle = (i * Math.PI) / 8;
            const x = player.x + Math.cos(angle) * reach;
            const y = player.y + Math.sin(angle) * reach;
            if (room(x, y) && openTo(sim, x, y) && !inAny(x, y, 0.5)) {
                return { x: Math.cos(angle), y: Math.sin(angle) };
            }
        }
    }
    return undefined;
}

// Off sparks about to land under it, in a fight in parts (Static, a lattice, a trail of its own
// steps, quicksand), or a rift still open: to the nearest spot clear of them all, or where it
// stands, just clear of one about to land. Undefined when it's clear of them.
export function offMarks(
    sim: Sim,
    room: (x: number, y: number) => boolean,
): { x: number; y: number } | undefined {
    const player = sim.player;
    const marks = hurtingMarks(sim);
    const inMark = (x: number, y: number, margin: number) =>
        marks.some(
            (hazard) =>
                Math.hypot(x - hazard.x, y - hazard.y) < hazard.radius + player.radius + margin,
        );
    const under = marks.find(
        (hazard) =>
            Math.hypot(player.x - hazard.x, player.y - hazard.y) <
            hazard.radius + player.radius + 0.3,
    );
    if (under) {
        // Straight out of the one it's in first, then round from there
        const base = Math.atan2(player.y - under.y, player.x - under.x);
        for (const reach of [1.6, 2.4]) {
            for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.2, -2.2]) {
                const angle = base + turn;
                const x = player.x + Math.cos(angle) * reach;
                const y = player.y + Math.sin(angle) * reach;
                if (room(x, y) && !inMark(x, y, 0.5)) {
                    return { x: Math.cos(angle), y: Math.sin(angle) };
                }
            }
        }
    } else if (
        marks.some(
            (hazard) =>
                hazard.landTick >= sim.tick &&
                Math.hypot(player.x - hazard.x, player.y - hazard.y) <
                    hazard.radius + player.radius + 0.8,
        )
    ) {
        // Just clear of one about to land: wait for it here, rather than circle back in
        // (one that's landed and lingers is only to be kept out of)
        return { x: 0, y: 0 };
    }
    return undefined;
}

// Inside the boss's square, off its edges
export function inSquare(sim: Sim): (x: number, y: number) => boolean {
    const square = sim.bossSquare;
    return (x, y) =>
        !square ||
        (x > square.baseX + 0.6 &&
            x < square.baseX + square.size - 0.6 &&
            y > square.baseY + 0.6 &&
            y < square.baseY + square.size - 0.6);
}

// The nearest boss with its guard down, or undefined
export function exposedBoss(sim: Sim): Enemy | undefined {
    const player = sim.player;
    let best: Enemy | undefined;
    let away = Infinity;
    for (const enemy of sim.enemies) {
        if (!enemy.boss || enemy.dead || !sim.isExposed(enemy)) {
            continue;
        }
        const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
        if (distance < away) {
            best = enemy;
            away = distance;
        }
    }
    return best;
}

// In under a boss's sandstorm, to the shelter at its feet (BossAttackDef.outside), and there
// stepping only round the bullets that stay inside it; undefined with none coming
export function shelter(sim: Sim): { x: number; y: number } | undefined {
    const player = sim.player;
    for (const enemy of sim.enemies) {
        const outside = enemy.bossState?.windup?.attack.outside;
        if (enemy.dead || outside === undefined) {
            continue;
        }
        const away = Math.hypot(enemy.x - player.x, enemy.y - player.y);
        const safe = outside - 1;
        if (away > safe) {
            return { x: (enemy.x - player.x) / away, y: (enemy.y - player.y) / away };
        }
        const step = sidestepBullets(sim);
        if (
            step &&
            Math.hypot(player.x + step.x - enemy.x, player.y + step.y - enemy.y) < outside - 0.6
        ) {
            return step;
        }
        return { x: 0, y: 0 };
    }
    return undefined;
}

// Off a strip (a lunge's, a wave's or a thrown sword's line from x, y along dir, half wide) the
// near way, sideways, unless that's out of the room: undefined when it's not in it
export function stripStep(
    sim: Sim,
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    half: number,
    room: (x: number, y: number) => boolean,
): Point | undefined {
    const player = sim.player;
    const along = (player.x - x) * dirX + (player.y - y) * dirY;
    const side = (player.x - x) * -dirY + (player.y - y) * dirX;
    if (along <= -1 || Math.abs(side) >= half + 0.8) {
        return undefined;
    }
    let sign = side >= 0 ? 1 : -1;
    const clear = half + 0.8 - Math.abs(side);
    if (!room(player.x - dirY * sign * clear, player.y + dirX * sign * clear)) {
        sign = -sign;
    }
    return { x: -dirY * sign, y: dirX * sign };
}

// Off every lunge's strip winding up (the boss's and its echoes'): with two or more, to the pocket
// none reaches; with one, off it sideways
export function lungeStep(
    sim: Sim,
    boss: Enemy,
    room: (x: number, y: number) => boolean,
): Point | undefined {
    const strips = lungeStrips(sim, boss);
    if (strips.length > 1) {
        return sharedPocket(sim, strips, room);
    }
    if (strips.length === 1) {
        const strip = strips[0];
        return stripStep(sim, strip.x, strip.y, strip.dirX, strip.dirY, strip.half, room);
    }
    return undefined;
}

// Out of a long wedge sideways, not back down it (BossAttackDef.cone, longer than minRadius):
// beside the boss is nearer than its end
export function coneStep(
    sim: Sim,
    boss: Enemy,
    windup: BossWindup | undefined,
    minRadius = 4,
    room?: (x: number, y: number) => boolean,
): Point | undefined {
    const cone = windup?.attack.kind === "swing" ? windup.attack.cone : undefined;
    if (!windup || cone === undefined || (windup.attack.radius ?? 2) <= minRadius) {
        return undefined;
    }
    const player = sim.player;
    const dx = player.x - boss.x;
    const dy = player.y - boss.y;
    const away = Math.max(0.001, Math.hypot(dx, dy));
    const along = (dx * windup.dirX + dy * windup.dirY) / away;
    if (away < (windup.attack.radius ?? 2) + 0.8 && along > Math.cos(cone / 2 + 0.35)) {
        const side = dx * -windup.dirY + dy * windup.dirX >= 0 ? 1 : -1;
        return openWay(sim, -windup.dirY * side, windup.dirX * side, room);
    }
    return undefined;
}

// Out of a surge's lane (BossAttackDef surge: a charge across), sideways, as it winds up or goes
export function laneStep(sim: Sim, boss: Enemy): Point | undefined {
    const state = boss.bossState;
    const lane = state?.windup?.lane ?? state?.surge?.lane;
    if (!lane) {
        return undefined;
    }
    const player = sim.player;
    const dx = lane.toX - lane.fromX;
    const dy = lane.toY - lane.fromY;
    const length = Math.max(0.001, Math.hypot(dx, dy));
    const across = ((player.x - lane.fromX) * dy - (player.y - lane.fromY) * dx) / length;
    if (Math.abs(across) < lane.halfWidth + 1) {
        const side = across >= 0 ? 1 : -1;
        return { x: (dy / length) * side, y: (-dx / length) * side };
    }
    return undefined;
}

// The fight's button (Sim.ability: a fight's own, or the raid's), pressed while what it'd land on
// has its guard down; a sloppy player sees the chance only every other second
export function pressButton(sim: Sim, sloppy = false): void {
    const sees = !sloppy || Math.floor(sim.tick / TICKS_PER_SECOND) % 2 === 0;
    // One that turns the world (Blackstone): its own reads
    if (sim.ability?.turn) {
        if (sees && realmPress(sim)) {
            sim.useAbility();
        }
        return;
    }
    // One that stuns (Shadow): pressed once it's in reach
    if (sim.ability?.stun !== undefined) {
        if (sees && stunPress(sim)) {
            sim.useAbility();
        }
        return;
    }
    // One thrown down to hold the floor and bind (Anchor): its own read
    if (sim.ability?.anchor) {
        if (sees && anchorPress(sim)) {
            sim.useAbility();
        }
        return;
    }
    // One that lights braziers (Kindle): its own read
    if (sim.ability?.kindle) {
        if (sees && kindlePress(sim)) {
            sim.useAbility();
        }
        return;
    }
    const target = sees && sim.ability ? sim.abilityTarget() : undefined;
    if (target && sim.isExposed(target)) {
        sim.useAbility();
        return;
    }
    // A button that cuts the roots (Awakened Vardorvis's Chop): when ready, on roots or with one of
    // the boss's own (a captor, his head) in reach
    const ability = sim.ability;
    if (!sees || ability?.cut === undefined || sim.abilitySecondsLeft() !== 0) {
        return;
    }
    const player = sim.player;
    const onRoots = sim.rule?.hurtsAt(player.x, player.y) ?? false;
    const inReach = sim.enemies.some(
        (enemy) =>
            !enemy.dead &&
            !enemy.bossState &&
            Math.hypot(enemy.x - player.x, enemy.y - player.y) <= ability.reach + enemy.radius,
    );
    if (onRoots || inReach) {
        sim.useAbility();
    }
}

// In to the boss whose guard is down, while the fight's button is ready and it's out of the
// button's reach; undefined otherwise
export function buttonMove(sim: Sim): Point | undefined {
    const ability = sim.ability;
    const open = exposedBoss(sim);
    const player = sim.player;
    if (
        !ability ||
        !open ||
        sim.abilitySecondsLeft() !== 0 ||
        Math.hypot(open.x - player.x, open.y - player.y) <= ability.reach - 0.5
    ) {
        return undefined;
    }
    const length = Math.max(0.001, Math.hypot(open.x - player.x, open.y - player.y));
    return { x: (open.x - player.x) / length, y: (open.y - player.y) / length };
}

// A fight's button that turns the party between two worlds (FightAbilityDef.turn: the Awakened
// Whisperer's Blackstone), as a careful person plays it: into the realm before a blow that's only
// the city's lands (BossAttackDef.world: her screech) or while her siphon's souls are out (they're
// caught only there); out again once they're caught and nothing's pending, from beside her for
// the shock, or at once when sanity's low
function realmFight(sim: Sim): { boss: Enemy; inRealm: boolean; souls: Enemy[] } | undefined {
    const realm = sim.realm;
    const boss = sim.shownBoss;
    if (!sim.ability?.turn || !realm || !boss || boss.dead) {
        return undefined;
    }
    const souls = sim.enemies.filter((enemy) => !enemy.dead && enemy.def.caughtIn === 1);
    return { boss, inRealm: realm.layer === 1, souls };
}

// Whether a blow of the city's alone is winding up (BossAttackDef.world)
function cityBlowComing(boss: Enemy): boolean {
    return boss.bossState?.windup?.attack.world === 0;
}

export function realmPress(sim: Sim): boolean {
    const fight = realmFight(sim);
    if (!fight || sim.abilitySecondsLeft() !== 0) {
        return false;
    }
    const { boss, inRealm, souls } = fight;
    if (!inRealm) {
        return cityBlowComing(boss) || souls.length > 0;
    }
    const hero = sim.heroes.find((h) => h.player === sim.player);
    const sanity = sim.realm!.sanityOf(hero?.index ?? 0);
    if (sanity < 22) {
        return true;
    }
    if (souls.length > 0 || cityBlowComing(boss)) {
        return false;
    }
    // Beside her for the shock, or out if she's far
    const player = sim.player;
    const away = Math.hypot(boss.x - player.x, boss.y - player.y);
    const reach = sim.isExposed(boss)
        ? (sim.ability!.openReach ?? sim.ability!.reach)
        : sim.ability!.reach;
    return away <= reach - 0.3 || sanity < 50;
}

// Where to go for it: in the realm, to the siphon's soul nearest her (the next to reach her), and
// back to her side once they're all caught
export function realmMove(sim: Sim): Point | undefined {
    const fight = realmFight(sim);
    if (!fight) {
        return undefined;
    }
    const dodge = realmDodge(sim, fight.boss);
    if (dodge || !fight.inRealm) {
        return dodge;
    }
    const { boss, souls } = fight;
    const player = sim.player;
    const towards = (x: number, y: number): Point => {
        const length = Math.max(0.001, Math.hypot(x - player.x, y - player.y));
        return { x: (x - player.x) / length, y: (y - player.y) / length };
    };
    if (souls.length > 0) {
        let best = souls[0];
        let bestScore = Infinity;
        for (const soul of souls) {
            // The one soonest at her, unless another's much nearer to hand
            const score =
                Math.hypot(soul.x - boss.x, soul.y - boss.y) +
                0.6 * Math.hypot(soul.x - player.x, soul.y - player.y);
            if (score < bestScore) {
                best = soul;
                bestScore = score;
            }
        }
        return towards(best.x, best.y);
    }
    const away = Math.hypot(boss.x - player.x, boss.y - player.y);
    return away > besideFor(sim) ? towards(boss.x, boss.y) : undefined;
}

// How near her to come out for the shock: within Blackstone's reach, outside her lash
function besideFor(sim: Sim): number {
    return (sim.ability?.reach ?? 2.5) - 0.5;
}

// Off where her blast and tentacles are to land, and out of her lash as it winds up, to the nearest
// open spot clear of them all that isn't into her (she's solid, and close: away from the mark alone
// is often into her), kept near her for the burst
function realmDodge(sim: Sim, boss: Enemy): Point | undefined {
    const player = sim.player;
    const circles: { x: number; y: number; r: number }[] = [];
    const windup = boss.bossState?.windup;
    if (windup?.attack.kind === "blast") {
        for (const spot of windup.targets) {
            circles.push({
                x: spot.x,
                y: spot.y,
                r: (windup.attack.radius ?? 1) + player.radius + 0.4,
            });
        }
    }
    for (const hazard of sim.hazards) {
        if (hazard.attack.ground && hazard.landTick >= sim.tick) {
            circles.push({ x: hazard.x, y: hazard.y, r: hazard.radius + player.radius + 0.35 });
        }
    }
    // A swing all round her (no lunge, wedge or cover to it): her lash
    const swing = windup?.attack;
    if (
        swing?.kind === "swing" &&
        !swing.line &&
        swing.cone === undefined &&
        !swing.cover &&
        swing.world === undefined
    ) {
        circles.push({ x: boss.x, y: boss.y, r: (swing.radius ?? 2) + player.radius + 0.4 });
    }
    const danger = (x: number, y: number) =>
        circles.some((c) => Math.hypot(x - c.x, y - c.y) < c.r);
    if (!danger(player.x, player.y)) {
        return undefined;
    }
    const room = inSquare(sim);
    const beside = besideFor(sim);
    let best: Point | undefined;
    let bestScore = Infinity;
    for (const reach of [0.8, 1.6, 2.4]) {
        for (let i = 0; i < 16; i++) {
            const angle = (i / 16) * Math.PI * 2;
            const dx = Math.cos(angle);
            const dy = Math.sin(angle);
            const x = player.x + dx * reach;
            const y = player.y + dy * reach;
            const fromBoss = Math.hypot(x - boss.x, y - boss.y);
            if (!openTo(sim, x, y) || !room(x, y) || fromBoss < boss.radius + player.radius + 0.3) {
                continue;
            }
            const score = (danger(x, y) ? 100 : 0) + reach + Math.abs(fromBoss - beside) * 0.5;
            if (score < bestScore) {
                best = { x: dx, y: dy };
                bestScore = score;
            }
        }
    }
    return best;
}

// A fight under the cold with a button that lights braziers (FightAbilityDef.kindle: the Awakened
// Duke's Kindle), as a careful person plays it: out of his slam's reach, off the vents about to
// puff, to a brazier that's out or dying while Kindle's ready (one by him first: it flares into
// him), to a lit one once it's cold, and otherwise standing to shoot. Undefined when it isn't such
// a fight.
const KINDLE_SAFE = 8.6;
const KINDLE_COLD = 40;
export function kindleMove(sim: Sim, boss: Enemy): Point | undefined {
    const kindle = sim.ability?.kindle;
    const cold = sim.cold;
    if (!kindle || !cold) {
        return undefined;
    }
    const player = sim.player;
    const tick = sim.tick;
    const towards = (x: number, y: number): Point => {
        const length = Math.max(0.001, Math.hypot(x - player.x, y - player.y));
        return length < 0.3
            ? { x: 0, y: 0 }
            : { x: (x - player.x) / length, y: (y - player.y) / length };
    };
    // Off a vent that's frosting over or puffing
    const half = cold.def.vents.size / 2 + 0.6;
    for (const vent of cold.vents) {
        const dx = player.x - vent.x;
        const dy = player.y - vent.y;
        if (Math.abs(dx) < half && Math.abs(dy) < half && cold.ventState(vent, tick)) {
            return Math.abs(dx) > Math.abs(dy)
                ? { x: Math.sign(dx) || 1, y: 0 }
                : { x: 0, y: Math.sign(dy) || -1 };
        }
    }
    const away = Math.hypot(player.x - boss.x, player.y - boss.y);
    if (away < KINDLE_SAFE) {
        return { x: (player.x - boss.x) / away, y: (player.y - boss.y) / away };
    }
    // The room's middle, where there's room to step either way
    const square = sim.bossSquare;
    const middle = square
        ? { x: square.baseX + square.size / 2, y: square.baseY + square.size / 2 - 2 }
        : { x: boss.x, y: boss.y - 11 };
    // Beside a brazier, on its side towards the room's middle (not cornered against the wall)
    const beside = (b: { midX: number; midY: number }): Point => {
        const dx = middle.x - b.midX;
        const dy = middle.y - b.midY;
        const length = Math.max(0.001, Math.hypot(dx, dy));
        return { x: b.midX + (dx / length) * 2, y: b.midY + (dy / length) * 2 };
    };
    const gutter = cold.def.braziers.gutter * TICKS_PER_SECOND;
    const ready = sim.abilitySecondsLeft() < 1;
    let best: Point | undefined;
    let bestScore = Infinity;
    for (const brazier of cold.braziers) {
        const lit = cold.isLit(brazier, tick);
        const low = !lit || brazier.litUntil - tick < gutter;
        const spot = beside(brazier);
        const walk = Math.hypot(spot.x - player.x, spot.y - player.y);
        const flares = Math.hypot(brazier.midX - boss.x, brazier.midY - boss.y) <= kindle.flare;
        let score: number | undefined;
        if (low && ready) {
            score = walk - (flares && !lit ? 6 : 0);
        } else if (lit && cold.coldOf(sim.focus) >= KINDLE_COLD) {
            score = walk + 4;
        }
        if (score !== undefined && score < bestScore) {
            best = spot;
            bestScore = score;
        }
    }
    if (best) {
        return towards(best.x, best.y);
    }
    // Otherwise standing to shoot, unless a wall's close: back towards the middle
    for (let k = 0; k < 8; k++) {
        const angle = (k / 8) * Math.PI * 2;
        const x = player.x + Math.cos(angle) * 1.6;
        const y = player.y + Math.sin(angle) * 1.6;
        if (sim.grid.isSolid(Math.floor(x), Math.floor(y))) {
            return towards(middle.x, middle.y);
        }
    }
    return { x: 0, y: 0 };
}

// Kindle (FightAbilityDef.kindle): pressed beside a brazier that's out or dying
export function kindlePress(sim: Sim): boolean {
    const kindle = sim.ability?.kindle;
    const cold = sim.cold;
    if (!kindle || !cold || sim.abilitySecondsLeft() !== 0) {
        return false;
    }
    const player = sim.player;
    const gutter = cold.def.braziers.gutter * TICKS_PER_SECOND;
    return cold.braziers.some(
        (brazier) =>
            Math.hypot(player.x - brazier.midX, player.y - brazier.midY) <= kindle.reach &&
            (!cold.isLit(brazier, sim.tick) || brazier.litUntil - sim.tick < gutter),
    );
}

// Off every line of a fanned wave (BossAttackDef.wave with count and spread: the Awakened Duke's
// spit), to the nearest open spot none of them reaches, in the room; undefined when none's on it
export function fanStep(
    sim: Sim,
    boss: Enemy,
    windup: BossWindup,
    room: (x: number, y: number) => boolean,
): Point | undefined {
    const attack = windup.attack;
    const count = attack.count ?? 1;
    const spread = attack.spread ?? 0;
    const half = (attack.radius ?? 0.35) + sim.player.radius + 0.35;
    const aim = Math.atan2(windup.dirY, windup.dirX);
    const lines = Array.from({ length: count }, (_, i) => {
        const angle = aim + (i - (count - 1) / 2) * spread;
        return { dirX: Math.cos(angle), dirY: Math.sin(angle) };
    });
    const onLine = (x: number, y: number) =>
        lines.some(({ dirX, dirY }) => {
            const along = (x - boss.x) * dirX + (y - boss.y) * dirY;
            const side = (x - boss.x) * -dirY + (y - boss.y) * dirX;
            return along > -1 && Math.abs(side) < half;
        });
    const player = sim.player;
    if (!onLine(player.x, player.y)) {
        return undefined;
    }
    let best: Point | undefined;
    let bestDistance = Infinity;
    for (let ring = 1; ring <= 6; ring++) {
        const distance = ring * 0.6;
        for (let k = 0; k < 16; k++) {
            const angle = (k / 16) * Math.PI * 2;
            const x = player.x + Math.cos(angle) * distance;
            const y = player.y + Math.sin(angle) * distance;
            if (
                distance < bestDistance &&
                room(x, y) &&
                openTo(sim, x, y) &&
                !onLine(x, y) &&
                Math.hypot(x - boss.x, y - boss.y) > boss.radius + 2
            ) {
                best = { x: Math.cos(angle), y: Math.sin(angle) };
                bestDistance = distance;
            }
        }
        if (best) {
            return best;
        }
    }
    return undefined;
}

// A fight in the dark with a button that stuns (FightAbilityDef.stun: the Awakened Leviathan's
// Shadow), as a careful person plays it: in to the button's reach while it's ready, and pressed
// there; close while it's stunned (her lantern's bonus); otherwise out of its tail's sweep, but
// near enough that her light reaches it while it has no glow of its own; in the only light while
// there is one (the pathfinder's circle), on its side towards it. Undefined when it isn't such a
// fight.
const STUN_STAND = 1.2;
const TAIL_CLEAR = 1;
export function darkFightMove(sim: Sim, boss: Enemy): Point | undefined {
    const ability = sim.ability;
    if (ability?.stun === undefined || !sim.litTargetsOnly) {
        return undefined;
    }
    const player = sim.player;
    const towards = (x: number, y: number, close = 0.3): Point => {
        const length = Math.max(0.001, Math.hypot(x - player.x, y - player.y));
        return length < close
            ? { x: 0, y: 0 }
            : { x: (x - player.x) / length, y: (y - player.y) / length };
    };
    const away = Math.hypot(player.x - boss.x, player.y - boss.y);
    const out = { x: (player.x - boss.x) / away, y: (player.y - boss.y) / away };
    // Its tail's reach round it (its swing that reaches least far)
    const tail = Math.min(
        ...(boss.def.boss?.attacks ?? [])
            .filter((a) => a.kind === "swing" && !a.cover)
            .map((a) => a.radius ?? 2),
    );
    const clear = tail + player.radius + TAIL_CLEAR;
    const stunned = sim.isStunned(boss);
    // An aimed shot coming (not a wave's line, which fightMove reads): across its line, as a
    // person strafes an aimed shot
    for (const projectile of sim.enemyProjectiles) {
        if (projectile.hit || projectile.homing > 0) {
            continue;
        }
        const speed = Math.max(0.001, Math.hypot(projectile.vx, projectile.vy));
        const ux = projectile.vx / speed;
        const uy = projectile.vy / speed;
        const dx = player.x - projectile.x;
        const dy = player.y - projectile.y;
        const along = dx * ux + dy * uy;
        const side = dx * -uy + dy * ux;
        if (along > 0 && along < 10 && Math.abs(side) < projectile.radius + player.radius + 0.6) {
            const sign = side >= 0 ? 1 : -1;
            return openWay(sim, -uy * sign, ux * sign);
        }
    }
    // and round the boss as one's wound up, the same way all through it
    const windup = boss.bossState?.windup;
    if (windup?.attack.kind === "projectile" && !windup.attack.wave && !stunned) {
        const side = Math.floor(windup.startTick / 7) % 2 === 0 ? 1 : -1;
        return openWay(sim, -out.y * side, out.x * side);
    }
    // The only light (the pathfinder's): into it, on its side towards the boss
    const only = sim.onlyLightEnemy();
    if (only) {
        const lx = only.x + (boss.x - only.x) * 0.25;
        const ly = only.y + (boss.y - only.y) * 0.25;
        return towards(lx, ly);
    }
    // Shadow ready: in to its reach, and pressed there (stunPress)
    const ready = sim.abilitySecondsLeft() < 0.5 && !stunned;
    if (ready && player.hp > player.maxHp * 0.4) {
        const reach = ability.reach - STUN_STAND;
        if (away > reach) {
            return towards(boss.x, boss.y);
        }
        return { x: 0, y: 0 };
    }
    // Stunned: stay close for her lantern's glow, as long as it lasts
    if (stunned) {
        return { x: 0, y: 0 };
    }
    // Lit by nothing but her own light: near enough for it to reach its edge, in its tail's
    // sweep if it must be (its windup's stepped out of, in fightMove)
    if (!sim.isEnemyLit(boss)) {
        const own = sim.lights.find((l) => l.kind === "player" && l.id === sim.focus);
        const reach = (own?.radius ?? 0) + boss.radius;
        return away > reach - 0.2 ? towards(boss.x, boss.y) : { x: 0, y: 0 };
    }
    if (away < clear) {
        return out;
    }
    return undefined;
}

// Shadow (FightAbilityDef.stun): pressed once it's in reach and not stunned already
export function stunPress(sim: Sim): boolean {
    if (sim.ability?.stun === undefined || sim.abilitySecondsLeft() !== 0) {
        return false;
    }
    const target = sim.abilityTarget();
    return target !== undefined && !sim.isStunned(target);
}

// ---- Phase 2 of Ocellus's: the Blade's hand, its discharge, his rifts, the gates ----

// The Archivist's pace, tiles a second, for when a walk gets where
const WALK_PACE = 4;
// A hand this many seconds off is planned for (handPlan), leaving this long to spare
const HAND_SEEN = 1.6;
const HAND_REACT = 0.15;
// How far ahead (s) the bot reads a hand's sweep, in steps of so many ticks
const HAND_AHEAD = 0.6;
const HAND_STEP = 3;
// Leaves an island this long before he'd devour it (BossPhasesDef devours after)
const ISLAND_SPARE = 2;
// How near a rim gate's mouth (tiles) the bot takes it to get out of what's coming
const GATE_NEAR = 3;
// How far in front of a rift's twin the bot stands to shoot back through it
const RIFT_STAND = 2;

// Whether a spot's in a hand's way at any time from ahead to ahead + HAND_AHEAD seconds from now
function handDanger(sim: Sim, x: number, y: number, margin: number, ahead = 0): boolean {
    if (sim.hands.length === 0) {
        return false;
    }
    const radius = sim.player.radius + margin;
    const from = sim.tick + Math.round(ahead * TICKS_PER_SECOND);
    const to = from + Math.round(HAND_AHEAD * TICKS_PER_SECOND);
    for (const hand of sim.hands) {
        if (to < hand.startTick) {
            continue;
        }
        for (let tick = Math.max(from, hand.startTick); tick <= to; tick += HAND_STEP) {
            if (sim.onHand(hand, x, y, radius, tick)) {
                return true;
            }
        }
    }
    return false;
}

// A discharge coming or going out (BossAttackDef.discharge): its gaps, middle and how far out its
// ring is (its start, while it winds up)
function discharges(sim: Sim, boss: Enemy) {
    const found: {
        gaps: number[];
        radius: number;
        attack: NonNullable<BossWindup["attack"]>;
        middle: Point;
    }[] = [];
    const windup = boss.bossState?.windup;
    if (windup?.attack.discharge) {
        found.push({
            gaps: windup.gaps ?? [],
            radius: windup.attack.discharge.from,
            attack: windup.attack,
            middle: sim.arenaMiddle,
        });
    }
    // (each from where it's shown: the arena's middle, or where he's landed, H9's Void Shockwave)
    for (const ring of sim.discharges) {
        found.push({
            gaps: ring.gaps,
            radius: sim.dischargeRadius(ring),
            attack: ring.attack,
            middle: ring,
        });
    }
    return found;
}

// Whether a spot's where a discharge's ring is still to pass, out of its gaps
function dischargeDanger(sim: Sim, boss: Enemy, x: number, y: number, margin: number): boolean {
    const radius = sim.player.radius + margin;
    for (const ring of discharges(sim, boss)) {
        const def = ring.attack.discharge!;
        const middle = ring.middle;
        const away = Math.hypot(x - middle.x, y - middle.y);
        if (away + radius < ring.radius - def.width / 2 || away - radius > def.to) {
            continue;
        }
        if (!sim.inDischargeGap(ring.attack, ring.gaps, middle, x, y, radius)) {
            return true;
        }
    }
    return false;
}

// Whether a spot's in the way of the bullets out of a rift (or any of his), ahead of them
function bulletDanger(sim: Sim, x: number, y: number, margin: number): boolean {
    const bullets = sim.bullets;
    const radius = sim.player.radius + margin;
    for (let i = 0; i < bullets.count; i++) {
        const slot = bullets.order[i];
        const vx = bullets.vx[slot];
        const vy = bullets.vy[slot];
        const speed = Math.max(0.0001, Math.hypot(vx, vy));
        const along = ((x - bullets.x[slot]) * vx + (y - bullets.y[slot]) * vy) / speed;
        const side = Math.abs(((x - bullets.x[slot]) * -vy + (y - bullets.y[slot]) * vx) / speed);
        if (along > -0.5 && along < 9 && side < bullets.radius[slot] + radius) {
            return true;
        }
    }
    return false;
}

// A hand coming round to the player within HAND_SEEN seconds: where to be as it passes. Its notch
// as it gets there, if that can be reached in time (straight out or in along its line, which
// keeps the time it comes the same); or in off the floor it sweeps, by the Blade; or, near the
// Heart, on round ahead of it, its middle being slower than the Archivist. Undefined when none's
// coming, or none of that will do.
function handPlan(
    sim: Sim,
    others: (x: number, y: number, margin: number) => boolean,
): Point | undefined {
    const player = sim.player;
    const middle = sim.arenaMiddle;
    const dx = player.x - middle.x;
    const dy = player.y - middle.y;
    const away = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    // Towards a spot, if the next step there's clear of everything but the hand
    const towards = (x: number, y: number): Point | undefined => {
        const length = Math.max(0.001, Math.hypot(x - player.x, y - player.y));
        if (length < 0.15) {
            return others(player.x, player.y, 0.2) ? undefined : { x: 0, y: 0 };
        }
        const step = { x: (x - player.x) / length, y: (y - player.y) / length };
        const ahead = Math.min(length, 0.8);
        return others(player.x + step.x * ahead, player.y + step.y * ahead, 0.2) ? undefined : step;
    };
    let soonest: { hand: (typeof sim.hands)[number]; seconds: number } | undefined;
    for (const hand of sim.hands) {
        const def = hand.attack.hand!;
        if (sim.tick < hand.startTick - TICKS_PER_SECOND || away + player.radius < def.from) {
            continue;
        }
        const turn = (def.turn * Math.PI) / 180;
        // How far round it has to come, the way it turns
        let gap = (angle - sim.handAngle(hand)) * Math.sign(turn);
        gap = ((gap % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        // Just past already
        if (gap > Math.PI * 2 - 0.25) {
            continue;
        }
        const seconds = gap / Math.abs(turn);
        if (seconds < HAND_SEEN && (!soonest || seconds < soonest.seconds)) {
            soonest = { hand, seconds };
        }
    }
    if (!soonest) {
        return undefined;
    }
    const { hand, seconds } = soonest;
    const def = hand.attack.hand!;
    const ux = dx / Math.max(0.001, away);
    const uy = dy / Math.max(0.001, away);
    const left = seconds - HAND_REACT;
    // Its notch as it gets here, if it's on the floor and can be reached
    const at = sim.tick + Math.round(seconds * TICKS_PER_SECOND);
    const notch = sim.handNotch(hand, at);
    const notchX = middle.x + ux * notch;
    const notchY = middle.y + uy * notch;
    if (
        left > 0 &&
        Math.abs(notch - away) <= left * WALK_PACE &&
        floorHolds(sim, notchX, notchY) &&
        !sim.onHand(hand, notchX, notchY, player.radius + 0.05, at)
    ) {
        const way = towards(notchX, notchY);
        if (way) {
            return way;
        }
    }
    // In by the Blade, inside where it starts
    const inside = def.from - player.radius - 0.25;
    const blade = sim.enemies.find((e) => e.def.charge && !e.dead);
    const least = (blade?.radius ?? 0) + player.radius + 0.2;
    if (inside > least && left > 0 && away - inside <= left * WALK_PACE) {
        const way = towards(middle.x + ux * inside, middle.y + uy * inside);
        if (way) {
            return way;
        }
    }
    // Near the Heart, on round ahead of it
    const tip = (Math.abs(def.turn) * Math.PI) / 180;
    if (away * tip < WALK_PACE * 0.9) {
        const sign = Math.sign(def.turn);
        return towards(player.x - uy * sign, player.y + ux * sign);
    }
    return undefined;
}

// The way into a portal's mouth: to just in front of it, then pressing into it
function intoMouth(sim: Sim, mouth: PortalMouthDef): Point {
    const player = sim.player;
    const x = mouth.x + mouth.nx * 0.6;
    const y = mouth.y + mouth.ny * 0.6;
    const away = Math.hypot(x - player.x, y - player.y);
    return away > 0.25
        ? { x: (x - player.x) / away, y: (y - player.y) / away }
        : { x: -mouth.nx, y: -mouth.ny };
}

// Whether the Blade (what's charged, EnemyDef.charge) is between two points, as a bullet sees it
function bladeBetween(sim: Sim, ax: number, ay: number, bx: number, by: number): boolean {
    const blade = sim.enemies.find((e) => e.def.charge && !e.dead);
    if (!blade) {
        return false;
    }
    const length = Math.max(0.001, Math.hypot(bx - ax, by - ay));
    const ux = (bx - ax) / length;
    const uy = (by - ay) / length;
    const along = (blade.x - ax) * ux + (blade.y - ay) * uy;
    const side = Math.abs((blade.x - ax) * -uy + (blade.y - ay) * ux);
    return along > 0.5 && along < length - 0.5 && side < blade.radius;
}

// Phase 2 of Ocellus's fight (the Blade stood in the Heart, its hands, his rifts and the gates),
// as a careful person plays it: off an island before he devours it; through a gate when what's
// coming can't be got out of on the platform; still in the Blade's shadow as a rift volley
// comes, so it takes the bolts, or across them; then in front of the twin to shoot back into
// it; and between him and the Blade otherwise, so his volleys' twins fall past it. Undefined
// when there's nothing of phase 2's to read.
export function bladeFightMove(
    sim: Sim,
    boss: Enemy,
    gates: boolean,
    danger: (x: number, y: number, margin: number) => boolean,
    others: (x: number, y: number, margin: number) => boolean,
    spot: () => Point | undefined,
): Point | undefined {
    const blade = sim.enemies.find((e) => e.def.charge && !e.dead);
    const islandOf = sim.heroes[sim.focus].island;
    if (!blade && !islandOf && sim.portals.length === 0) {
        return undefined;
    }
    const player = sim.player;
    const towards = (x: number, y: number, close = 0.25): Point => {
        const length = Math.max(0.001, Math.hypot(x - player.x, y - player.y));
        return length < close
            ? { x: 0, y: 0 }
            : { x: (x - player.x) / length, y: (y - player.y) / length };
    };
    const phase = boss.bossState?.phase;
    const devours = phase ? boss.def.boss?.phases?.phases[phase.index]?.devours : undefined;
    // On an island: its artefact first, if it's still there and there's time; then back through
    // its gate, before he devours it, once its rim mouth's clear
    if (islandOf) {
        const gate = sim.portals.find((p) => p.kind === "gate" && p.island === islandOf.group);
        const stayed = (sim.tick - islandOf.since) / TICKS_PER_SECOND;
        const after = devours?.after ?? Infinity;
        const artefact = sim.artefacts.find(
            (a) => a.state === "standing" && a.def.group === islandOf.group,
        );
        if (
            artefact &&
            !islandOf.going &&
            stayed < after - ISLAND_SPARE - 1 &&
            !danger(artefact.def.x, artefact.def.y, 0.2)
        ) {
            return towards(artefact.def.x, artefact.def.y, 0.1);
        }
        if (gate && sim.portalUsable(gate)) {
            const out = { x: gate.a.x + gate.a.nx, y: gate.a.y + gate.a.ny };
            const clear = !danger(out.x, out.y, 0.3) && !handDanger(sim, out.x, out.y, 0.4, 0.2);
            if (islandOf.going || stayed > after - ISLAND_SPARE || (stayed > 1.2 && clear)) {
                return intoMouth(sim, gate.b);
            }
        }
        return danger(player.x, player.y, 0.3) ? spot() : { x: 0, y: 0 };
    }
    // A hand coming round: its notch, in by the Blade, or ahead of it
    const hand = handPlan(sim, others);
    if (hand) {
        return hand;
    }
    const here = danger(player.x, player.y, 0.3);
    // Something coming that can't be got out of on the platform: a rim gate near, out of it
    if (here && gates) {
        const near = spot();
        const nearAway = near ? Math.hypot(near.x - player.x, near.y - player.y) : Infinity;
        for (const portal of sim.portals) {
            if (portal.kind !== "gate" || !sim.portalUsable(portal)) {
                continue;
            }
            const mouth = portal.a;
            const away = Math.hypot(mouth.x - player.x, mouth.y - player.y);
            if (away < GATE_NEAR && away < nearAway - 0.5) {
                return intoMouth(sim, mouth);
            }
        }
    }
    // An artefact still out on an island: across to it through its gate, while nothing's coming
    if (gates && !here) {
        const trip = artefactTrip(sim, boss, danger);
        if (trip) {
            return trip;
        }
    }
    if (!blade) {
        return undefined;
    }
    // A rift volley winding up: in the Blade's shadow, stay; otherwise across its line
    const windup = boss.bossState?.windup;
    const rift = sim.portals.find((p) => p.kind === "rift" && sim.portalUsable(p));
    if (windup?.attack.rift && rift && !here) {
        if (bladeBetween(sim, rift.b.x, rift.b.y, player.x, player.y)) {
            return { x: 0, y: 0 };
        }
    }
    if (here) {
        return undefined;
    }
    // Its volley out: in front of the twin, to shoot back into it
    const volleying =
        windup?.attack.rift !== undefined ||
        sim.bulletEmitters.some((e) => e.attack.rift !== undefined) ||
        sim.bullets.count > 0;
    if (rift && !volleying) {
        const x = rift.b.x + rift.b.nx * RIFT_STAND;
        const y = rift.b.y + rift.b.ny * RIFT_STAND;
        if (Math.hypot(x - player.x, y - player.y) < 9 && !danger(x, y, 0.3)) {
            return towards(x, y);
        }
    }
    // Between him and the Blade, about 3.5 from it, when he's off by the rim
    const fromBlade = Math.hypot(boss.x - blade.x, boss.y - blade.y);
    if (fromBlade > 6 && !sim.isStunned(boss)) {
        const ux = (boss.x - blade.x) / fromBlade;
        const uy = (boss.y - blade.y) / fromBlade;
        const x = blade.x + ux * 3.5;
        const y = blade.y + uy * 3.5;
        if (!danger(x, y, 0.3)) {
            return towards(x, y, 0.4);
        }
    }
    return undefined;
}

// How far off a rim gate the bot will set out for an artefact through it (tiles), and how near
// the end of a phase's hitpoints it won't, there being no time to come back
const ARTEFACT_TRIP = 16;

// The way to the nearest artefact still on an island (ArenaFeatures.artefacts), through its rim
// gate: straight to the gate's front over floor that holds and is clear of what's coming, then
// into it. Not while he's unleashing or a fragment's out, and never into the void: undefined
// then, or with none to get.
function artefactTrip(
    sim: Sim,
    boss: Enemy,
    danger: (x: number, y: number, margin: number) => boolean,
): Point | undefined {
    if (sim.artefacts.length === 0 || sim.fragments.length > 0) {
        return undefined;
    }
    const windup = boss.bossState?.windup;
    if (windup?.attack.unleash || windup?.attack.discharge) {
        return undefined;
    }
    const player = sim.player;
    let best: PortalMouthDef | undefined;
    let bestAway = ARTEFACT_TRIP;
    for (const artefact of sim.artefacts) {
        if (artefact.state !== "standing") {
            continue;
        }
        const gate = sim.portals.find(
            (p) => p.kind === "gate" && p.island === artefact.def.group && sim.portalUsable(p),
        );
        if (!gate) {
            continue;
        }
        const away = Math.hypot(gate.a.x - player.x, gate.a.y - player.y);
        if (away < bestAway) {
            best = gate.a;
            bestAway = away;
        }
    }
    if (!best) {
        return undefined;
    }
    if (bestAway < 1.2) {
        return intoMouth(sim, best);
    }
    const x = best.x + best.nx * 0.6;
    const y = best.y + best.ny * 0.6;
    const length = Math.hypot(x - player.x, y - player.y);
    // The walk there's on floor that holds and clear now, checked every half a tile
    for (let d = 0.5; d < length; d += 0.5) {
        const t = d / length;
        if (danger(player.x + (x - player.x) * t, player.y + (y - player.y) * t, 0.1)) {
            return undefined;
        }
    }
    return { x: (x - player.x) / length, y: (y - player.y) / length };
}

// Whether a hand's across a spot about so many seconds from now (a step of a walk there)
function handOnWay(sim: Sim, x: number, y: number, seconds: number): boolean {
    if (sim.hands.length === 0) {
        return false;
    }
    const tick = sim.tick + Math.round(seconds * TICKS_PER_SECOND);
    return sim.hands.some(
        (hand) => tick >= hand.startTick && sim.onHand(hand, x, y, sim.player.radius + 0.1, tick),
    );
}

// ---- A floor that falls, and an anchor to hold it (Ocellus's fight) ----

// Tiles kept clear of a strip's or a blast's edge, and how far ahead (s) a spoke's landing is read
const FLOOR_CLEAR = 0.45;
// and the more kept from the Guardian's beam while it's over the floor (it stays a second: a
// person keeps well off it, not a hair from it)
const BEAM_KEEP = 1;
// How near the boss's middle an anchor's bind is tried from, inside its reach
const ANCHOR_STAND = 0.6;
// The ring kept from the boss, between his blows, for the crossbows to reach and his spokes
// to be stepped between: from the pocket's inner edge to his spells' reach
const KEEP_NEAR = 5;
const KEEP_FAR = 8.5;
// Up over the Heart (phase 4), as far from under him as the bot stands, inside the drag-down's
// reach
const LIFT_FAR = 4.2;
// Where to look for a spot clear of everything: so many rings out, so many angles round
const POCKET_RINGS = [0.5, 1, 1.5, 2, 2.6, 3.3, 4.2];
const POCKET_TURNS = 24;

// Whether a spot's on the floor and staying there: walkable, not falling or gone (MapDef.floor)
function floorHolds(sim: Sim, x: number, y: number): boolean {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    // nor up against rubble lying there (FloorDef.rubble), which the hero's round body can't get
    // into: a spot that close is one it'd be pushed off
    if (sim.grid.isSolid(tx, ty) || (sim.rubble && sim.rubbleAt(x, y, sim.player.radius))) {
        return false;
    }
    const floor = sim.floor;
    if (!floor) {
        return true;
    }
    const i = floor.index(tx, ty);
    return i >= 0 && floor.layout.mask[i] === 1 && floor.dropWarnAt[i] === -1;
}

// Whether a spot's in what's coming: a spoke still to land (GroundHazard strip), a blast's circle
// winding up, a wave's line; or off the floor that holds
function ocellusDanger(
    sim: Sim,
    boss: Enemy,
    x: number,
    y: number,
    margin: number,
    hands = true,
    focusing = true,
    firedBeam = true,
): boolean {
    const radius = sim.player.radius;
    if (!floorHolds(sim, x, y)) {
        return true;
    }
    for (const hazard of sim.hazards) {
        const strip = hazard.strip;
        if (!strip || hazard.endTick === -1 || hazard.landTick < sim.tick) {
            continue;
        }
        const along = (x - hazard.x) * strip.dirX + (y - hazard.y) * strip.dirY;
        const side = Math.abs((x - hazard.x) * -strip.dirY + (y - hazard.y) * strip.dirX);
        if (
            along > -radius - margin &&
            along < strip.length + radius &&
            side < hazard.radius + radius + margin
        ) {
            return true;
        }
    }
    // The Guardian focusing on you (its Hyper Beam): off its line as it follows, so it locks
    // where you can step from; and fired, its whole line till it's gone (it sweeps out along it,
    // through everything)
    const actor = sim.hazardActor;
    const focus = actor?.focus;
    if (actor && focus && focusing) {
        const beam = focus.attack.beam!;
        const along = (x - actor.x) * focus.dirX + (y - actor.y) * focus.dirY;
        const side = Math.abs((x - actor.x) * -focus.dirY + (y - actor.y) * focus.dirX);
        if (
            along > beam.from - radius &&
            along < focus.length + radius &&
            side < beam.width / 2 + radius + margin
        ) {
            return true;
        }
    }
    const fired = firedBeam ? actor?.beam : undefined;
    if (actor && fired) {
        const beam = fired.attack.beam!;
        if (sim.beamStretch(beam, sim.tick - fired.firedTick)) {
            const along = (x - actor.x) * fired.dirX + (y - actor.y) * fired.dirY;
            const side = Math.abs((x - actor.x) * -fired.dirY + (y - actor.y) * fired.dirX);
            if (along > beam.from - radius && side < beam.width / 2 + radius + margin + BEAM_KEEP) {
                return true;
            }
        }
    }
    const windup = boss.bossState?.windup;
    if (windup?.attack.kind === "blast") {
        const reach = (windup.attack.radius ?? 1) + radius + margin;
        if (windup.targets.some((t) => Math.hypot(x - t.x, y - t.y) < reach)) {
            return true;
        }
    }
    if (windup?.attack.wave) {
        const along = (x - boss.x) * windup.dirX + (y - boss.y) * windup.dirY;
        const side = Math.abs((x - boss.x) * -windup.dirY + (y - boss.y) * windup.dirX);
        if (along > 0 && side < (windup.attack.radius ?? 0.35) + radius + margin) {
            return true;
        }
    }
    // Phase 3's and 4's: a swing's wedge or strip winding up (his Shadow Slash, Cleave, the Beam)
    if (windup?.attack.kind === "swing") {
        const attack = windup.attack;
        const dx = x - boss.x;
        const dy = y - boss.y;
        const line = attack.line;
        if (line) {
            const along = dx * windup.dirX + dy * windup.dirY;
            const side = Math.abs(dx * -windup.dirY + dy * windup.dirX);
            if (
                along > -radius - margin &&
                along < line.length + radius &&
                side < line.width / 2 + radius + margin
            ) {
                return true;
            }
        } else if (attack.cone !== undefined) {
            const away = Math.hypot(dx, dy);
            const reach = (attack.radius ?? 2) + radius + margin;
            const along = away > 0.001 ? (dx * windup.dirX + dy * windup.dirY) / away : 1;
            const half =
                attack.cone / 2 + Math.asin(Math.min(1, (radius + margin) / Math.max(away, 0.5)));
            if (away < reach && (away < boss.radius + radius || along >= Math.cos(half))) {
                return true;
            }
        }
    }
    // A round mark still to land, or lingering (his chains, the slash's cracks)
    for (const hazard of sim.hazards) {
        if (hazard.strip || hazard.endTick === -1 || hazard.attack.ground?.safe) {
            continue;
        }
        const live = hazard.landTick >= sim.tick || hazard.lingerEnd > sim.tick;
        const half = hazard.half;
        if (
            live &&
            (half !== undefined
                ? Math.abs(x - hazard.x) < half + radius + margin &&
                  Math.abs(y - hazard.y) < half + radius + margin
                : Math.hypot(x - hazard.x, y - hazard.y) < hazard.radius + radius + margin)
        ) {
            return true;
        }
    }
    // What bursts where it stands (a Void Rift)
    for (const enemy of sim.enemies) {
        const bursts = enemy.def.bursts;
        if (bursts?.shootable && !enemy.dead) {
            const reach = bursts.radius + radius + margin;
            if (Math.hypot(x - enemy.x, y - enemy.y) < reach) {
                return true;
            }
        }
    }
    // Phase 2's: a hand sweeping round, a discharge's ring still to pass, his rift's bolts
    if (
        (hands && handDanger(sim, x, y, margin)) ||
        dischargeDanger(sim, boss, x, y, margin) ||
        bulletDanger(sim, x, y, margin)
    ) {
        return true;
    }
    for (const projectile of sim.enemyProjectiles) {
        const speed = Math.max(0.001, Math.hypot(projectile.vx, projectile.vy));
        const ux = projectile.vx / speed;
        const uy = projectile.vy / speed;
        const along = (x - projectile.x) * ux + (y - projectile.y) * uy;
        const side = Math.abs((x - projectile.x) * -uy + (y - projectile.y) * ux);
        if (along > -0.5 && side < projectile.radius + radius + margin) {
            return true;
        }
    }
    return false;
}

// Whether the straight walk from the player to a spot keeps on floor that holds, and out of a
// hand's way as it comes (at the Archivist's 4 tiles a second)
function walkHolds(sim: Sim, x: number, y: number): boolean {
    const player = sim.player;
    const length = Math.hypot(x - player.x, y - player.y);
    for (let d = 0.4; d < length; d += 0.4) {
        const t = d / length;
        const px = player.x + (x - player.x) * t;
        const py = player.y + (y - player.y) * t;
        if (!floorHolds(sim, px, py) || handOnWay(sim, px, py, d / WALK_PACE)) {
            return false;
        }
    }
    return true;
}

// On a line (the Guardian's beam, focusing on you or held; one of his spokes): straight off it
// sideways, on the side you're already on (a person doesn't dither from side to side), or the
// other if that's blocked; undefined if neither way's clear
function lineDodge(sim: Sim, boss: Enemy): Point | undefined {
    const player = sim.player;
    let line: { x: number; y: number; dirX: number; dirY: number; key: number } | undefined;
    const actor = sim.hazardActor;
    // Its beam, following, held, or fired and still over the floor (the same line: the side
    // chosen as it followed kept)
    const fired = beamLive(sim) ? actor?.beam : undefined;
    const focus = actor?.focus ?? fired;
    if (actor?.focus) {
        line = {
            x: actor.x,
            y: actor.y,
            dirX: actor.focus.dirX,
            dirY: actor.focus.dirY,
            key: -actor.focus.startTick,
        };
    } else if (actor && fired) {
        line = {
            x: actor.x,
            y: actor.y,
            dirX: fired.dirX,
            dirY: fired.dirY,
            // its focus's key (lineDodge keeps the side it took then)
            key: -(
                fired.firedTick -
                Math.round((fired.attack.beam!.lock + fired.attack.beam!.hold) * TICKS_PER_SECOND)
            ),
        };
    }
    for (const hazard of sim.hazards) {
        const strip = hazard.strip;
        if (!strip || hazard.endTick === -1 || hazard.landTick < sim.tick) {
            continue;
        }
        const along = (player.x - hazard.x) * strip.dirX + (player.y - hazard.y) * strip.dirY;
        const side = Math.abs(
            (player.x - hazard.x) * -strip.dirY + (player.y - hazard.y) * strip.dirX,
        );
        if (!focus && along > -1 && along < strip.length + 1 && side < hazard.radius + 1) {
            line = {
                x: hazard.x,
                y: hazard.y,
                dirX: strip.dirX,
                dirY: strip.dirY,
                key: hazard.cast ?? hazard.uid,
            };
            break;
        }
    }
    if (!line) {
        return undefined;
    }
    const nx = -line.dirY;
    const ny = line.dirX;
    const off = (player.x - line.x) * nx + (player.y - line.y) * ny;
    // How far a way sideways keeps to floor that holds, out of a hand's way and off him
    const room = (s: number, most: number) => {
        let d = 0;
        for (let step = 0.6; step <= most; step += 0.6) {
            const x = player.x + nx * s * step;
            const y = player.y + ny * s * step;
            if (
                !floorHolds(sim, x, y) ||
                handDanger(sim, x, y, 0.2) ||
                Math.hypot(x - boss.x, y - boss.y) < boss.radius + player.radius + 0.2
            ) {
                break;
            }
            d = step;
        }
        return d;
    };
    // A side chosen once for the line, the roomier (the one you're on, as between), and kept while
    // the line follows (it'd catch up the other way)
    if (dodging?.key !== line.key) {
        const lean = Math.abs(off) > 0.05 ? Math.sign(off) : 1;
        const sign = room(lean, 2.4) + 0.3 >= room(-lean, 2.4) ? lean : -lean;
        dodging = { key: line.key, sign };
    }
    const half = focus ? focus.attack.beam!.width / 2 : 0.8;
    // Off the beam by a margin: it's over the floor a while after it fires
    const margin = focus ? 0.35 : 0.15;
    const clearOf = Math.abs(off) > half + player.radius + margin;
    if (fired && clearOf) {
        return { x: 0, y: 0 };
    }
    if (room(dodging.sign, 0.6) > 0) {
        return { x: nx * dodging.sign, y: ny * dodging.sign };
    }
    // Blocked: clear already, stay; or the other way, kept from now
    if (clearOf) {
        return { x: 0, y: 0 };
    }
    dodging.sign = -dodging.sign;
    return room(dodging.sign, 0.6) > 0 ? { x: nx * dodging.sign, y: ny * dodging.sign } : undefined;
}
// The line being dodged, and to which side (lineDodge)
let dodging: { key: number; sign: number } | undefined;

// Whether the Guardian's beam, fired, is still over the floor (its sweep)
function beamLive(sim: Sim): boolean {
    const fired = sim.hazardActor?.beam;
    return (
        fired !== undefined &&
        sim.beamStretch(fired.attack.beam!, sim.tick - fired.firedTick) !== undefined
    );
}

// How long (s) before the Guardian's beam locks the bot means to be on its way to him, and how
// near him (tiles, from his edge) it stands
const LINE_UP_SETTLE = 0.15;
const LINE_UP_CLEAR = 1;

// The Guardian following you with its beam, its lock still to come: onto its way to him (between
// it and him, or past him), the nearest spot there that's clear, so the line it locks on runs
// through him; then off it sideways as it holds (lineDodge): the beam goes through him, not you.
// Undefined if he can't be put in it from here in time
function lineUpHim(sim: Sim, boss: Enemy): Point | undefined {
    const actor = sim.hazardActor;
    const focus = actor?.focus;
    const beam = focus?.attack.beam;
    if (!actor || !focus || !beam?.boss || boss.dead || sim.isStunned(boss)) {
        return undefined;
    }
    const left = (focus.lockTick - sim.tick) / TICKS_PER_SECOND - LINE_UP_SETTLE;
    const dx = boss.x - actor.x;
    const dy = boss.y - actor.y;
    const away = Math.hypot(dx, dy);
    if (left <= 0 || away < beam.from + boss.radius) {
        return undefined;
    }
    const player = sim.player;
    const ux = dx / away;
    const uy = dy / away;
    // Already on it (its middle within a little): stay
    const along = (player.x - actor.x) * ux + (player.y - actor.y) * uy;
    const side = Math.abs((player.x - actor.x) * -uy + (player.y - actor.y) * ux);
    let best: { x: number; y: number; far: number } | undefined;
    for (let d = beam.from + 1; d <= away + 6; d += 0.5) {
        if (Math.abs(d - away) < boss.radius + player.radius + LINE_UP_CLEAR) {
            continue;
        }
        const x = actor.x + ux * d;
        const y = actor.y + uy * d;
        const far = Math.hypot(x - player.x, y - player.y);
        if (far / WALK_PACE > left || (best && far >= best.far)) {
            continue;
        }
        if (ocellusDanger(sim, boss, x, y, FLOOR_CLEAR, true, false) || !walkHolds(sim, x, y)) {
            continue;
        }
        best = { x, y, far };
    }
    if (!best) {
        return undefined;
    }
    if (side < 0.2 && along > beam.from) {
        return ocellusDanger(sim, boss, player.x, player.y, FLOOR_CLEAR, true, false)
            ? undefined
            : { x: 0, y: 0 };
    }
    // Not through anything else coming (his earth's circle, his water's line): that first
    const step = { x: (best.x - player.x) / best.far, y: (best.y - player.y) / best.far };
    const ahead = Math.min(best.far, 0.8);
    if (
        ocellusDanger(sim, boss, player.x, player.y, FLOOR_CLEAR, true, false) ||
        ocellusDanger(
            sim,
            boss,
            player.x + step.x * ahead,
            player.y + step.y * ahead,
            FLOOR_CLEAR,
            true,
            false,
        )
    ) {
        return undefined;
    }
    return step;
}

// Ocellus's Unleash takes the quadrant you stand on as it begins (BossAttackDef.unleash), so
// while he may still cast one a person stands where they'd least mind losing: a quadrant whose
// island's gone (its gate leads nowhere) before one whose gate is still a way across, or a stone
// or the Heart. How much further (tiles) a spot anywhere else counts as, in clearSpot's score.
const KEEP_QUADRANT = 1.5;

// The floor's tiles (indices) the bot would rather give Unleash now, or undefined while he can't
// unleash: the quadrants whose island's gone
function spareQuadrants(sim: Sim, boss: Enemy): Set<number> | undefined {
    const state = boss.bossState;
    const phase = state?.phase;
    const unleash = boss.def.boss?.attacks.find((a) => a.unleash)?.unleash;
    const attack = boss.def.boss?.attacks.find((a) => a.unleash);
    const floor = sim.floor;
    if (!phase || !unleash || !attack || !floor || !attack.phases?.includes(phase.index + 1)) {
        return undefined;
    }
    if ((phase.unleashed ?? 0) >= unleash.most) {
        return undefined;
    }
    const spare = new Set<number>();
    for (const portal of sim.portals) {
        if (portal.kind !== "gate" || !portal.island || sim.portalUsable(portal)) {
            continue;
        }
        const i = floor.index(Math.floor(portal.a.x), Math.floor(portal.a.y));
        const group = unleash.groups.find((g) => floor.layout.groups.get(g)?.includes(i));
        for (const tile of group ? (floor.layout.groups.get(group) ?? []) : []) {
            spare.add(tile);
        }
    }
    return spare.size > 0 ? spare : undefined;
}

// The nearest spot clear of everything coming, scored by the walk there and how far it is from
// the ring wanted round the boss (from near to far of his middle)
function clearSpot(
    sim: Sim,
    boss: Enemy,
    near: number,
    far: number,
    margin = FLOOR_CLEAR,
): Point | undefined {
    const player = sim.player;
    let best: Point | undefined;
    let bestScore = Infinity;
    const spare = spareQuadrants(sim, boss);
    const floor = sim.floor;
    for (const ring of POCKET_RINGS) {
        for (let k = 0; k < POCKET_TURNS; k++) {
            const angle = (k / POCKET_TURNS) * Math.PI * 2;
            const x = player.x + Math.cos(angle) * ring;
            const y = player.y + Math.sin(angle) * ring;
            const away = Math.hypot(x - boss.x, y - boss.y);
            const off = away < near ? near - away : away > far ? away - far : 0;
            const keep =
                spare && floor && !spare.has(floor.index(Math.floor(x), Math.floor(y)))
                    ? KEEP_QUADRANT
                    : 0;
            const score = ring + off * 2 + keep;
            if (
                score >= bestScore ||
                away < boss.radius + player.radius + 0.3 ||
                ocellusDanger(sim, boss, x, y, margin) ||
                !walkHolds(sim, x, y)
            ) {
                continue;
            }
            best = { x, y };
            bestScore = score;
        }
    }
    return best;
}

// ---- Phases 3 and 4 of Ocellus's: a walk across what's left, his fragments, the rings ----

// Tiles a walk's BFS looks through, at most, and how much later than the walk gets there a tile
// that's going may fall and still be walked over
const WALK_SEARCH = 2400;
const WALK_SPARE = 0.35;

// The way to a tile across the floor that holds (4-way, by its tiles, through ones still to fall
// if they'll be there till the walk's over them): the next spot to head for, the farthest along it
// that can be walked to straight. goal: whether a tile's where it's going; undefined when it can't
// be got to.
function walkVia(sim: Sim, goal: (i: number) => boolean): Point | undefined {
    const floor = sim.floor;
    const player = sim.player;
    if (!floor) {
        return undefined;
    }
    const start = floor.index(Math.floor(player.x), Math.floor(player.y));
    if (start < 0) {
        return undefined;
    }
    const from = new Int32Array(floor.layout.mask.length).fill(-2);
    const steps = new Int32Array(floor.layout.mask.length);
    from[start] = -1;
    const queue = [start];
    let found = -1;
    for (let head = 0; head < queue.length && head < WALK_SEARCH; head++) {
        const i = queue[head];
        if (goal(i)) {
            found = i;
            break;
        }
        const x = i % floor.sizeX;
        const y = Math.floor(i / floor.sizeX);
        for (const [nx, ny] of [
            [x + 1, y],
            [x - 1, y],
            [x, y + 1],
            [x, y - 1],
        ]) {
            if (nx < 0 || ny < 0 || nx >= floor.sizeX || ny >= floor.sizeY) {
                continue;
            }
            const n = nx + ny * floor.sizeX;
            if (
                from[n] !== -2 ||
                !floor.layout.mask[n] ||
                floor.isGone(n, sim.tick) ||
                floor.ledgeBetween(i, n)
            ) {
                continue;
            }
            if (sim.grid.isSolid(floor.x0 + nx, floor.y0 + ny)) {
                continue;
            }
            // Going: only if it'll still be there as the walk's over it
            const at = floor.dropAt[n];
            const there = sim.tick + ((steps[i] + 1) / WALK_PACE + WALK_SPARE) * TICKS_PER_SECOND;
            if (floor.dropWarnAt[n] !== -1 && at <= there) {
                continue;
            }
            from[n] = i;
            steps[n] = steps[i] + 1;
            queue.push(n);
        }
    }
    if (found < 0) {
        return undefined;
    }
    const path: number[] = [];
    for (let i = found; i !== -1; i = from[i]) {
        path.push(i);
    }
    path.reverse();
    // The farthest of its first few tiles that's a straight walk off the player
    let next = path[Math.min(1, path.length - 1)];
    for (let k = Math.min(path.length - 1, 6); k >= 1; k--) {
        const tile = floor.tileOf(path[k]);
        if (straightOver(sim, tile.x + 0.5, tile.y + 0.5)) {
            next = path[k];
            break;
        }
    }
    const tile = floor.tileOf(next);
    return { x: tile.x + 0.5, y: tile.y + 0.5 };
}

// Whether the straight walk to a spot stays on the floor (gone or not yet), never through a hole
function straightOver(sim: Sim, x: number, y: number): boolean {
    const floor = sim.floor!;
    const player = sim.player;
    const length = Math.hypot(x - player.x, y - player.y);
    let last = floor.index(Math.floor(player.x), Math.floor(player.y));
    for (let d = 0; d <= length; d += 0.25) {
        const t = length < 0.01 ? 1 : d / length;
        const px = player.x + (x - player.x) * t;
        const py = player.y + (y - player.y) * t;
        // Never up or down a ledge (a floor's heights: only its ramps go between)
        const at = floor.index(Math.floor(px), Math.floor(py));
        if (at !== last && at >= 0 && last >= 0 && floor.hasLevels) {
            const step = at - last;
            const across = Math.abs(step) === 1 || Math.abs(step) === floor.sizeX;
            const corner = last + Math.sign(step - Math.round(step / floor.sizeX) * floor.sizeX);
            if (
                across
                    ? floor.ledgeBetween(last, at)
                    : floor.ledgeBetween(last, corner) || floor.ledgeBetween(corner, at)
            ) {
                return false;
            }
        }
        last = at;
        for (const [ox, oy] of [
            [0, 0],
            [0.3, 0],
            [-0.3, 0],
            [0, 0.3],
            [0, -0.3],
        ]) {
            const i = floor.index(Math.floor(px + ox), Math.floor(py + oy));
            if (
                i < 0 ||
                floor.isGone(i, sim.tick) ||
                sim.grid.isSolid(Math.floor(px + ox), Math.floor(py + oy))
            ) {
                return false;
            }
        }
    }
    return true;
}

// Whether a spot's walkable and walked to straight off the player, no ledge in the way (a
// floor's heights: only its ramps go up or down), as a dodge's step is
function openTo(sim: Sim, x: number, y: number): boolean {
    if (sim.grid.isSolid(Math.floor(x), Math.floor(y))) {
        return false;
    }
    const floor = sim.floor;
    if (!floor?.hasLevels) {
        return true;
    }
    const player = sim.player;
    const length = Math.hypot(x - player.x, y - player.y);
    let last = floor.index(Math.floor(player.x), Math.floor(player.y));
    for (let d = 0.25; d <= length + 0.01; d += 0.25) {
        const t = Math.min(1, d / Math.max(length, 0.01));
        const at = floor.index(
            Math.floor(player.x + (x - player.x) * t),
            Math.floor(player.y + (y - player.y) * t),
        );
        if (at !== last && at >= 0 && last >= 0) {
            const step = at - last;
            const across = Math.abs(step) === 1 || Math.abs(step) === floor.sizeX;
            const corner = last + Math.sign(step - Math.round(step / floor.sizeX) * floor.sizeX);
            if (
                across
                    ? floor.ledgeBetween(last, at)
                    : floor.ledgeBetween(last, corner) || floor.ledgeBetween(corner, at)
            ) {
                return false;
            }
        }
        last = at;
    }
    return true;
}

// Off a tile that's going (his unleash on the quadrant, the void's ring, a crack): the nearest
// floor that holds, walked to over what's still there long enough
function escapeFloor(sim: Sim, boss: Enemy): Point | undefined {
    const floor = sim.floor;
    const player = sim.player;
    if (!floor) {
        return undefined;
    }
    const i = floor.index(Math.floor(player.x), Math.floor(player.y));
    if (i < 0 || floor.dropWarnAt[i] === -1) {
        return undefined;
    }
    const to = walkVia(sim, (j) => {
        const tile = floor.tileOf(j);
        const x = tile.x + 0.5;
        const y = tile.y + 0.5;
        return (
            floor.dropWarnAt[j] === -1 &&
            !ocellusDanger(sim, boss, x, y, 0.2) &&
            Math.hypot(x - boss.x, y - boss.y) > boss.radius + 1
        );
    });
    return to && stepTo(sim, to);
}

function stepTo(sim: Sim, to: Point): Point {
    const player = sim.player;
    const length = Math.max(0.001, Math.hypot(to.x - player.x, to.y - player.y));
    return length < 0.1
        ? { x: 0, y: 0 }
        : { x: (to.x - player.x) / length, y: (to.y - player.y) / length };
}

// A fragment of theirs (BossAttackDef.siphon) out on the floor: the way to it, through a gate if
// it's on an island; undefined when there's none, or no way
function fetchFragment(sim: Sim, boss: Enemy, gates: boolean): Point | undefined {
    const floor = sim.floor;
    const fragment = sim.fragments.find((f) => f.hero === sim.focus);
    if (!floor || !fragment) {
        return undefined;
    }
    const player = sim.player;
    const at = sim.fragmentAt(fragment);
    const reach = fragment.attack.siphon!.reach + player.radius - 0.1;
    if (Math.hypot(at.x - player.x, at.y - player.y) < 3 && straightOver(sim, at.x, at.y)) {
        return stepTo(sim, at);
    }
    // On an island: through its gate, from whichever side
    const tileAt = floor.index(Math.floor(at.x), Math.floor(at.y));
    const islandOf = (i: number) =>
        sim.portals.find(
            (p) => p.kind === "gate" && p.island && floor.layout.groups.get(p.island)?.includes(i),
        );
    const there = tileAt >= 0 ? islandOf(tileAt) : undefined;
    const here = islandOf(floor.index(Math.floor(player.x), Math.floor(player.y)));
    if (gates && there && there !== here && sim.portalUsable(there)) {
        const mouth = there.a;
        if (Math.hypot(mouth.x - player.x, mouth.y - player.y) < 1.2) {
            return intoMouth(sim, mouth);
        }
        const to = walkVia(sim, (i) => {
            const tile = floor.tileOf(i);
            return (
                Math.hypot(
                    tile.x + 0.5 - mouth.x - mouth.nx * 0.6,
                    tile.y + 0.5 - mouth.y - mouth.ny * 0.6,
                ) < 0.8
            );
        });
        return to && stepTo(sim, to);
    }
    if (here && here !== there && sim.portalUsable(here)) {
        const mouth = here.b;
        if (Math.hypot(mouth.x - player.x, mouth.y - player.y) < 1.2) {
            return intoMouth(sim, mouth);
        }
    }
    // Across the floor, to the tile it's over, or as near it as the floor goes
    const to = walkVia(sim, (i) => {
        const tile = floor.tileOf(i);
        return Math.hypot(tile.x + 0.5 - at.x, tile.y + 0.5 - at.y) < reach + 0.3;
    });
    return to && stepTo(sim, to);
}

// A void entity up (Ocellus's Rift and Siphon): where to stand to shoot it down, nearer it than
// him so the crossbows go for it; across a siphon's beam, near its end; just out of a rift's burst.
// Undefined when there's none, or nowhere clear to stand.
function voidStand(sim: Sim, boss: Enemy): Point | undefined {
    const player = sim.player;
    let best: Point | undefined;
    let bestAway = Infinity;
    for (const enemy of sim.enemies) {
        const bursts = enemy.def.bursts;
        if (enemy.dead || enemy.flung || !bursts?.shootable) {
            continue;
        }
        let x: number;
        let y: number;
        if (enemy.def.siphons) {
            const length = Math.max(0.001, Math.hypot(boss.x - enemy.x, boss.y - enemy.y));
            const along = Math.min(1.5, length / 3);
            x = enemy.x + ((boss.x - enemy.x) / length) * along;
            y = enemy.y + ((boss.y - enemy.y) / length) * along;
        } else {
            const length = Math.max(0.001, Math.hypot(player.x - enemy.x, player.y - enemy.y));
            const out = bursts.radius + player.radius + 0.5;
            x = enemy.x + ((player.x - enemy.x) / length) * out;
            y = enemy.y + ((player.y - enemy.y) / length) * out;
        }
        if (Math.hypot(x - enemy.x, y - enemy.y) >= Math.hypot(x - boss.x, y - boss.y)) {
            continue;
        }
        if (!floorHolds(sim, x, y) || ocellusDanger(sim, boss, x, y, 0.2)) {
            continue;
        }
        const away = Math.hypot(x - player.x, y - player.y);
        if (away < bestAway) {
            best = { x, y };
            bestAway = away;
        }
    }
    if (!best) {
        return undefined;
    }
    if (bestAway < 0.3) {
        return { x: 0, y: 0 };
    }
    const to = straightOver(sim, best.x, best.y)
        ? best
        : walkVia(sim, (i) => {
              const tile = sim.floor!.tileOf(i);
              return Math.hypot(tile.x + 0.5 - best!.x, tile.y + 0.5 - best!.y) < 0.8;
          });
    return to && stepTo(sim, to);
}

// A fight on a floor that falls, with an anchor for a button (FightAbilityDef.anchor: Ocellus's),
// as a careful person plays it: off a spoke before it lands, to a pocket between them (near
// enough him for the anchor's bind when it's ready), out of his earth's circle and off his
// water's line, off a tile that's going; in to bind him when his guard's down and the anchor's
// ready; otherwise in a ring round him the crossbows reach from, on floor that holds
export function anchorFightMove(sim: Sim, boss: Enemy, gates = true): Point | undefined {
    const ability = sim.ability;
    const anchor = ability?.anchor;
    if (!ability || !anchor || boss.dead) {
        return undefined;
    }
    const player = sim.player;
    const towards = (x: number, y: number, close = 0.25): Point => {
        const length = Math.max(0.001, Math.hypot(x - player.x, y - player.y));
        return length < close
            ? { x: 0, y: 0 }
            : { x: (x - player.x) / length, y: (y - player.y) / length };
    };
    const ready = sim.abilitySecondsLeft() < 0.6;
    const away = Math.hypot(player.x - boss.x, player.y - boss.y);
    const stunned = sim.isStunned(boss);
    const open = sim.isExposed(boss);
    // His spokes coming: where they'll be, with the bind in mind if the anchor's ready
    const spokes = sim.hazards.some((h) => h.strip && h.endTick !== -1 && h.landTick >= sim.tick);
    // (further with a longer chain: ArenaFeatures.artefacts' Chainlinks)
    const reach = sim.abilityReachOf(boss) - ANCHOR_STAND;
    // Up over the Heart (phase 4): on the disc, near enough under him for the drag-down
    const lifted = boss.bossState?.lift !== undefined;
    const [near, far] = lifted
        ? [boss.radius + 1, LIFT_FAR]
        : spokes && ready
          ? [3.3, reach]
          : [KEEP_NEAR, KEEP_FAR];
    // Dragging the Blade out of the wreck (BossArrivalDef pull): nothing of his to dodge and his
    // guard down, so shoot him; in to anchor him while there's time, the anchor ready
    const arrival = sim.arrival;
    if (arrival?.stage === "pull" && arrival.bossUid === boss.uid) {
        const left = (arrival.pullEnd - sim.tick) / TICKS_PER_SECOND;
        const walk = Math.max(0, away - reach) / WALK_PACE;
        if (!arrival.anchored && ready && away > reach && left > walk + 0.3) {
            return towards(boss.x, boss.y);
        }
        return away > far ? towards(boss.x, boss.y) : { x: 0, y: 0 };
    }
    // Phase 2's (the Blade, its hands, his rifts, the gates) first
    const blade = bladeFightMove(
        sim,
        boss,
        gates,
        (x, y, margin) => ocellusDanger(sim, boss, x, y, margin),
        (x, y, margin) => ocellusDanger(sim, boss, x, y, margin, false),
        () => clearSpot(sim, boss, near, far),
    );
    if (blade) {
        return blade;
    }
    // The Guardian following you: put him in its way, if he can be in time
    const lineUp = lineUpHim(sim, boss);
    if (lineUp) {
        return lineUp;
    }
    // On a line that's about to land (the Guardian's beam focusing or held, his spokes): off it
    // first, onto floor that holds, rather than down it to get off a tile that's going
    const lined =
        sim.hazardActor?.focus !== undefined ||
        beamLive(sim) ||
        sim.hazards.some((h) => h.strip && h.endTick !== -1 && h.landTick >= sim.tick);
    if (lined && ocellusDanger(sim, boss, player.x, player.y, FLOOR_CLEAR)) {
        const side = lineDodge(sim, boss);
        // Clear of the line, it stays; but not where something else is coming (his earth thrown
        // as the beam sweeps out was most of what hit the bot in phase 1): somewhere clear of both
        const stays = side !== undefined && side.x === 0 && side.y === 0;
        if (
            side &&
            !(
                stays &&
                ocellusDanger(sim, boss, player.x, player.y, FLOOR_CLEAR, true, false, false)
            )
        ) {
            return side;
        }
        const spot = clearSpot(sim, boss, near, far);
        if (spot) {
            return towards(spot.x, spot.y);
        }
    }
    // Off floor that's going (his unleash, the void's ring), over what's there long enough
    const escape = escapeFloor(sim, boss);
    if (escape) {
        return escape;
    }
    if (ocellusDanger(sim, boss, player.x, player.y, FLOOR_CLEAR)) {
        const spot = clearSpot(sim, boss, near, far);
        return spot ? towards(spot.x, spot.y) : undefined;
    }
    if (spokes) {
        // Clear: into the bind's reach if it'll do, keeping clear
        if (ready && away > reach) {
            const spot = clearSpot(sim, boss, near, far, FLOOR_CLEAR + 0.2);
            return spot ? towards(spot.x, spot.y) : { x: 0, y: 0 };
        }
        return { x: 0, y: 0 };
    }
    // His guard down and the anchor ready: in to bind him, if the way's clear
    if (open && !stunned && ready && away > reach) {
        const step = towards(boss.x, boss.y);
        if (!ocellusDanger(sim, boss, player.x + step.x, player.y + step.y, FLOOR_CLEAR)) {
            return step;
        }
    }
    // A fragment of theirs out there: fetched before it drifts to him
    const fetch = fetchFragment(sim, boss, gates);
    if (fetch) {
        const ahead = { x: player.x + fetch.x * 0.8, y: player.y + fetch.y * 0.8 };
        if (!ocellusDanger(sim, boss, ahead.x, ahead.y, 0.2)) {
            return fetch;
        }
    }
    // A void entity up: near enough it that the crossbows go for it, across a siphon's beam
    const entity = voidStand(sim, boss);
    if (entity) {
        return entity;
    }
    if (stunned && !lifted) {
        return { x: 0, y: 0 };
    }
    // The ring round him the crossbows reach from (under him, up over the Heart); too far for any
    // straight walk to it (across the gaps of phase 3), the way round over the floor
    if (away < near || away > far) {
        const spot = clearSpot(sim, boss, near, far);
        const short = spot && Math.hypot(spot.x - boss.x, spot.y - boss.y) > far + 2;
        if (away > far + 2 && (!spot || short) && sim.floor) {
            const floor = sim.floor;
            const to = walkVia(sim, (i) => {
                const tile = floor.tileOf(i);
                return Math.hypot(tile.x + 0.5 - boss.x, tile.y + 0.5 - boss.y) < far;
            });
            if (to) {
                return stepTo(sim, to);
            }
        }
        return spot ? towards(spot.x, spot.y) : undefined;
    }
    if (lifted) {
        return { x: 0, y: 0 };
    }
    // In it: round him slowly, never onto a tile that's going; the other way round if rubble's in
    // the way (FloorDef.rubble), as a person turns back at a heap rather than walk into it
    const sideX = -(player.y - boss.y) / away;
    const sideY = (player.x - boss.x) / away;
    const sign = Math.floor(sim.tick / (TICKS_PER_SECOND * 4)) % 2 === 0 ? 1 : -1;
    for (const way of sim.rubble ? [sign, -sign] : [sign]) {
        const step = { x: sideX * way * 0.6, y: sideY * way * 0.6 };
        const ahead = { x: player.x + step.x * 1.5, y: player.y + step.y * 1.5 };
        if (!ocellusDanger(sim, boss, ahead.x, ahead.y, FLOOR_CLEAR)) {
            return step;
        }
        if (!sim.rubbleAt(ahead.x, ahead.y, player.radius + 0.2)) {
            break;
        }
    }
    return { x: 0, y: 0 };
}

// The anchor (FightAbilityDef.anchor): thrown when it'd bind the boss (in its reach, more with his
// guard down), or to hold the tile they're on as it starts to go
export function anchorPress(sim: Sim): boolean {
    if (!sim.ability?.anchor || sim.abilitySecondsLeft() !== 0) {
        return false;
    }
    // In a chase: only to hold the island when there's no way on
    if (sim.chase) {
        return chasePress(sim);
    }
    // Up in the air: dragged down from under him, and saved for that while he's down
    const boss = sim.shownBoss;
    const lift = boss?.bossState?.lift;
    if (boss && lift) {
        const reach = boss.def.boss?.phases?.phases[boss.bossState!.phase!.index]?.lift?.reach ?? 0;
        const player = sim.player;
        return sim.isLifted(boss) && Math.hypot(player.x - boss.x, player.y - boss.y) < reach - 0.4;
    }
    const target = sim.abilityTarget();
    if (target && !sim.isStunned(target)) {
        return true;
    }
    // Not to hold an island he's devouring: off it through its gate instead
    if (sim.heroes[sim.focus].island) {
        return false;
    }
    const floor = sim.floor;
    const player = sim.player;
    const i = floor ? floor.index(Math.floor(player.x), Math.floor(player.y)) : -1;
    return i >= 0 && floor!.dropWarnAt[i] !== -1 && floor!.dropAt[i] > sim.tick;
}

// ---- The chase between Ocellus's phases 2 and 3: through the Rift (BossChaseDef) ----

// The pace it reckons on (tiles a second: the Archivist's 4, with a little spare), the seconds it
// keeps from a tile's going, and from beside debris (chaseDebrisWindows) once its tile's gone, and
// how many tiles of its way ahead it heads straight for when it can
const CHASE_PACE = 3.8;
const CHASE_SPARE = 0.55;
const CHASE_DEBRIS_AFTER = 0.15;
const CHASE_LOOK = 4;
// How far either side of its line a straight walk's checked (tiles: the Archivist's width)
const CHASE_SIDE = 0.35;
// and the time (ticks) a tile brushed past needs to be there after
const CHASE_BRUSH = 0.1 * TICKS_PER_SECOND;
// With no way on now, the waits (s) it tries before it'd go: debris to land, an island to come
// back from an anchor's hold
const CHASE_WAITS = [0.2, 0.4, 0.6, 0.8, 1, 1.3];
// Tiles of its walk ahead it reckons the wave's reach for: past that, it's pulled along behind
// it (BossChaseDef wave behind) and can't be told, so a far tile's only to be standing (H8: hard
// mode's wave, 3.85 tiles a second, caught its reckoned 3.8 at the far end of a long way)
const CHASE_HORIZON = 16;
// A dash off an island about to go keeps only this much (s), at the last less; and it steps
// across his bolts only with this long (s) to spare once it's off the island it's on, its way off
const CHASE_DASH_SPARE = 0.25;
const CHASE_LAST_SPARE = 0.05;
// With no way on in time and nothing to wait for, on anyway over what's standing (H8: the wave's
// on its heels now, and stood still it's sure to go; a person runs for it)
const CHASE_ANYWAY = -Infinity;
const CHASE_DODGE_LEFT = 0.8;
// How much further a tile of the way with more debris on it counts, when it'd take the long way;
// and how much nearer one of the way it was taking
const CHASE_LONG_BIAS = 1.6;
const CHASE_KEEP = 0.7;
// A tile of a short way across (the Rift's tags, RIFT_TAGS)
const CHASE_SHORT = 3;

// The chase it's planning for, the way it's chosen at the forks (by a coin of the run's, the
// long way round or the short way across), and whether it's found no way on (for the anchor)
let chasing:
    | { chase: object; long: boolean; stuck: boolean; path: Set<number>; target?: number }
    | undefined;

type ChaseState = NonNullable<Sim["chase"]>;

// When a tile of the way will fall, as things stand (ticks): the wave's, or its own fall if it's
// going already (Sim.chaseFalls); -1 off the way
function chaseFalls(sim: Sim, chase: ChaseState, i: number): number {
    return sim.chaseFalls(chase, i);
}

// Whether a tile (floor index) will be safe to be over at a tick: there, not going before the
// walk's off it, and not under debris as it lands
function chaseSafe(
    sim: Sim,
    chase: ChaseState,
    i: number,
    at: number,
    spare = CHASE_SPARE * TICKS_PER_SECOND,
): boolean {
    const floor = sim.floor!;
    if (i < 0 || i >= chase.way.length || chase.way[i] === 0 || floor.isGone(i, sim.tick)) {
        return false;
    }
    if (spare !== CHASE_ANYWAY && chaseFalls(sim, chase, i) <= at + spare) {
        return false;
    }
    const windows = chaseDebrisWindows(sim, chase).get(i);
    return !windows?.some(([from, to]) => at >= from && at <= to);
}

// Where debris keeps it off, and when (ticks), by floor tile: what it's landing on, and the tiles
// beside it (a step late, as a person is, isn't onto it) till it's gone and a moment after.
// Worked out once a tick.
let debrisWindows:
    | { tick: number; chase: object; windows: Map<number, [number, number][]> }
    | undefined;
function chaseDebrisWindows(sim: Sim, chase: ChaseState): Map<number, [number, number][]> {
    if (debrisWindows?.tick === sim.tick && debrisWindows.chase === chase) {
        return debrisWindows.windows;
    }
    const floor = sim.floor!;
    const windows = new Map<number, [number, number][]>();
    const add = (i: number, from: number, to: number) => {
        const list = windows.get(i) ?? [];
        list.push([from, to]);
        windows.set(i, list);
    };
    const beside = (i: number) => {
        const x = i % floor.sizeX;
        return [
            i - floor.sizeX,
            i + floor.sizeX,
            ...(x > 0 ? [i - 1] : []),
            ...(x < floor.sizeX - 1 ? [i + 1] : []),
        ];
    };
    const after = CHASE_DEBRIS_AFTER * TICKS_PER_SECOND;
    const fall = chase.def.debris.fall * TICKS_PER_SECOND;
    for (const debris of chase.debrisFalling) {
        add(debris.tile, -Infinity, Infinity);
        for (const n of beside(debris.tile)) {
            add(n, -Infinity, debris.landTick + fall + after);
        }
    }
    for (const i of chase.debrisTiles) {
        if (!floor.isGone(i, sim.tick)) {
            for (const n of beside(i)) {
                add(n, -Infinity, floor.dropAt[i]);
            }
        }
    }
    debrisWindows = { tick: sim.tick, chase, windows };
    return windows;
}

// The way to the chase's portal from where the player stands, tile by tile (floor indices), each
// reached while it's safe at the walk's pace, 8-way (never across a corner that isn't); or
// undefined if there's none. The way it'd rather take at the forks counts for more.
function chasePath(
    sim: Sim,
    chase: ChaseState,
    long: boolean,
    wait = 0,
    spare = CHASE_SPARE,
): number[] | undefined {
    const floor = sim.floor!;
    const player = sim.player;
    const start = floor.index(Math.floor(player.x), Math.floor(player.y));
    if (start < 0 || chase.way[start] === 0) {
        return undefined;
    }
    // Waiting where it is first: only while that's safe
    const keep = spare * TICKS_PER_SECOND;
    if (wait > 0 && !chaseSafe(sim, chase, start, sim.tick + wait * TICKS_PER_SECOND, keep)) {
        return undefined;
    }
    const count = floor.sizeX * floor.sizeY;
    const cost = new Float32Array(count).fill(Infinity);
    const walk = new Float32Array(count);
    const from = new Int32Array(count).fill(-1);
    const done = new Uint8Array(count);
    cost[start] = 0;
    walk[start] = 0;
    // A binary heap of [cost, index]
    const heap: number[] = [];
    const push = (c: number, i: number) => {
        heap.push(c, i);
        let k = heap.length / 2 - 1;
        while (k > 0) {
            const parent = (k - 1) >> 1;
            if (heap[parent * 2] <= heap[k * 2]) {
                break;
            }
            for (const o of [0, 1]) {
                const t = heap[parent * 2 + o];
                heap[parent * 2 + o] = heap[k * 2 + o];
                heap[k * 2 + o] = t;
            }
            k = parent;
        }
    };
    const pop = (): number => {
        const top = heap[1];
        const lastC = heap[heap.length - 2];
        const lastI = heap[heap.length - 1];
        heap.length -= 2;
        if (heap.length > 0) {
            heap[0] = lastC;
            heap[1] = lastI;
            let k = 0;
            const n = heap.length / 2;
            for (;;) {
                const l = k * 2 + 1;
                const r = l + 1;
                let m = k;
                if (l < n && heap[l * 2] < heap[m * 2]) {
                    m = l;
                }
                if (r < n && heap[r * 2] < heap[m * 2]) {
                    m = r;
                }
                if (m === k) {
                    break;
                }
                for (const o of [0, 1]) {
                    const t = heap[m * 2 + o];
                    heap[m * 2 + o] = heap[k * 2 + o];
                    heap[k * 2 + o] = t;
                }
                k = m;
            }
        }
        return top;
    };
    push(0, start);
    const sizeX = floor.sizeX;
    const at = (tiles: number) => sim.tick + (wait + tiles / CHASE_PACE) * TICKS_PER_SECOND;
    let goal = -1;
    while (heap.length > 0) {
        const i = pop();
        if (done[i]) {
            continue;
        }
        done[i] = 1;
        if (chase.toPortal[i] === 0) {
            goal = i;
            break;
        }
        const x = i % sizeX;
        const y = Math.floor(i / sizeX);
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if ((dx === 0 && dy === 0) || x + dx < 0 || x + dx >= sizeX) {
                    continue;
                }
                const n = i + dx + dy * sizeX;
                if (n < 0 || n >= count || done[n]) {
                    continue;
                }
                const step = dx !== 0 && dy !== 0 ? Math.SQRT2 : 1;
                const there = walk[i] + step;
                // (past its horizon, a tile's only to be there: any time's as good)
                const when = there > CHASE_HORIZON ? sim.tick : at(there);
                if (!chaseSafe(sim, chase, n, when, keep)) {
                    continue;
                }
                // Never across a corner: both tiles beside the diagonal step there too
                if (
                    step > 1 &&
                    (!chaseSafe(sim, chase, i + dx, when, keep) ||
                        !chaseSafe(sim, chase, i + dy * sizeX, when, keep))
                ) {
                    continue;
                }
                // The way it was taking is the way it keeps to, while it'll do: a person doesn't
                // dither from one way to another; and the long way round, if that's its way
                const bias =
                    (long && chase.way[n] === CHASE_SHORT ? CHASE_LONG_BIAS : 1) *
                    (chasing?.path.has(n) ? CHASE_KEEP : 1);
                const c = cost[i] + step * bias;
                if (c < cost[n]) {
                    cost[n] = c;
                    walk[n] = there;
                    from[n] = i;
                    push(c, n);
                }
            }
        }
    }
    if (goal < 0) {
        return undefined;
    }
    const path: number[] = [];
    for (let i = goal; i !== -1; i = from[i]) {
        path.push(i);
    }
    return path.reverse();
}

// A bolt of his coming at the player within a moment: across it, to the side that keeps to floor
// that'll hold and on towards the portal; undefined when none's coming or there's no room
function chaseDodge(sim: Sim, chase: ChaseState): Point | undefined {
    const player = sim.player;
    const floor = sim.floor!;
    const bullets = sim.bullets;
    for (let b = 0; b < bullets.count; b++) {
        const slot = bullets.order[b];
        const vx = bullets.vx[slot];
        const vy = bullets.vy[slot];
        const speed = Math.max(0.0001, Math.hypot(vx, vy));
        const ux = vx / speed;
        const uy = vy / speed;
        const along = (player.x - bullets.x[slot]) * ux + (player.y - bullets.y[slot]) * uy;
        const side = (player.x - bullets.x[slot]) * -uy + (player.y - bullets.y[slot]) * ux;
        const reach = bullets.radius[slot] + player.radius + 0.2;
        if (along < -0.3 || along > 7 || Math.abs(side) > reach) {
            continue;
        }
        let best: Point | undefined;
        let bestScore = Infinity;
        for (const sign of side >= 0 ? [1, -1] : [-1, 1]) {
            const nx = -uy * sign;
            const ny = ux * sign;
            const x = player.x + nx * 0.9;
            const y = player.y + ny * 0.9;
            const i = floor.index(Math.floor(x), Math.floor(y));
            if (
                i < 0 ||
                !straightOver(sim, x, y) ||
                !chaseSafe(sim, chase, i, sim.tick + 0.4 * TICKS_PER_SECOND)
            ) {
                continue;
            }
            const score = chase.toPortal[i] + (sign === Math.sign(side || 1) ? 0 : 0.5);
            if (score < bestScore) {
                bestScore = score;
                best = { x: nx, y: ny };
            }
        }
        if (best) {
            return best;
        }
    }
    return undefined;
}

// The chase, as a careful person runs it: the way to the portal over islands that'll still be
// there as it's walked, round the debris as it lands, across his bolts; still where there's no
// way on (for the anchor, chasePress), on the tile that'll last longest. Undefined outside one.
export function chaseMove(sim: Sim): Point | undefined {
    const chase = sim.chase;
    if (!chase) {
        chasing = undefined;
        return undefined;
    }
    const player = sim.player;
    const floor = sim.floor;
    if (chase.stage !== "run" || !floor) {
        // Stepping through after him: still, unless the floor's going under you
        const i = floor ? floor.index(Math.floor(player.x), Math.floor(player.y)) : -1;
        if (chase.stage === "exit" && i >= 0 && floor!.dropWarnAt[i] !== -1) {
            return undefined;
        }
        return { x: 0, y: 0 };
    }
    if (chasing?.chase !== chase) {
        chasing = { chase, long: sim.rng.position % 2 === 1, stuck: false, path: new Set() };
    }
    // The way on with time to spare; or, the island it's on going, a dash with none; or one after
    // a wait, standing still meanwhile
    const long = chasing.long;
    const path =
        chasePath(sim, chase, long) ??
        chasePath(sim, chase, long, 0, CHASE_DASH_SPARE) ??
        chasePath(sim, chase, long, 0, CHASE_LAST_SPARE);
    const later = path ? undefined : CHASE_WAITS.find((w) => chasePath(sim, chase, long, w));
    chasing.stuck = path === undefined && later === undefined;
    const anyway =
        path || later !== undefined ? undefined : chasePath(sim, chase, long, 0, CHASE_ANYWAY);
    if (path) {
        chasing.path = new Set(path);
    }
    // Across his bolts, unless the tile it's on is going too soon for the step aside
    const here = floor.index(Math.floor(player.x), Math.floor(player.y));
    const left =
        here >= 0 && chase.way[here] > 0
            ? (chaseFalls(sim, chase, here) - sim.tick) / TICKS_PER_SECOND
            : 0;
    const dodge = left > CHASE_DODGE_LEFT ? chaseDodge(sim, chase) : undefined;
    if (dodge) {
        return dodge;
    }
    if (later !== undefined) {
        return { x: 0, y: 0 };
    }
    if (!path && anyway) {
        return chaseWalkOn(sim, chase, anyway);
    }
    if (!path) {
        // No way on: where it'll last longest, near at hand, for the anchor to hold
        let best = here;
        let bestFalls = here >= 0 && chase.way[here] > 0 ? chaseFalls(sim, chase, here) : -Infinity;
        for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
                const i = here + dx + dy * floor.sizeX;
                if (i < 0 || chase.way[i] === 0 || floor.isGone(i, sim.tick)) {
                    continue;
                }
                const tile = floor.tileOf(i);
                if (!straightOver(sim, tile.x + 0.5, tile.y + 0.5)) {
                    continue;
                }
                const falls = chaseFalls(sim, chase, i);
                const at = sim.tick + (Math.hypot(dx, dy) / CHASE_PACE) * TICKS_PER_SECOND;
                if (falls > bestFalls && chaseSafe(sim, chase, i, at)) {
                    best = i;
                    bestFalls = falls;
                }
            }
        }
        if (best < 0 || best === here) {
            return { x: 0, y: 0 };
        }
        const tile = floor.tileOf(best);
        return stepTo(sim, { x: tile.x + 0.5, y: tile.y + 0.5 });
    }
    return chaseWalkOn(sim, chase, path);
}

// On along a way (chasePath's): to the farthest of its next few tiles that's a straight walk
function chaseWalkOn(sim: Sim, chase: ChaseState, path: number[]): Point {
    const player = sim.player;
    const floor = sim.floor!;
    // The farthest of its next few tiles that's a straight walk over its own tiles
    const on = new Set<number>();
    let target = path[Math.min(1, path.length - 1)];
    for (let k = 0; k < Math.min(path.length, CHASE_LOOK + 1); k++) {
        on.add(path[k]);
    }
    for (let k = Math.min(path.length - 1, CHASE_LOOK); k >= 1; k--) {
        const tile = floor.tileOf(path[k]);
        const x = tile.x + 0.5;
        const y = tile.y + 0.5;
        const length = Math.hypot(x - player.x, y - player.y);
        let straight = straightOver(sim, x, y);
        // Over its own tiles all the way, and a step either side of the line over its own or
        // anything but a tile about to fall (past a corner, the walk's over the tile beside it)
        const nx = -(y - player.y) / Math.max(length, 0.01);
        const ny = (x - player.x) / Math.max(length, 0.01);
        for (let d = 0.25; straight && d < length; d += 0.25) {
            const t = d / length;
            const at = sim.tick + (d / CHASE_PACE) * TICKS_PER_SECOND;
            for (const side of [0, CHASE_SIDE, -CHASE_SIDE]) {
                const i = floor.index(
                    Math.floor(player.x + (x - player.x) * t + nx * side),
                    Math.floor(player.y + (y - player.y) * t + ny * side),
                );
                straight &&=
                    on.has(i) ||
                    (side !== 0 &&
                        (floor.dropWarnAt[i] === -1 || floor.dropAt[i] > at + CHASE_BRUSH));
            }
        }
        if (straight) {
            target = path[k];
            break;
        }
    }
    // Keeping on to where it was heading while that's still its way a few tiles on and not
    // reached: a person doesn't turn back and forth as a plan changes under them, and a late one
    // who did would only wobble on the spot (the wave closing on them)
    const was = chasing!.target;
    if (was !== undefined && was !== target) {
        const k = path.indexOf(was);
        const t = floor.tileOf(was);
        if (
            k > 0 &&
            k <= CHASE_LOOK + 2 &&
            Math.hypot(t.x + 0.5 - player.x, t.y + 0.5 - player.y) > 0.45 &&
            straightOver(sim, t.x + 0.5, t.y + 0.5)
        ) {
            target = was;
        }
    }
    chasing!.target = target;
    const portal = chase.def.portal;
    if (path.length <= 1) {
        return stepTo(sim, portal);
    }
    const tile = floor.tileOf(target);
    return stepTo(sim, { x: tile.x + 0.5, y: tile.y + 0.5 });
}

// The anchor in a chase: thrown when there's no way on and the tile it's on is about to go
export function chasePress(sim: Sim): boolean {
    const chase = sim.chase;
    if (!chase || chase.stage !== "run" || !chasing?.stuck || sim.abilitySecondsLeft() !== 0) {
        return false;
    }
    const floor = sim.floor!;
    const player = sim.player;
    const i = floor.index(Math.floor(player.x), Math.floor(player.y));
    return (
        i >= 0 && chase.way[i] > 0 && chaseFalls(sim, chase, i) - sim.tick < 1.2 * TICKS_PER_SECOND
    );
}

// A repeating spiral's lines, kept after its last volley until its bullets have flown past them:
// letting go the moment it stops firing walks the hero into the last of them
type SpiralLines = {
    x: number;
    y: number;
    // Any one of its lines, and the angle between two
    angle: number;
    turn: number;
    range: number;
    radius: number;
    until: number;
};
const spirals = new WeakMap<Sim, SpiralLines>();

// A spiral with no way through whose turn comes back round onto the same lines (the volleys' arms a
// whole number of turns apart: Xarpus's Poison spray), going on now or its bullets still flying:
// round to the middle between two of its lines, where nothing it fires passes, as a person stands
// in the gap, out far enough that the gap's wider than a bullet and the hero side by side
export function spiralGap(sim: Sim): { x: number; y: number } | undefined {
    const player = sim.player;
    const emitters: readonly BulletEmitter[] = sim["emitters"];
    for (const emitter of emitters) {
        const pattern = emitter.attack.pattern;
        const turn = pattern?.turn ?? 0;
        if (pattern?.shape !== "spiral" || pattern.gap !== undefined || turn <= 0) {
            continue;
        }
        const arms = (Math.PI * 2) / pattern.count / turn;
        if (Math.abs(arms - Math.round(arms)) > 0.01) {
            continue;
        }
        const boss = sim.enemies.find((enemy) => enemy.uid === emitter.enemyUid);
        if (!boss || boss.dead) {
            continue;
        }
        spirals.set(sim, {
            x: emitter.originX ?? boss.x,
            y: emitter.originY ?? boss.y,
            angle: emitter.angle,
            turn,
            range: pattern.range ?? 16,
            radius: pattern.radius,
            // Its last bullets' flight, and a little
            until:
                sim.tick +
                Math.ceil(((pattern.range ?? 16) / pattern.speed + 0.3) * TICKS_PER_SECOND),
        });
        break;
    }
    const lines = spirals.get(sim);
    if (!lines || sim.tick > lines.until) {
        return undefined;
    }
    const dx = player.x - lines.x;
    const dy = player.y - lines.y;
    const away = Math.hypot(dx, dy);
    if (away < 0.5 || away > lines.range + 1) {
        return undefined;
    }
    const { turn } = lines;
    const at = Math.atan2(dy, dx);
    const along = (((at - lines.angle) % turn) + turn) % turn;
    const off = turn / 2 - along;
    const room = (lines.radius + player.radius + 0.15) / Math.sin(turn / 2);
    // Eased in over the bot's next few ticks (it steers every 5): at a full step it went past the
    // middle and back, out of the gap and into a line
    const reach = Math.max(0.01, PLAYER_SPEED * (1 + sim.stats.moveSpeed) * 5);
    const out = away < room ? Math.min(1, (room - away) / reach) : 0;
    const across = Math.max(-1, Math.min(1, (off * away) / reach));
    if (out < 0.05 && Math.abs(across) < 0.05) {
        return { x: 0, y: 0 };
    }
    return {
        x: (-dy / away) * across + (dx / away) * out,
        y: (dx / away) * across + (dy / away) * out,
    };
}

// Whether a spot's clear of a repeating spiral's lines (spiralGap), while they're there, or there
// aren't any, and safe to walk to: in the hero's own gap (a wedge, so the straight way to anywhere in
// it stays in it), or, once it's stopped firing, across a line between two of its bullets
// (walkClear), as a person steps out of a mark between them rather than stand in it. While it's
// still firing the next volley's bullets aren't out yet to time it by.
export function offSpiralLines(sim: Sim): (x: number, y: number) => boolean {
    const firing = spiralGap(sim) !== undefined && spiralFiring(sim);
    const lines = spirals.get(sim);
    if (!lines || sim.tick > lines.until) {
        return () => true;
    }
    const clear = lines.radius + sim.player.radius + 0.1;
    const gapOf = (x: number, y: number) =>
        Math.floor((Math.atan2(y - lines.y, x - lines.x) - lines.angle) / lines.turn);
    const player = sim.player;
    const inRange = (x: number, y: number) =>
        Math.hypot(x - lines.x, y - lines.y) <= lines.range + 1;
    const mine = gapOf(player.x, player.y);
    return (x, y) => {
        if (!inRange(x, y) && !inRange(player.x, player.y)) {
            return true;
        }
        const dx = x - lines.x;
        const dy = y - lines.y;
        const away = Math.hypot(dx, dy);
        const along = (((Math.atan2(dy, dx) - lines.angle) % lines.turn) + lines.turn) % lines.turn;
        if (Math.min(along, lines.turn - along) * away <= clear) {
            return false;
        }
        return gapOf(x, y) === mine || (!firing && walkClear(sim, x, y));
    };
}

// Whether a repeating spiral (spiralGap) is still firing
function spiralFiring(sim: Sim): boolean {
    const emitters: readonly BulletEmitter[] = sim["emitters"];
    return emitters.some((emitter) => emitter.attack.pattern?.shape === "spiral");
}

// Whether the hero can walk straight to a spot, at their speed, without any bullet flying now
// coming within reach of them on the way (each bullet carried on as it's going, its turn and all)
export function walkClear(sim: Sim, x: number, y: number): boolean {
    const player = sim.player;
    const speed = PLAYER_SPEED * (1 + sim.stats.moveSpeed);
    const length = Math.hypot(x - player.x, y - player.y);
    const ticks = Math.ceil(length / Math.max(0.001, speed));
    const stepX = length > 0 ? ((x - player.x) / length) * speed : 0;
    const stepY = length > 0 ? ((y - player.y) / length) * speed : 0;
    const { bullets } = sim;
    for (let i = 0; i < bullets.count; i++) {
        const slot = bullets.order[i];
        let bx = bullets.x[slot];
        let by = bullets.y[slot];
        let vx = bullets.vx[slot];
        let vy = bullets.vy[slot];
        const cos = bullets.turnCos[slot];
        const sin = bullets.turnSin[slot];
        const reach = bullets.radius[slot] + player.radius + 0.1;
        const life = bullets.life[slot];
        let wait = bullets.wait[slot];
        let hx = player.x;
        let hy = player.y;
        for (let t = 0; t <= ticks && t <= life + wait; t++) {
            if (Math.hypot(hx - bx, hy - by) < reach) {
                return false;
            }
            if (t < ticks) {
                hx += stepX;
                hy += stepY;
            }
            if (wait > 0) {
                wait--;
                continue;
            }
            // Turned, then moved, as BulletPool.step does
            const turned = vx * cos - vy * sin;
            vy = vx * sin + vy * cos;
            vx = turned;
            bx += vx;
            by += vy;
        }
    }
    return true;
}

// The ground marks that hurt: about to land, or landed and lingering with a sting (offMarks)
function hurtingMarks(sim: Sim) {
    return sim.hazards.filter(
        (hazard) =>
            hazard.attack.ground &&
            !hazard.attack.ground.smother &&
            (hazard.landTick >= sim.tick ||
                (hazard.lingerEnd > sim.tick && (hazard.attack.ground.lingers?.damage ?? 0) > 0)) &&
            !hazard.half,
    );
}

// In a mark while a repeating spiral's flying, with nowhere clear in reach in the hero's own gap
// (offMarks with offSpiralLines): in or out along the gap's middle to the nearest spot out of
// every mark, as a person backs off down the gap rather than step across a line
export function alongGap(
    sim: Sim,
    room: (x: number, y: number) => boolean,
): { x: number; y: number } | undefined {
    spiralGap(sim);
    const lines = spirals.get(sim);
    const player = sim.player;
    if (!lines || sim.tick > lines.until) {
        return undefined;
    }
    const marks = hurtingMarks(sim);
    const inMark = (x: number, y: number) =>
        marks.some(
            (hazard) =>
                Math.hypot(x - hazard.x, y - hazard.y) < hazard.radius + player.radius + 0.5,
        );
    if (!inMark(player.x, player.y)) {
        return undefined;
    }
    const dx = player.x - lines.x;
    const dy = player.y - lines.y;
    const away = Math.hypot(dx, dy);
    const along = (((Math.atan2(dy, dx) - lines.angle) % lines.turn) + lines.turn) % lines.turn;
    const middle = Math.atan2(dy, dx) - along + lines.turn / 2;
    const room2 = (lines.radius + player.radius + 0.15) / Math.sin(lines.turn / 2);
    for (let step = 0.5; step <= 8; step += 0.5) {
        for (const r of [away + step, away - step]) {
            if (r < room2 || r > lines.range + 1) {
                continue;
            }
            const x = lines.x + Math.cos(middle) * r;
            const y = lines.y + Math.sin(middle) * r;
            if (
                room(x, y) &&
                sim["isWalkableTile"](Math.floor(x), Math.floor(y)) &&
                !inMark(x, y)
            ) {
                const length = Math.max(0.001, Math.hypot(x - player.x, y - player.y));
                return { x: (x - player.x) / length, y: (y - player.y) / length };
            }
        }
    }
    return undefined;
}
