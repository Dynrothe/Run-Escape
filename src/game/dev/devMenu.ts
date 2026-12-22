// Dev only: the dev menu F9 opens, a plain DOM panel over the game (no React, so the game's UI has
// nothing of it). Each tool is an item in items(), in a section: add a new one there, not a new
// key. The header drags it out of the way; it stays where it's left until the page reloads.
import type { DevMode } from "./DevMode";
import { SPEEDS } from "./DevMode";

type Base = { section: string; label: string; hint?: string; disabled?: string };
type Item = Base &
    (
        | { kind: "toggle"; on: boolean; set(on: boolean): void }
        | {
              kind: "segments" | "select";
              options: { label: string; value: number }[];
              value?: number;
              set(value: number): void;
          }
        | { kind: "button"; run(): void; action?: string }
    );

const COOP = "Off in co-op";
// The worst enemy hotspots listed, each with a button over to it
const HOTSPOTS_LISTED = 5;

// Which report the map's hotspots are from, or why there are none
function hotspotsHint(dev: DevMode, mapId: string): string {
    const spots = dev.hotspots.forMap(mapId);
    if (!spots) {
        return dev.hotspots.problem ?? `No sim report for ${mapId} yet`;
    }
    const when = new Date(spots.when).toLocaleString();
    return `${spots.runs} runs, ${when}. Enemies' worst:`;
}

const CSS = `
.dev-menu{position:fixed;top:230px;left:12px;z-index:10000;width:300px;color:#e8e8ea;
  font:12px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:rgba(22,23,27,.94);
  border:1px solid rgba(255,255,255,.12);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.45);
  user-select:none;overflow:hidden}
.dev-menu *{box-sizing:border-box}
.dev-menu-head{display:flex;align-items:center;gap:8px;padding:8px 10px;cursor:move;
  background:rgba(255,255,255,.04);border-bottom:1px solid rgba(255,255,255,.08)}
.dev-menu-title{font-weight:600;flex:1;letter-spacing:.02em}
.dev-menu-dot{width:7px;height:7px;border-radius:50%;background:#f5b942}
.dev-menu kbd{font:11px ui-monospace,monospace;padding:1px 5px;border-radius:4px;color:#bbb;
  border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06)}
.dev-menu-close{all:unset;cursor:pointer;color:#999;font-size:16px;line-height:1;padding:0 2px}
.dev-menu-close:hover{color:#fff}
.dev-menu-body{padding:4px 10px 10px}
.dev-menu-section{margin-top:8px;font-size:10px;font-weight:600;letter-spacing:.08em;
  text-transform:uppercase;color:#8b8d94}
.dev-menu-row{display:flex;align-items:center;gap:8px;padding:6px 0}
.dev-menu-row+.dev-menu-row{border-top:1px solid rgba(255,255,255,.05)}
.dev-menu-row.off{opacity:.45}
.dev-menu-text{flex:1;min-width:0}
.dev-menu-hint{color:#8b8d94;font-size:11px}
.dev-menu-switch{all:unset;cursor:pointer;width:30px;height:17px;border-radius:9px;flex:none;
  background:#44464d;position:relative;transition:background .12s}
.dev-menu-switch::after{content:"";position:absolute;top:2px;left:2px;width:13px;height:13px;
  border-radius:50%;background:#fff;transition:transform .12s}
.dev-menu-switch.on{background:#3d8bfd}
.dev-menu-switch.on::after{transform:translateX(13px)}
.dev-menu-segments{display:flex;flex:none;border:1px solid rgba(255,255,255,.15);border-radius:5px;
  overflow:hidden}
.dev-menu-segments button{all:unset;cursor:pointer;padding:2px 8px;color:#ccc}
.dev-menu-segments button+button{border-left:1px solid rgba(255,255,255,.15)}
.dev-menu-segments button.on{background:#3d8bfd;color:#fff}
.dev-menu select{font:inherit;color:#e8e8ea;background:#2a2c32;border:1px solid rgba(255,255,255,.15);
  border-radius:5px;padding:2px 4px;max-width:150px}
.dev-menu-button{all:unset;cursor:pointer;padding:4px 10px;border-radius:5px;background:#2a2c32;
  border:1px solid rgba(255,255,255,.15)}
.dev-menu-button:hover,.dev-menu-segments button:hover:not(.on){background:#34363d}
.dev-menu-row.off *{cursor:default}
.dev-menu-foot{padding:7px 10px;border-top:1px solid rgba(255,255,255,.08);color:#8b8d94;font-size:11px}
.dev-menu code{font:11px ui-monospace,monospace;color:#c9d1d9}
`;

export class DevMenu {
    private panel?: HTMLDivElement;
    private refresh?: number;
    // Where it was dragged to, kept while the page lasts
    private at?: { left: number; top: number };
    // A line in the footer: what the last button did
    private note = "";

    constructor(private readonly dev: DevMode) {}

    get open(): boolean {
        return this.panel !== undefined;
    }

    toggle(): void {
        if (this.panel) {
            this.close();
            return;
        }
        if (!document.getElementById("dev-menu-css")) {
            const style = document.createElement("style");
            style.id = "dev-menu-css";
            style.textContent = CSS;
            document.head.appendChild(style);
        }
        const panel = document.createElement("div");
        panel.className = "dev-menu";
        if (this.at) {
            panel.style.left = `${this.at.left}px`;
            panel.style.top = `${this.at.top}px`;
        }
        // Clicks here aren't the game's (a touch stick, a click to close a panel, the zoom)
        for (const type of ["pointerdown", "mousedown", "touchstart", "click", "wheel"]) {
            panel.addEventListener(type, (event) => event.stopPropagation());
        }
        document.body.appendChild(panel);
        this.panel = panel;
        this.render();
        // The run moves on under it (a room changes, a run ends)
        this.refresh = window.setInterval(() => this.render(), 1000);
    }

    close(): void {
        this.panel?.remove();
        this.panel = undefined;
        window.clearInterval(this.refresh);
    }

    private items(): Item[] {
        const dev = this.dev;
        const sim = dev.host.sim();
        const coop = dev.host.coop();
        const rooms = sim?.map.raid?.rooms;
        return [
            {
                section: "Views",
                kind: "toggle",
                label: "Stuck monsters",
                hint: "Flow arrows, collision circles, stuck timers",
                on: dev.stuckView,
                set: (on) => (dev.stuckView = on),
            },
            {
                section: "Run",
                kind: "segments",
                label: "Speed",
                hint: "Solo runs only",
                options: SPEEDS.map((speed) => ({ label: `${speed}×`, value: speed })),
                value: dev.speed,
                set: (speed) => (dev.speed = speed),
                disabled: coop ? COOP : undefined,
            },
            {
                section: "Run",
                kind: "toggle",
                label: "God mode",
                hint: "Nothing hurts the hero",
                on: sim?.devGod ?? false,
                set: (on) => {
                    if (sim) {
                        sim.devGod = on;
                    }
                },
                disabled: coop ? COOP : sim ? undefined : "Start a run first",
            },
            {
                section: "Run",
                kind: "toggle",
                label: "Auto play",
                hint: "The balance bot moves: bones, crowds, boss attacks",
                on: dev.autoPlay,
                set: (on) => (dev.autoPlay = on),
                disabled: coop ? COOP : undefined,
            },
            {
                section: "Run",
                kind: "toggle",
                label: "Auto picker",
                hint: "Level ups, caskets and events, as the bots pick",
                on: dev.autoPick,
                set: (on) => (dev.autoPick = on),
                disabled: coop ? COOP : undefined,
            },
            {
                section: "Run",
                kind: "select",
                label: "Raid room",
                hint: "Jumps to its waves",
                options: (rooms ?? []).map((room, index) => ({
                    label: `${index + 1}. ${room.name}`,
                    value: index,
                })),
                value: sim?.map.raid ? sim.raidRoom : undefined,
                // Straight into that room's waves (private: the raid's tests call it too)
                set: (index) => sim?.["beginRaidRoom"](index),
                disabled: coop ? COOP : rooms ? undefined : "Raids only",
            },
            {
                section: "Run",
                kind: "button",
                label: "Room's boss",
                hint: "Skips the rest of its waves, as a hall's teleporter does",
                action: "Now",
                // The boss timer's up: it comes next tick
                run: () => {
                    if (sim) {
                        sim.raidBossDueTick = sim.tick;
                    }
                },
                disabled: coop
                    ? COOP
                    : !rooms
                      ? "Raids only"
                      : sim?.raidStage !== "waves"
                        ? "Its boss is already up"
                        : undefined,
            },
            {
                section: "Save",
                kind: "toggle",
                label: "Unlock everything",
                hint: dev.unlocked
                    ? "Every map, adventurer and item. Off puts your save back as it was: what's earned since goes"
                    : "Every map, adventurer and item; your save's kept to put back",
                on: dev.unlocked,
                set: (on) => dev.setUnlocked(on),
                disabled: coop ? COOP : undefined,
            },
            {
                section: "Sims",
                kind: "toggle",
                label: "Sim hotspots",
                hint:
                    dev.simHotspots && sim
                        ? hotspotsHint(dev, sim.map.id)
                        : "Where sim-report.ts's runs got stuck, on the map",
                on: dev.simHotspots,
                set: (on) => {
                    void dev.showHotspots(on).then(() => this.render());
                },
            },
            ...(dev.simHotspots && sim
                ? (dev.hotspots.forMap(sim.map.id)?.monsters ?? []).slice(0, HOTSPOTS_LISTED).map(
                      (spot): Item => ({
                          section: "Sims",
                          kind: "button",
                          label: `${spot.x}, ${spot.y}: ${Math.round(spot.seconds)}s`,
                          hint: spot.most.join(", "),
                          action: "Go",
                          run: () => dev.goTo(spot),
                          disabled: coop ? COOP : undefined,
                      }),
                  )
                : []),
            {
                section: "Data",
                kind: "button",
                label: "Stuck report",
                hint: "JSON to the clipboard and console",
                run: () => {
                    const json = JSON.stringify(dev.report(), null, 2);
                    console.log(json);
                    navigator.clipboard?.writeText(json).then(
                        () => this.say("Report copied, and in the console"),
                        () => this.say("Report in the console (clipboard refused)"),
                    );
                },
            },
        ];
    }

    private say(note: string): void {
        this.note = note;
        this.render();
    }

    private render(): void {
        const panel = this.panel;
        if (!panel) {
            return;
        }
        // Not while a dropdown's open: rebuilding it would shut it
        const active = document.activeElement;
        if (active?.tagName === "SELECT" && panel.contains(active)) {
            return;
        }
        panel.replaceChildren(this.header(), this.body(), this.footer());
    }

    private header(): HTMLElement {
        const head = el("div", "dev-menu-head");
        const close = el("button", "dev-menu-close", "×");
        close.title = "Close (F9)";
        close.tabIndex = -1;
        close.addEventListener("click", () => this.close());
        head.append(el("span", "dev-menu-dot"), el("span", "dev-menu-title", "Dev tools"));
        head.append(el("kbd", "", "F9"), close);
        head.addEventListener("pointerdown", (event) => this.drag(event));
        return head;
    }

    private body(): HTMLElement {
        const body = el("div", "dev-menu-body");
        let section = "";
        for (const item of this.items()) {
            if (item.section !== section) {
                section = item.section;
                body.appendChild(el("div", "dev-menu-section", section));
            }
            body.appendChild(this.row(item));
        }
        return body;
    }

    private footer(): HTMLElement {
        const foot = el("div", "dev-menu-foot");
        if (this.note) {
            foot.textContent = this.note;
        } else {
            foot.append("Console: ", el("code", "", "devMode"), ", ", el("code", "", "game.sim"));
        }
        return foot;
    }

    private row(item: Item): HTMLElement {
        const row = el("div", item.disabled ? "dev-menu-row off" : "dev-menu-row");
        const text = el("div", "dev-menu-text");
        text.appendChild(el("div", "", item.label));
        const hint = item.disabled ?? item.hint;
        if (hint) {
            text.appendChild(el("div", "dev-menu-hint", hint));
        }
        row.appendChild(text);
        // Each control gives the focus back, so Space and the arrows go to the game again
        const act = (run: () => void) => (event: Event) => {
            (event.currentTarget as HTMLElement).blur();
            if (!item.disabled) {
                run();
                this.render();
            }
        };
        if (item.kind === "toggle") {
            const toggle = el("button", item.on ? "dev-menu-switch on" : "dev-menu-switch");
            toggle.setAttribute("role", "switch");
            toggle.setAttribute("aria-checked", String(item.on));
            toggle.setAttribute("aria-label", item.label);
            toggle.addEventListener(
                "click",
                act(() => item.set(!item.on)),
            );
            row.appendChild(toggle);
        } else if (item.kind === "segments") {
            const group = el("div", "dev-menu-segments");
            for (const option of item.options) {
                const b = el("button", option.value === item.value ? "on" : "", option.label);
                b.addEventListener(
                    "click",
                    act(() => item.set(option.value)),
                );
                group.appendChild(b);
            }
            row.appendChild(group);
        } else if (item.kind === "select") {
            const select = el("select", "");
            select.disabled = item.disabled !== undefined;
            if (item.options.length === 0) {
                select.appendChild(new Option("—"));
            }
            for (const option of item.options) {
                const chosen = option.value === item.value;
                select.appendChild(new Option(option.label, String(option.value), false, chosen));
            }
            select.addEventListener(
                "change",
                act(() => item.set(Number(select.value))),
            );
            // Its arrow keys are the menu's, not the hero's
            select.addEventListener("keydown", (event) => event.stopPropagation());
            row.appendChild(select);
        } else if (item.kind === "button") {
            const b = el("button", "dev-menu-button", item.action ?? "Copy");
            b.addEventListener(
                "click",
                act(() => item.run()),
            );
            row.appendChild(b);
        }
        for (const control of row.querySelectorAll<HTMLElement>("button, select")) {
            control.tabIndex = -1;
        }
        return row;
    }

    // Moves the panel with the pointer, from its header
    private drag(start: PointerEvent): void {
        const panel = this.panel;
        if (!panel || (start.target as HTMLElement).closest("button")) {
            return;
        }
        const box = panel.getBoundingClientRect();
        const dx = start.clientX - box.left;
        const dy = start.clientY - box.top;
        const move = (event: PointerEvent) => {
            this.at = {
                left: Math.max(0, Math.min(window.innerWidth - box.width, event.clientX - dx)),
                top: Math.max(0, Math.min(window.innerHeight - 40, event.clientY - dy)),
            };
            panel.style.left = `${this.at.left}px`;
            panel.style.top = `${this.at.top}px`;
        };
        const up = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
    }
}

function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text?: string,
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    if (className) {
        element.className = className;
    }
    if (text !== undefined) {
        element.textContent = text;
    }
    return element;
}
