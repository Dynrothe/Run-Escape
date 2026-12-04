// Dev only: the dev server's tools, behind one key. F9 opens the dev menu (devMenu.ts), where each
// tool is switched on and off; add new ones to its list there rather than taking another key.
//
// GameClient loads this module behind import.meta.env.DEV, the first time F9's pressed, so a build
// has none of src/game/dev/ (scripts/dev/check-dev-leaks.ts fails if it ever does), and until then
// nothing here runs, so frameProbe's numbers aren't touched. In the console, devMode is this, and
// devMode.report() gives the stuck monsters seen this run as JSON, as
// scripts/dev/stuck-monsters.ts does from the command line.
import type { Overlay } from "../client/Overlay";
import type { ChestAction } from "../core/Loot";
import type { Sim } from "../core/Sim";
import { NewerSaveError, type SaveData } from "../core/save";
import { findFreeSpot } from "../core/world/Collision";
import { chestAction, eventChoice, pickChoice } from "./autoPick";
import { AutoPlay } from "./autoPlay";
import { DevMenu } from "./devMenu";
import { Hotspot, SimHotspots } from "./simHotspots";
import { StuckView, drawLines } from "./stuckView";
import { StuckWatch, summarise } from "./stuckWatch";
import { forgetKeptSave, hasKeptSave, keepSave, keptSave, unlockEverything } from "./unlockAll";

// What the tools need of the game, and nothing more
export type DevHost = {
    sim(): Sim | undefined;
    // In a co-op run: anything that changes the sim is off, as every player's copy has to agree
    coop(): boolean;
    // The auto picker's answers, through the game's own calls for a player's picks
    choose(index: number): void;
    resolveChest(action: ChestAction): void;
    chooseEvent(index: number): void;
    leaveEvent(): void;
    // The save, and replacing it through GameClient's own save path (Unlock everything), with the
    // game's version for keeping a copy as an export is kept
    save(): SaveData;
    setSave(save: SaveData): void;
    gameVersion(): string;
};

export const SPEEDS = [1, 2, 4, 8];

export class DevMode {
    // How many times faster than real time a solo run's ticks go (GameClient's loop). A frame runs
    // at most that many times its usual ticks, so a slow machine can fall short of the higher
    // ones. Co-op ignores it.
    speed = 1;
    stuckView = false;
    // scripts/dev/sim-report.ts's hotspots for the map, on the ground (simHotspots.ts)
    simHotspots = false;
    readonly hotspots = new SimHotspots();
    // Level ups, caskets and random events answered as the balance bots would (autoPick.ts)
    autoPick = false;
    // The balance bot moves the hero (autoPlay.ts): GameClient takes its move each tick
    autoPlay = false;
    private readonly player = new AutoPlay();
    readonly watch = new StuckWatch();
    readonly menu: DevMenu;
    private readonly view = new StuckView();

    constructor(readonly host: DevHost) {
        this.menu = new DevMenu(this);
    }

    // Every frame of a run once loaded, the view shown or not, so hiding it loses nothing. A frame
    // with more than one tick in it only shows the watch the last; it goes by time in one spot, so
    // that's near enough.
    track(sim: Sim): void {
        this.watch.step(sim);
        if (this.autoPick && !this.host.coop()) {
            this.pick(sim);
        }
    }

    // This tick's move from the bot, or undefined when the player's moving. Never in co-op.
    playMove(sim: Sim): { x: number; y: number } | undefined {
        return this.autoPlay && !this.host.coop() ? this.player.step(sim) : undefined;
    }

    // One answer a frame, to whatever the run's waiting on
    private pick(sim: Sim): void {
        if (sim.state === "levelUp") {
            const index = pickChoice(sim);
            if (index >= 0) {
                this.host.choose(index);
            }
        } else if (sim.state === "chest" && sim.chest) {
            this.host.resolveChest(chestAction(sim));
        } else if (sim.state === "event") {
            const index = eventChoice(sim);
            if (index >= 0 && sim.canChooseEventOption(index)) {
                this.host.chooseEvent(index);
            } else {
                this.host.leaveEvent();
            }
        }
    }

    draw(overlay: Overlay, sim: Sim): void {
        const lines: string[] = [];
        if (this.stuckView) {
            lines.push(...this.view.draw(overlay, sim, this.watch));
        }
        if (this.simHotspots) {
            lines.push(...this.hotspots.draw(overlay, sim));
        }
        if (this.autoPlay) {
            lines.push(this.host.coop() ? "Auto play: off in co-op" : "Auto play on");
        }
        if (this.autoPick) {
            lines.push(this.host.coop() ? "Auto picker: off in co-op" : "Auto picker on");
        }
        if (this.speed !== 1) {
            lines.push(
                this.host.coop() ? `Speed x${this.speed}: off in co-op` : `Speed x${this.speed}`,
            );
        }
        if (lines.length > 0) {
            drawLines(overlay, ["Dev tools (F9)", ...lines]);
        }
    }

    // Turns Sim hotspots on, loading the latest report, or off
    async showHotspots(on: boolean): Promise<void> {
        this.simHotspots = on;
        if (on) {
            await this.hotspots.load();
        }
    }

    // The hero over to a hotspot, the nearest spot there with room for them, to look at it
    goTo(spot: Hotspot): void {
        const sim = this.host.sim();
        if (!sim || this.host.coop() || spot.map !== sim.map.id) {
            return;
        }
        const player = sim.player;
        const at = findFreeSpot(sim.grid, spot.x, spot.y, player.radius);
        player.x = player.prevX = at.x;
        player.y = player.prevY = at.y;
    }

    // Unlock everything is on while a save's kept to go back to (unlockAll.ts), across reloads
    get unlocked(): boolean {
        return hasKeptSave();
    }

    setUnlocked(on: boolean): void {
        const version = this.host.gameVersion();
        if (on && !this.unlocked) {
            const save = this.host.save();
            keepSave(save, version);
            this.host.setSave(unlockEverything(save));
        } else if (!on) {
            let kept: SaveData | undefined;
            try {
                kept = keptSave(version);
            } catch (error) {
                if (!(error instanceof NewerSaveError)) {
                    throw error;
                }
                // Kept by a newer game (another branch's): it stays on, to put back from there
                console.warn("Unlock everything: the kept save is from a newer game", error);
                return;
            }
            if (kept) {
                this.host.setSave(kept);
                forgetKeptSave();
            }
        }
    }

    // The stuck monsters seen this run, for the console and an agent driving the browser
    report() {
        const sim = this.host.sim();
        return {
            map: sim?.map.id,
            room: sim?.map.raid ? sim.raidRoom + 1 : undefined,
            seconds: sim ? Math.round(sim.seconds) : 0,
            speed: this.speed,
            stuckNow: [...this.watch.stuckNow().values()],
            byEnemy: summarise(this.watch.episodes),
            episodes: this.watch.episodes,
        };
    }
}
