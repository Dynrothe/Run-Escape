// Why an enemy can't get to the hero: for a map, where the hero stands and where the enemy is
// (from sim-report.ts's hotspots or stuck episodes, which say both), whether the flow field from the
// hero reaches the enemy's tile, and whether the two connect anywhere in the arena (how many steps
// round). An enemy the field doesn't reach walks straight at the hero (Sim.ts's fallback) and
// presses on whatever's between them: the field's window is FLOW_FIELD_SIZE tiles across, so a
// way round longer than half of that is out of its sight.
//
//   bun run tsx scripts/dev/flow-reach.ts barrows 3518 3335 3508 3322
//   bun run tsx scripts/dev/flow-reach.ts barrows 3518 3335 3508 3322 --json
//
// It prints the tiles between the two: H the hero, E the enemy, # solid, x not reached by the
// field, w a wall on a tile's edge, and the field's step out of each other tile (^ > v <, and
// 7 9 1 3 for the diagonals, as on a number pad).
import { getMap } from "../../src/game/content/maps";
import { ArenaGrid } from "../../src/game/core/world/ArenaGrid";
import { FlowField, canStep } from "../../src/game/core/world/FlowField";
import { loadRegionData } from "../game/collision-snapshot";

// As Sim.ts's
const FLOW_FIELD_SIZE = 96;
// Tiles shown round the two
const MARGIN = 4;
const ARROWS: Record<string, string> = {
    "0,1": "^",
    "1,0": ">",
    "0,-1": "v",
    "-1,0": "<",
    "1,1": "9",
    "1,-1": "3",
    "-1,-1": "1",
    "-1,1": "7",
};

// The tile the game's flow field works out from, for a hero standing at (x, y), as
// Sim.updateFlowField picks it: theirs, or when that's solid (standing on part of an object's,
// or pressed into scenery) the nearest open one within 3. From a solid tile the field would
// reach nothing, and every enemy would look past its reach.
export function fieldTarget(grid: ArenaGrid, x: number, y: number): { x: number; y: number } {
    const fromX = Math.floor(x);
    const fromY = Math.floor(y);
    if (!grid.isSolid(fromX, fromY)) {
        return { x: fromX, y: fromY };
    }
    let best = Infinity;
    let target = { x: fromX, y: fromY };
    for (let d = 1; d <= 3 && best === Infinity; d++) {
        for (let ty = fromY - d; ty <= fromY + d; ty++) {
            for (let tx = fromX - d; tx <= fromX + d; tx++) {
                if (
                    Math.max(Math.abs(tx - fromX), Math.abs(ty - fromY)) !== d ||
                    grid.isSolid(tx, ty)
                ) {
                    continue;
                }
                const distance = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
                if (distance < best) {
                    best = distance;
                    target = { x: tx, y: ty };
                }
            }
        }
    }
    return target;
}

export function newField(): FlowField {
    return new FlowField(FLOW_FIELD_SIZE);
}

function main(): void {
    const argv = process.argv.slice(2);
    const json = argv.includes("--json");
    const [mapId, ...numbers] = argv.filter((a) => a !== "--json");
    const [hx, hy, ex, ey] = numbers.map((n) => Math.floor(Number(n)));
    if (!mapId || [hx, hy, ex, ey].some((n) => !Number.isFinite(n))) {
        console.error("Usage: flow-reach.ts <map> <hero x> <hero y> <enemy x> <enemy y> [--json]");
        process.exit(2);
    }
    const map = getMap(mapId);
    const grid = new ArenaGrid(loadRegionData(map));
    const field = new FlowField(FLOW_FIELD_SIZE);
    const target = fieldTarget(grid, hx + 0.5, hy + 0.5);
    field.update(grid, target.x, target.y);
    const step = { x: 0, y: 0 };
    const reached = field.isReachable(ex, ey);
    const fieldStep = field.getStep(grid, ex, ey, step) ? { ...step } : undefined;
    const walk = walkSteps(grid, map.arena, target.x, target.y, ex, ey);
    const verdict = reached
        ? "the flow field reaches it: if it's stuck, it's on something the field steps past"
        : walk === undefined
          ? "they don't connect: it's somewhere it can never leave (how did it get there?)"
          : `they connect ${walk} steps round, but that's past the flow field's ${FLOW_FIELD_SIZE / 2} ` +
            "tiles: it walks straight at the hero instead";
    if (json) {
        console.log(
            JSON.stringify(
                {
                    map: mapId,
                    hero: [hx, hy],
                    // Where the field works out from (the hero's tile, or the nearest open one)
                    fieldFrom: [target.x, target.y],
                    enemy: [ex, ey],
                    reached,
                    fieldStep,
                    walk,
                    verdict,
                },
                null,
                2,
            ),
        );
        return;
    }
    console.log(`${mapId}: hero ${hx}, ${hy}; enemy ${ex}, ${ey}`);
    if (target.x !== hx || target.y !== hy) {
        console.log(
            `  the hero's tile is solid: the field's from ${target.x}, ${target.y}, as the game's is`,
        );
    }
    console.log(`  flow field reaches the enemy: ${reached ? "yes" : "no"}`);
    console.log(`  connected in the arena: ${walk === undefined ? "no" : `yes, ${walk} steps`}`);
    console.log(`  so ${verdict}\n`);
    const top = Math.max(hy, ey) + MARGIN;
    const bottom = Math.min(hy, ey) - MARGIN;
    const left = Math.min(hx, ex) - MARGIN;
    const right = Math.max(hx, ex) + MARGIN;
    for (let y = top; y >= bottom; y--) {
        let row = `${y} `;
        for (let x = left; x <= right; x++) {
            row +=
                x === hx && y === hy
                    ? "H"
                    : x === ex && y === ey
                      ? "E"
                      : grid.isSolid(x, y)
                        ? "#"
                        : !field.isReachable(x, y)
                          ? "x"
                          : grid.getFlags(x, y) & 0xff
                            ? "w"
                            : field.getStep(grid, x, y, step)
                              ? (ARROWS[`${step.x},${step.y}`] ?? "?")
                              : ".";
        }
        console.log(row);
    }
}

// Steps from a tile to every tile of the arena it connects to (the flow field's step rules), -1
// for those it doesn't: one search from a hero serves every enemy round them
export function walkFrom(
    grid: ArenaGrid,
    arena: { baseX: number; baseY: number; sizeX: number; sizeY: number },
    ax: number,
    ay: number,
): (x: number, y: number) => number | undefined {
    const { baseX, baseY, sizeX, sizeY } = arena;
    const index = (x: number, y: number) => x - baseX + (y - baseY) * sizeX;
    const inside = (x: number, y: number) =>
        x >= baseX && y >= baseY && x < baseX + sizeX && y < baseY + sizeY;
    const steps = new Int32Array(sizeX * sizeY).fill(-1);
    if (inside(ax, ay)) {
        const queue: number[] = [ax, ay];
        steps[index(ax, ay)] = 0;
        for (let q = 0; q < queue.length; q += 2) {
            const x = queue[q];
            const y = queue[q + 1];
            const here = steps[index(x, y)];
            for (let dx = -1; dx <= 1; dx++) {
                for (let dy = -1; dy <= 1; dy++) {
                    const nx = x + dx;
                    const ny = y + dy;
                    if (
                        (dx === 0 && dy === 0) ||
                        !inside(nx, ny) ||
                        steps[index(nx, ny)] !== -1 ||
                        !canStep(grid, x, y, dx, dy)
                    ) {
                        continue;
                    }
                    steps[index(nx, ny)] = here + 1;
                    queue.push(nx, ny);
                }
            }
        }
    }
    return (x, y) => (inside(x, y) && steps[index(x, y)] >= 0 ? steps[index(x, y)] : undefined);
}

// Steps between two tiles anywhere in the arena, or undefined when they don't connect
function walkSteps(
    grid: ArenaGrid,
    arena: { baseX: number; baseY: number; sizeX: number; sizeY: number },
    ax: number,
    ay: number,
    bx: number,
    by: number,
): number | undefined {
    return walkFrom(grid, arena, ax, ay)(bx, by);
}

// Only as a script: hotspot-causes.ts imports fieldTarget, newField and walkFrom
if (process.argv[1]?.endsWith("flow-reach.ts")) {
    main();
}
