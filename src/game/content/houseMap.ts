import type { MapDef } from "./types";

// The player-owned house's map: a square of the world the cache hasn't got, with whichever house
// is being walked round on it (scaperune/house.ts builds it, client/HouseSession.ts puts it
// there). It's in no list of maps, as nothing's played on it, and it isn't in house.ts so that
// maps.ts and the client can have it without everything a house is made of.
export const HOUSE_MAP_ID = "player_house";

// Squares no recipe uses. The house stands on the middle one.
export const HOUSE_MAP_X = 74;
export const HOUSE_MAP_Y = 158;
export const HOUSE_SQUARES = 3;

export const HOUSE_MAP: MapDef = {
    id: HOUSE_MAP_ID,
    name: "Player-owned house",
    description: "",
    // Construction cape
    iconObjId: 9789,
    arena: {
        baseX: (HOUSE_MAP_X + 1) * 64,
        baseY: (HOUSE_MAP_Y + 1) * 64,
        sizeX: 64,
        sizeY: 64,
    },
    // The middle of the plot. Everyone's put in the garden, wherever that is (BuiltHouse.spawn).
    spawn: { x: (HOUSE_MAP_X + 1) * 64 + 32.5, y: (HOUSE_MAP_Y + 1) * 64 + 32.5 },
    spawnFacing: { x: 0, y: 1 },
    difficulty: { hp: 1, damage: 1 },
    waves: [],
    events: [],
    finalBossWarning: "",
    victoryText: "",
    scaperune: true,
    // Somewhere to walk round: nothing comes, and nothing hurts (isPeaceful)
    fun: {
        bosses: { pool: [], firstAt: Infinity, every: [Infinity, Infinity] },
        explore: true,
    },
};
