// Screen filters: looks over the whole 3D view (an old TV, a handheld's screen, a comic), any
// number of them at once, picked in Settings (DisplaySettings.screenFilters). Each is one
// full-screen pass (ScreenFilterPass, its shaders in filters/) over the picture the one before it
// made, the first over the frame the world's drawn into, so the overlay's hitsplats, bars and
// tells, and the HUD, stay as they are. None bends the picture: the overlay's tells have to stay
// over what they mark.
//
// In the order Settings lists them
export const SCREEN_FILTERS = [
    "crt",
    "vhs",
    "handheld",
    "sixteen",
    "onebit",
    "film",
    "noir",
    "nightvision",
    "thermal",
    "comic",
    "sketch",
    "painting",
    "ascii",
    "miniature",
] as const;

export type ScreenFilter = (typeof SCREEN_FILTERS)[number];

export type ScreenFilterDef = {
    // Reads the world's depth (outlines where one thing stands in front of another)
    depth?: boolean;
};

export const SCREEN_FILTER_DEFS: Record<ScreenFilter, ScreenFilterDef> = {
    crt: {},
    vhs: {},
    handheld: {},
    sixteen: {},
    onebit: {},
    film: {},
    noir: {},
    nightvision: {},
    thermal: {},
    comic: { depth: true },
    sketch: { depth: true },
    painting: {},
    ascii: {},
    miniature: {},
};

// The order they're drawn in, whatever order they were picked in: what's painted, inked or
// blurred first, then how it's coloured, then what it's made of (a palette, characters), and
// last the film or screen it's shown on (film copied to tape, played on a CRT)
const DRAW_ORDER: readonly ScreenFilter[] = [
    "painting",
    "miniature",
    "comic",
    "sketch",
    "noir",
    "thermal",
    "nightvision",
    "sixteen",
    "handheld",
    "onebit",
    "ascii",
    "film",
    "vhs",
    "crt",
];

export function isScreenFilter(id: unknown): id is ScreenFilter {
    return SCREEN_FILTERS.includes(id as ScreenFilter);
}

// The filters in the order they're drawn, each once, leaving out any this game hasn't got
export function drawOrder(filters: readonly unknown[]): ScreenFilter[] {
    return DRAW_ORDER.filter((filter) => filters.includes(filter));
}
