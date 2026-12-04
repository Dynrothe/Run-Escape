// Dev only: the dev menu's Stuck monsters view. Draws, round the hero, which way the flow field
// sends enemies from each tile, every enemy's collision circle, and the enemies that are stuck
// (stuckWatch.ts) with how long they've been. F3's collision view goes well with it.
import type { Overlay, ScreenPoint } from "../client/Overlay";
import type { Sim } from "../core/Sim";
import { StuckWatch, summarise } from "./stuckWatch";

// Tiles round the hero to draw the flow field over
const RANGE = 14;

export class StuckView {
    private readonly screen: ScreenPoint = { x: 0, y: 0, visible: false };
    private readonly screen2: ScreenPoint = { x: 0, y: 0, visible: false };
    private readonly step = { x: 0, y: 0 };

    draw(overlay: Overlay, sim: Sim, watch: StuckWatch): string[] {
        const ctx = overlay.ctx;
        const scale = overlay.uiScale;
        this.drawFlow(overlay, sim);
        const stuck = watch.stuckNow();
        ctx.lineWidth = Math.max(1, 1.5 * scale);
        for (const enemy of sim.enemies) {
            if (enemy.dead) {
                continue;
            }
            const episode = stuck.get(enemy.uid);
            ctx.strokeStyle = episode ? "#ff3030" : "rgba(80, 255, 120, 0.8)";
            this.circle(overlay, sim, enemy.x, enemy.y, enemy.radius);
            if (episode) {
                const p = this.at(overlay, sim, enemy.x, enemy.y, this.screen);
                if (p.visible) {
                    ctx.font = `${Math.round(13 * scale)}px monospace`;
                    ctx.textAlign = "center";
                    ctx.fillStyle = "#ff3030";
                    ctx.fillText(
                        `${episode.seconds.toFixed(0)}s ${episode.cause}`,
                        p.x,
                        p.y - 18 * scale,
                    );
                }
            }
        }
        // The lines for the corner panel
        return [
            `Stuck now ${stuck.size}, this run ${watch.episodes.length}`,
            ...summarise(watch.episodes)
                .slice(0, 5)
                .map(
                    (row) =>
                        `${row.name}: ${row.episodes}x, ${row.totalSeconds}s ` +
                        `(wall ${row.wall}, crowd ${row.crowd})`,
                ),
        ];
    }

    // A line on each tile near the hero, with a dot at the end the flow field steps towards
    private drawFlow(overlay: Overlay, sim: Sim): void {
        const ctx = overlay.ctx;
        const field = sim.flowField;
        const cx = Math.floor(sim.player.x);
        const cy = Math.floor(sim.player.y);
        ctx.strokeStyle = "rgba(120, 200, 255, 0.7)";
        ctx.lineWidth = Math.max(1, overlay.uiScale);
        ctx.beginPath();
        for (let ty = cy - RANGE; ty <= cy + RANGE; ty++) {
            for (let tx = cx - RANGE; tx <= cx + RANGE; tx++) {
                if (sim.grid.isSolid(tx, ty) || !field.getStep(sim.grid, tx, ty, this.step)) {
                    continue;
                }
                const from = this.at(overlay, sim, tx + 0.5, ty + 0.5, this.screen);
                const to = this.at(
                    overlay,
                    sim,
                    tx + 0.5 + this.step.x * 0.4,
                    ty + 0.5 + this.step.y * 0.4,
                    this.screen2,
                );
                if (!from.visible || !to.visible) {
                    continue;
                }
                ctx.moveTo(from.x, from.y);
                ctx.lineTo(to.x, to.y);
                ctx.moveTo(to.x + 1.5, to.y);
                ctx.arc(to.x, to.y, 1.5, 0, Math.PI * 2);
            }
        }
        ctx.stroke();
    }

    private circle(overlay: Overlay, sim: Sim, x: number, y: number, radius: number): void {
        const ctx = overlay.ctx;
        ctx.beginPath();
        const points = 16;
        for (let i = 0; i <= points; i++) {
            const angle = (i / points) * Math.PI * 2;
            const p = this.at(
                overlay,
                sim,
                x + Math.cos(angle) * radius,
                y + Math.sin(angle) * radius,
                this.screen,
            );
            if (!p.visible) {
                return;
            }
            if (i === 0) {
                ctx.moveTo(p.x, p.y);
            } else {
                ctx.lineTo(p.x, p.y);
            }
        }
        ctx.stroke();
    }

    // A world tile position on the ground, on screen
    private at(overlay: Overlay, sim: Sim, x: number, y: number, out: ScreenPoint): ScreenPoint {
        return overlay.project(x, sim.grid.getHeight(x, y) / 128, y, out);
    }
}

// Lines of text in a box in the bottom left corner, below the dev menu, the first in yellow
export function drawLines(overlay: Overlay, lines: string[]): void {
    const ctx = overlay.ctx;
    const scale = overlay.uiScale;
    const size = Math.round(14 * scale);
    ctx.font = `${size}px system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const width = Math.max(...lines.map((line) => ctx.measureText(line).width)) + size;
    const x = 12 * scale;
    // In the bottom corner, clear of the dev menu above it
    const y = overlay.height - (lines.length + 0.6) * size * 1.25 - 12 * scale;
    // As the dev menu's panel looks
    ctx.fillStyle = "rgba(22, 23, 27, 0.85)";
    ctx.beginPath();
    ctx.roundRect(x, y, width, (lines.length + 0.6) * size * 1.25, 6 * scale);
    ctx.fill();
    lines.forEach((line, index) => {
        ctx.fillStyle = index === 0 ? "#f5b942" : "#e8e8ea";
        ctx.fillText(line, x + size / 2, y + size * 0.3 + index * size * 1.25);
    });
    ctx.textBaseline = "alphabetic";
}
