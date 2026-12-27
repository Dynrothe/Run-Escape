import { SCREEN_FILTERS, ScreenFilter } from "../render/ScreenFilters";
import { CHAT_MODES, ChatMode } from "./coop/chat";

// Settings for how the game looks and behaves, kept in the browser like the
// sound ones
export type DisplaySettings = {
    // The camera circles the character on the title screen and the menus
    menuSpin: boolean;
    // The camera shakes a little when a boss's blow lands hard (ImpactDef.shake)
    screenShake: boolean;
    // A countdown pie over each power-up on the ground (GameView.drawPickupTimers)
    pickupTimers: boolean;
    // What's overhead (Prifddinas's walkways) is never drawn, rather than only gone while you're
    // under it (GameWebGLRenderer.updateOverhead)
    hideRoofs: boolean;
    // The Tombs of Amascut's Scabaras room shows what to step on, as OSRS's ToA plugin does
    // (GameView.drawScabarasHelper): at Entry, and at any raid level once it's been beaten
    // (SaveData.scabarasBeaten)
    puzzleHelper: boolean;
    // A run pauses when the window loses focus or the tab is hidden
    pauseOnBlur: boolean;
    // The quest tracker on the HUD is open (Q, or its title, opens and shuts it)
    questTracker: boolean;
    // The damage panel under the HUD's DPS is open (Tab, or the DPS, opens
    // and shuts it)
    damagePanel: boolean;
    // Worn gear in its own panel under the damage panel, in two columns that can be hidden (and
    // on a phone too), rather than a row under the weapons and passives
    gearPanel: boolean;
    // Caskets are high alched as they're opened, with no casket screen
    autoAlch: boolean;
    // Equip only unambiguous casket upgrades, never replacing a set piece
    autoEquip: boolean;
    // Joining a co-op game, your own movement shows before the host confirms it
    movePrediction: boolean;
    // Other co-op players see your country's flag, where the relay knows it
    coopFlag: boolean;
    // Co-op chat: everything, the quick-chat phrases only, or none (coop/chat.ts)
    coopChat: ChatMode;
    // A finished run's anonymous stats go to the build's collector, if it has one (RunAnalytics)
    runStats: boolean;
    // Frames a second at most (frameCap)
    frameRate: FrameRate;
    // Looks over the whole 3D view, a CRT's or a comic's, as many as are on (ScreenFilters.ts)
    screenFilters: ScreenFilter[];
    // Everyone's drawn as flat sprites baked from their models (ActorSprites.ts), unless the URL
    // says otherwise (?sprites)
    spriteMode: boolean;
};

// auto: 60 on a touch screen, every frame the screen shows otherwise
export const FRAME_RATES = ["auto", "30", "60", "unlimited"] as const;
export type FrameRate = (typeof FRAME_RATES)[number];

// The title screen and a solo run stopped for a menu: only the scenery moves
export const MENU_FPS = 30;

// Frames a second at most for the renderer (Renderer.fpsLimit), 0 for every frame
// the browser offers. A phone's screen can refresh at 90 or 120 Hz, which is twice
// the drawing for a run that ticks 50 times a second, and heat, hence auto's 60.
// stopped: behind a solo run's menus or on the title screen (never co-op's,
// whose run goes on), where it's 30 at most.
export function frameCap(rate: FrameRate, touch: boolean, stopped: boolean): number {
    const cap = rate === "auto" ? (touch ? 60 : 0) : rate === "unlimited" ? 0 : parseInt(rate, 10);
    if (!stopped) {
        return cap;
    }
    return cap === 0 ? MENU_FPS : Math.min(cap, MENU_FPS);
}

const SETTINGS_KEY = "rune-survivors-display";
// Marks settings saved since movement prediction came on by default. Every save
// before then has it off, as its default, whether or not the player chose that.
const PREDICTION_ON_BY_DEFAULT = "movePredictionDefaultOn";

// The menu camera stands still, and nothing shakes it, for anyone who's asked for less motion
export function getDefaultDisplaySettings(): DisplaySettings {
    let reducedMotion = false;
    try {
        reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (e) {}
    return {
        menuSpin: !reducedMotion,
        screenShake: !reducedMotion,
        pickupTimers: true,
        hideRoofs: false,
        puzzleHelper: true,
        pauseOnBlur: true,
        questTracker: true,
        damagePanel: false,
        gearPanel: false,
        autoAlch: false,
        autoEquip: false,
        movePrediction: true,
        coopFlag: true,
        coopChat: "all",
        runStats: true,
        frameRate: "auto",
        screenFilters: [],
        spriteMode: false,
    };
}

export function loadDisplaySettings(): DisplaySettings {
    const settings = getDefaultDisplaySettings();
    try {
        const json = window.localStorage.getItem(SETTINGS_KEY);
        if (json) {
            const data = JSON.parse(json);
            if (typeof data.menuSpin === "boolean") {
                settings.menuSpin = data.menuSpin;
            }
            if (typeof data.screenShake === "boolean") {
                settings.screenShake = data.screenShake;
            }
            if (typeof data.pickupTimers === "boolean") {
                settings.pickupTimers = data.pickupTimers;
            }
            if (typeof data.hideRoofs === "boolean") {
                settings.hideRoofs = data.hideRoofs;
            }
            if (typeof data.puzzleHelper === "boolean") {
                settings.puzzleHelper = data.puzzleHelper;
            }
            if (typeof data.pauseOnBlur === "boolean") {
                settings.pauseOnBlur = data.pauseOnBlur;
            }
            if (typeof data.questTracker === "boolean") {
                settings.questTracker = data.questTracker;
            }
            if (typeof data.damagePanel === "boolean") {
                settings.damagePanel = data.damagePanel;
            }
            if (typeof data.gearPanel === "boolean") {
                settings.gearPanel = data.gearPanel;
            }
            if (typeof data.autoAlch === "boolean") {
                settings.autoAlch = data.autoAlch;
            }
            if (typeof data.autoEquip === "boolean") {
                settings.autoEquip = data.autoEquip;
            }
            if (
                typeof data.movePrediction === "boolean" &&
                (data.movePrediction || data[PREDICTION_ON_BY_DEFAULT] === true)
            ) {
                settings.movePrediction = data.movePrediction;
            }
            if (typeof data.coopFlag === "boolean") {
                settings.coopFlag = data.coopFlag;
            }
            if (CHAT_MODES.includes(data.coopChat)) {
                settings.coopChat = data.coopChat;
            }
            if (typeof data.runStats === "boolean") {
                settings.runStats = data.runStats;
            }
            // Saved before there was a choice: auto
            if (FRAME_RATES.includes(data.frameRate)) {
                settings.frameRate = data.frameRate;
            }
            // Each once, leaving out any that a later game has and this one hasn't
            if (Array.isArray(data.screenFilters)) {
                settings.screenFilters = SCREEN_FILTERS.filter((filter) =>
                    data.screenFilters.includes(filter),
                );
            }
            if (typeof data.spriteMode === "boolean") {
                settings.spriteMode = data.spriteMode;
            }
        }
    } catch (e) {}
    return settings;
}

export function saveDisplaySettings(settings: DisplaySettings): void {
    try {
        window.localStorage.setItem(
            SETTINGS_KEY,
            JSON.stringify({ ...settings, [PREDICTION_ON_BY_DEFAULT]: true }),
        );
    } catch (e) {}
}
