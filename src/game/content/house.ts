import { tr } from "../i18n";
import { ENEMY_BY_ID, enemyName } from "./enemies";
import { MAP_BY_ID, mapName } from "./maps";
import type { StatKey, Stats } from "./types";
import { emptyStats } from "./types";

// The player-owned house (docs/design/player-owned-house.md): what can be bought for it, and what
// it does for its owner. Its rooms are in houseRooms.ts and its furniture in houseFurniture.ts, what
// a save keeps of it in core/house.ts, where furniture can go in core/housePlacing.ts, and how it's
// built in scaperune/house.ts.
//
// A house is shared as a short code (core/houseCode.ts), which numbers everything by `wire` or by
// its place in a list here. Those are for good: add at the end of a list, never reorder one.

export { HOUSE_MAP_ID } from "./houseMap";

// The sentences built here, for the language files (scripts/i18n/extractors/house.ts)
export const HOUSE_MESSAGES = {
    "house.need.kill": "Defeat {name}",
    "house.need.kills": "Kill {count} of {name}",
    "house.need.map": "Beat {name}",
    "house.need.maps": "Beat {count} maps",
    "house.name": "The {first} {second}",
};

// ---- What a piece of furniture or a room asks of its buyer ----

// Something done first, so that a trophy on the wall was won: an enemy killed, a map beaten, or so
// many of the campaign's
export type HouseNeed =
    | { kind: "kills"; enemy: string; count: number }
    | { kind: "map"; map: string }
    | { kind: "maps"; count: number };

export function describeHouseNeed(need: HouseNeed): string {
    switch (need.kind) {
        case "kills": {
            const enemy = ENEMY_BY_ID.get(need.enemy);
            const name = enemy ? enemyName(enemy) : need.enemy;
            return need.count === 1
                ? tr("house.need.kill", HOUSE_MESSAGES["house.need.kill"], { name })
                : tr("house.need.kills", HOUSE_MESSAGES["house.need.kills"], {
                      count: need.count,
                      name,
                  });
        }
        case "map": {
            const map = MAP_BY_ID.get(need.map);
            const name = map ? mapName(map) : need.map;
            return tr("house.need.map", HOUSE_MESSAGES["house.need.map"], { name });
        }
        case "maps":
            return tr("house.need.maps", HOUSE_MESSAGES["house.need.maps"], { count: need.count });
    }
}

// ---- Rooms and furniture ----

export type HouseGrade = 1 | 2 | 3;

export type HousePieceDef = {
    // For the save. Its place in its kind's list is its number in a house code.
    id: string;
    name: string;
    // For one, or for each tile of what's laid by the tile (isLaidByTile)
    cost: number;
    // Its scenery, or each part's: a rug's middle, edges and corners, a hedge's ends, middle and
    // corners, a fence's length and its two end posts, and a set's by its HousePart.part
    locs: number | readonly number[];
    needs?: HouseNeed;
    // How good it is, for a kind that's a comfort or part of the kitchen
    grade?: HouseGrade;
    // What it draws in the shop, if not its first loc
    iconLoc?: number;
};

// One loc of a piece made of several: which of its locs, and where it goes from the piece's
// south-west corner, unturned
export type HousePart = {
    part: number;
    type: number;
    rotation: number;
    x: number;
    y: number;
    // Tiles a side
    size: number;
};

// Where a kind of furniture goes, and the room it takes
export type HousePlace =
    // Stands on the floor, w by h tiles unturned. mounted: hangs on a wall, so it needs one behind
    // it. soft: walked through.
    | { on: "floor"; w: number; h: number; mounted?: true; soft?: true }
    // Flat on a wall
    | { on: "wall" }
    // Laid over so many tiles, two each way at least
    | { on: "rug" }
    // Laid over so many tiles, under any rug
    | { on: "tiles" }
    // One tile, over whatever's laid there
    | { on: "mat"; solid?: true }
    // Along the side of so many tiles
    | { on: "fence" }
    // So many tiles in a row, joining up with what's beside it
    | { on: "hedge" }
    // Several locs that go together. solid: the parts that aren't walked over.
    | { on: "set"; w: number; h: number; parts: readonly HousePart[]; solid?: readonly number[] }
    // A garden's whole ground, under everything else in it
    | { on: "ground"; parts: readonly HousePart[]; solid?: readonly number[] };

// What using a piece does, besides a comfort: opens one of the game's own screens
export type HouseUse = "wardrobe" | "log" | "maps" | "cook" | "feast" | "cards" | "diary";

export type HouseGroupId =
    | "seats"
    | "floors"
    | "walls"
    | "kitchen"
    | "bedroom"
    | "study"
    | "trophies"
    | "games"
    | "magic"
    | "garden"
    | "pets";

export type HouseGroupDef = { id: HouseGroupId; name: string };

// A kind of furniture, from its cheapest piece to its dearest
export type HouseKindDef = {
    id: string;
    name: string;
    group: HouseGroupId;
    // The rooms that bring it in: it's sold once any of them has been bought, for any room
    rooms: readonly string[];
    place: HousePlace;
    comfort?: HouseComfortId;
    use?: HouseUse;
    pieces: readonly HousePieceDef[];
};

// A piece where it stands in its room, in the room's own tiles (0 to 7, from its south-west corner,
// unturned): "kind.piece", its south-west tile, how it's turned, and the size of what's laid by the
// tile. turn is quarter turns clockwise, with 4 more for one stood askew on its tile; the side of
// the room it's on for what's on a wall; the side of its tiles for a fence; and which way a hedge
// runs, 0 north and 1 east.
export type PlacedPiece = readonly [
    key: string,
    x: number,
    y: number,
    turn?: number,
    w?: number,
    h?: number,
];

export type HouseSide = "west" | "north" | "east" | "south";

export type HouseRoomDef = {
    id: string;
    // Its number in a house code: for good
    wire: number;
    name: string;
    description: string;
    cost: number;
    // Where its template is: the map square's row and the 8 by 8 chunk in it. The building style
    // says which square along that row, and which level.
    chunk: readonly [mapY: number, x: number, y: number];
    // The sides with a doorway, unturned
    doors: readonly HouseSide[];
    // Under the sky: no walls, and a door onto it is a way out
    outdoors?: true;
    // How many of them a house can have. One, unless set.
    max?: number;
    needs?: HouseNeed;
    // The piece it's drawn as on the plan
    icon: string;
    // What it's furnished with, for whoever would rather have that done
    furnished: readonly PlacedPiece[];
};

// ---- Building styles ----

export type HouseStyleDef = {
    id: string;
    name: string;
    cost: number;
    // Which of the templates' map squares and levels it is
    mapX: number;
    level: number;
    // The wall that closes a doorway, and the windows, as its templates have them
    wall: number;
    window: number;
    iconLoc: number;
};

// In a house code by their place here
export const HOUSE_STYLES: readonly HouseStyleDef[] = [
    {
        id: "wood",
        name: "Basic wood",
        cost: 0,
        mapX: 29,
        level: 0,
        wall: 13098,
        window: 13099,
        iconLoc: 13099,
    },
    {
        id: "stone",
        name: "Basic stone",
        cost: 5_000,
        mapX: 29,
        level: 1,
        wall: 1902,
        window: 13091,
        iconLoc: 13091,
    },
    {
        id: "whitewashed",
        name: "Whitewashed stone",
        cost: 7_500,
        mapX: 29,
        level: 2,
        wall: 1415,
        window: 13005,
        iconLoc: 13005,
    },
    {
        id: "fremennik",
        name: "Fremennik-style wood",
        cost: 10_000,
        mapX: 29,
        level: 3,
        wall: 13111,
        window: 13112,
        iconLoc: 13112,
    },
    {
        id: "tropical",
        name: "Tropical wood",
        cost: 15_000,
        mapX: 30,
        level: 0,
        wall: 13011,
        window: 10816,
        iconLoc: 10816,
    },
    {
        id: "fancy",
        name: "Fancy stone",
        cost: 25_000,
        mapX: 30,
        level: 1,
        wall: 13116,
        window: 13117,
        iconLoc: 13117,
    },
    {
        id: "cabin",
        name: "Cosy cabin",
        cost: 40_000,
        mapX: 31,
        level: 1,
        wall: 40862,
        window: 40863,
        iconLoc: 40863,
    },
    {
        id: "hosidius",
        name: "Hosidius house",
        cost: 40_000,
        mapX: 31,
        level: 0,
        wall: 39883,
        window: 39884,
        iconLoc: 39884,
    },
    {
        id: "deathly",
        name: "Deathly mansion",
        cost: 75_000,
        mapX: 30,
        level: 2,
        wall: 27082,
        window: 27083,
        iconLoc: 27083,
    },
    {
        id: "twisted",
        name: "Twisted theme",
        cost: 100_000,
        mapX: 30,
        level: 3,
        wall: 37467,
        window: 37469,
        iconLoc: 37469,
    },
    {
        id: "civitas",
        name: "Civitas stone",
        cost: 125_000,
        mapX: 31,
        level: 2,
        wall: 56155,
        window: 56157,
        iconLoc: 56157,
    },
    {
        id: "auburnvale",
        name: "Auburnvale timber",
        cost: 150_000,
        mapX: 31,
        level: 3,
        wall: 56151,
        window: 56153,
        iconLoc: 56153,
    },
];

export const HOUSE_STYLE_BY_ID: ReadonlyMap<string, HouseStyleDef> = new Map(
    HOUSE_STYLES.map((style) => [style.id, style]),
);

// ---- Where it stands ----

// The country round the house: its ground, and what grows on it (LAND_BIOMES in scaperune/house.ts)
export type HouseLandDef = { id: string; name: string; cost: number; iconLoc: number };

// In a house code by their place here
export const HOUSE_LANDS: readonly HouseLandDef[] = [
    { id: "rimmington", name: "Rimmington", cost: 0, iconLoc: 1276 },
    { id: "pollnivneach", name: "Pollnivneach", cost: 7_500, iconLoc: 1405 },
    { id: "trollweiss", name: "Trollweiss", cost: 10_000, iconLoc: 1330 },
    { id: "brimhaven", name: "Brimhaven", cost: 15_000, iconLoc: 57511 },
    { id: "auburnvale", name: "Auburnvale", cost: 25_000, iconLoc: 40754 },
    { id: "prifddinas", name: "Prifddinas", cost: 50_000, iconLoc: 36672 },
];

export const HOUSE_LAND_BY_ID: ReadonlyMap<string, HouseLandDef> = new Map(
    HOUSE_LANDS.map((land) => [land.id, land]),
);

// ---- How much land ----

// The plan's cells a side: a room fills one. Every plan's kept on the biggest, from its middle out,
// so buying land moves nothing.
export const HOUSE_CELLS = 7;

export type HousePlotDef = { size: 3 | 5 | 7; cost: number };

export const HOUSE_PLOTS: readonly HousePlotDef[] = [
    { size: 3, cost: 0 },
    { size: 5, cost: 25_000 },
    { size: 7, cost: 150_000 },
];

// A room's tiles a side, as OSRS's are
export const HOUSE_ROOM_TILES = 8;

// The deed: the plot, a garden and a parlour
export const HOUSE_DEED_COST = 1_000;

// The most rooms a house can have, stored ones too
export const MAX_HOUSE_ROOMS = 40;

// The most furniture in one room, and in all those on the plan, as a house code has room for
// (MAX_HOUSE_CODE in core/houseCode.ts)
export const MAX_ROOM_PIECES = 36;
export const MAX_HOUSE_PIECES = 480;

// And the most there can be to draw of it, in hundreds of triangles (HOUSE_DETAIL), as a visitor's
// phone can have half a house in view. All the rooms furnished as they come are a third of it.
export const MAX_HOUSE_DETAIL = 3_000;

// ---- Rank ----

// By what's been spent on it, in coins. comforts is how many can be in use at once.
export type HouseRankDef = { id: string; name: string; value: number; comforts: number };

export const HOUSE_RANKS: readonly HouseRankDef[] = [
    { id: "cottage", name: "Cottage", value: 0, comforts: 1 },
    { id: "house", name: "House", value: 25_000, comforts: 1 },
    { id: "townhouse", name: "Townhouse", value: 100_000, comforts: 2 },
    { id: "manor", name: "Manor", value: 300_000, comforts: 2 },
    { id: "mansion", name: "Mansion", value: 750_000, comforts: 3 },
    { id: "palace", name: "Palace", value: 1_500_000, comforts: 3 },
    { id: "castle", name: "Castle", value: 3_000_000, comforts: 3 },
];

export function getHouseRank(value: number): HouseRankDef {
    let rank = HOUSE_RANKS[0];
    for (const next of HOUSE_RANKS) {
        if (value >= next.value) {
            rank = next;
        }
    }
    return rank;
}

export function getNextHouseRank(value: number): HouseRankDef | undefined {
    return HOUSE_RANKS.find((rank) => rank.value > value);
}

// ---- Comforts ----

// What a piece of furniture does for its owner's runs, by its grade. Small beside the Skills
// (shop.ts), and only a few at once (HouseRankDef.comforts). None gives coins: the house is
// somewhere to spend them.
export type HouseComfortId =
    | "altar"
    | "pool"
    | "ring"
    | "lectern"
    | "workbench"
    | "bed"
    | "nexus"
    | "jewellery"
    | "games"
    | "menagerie"
    | "throne";

export type HouseBonus = Partial<Record<StatKey, number>>;

export type HouseComfortDef = {
    id: HouseComfortId;
    name: string;
    grades: readonly [HouseBonus, HouseBonus, HouseBonus];
};

export const HOUSE_COMFORTS: readonly HouseComfortDef[] = [
    { id: "altar", name: "Blessed", grades: [{ regen: 1 }, { regen: 2 }, { regen: 3 }] },
    {
        id: "pool",
        name: "Rejuvenated",
        grades: [{ maxHp: 0.08 }, { maxHp: 0.16 }, { maxHp: 0.24 }],
    },
    { id: "ring", name: "Sparred", grades: [{ might: 0.03 }, { might: 0.05 }, { might: 0.08 }] },
    {
        id: "lectern",
        name: "Studied",
        grades: [{ cooldown: 0.015 }, { cooldown: 0.025 }, { cooldown: 0.04 }],
    },
    {
        id: "workbench",
        name: "Well equipped",
        grades: [{ area: 0.03 }, { area: 0.05 }, { area: 0.08 }],
    },
    {
        id: "bed",
        name: "Well rested",
        grades: [{ growth: 0.02 }, { growth: 0.04 }, { growth: 0.06 }],
    },
    {
        id: "nexus",
        name: "Well travelled",
        grades: [{ moveSpeed: 0.02 }, { moveSpeed: 0.04 }, { moveSpeed: 0.06 }],
    },
    {
        id: "jewellery",
        name: "Bejewelled",
        grades: [{ luck: 0.05 }, { luck: 0.1 }, { luck: 0.15 }],
    },
    {
        id: "games",
        name: "Practised",
        grades: [{ reroll: 1 }, { reroll: 1, banish: 1 }, { reroll: 2, banish: 1 }],
    },
    {
        id: "menagerie",
        name: "Good company",
        grades: [{ magnet: 0.1 }, { magnet: 0.2 }, { magnet: 0.3 }],
    },
    {
        id: "throne",
        name: "Commanding",
        grades: [{ bossMight: 0.04 }, { bossMight: 0.07 }, { bossMight: 0.1 }],
    },
];

export const HOUSE_COMFORT_BY_ID: ReadonlyMap<string, HouseComfortDef> = new Map(
    HOUSE_COMFORTS.map((comfort) => [comfort.id, comfort]),
);

// ---- Feasts ----

// A meal at your own table, for coins each time: a bonus for the next few runs. What it needs is a
// kitchen stove of its grade and a dining table.
export type HouseFeastDef = {
    id: string;
    name: string;
    cost: number;
    grade: HouseGrade;
    bonus: HouseBonus;
    objId: number;
};

export const HOUSE_FEASTS: readonly HouseFeastDef[] = [
    { id: "stew", name: "Stew", cost: 400, grade: 1, bonus: { maxHp: 0.12 }, objId: 2003 },
    {
        id: "roast",
        name: "Shark supper",
        cost: 1_200,
        grade: 2,
        bonus: { maxHp: 0.16, might: 0.04 },
        objId: 385,
    },
    {
        id: "banquet",
        name: "Anglerfish banquet",
        cost: 4_000,
        grade: 3,
        bonus: { maxHp: 0.24, might: 0.06, growth: 0.04 },
        objId: 13441,
    },
];

export const HOUSE_FEAST_BY_ID: ReadonlyMap<string, HouseFeastDef> = new Map(
    HOUSE_FEASTS.map((feast) => [feast.id, feast]),
);

// How many runs a feast lasts, and a rest at someone's house
export const HOUSE_FEAST_RUNS = 3;
export const HOUSE_REST_RUNS = 3;

// How long a run has to last to use one of those up
export const HOUSE_RUN_SECONDS = 60;

// ---- Guests ----

// What a guest leaves for a rest, and what comes to the house's owner. The rest is gone: visiting
// takes more coins out of the game than it hands round.
export const HOUSE_REST_COST = 250;
export const HOUSE_TIP = 100;

// The guests a day a house on the list is paid for (server/cloud-saves,
// MAX_GUESTS_PER_HOUSE_PER_DAY)
export const HOUSE_PAID_GUESTS = 20;

// ---- Bonuses, added up ----

export function addHouseBonus(stats: Stats, bonus: HouseBonus): void {
    for (const [key, amount] of Object.entries(bonus)) {
        stats[key as StatKey] += amount!;
    }
}

// The most a house can give each stat: every comfort at its best with the best of the feasts, and
// another's borrowed on top. What a co-op player says theirs gives is held to it.
export const HOUSE_BONUS_MAX: Stats = emptyStats();
for (const { grades } of HOUSE_COMFORTS) {
    addHouseBonus(HOUSE_BONUS_MAX, grades[2]);
    addHouseBonus(HOUSE_BONUS_MAX, grades[2]);
}
for (const key of Object.keys(HOUSE_BONUS_MAX) as StatKey[]) {
    HOUSE_BONUS_MAX[key] += Math.max(0, ...HOUSE_FEASTS.map((feast) => feast.bonus[key] ?? 0));
}

// ---- Names ----

// A house is called "The <first> <second>". From lists, as it's shown to strangers: nobody's typed
// anything. In a house code by their places here.
export const HOUSE_FIRST_NAMES: readonly string[] = [
    "Old",
    "Quiet",
    "Golden",
    "Crooked",
    "Wandering",
    "Misty",
    "Rusty",
    "Lucky",
    "Hidden",
    "Royal",
    "Sleepy",
    "Merry",
    "Silver",
    "Drunken",
    "Forgotten",
    "Jolly",
    "Crimson",
    "Emerald",
    "Sapphire",
    "Runic",
    "Dragon's",
    "Goblin's",
    "Wizard's",
    "Knight's",
    "Pirate's",
    "Ranger's",
    "Druid's",
    "Dwarf's",
    "Gnome's",
    "Giant's",
    "Fisher's",
    "Slayer's",
];

export const HOUSE_SECOND_NAMES: readonly string[] = [
    "Rest",
    "Haven",
    "Hall",
    "Hearth",
    "Lodge",
    "Nook",
    "Roost",
    "Retreat",
    "Cottage",
    "Manor",
    "Den",
    "Burrow",
    "Corner",
    "Garden",
    "Tavern",
    "Tower",
    "Gate",
    "Keep",
    "Refuge",
    "Treasury",
    "Bakery",
    "Anvil",
    "Cabbage",
    "Partyhat",
    "Lantern",
    "Kettle",
    "Barrel",
    "Harbour",
    "Orchard",
    "Meadow",
    "Hollow",
    "Folly",
];

export type HouseName = readonly [first: number, second: number];

export function houseName([first, second]: HouseName): string {
    return tr("house.name", HOUSE_MESSAGES["house.name"], {
        first: tr(`house.first.${first}`, HOUSE_FIRST_NAMES[first] ?? ""),
        second: tr(`house.second.${second}`, HOUSE_SECOND_NAMES[second] ?? ""),
    });
}

// ---- Words in the player's language ----

export const houseRoomName = (room: HouseRoomDef): string =>
    tr(`house.room.${room.id}.name`, room.name);
export const houseRoomDescription = (room: HouseRoomDef): string =>
    tr(`house.room.${room.id}.desc`, room.description);
export const houseGroupName = (group: HouseGroupDef): string =>
    tr(`house.group.${group.id}`, group.name);
export const houseKindName = (kind: HouseKindDef): string => tr(`house.kind.${kind.id}`, kind.name);
export const housePieceName = (kind: HouseKindDef, piece: HousePieceDef): string =>
    tr(`house.piece.${kind.id}.${piece.id}`, piece.name);
export const houseStyleName = (style: HouseStyleDef): string =>
    tr(`house.style.${style.id}`, style.name);
export const houseLandName = (land: HouseLandDef): string => tr(`house.land.${land.id}`, land.name);
export const houseRankName = (rank: HouseRankDef): string => tr(`house.rank.${rank.id}`, rank.name);
export const houseComfortName = (comfort: HouseComfortDef): string =>
    tr(`house.comfort.${comfort.id}`, comfort.name);
export const houseFeastName = (feast: HouseFeastDef): string =>
    tr(`house.feast.${feast.id}`, feast.name);
