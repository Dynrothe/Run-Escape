// Dev only: the dev menu's Sim hotspots. scripts/dev/sim-report.ts writes, for each map it played,
// the places its runs lost most time to scenery (enemies stuck short of the hero, and the bot
// pinned against something) to caches/sim-report/hotspots.json, which the dev server serves.
// This loads them and draws the map's on the ground: red squares for enemies, yellow for the bot,
// with the seconds lost there over all the report's runs.
import type { Overlay, ScreenPoint } from "../client/Overlay";
import type { Sim } from "../core/Sim";

// As scripts/game/stuckReport.ts writes them
export type Hotspot = {
    map: string;
    x: number;
    y: number;
    seconds: number;
    episodes: number;
    runs: number;
    most: string[];
};
export type MapHotspots = {
    when: string;
    env: Record<string, string>;
    runs: number;
    monsters: Hotspot[];
    bot: Hotspot[];
};

const URL = "/caches/sim-report/hotspots.json";
// Tiles a side of a hotspot's square (stuckReport.ts's HOT_CELL)
const CELL = 4;
// The most of each kind drawn
const DRAWN = 12;

export class SimHotspots {
    maps?: Record<string, MapHotspots>;
    // Why there are none: no report yet, or it couldn't be read
    problem?: string;
    private readonly screen: ScreenPoint = { x: 0, y: 0, visible: false };

    // Again each time the view's turned on, so a new report shows without a reload
    async load(): Promise<void> {
        try {
            const response = await fetch(URL, { cache: "no-store" });
            if (!response.ok) {
                throw new Error(`no report yet (${response.status})`);
            }
            this.maps = (await response.json()).maps;
            this.problem = undefined;
        } catch (error) {
            this.maps = undefined;
            this.problem =
                error instanceof Error && error.message.startsWith("no report")
                    ? "Run scripts/dev/sim-report.ts first"
                    : "Couldn't read caches/sim-report/hotspots.json";
        }
    }

    forMap(mapId: string): MapHotspots | undefined {
        return this.maps?.[mapId];
    }

    draw(overlay: Overlay, sim: Sim): string[] {
        const spots = this.forMap(sim.map.id);
        if (!spots) {
            return [this.problem ?? `No sim report for ${sim.map.id} yet`];
        }
        this.drawKind(overlay, sim, spots.monsters.slice(0, DRAWN), "#ff3030");
        this.drawKind(overlay, sim, spots.bot.slice(0, DRAWN), "#ffd030");
        return [
            `Sim hotspots: ${spots.runs} runs, red enemies, yellow the bot`,
            ...spots.monsters
                .slice(0, 3)
                .map((s) => `${s.x}, ${s.y}: ${s.seconds}s ${s.most[0] ?? ""}`),
        ];
    }

    private drawKind(overlay: Overlay, sim: Sim, spots: Hotspot[], color: string): void {
        const ctx = overlay.ctx;
        const scale = overlay.uiScale;
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = Math.max(1, 2 * scale);
        ctx.font = `${Math.round(12 * scale)}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        const half = CELL / 2;
        for (const spot of spots) {
            const corners = [
                [spot.x - half, spot.y - half],
                [spot.x + half, spot.y - half],
                [spot.x + half, spot.y + half],
                [spot.x - half, spot.y + half],
            ].map(([x, y]) => {
                const p = this.at(overlay, sim, x, y);
                return { x: p.x, y: p.y, visible: p.visible };
            });
            if (!corners.some((c) => c.visible)) {
                continue;
            }
            ctx.beginPath();
            corners.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
            ctx.closePath();
            ctx.stroke();
            const middle = this.at(overlay, sim, spot.x, spot.y);
            if (middle.visible) {
                ctx.fillText(`${Math.round(spot.seconds)}s`, middle.x, middle.y);
            }
        }
    }

    private at(overlay: Overlay, sim: Sim, x: number, y: number): ScreenPoint {
        return overlay.project(x, sim.grid.getHeight(x, y) / 128, y, this.screen);
    }
}
