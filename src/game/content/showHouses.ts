import type { SharedHouse } from "../core/houseCode";
import type { HouseName } from "./house";
import { HOUSE_ROOM_BY_ID } from "./houseRooms";

// The estate agent's show houses: somewhere to visit, get ideas from and rest at with no server and
// nobody else playing. Each is as a visitor sees any other house. Their comforts are all of the
// first grade: the best of them are for a house of your own, or a neighbour's.

type Room = [id: string, x: number, y: number, turn: number, slots: Record<string, string>];

export type ShowHouseDef = { id: string; shared: SharedHouse };

function show(
    id: string,
    name: HouseName,
    look: { style: string; land: string; plot: 3 | 5 | 7; value: number; character: string },
    pets: string[],
    rooms: Room[],
): ShowHouseDef {
    const { value, character, ...rest } = look;
    return {
        id,
        shared: {
            plan: {
                ...rest,
                name,
                rooms: rooms.map(([id, x, y, turn, slots]) => ({
                    room: HOUSE_ROOM_BY_ID.get(id)!,
                    x,
                    y,
                    turn,
                    slots,
                })),
            },
            value,
            character,
            pets,
        },
    };
}

export const SHOW_HOUSES: readonly ShowHouseDef[] = [
    // The Quiet Cottage
    show(
        "cottage",
        [1, 8],
        { style: "stone", land: "rimmington", plot: 3, value: 30_000, character: "wizard" },
        [],
        [
            [
                "garden",
                3,
                2,
                0,
                {
                    centre: "pond",
                    big_tree: "oak",
                    tree: "willow",
                    big_plant: "bush",
                    big_plant_2: "large_leaf",
                    small_plant: "fern",
                    small_plant_2: "reeds",
                },
            ],
            [
                "parlour",
                3,
                3,
                0,
                {
                    chairs: "rocking",
                    rug: "brown",
                    bookcases: "oak",
                    fireplace: "clay",
                    curtains: "plain",
                },
            ],
            [
                "kitchen",
                2,
                3,
                3,
                {
                    stove: "small_oven",
                    shelves: "oak",
                    barrel: "cider",
                    basket: "cushioned",
                    larder: "wooden",
                    sink: "tub",
                    table: "oak",
                    spices: "rack",
                },
            ],
            [
                "bedroom",
                4,
                3,
                0,
                {
                    bed: "oak",
                    wardrobe: "oak",
                    dresser: "oak",
                    curtains: "plain",
                    rug: "brown",
                    fireplace: "clay",
                    clock: "oak",
                },
            ],
            [
                "garden",
                2,
                2,
                0,
                {
                    centre: "gazebo",
                    big_tree: "maple",
                    tree: "tree",
                    big_plant: "fern",
                    big_plant_2: "short",
                    small_plant: "plant",
                    small_plant_2: "thistle",
                },
            ],
        ],
    ),
    // The Pirate's Harbour
    show(
        "harbour",
        [24, 27],
        { style: "tropical", land: "brimhaven", plot: 5, value: 180_000, character: "ranger" },
        [],
        [
            [
                "garden",
                3,
                1,
                0,
                {
                    centre: "large_fountain",
                    big_tree: "tree",
                    tree: "willow",
                    big_plant: "tall",
                    big_plant_2: "huge",
                    small_plant: "small_fern",
                    small_plant_2: "reeds",
                },
            ],
            [
                "parlour",
                3,
                2,
                0,
                {
                    chairs: "teak_armchair",
                    rug: "red",
                    bookcases: "mahogany",
                    fireplace: "limestone",
                    curtains: "opulent",
                },
            ],
            [
                "dining",
                2,
                2,
                0,
                {
                    table: "carved_teak",
                    seats: "carved_teak",
                    fireplace: "limestone",
                    curtains: "opulent",
                    decoration: "teak",
                    bell: "posh",
                },
            ],
            [
                "kitchen",
                1,
                2,
                2,
                {
                    stove: "large_oven",
                    shelves: "teak",
                    barrel: "dragon",
                    basket: "cushioned",
                    larder: "teak",
                    sink: "sink",
                    table: "teak",
                    spices: "rack",
                },
            ],
            [
                "games",
                4,
                2,
                0,
                {
                    game: "jester",
                    chest: "teak",
                    stone: "limestone",
                    balance: "two",
                    ranging: "darts",
                },
            ],
            [
                "menagerie",
                5,
                2,
                0,
                { house: "teak", habitat: "forest", post: "teak", arena: "simple", feeder: "teak" },
            ],
            [
                "combat",
                4,
                1,
                1,
                { ring: "boxing", rack: "weapons", decoration: "teak", dummy: "dummy" },
            ],
        ],
    ),
    // The Wizard's Tower
    show(
        "tower",
        [22, 15],
        { style: "fremennik", land: "trollweiss", plot: 5, value: 260_000, character: "wizard" },
        [],
        [
            [
                "garden",
                3,
                1,
                0,
                {
                    centre: "statue",
                    big_tree: "yew",
                    tree: "magic",
                    big_plant: "bush",
                    big_plant_2: "short",
                    small_plant: "fern",
                    small_plant_2: "dock",
                },
            ],
            [
                "quest_hall",
                3,
                2,
                0,
                {
                    rug: "opulent",
                    portrait: "elena",
                    landscape: "isafdar",
                    sword: "silverlight",
                    map: "medium",
                    bookcase: "oak",
                },
            ],
            [
                "study",
                2,
                2,
                0,
                {
                    lectern: "eagle",
                    globe: "armillary",
                    ball: "sphere",
                    charts: "astronomical",
                    telescope: "teak",
                    bookcases: "mahogany",
                },
            ],
            [
                "chapel",
                4,
                2,
                0,
                {
                    altar: "cloth",
                    icon: "saradomin",
                    lamps: "gold_candles",
                    rug: "red",
                    statues: "medium",
                    music: "bells",
                },
            ],
            [
                "portal_chamber",
                3,
                3,
                0,
                {
                    portal: "varrock",
                    portal_2: "camelot",
                    portal_3: "kourend",
                    centre: "scrying",
                },
            ],
        ],
    ),
    // The Royal Keep
    show(
        "keep",
        [9, 17],
        { style: "fancy", land: "prifddinas", plot: 7, value: 900_000, character: "warrior" },
        [],
        [
            [
                "formal_garden",
                3,
                1,
                0,
                {
                    centre: "ornamental",
                    fence: "marble",
                    hedge: "tall_fancy",
                    tall_flowers: "roses",
                    tall_flowers_2: "bluebells",
                    flowers: "marigolds",
                    flowers_2: "daffodils",
                },
            ],
            [
                "garden",
                3,
                0,
                0,
                {
                    centre: "greenman",
                    big_tree: "magic",
                    tree: "yew",
                    big_plant: "tall",
                    big_plant_2: "huge",
                    small_plant: "fern",
                    small_plant_2: "reeds",
                },
            ],
            [
                "skill_hall",
                3,
                2,
                0,
                {
                    rug: "opulent",
                    head: "kbd",
                    fish: "shark",
                    armour: "rune",
                    armour_2: "gold",
                    runes: "three",
                },
            ],
            [
                "dining",
                2,
                2,
                0,
                {
                    table: "opulent",
                    seats: "gilded",
                    fireplace: "marble",
                    curtains: "opulent",
                    decoration: "gilded",
                    bell: "posh",
                },
            ],
            [
                "league_hall",
                4,
                2,
                0,
                {
                    pedestal: "mahogany",
                    pedestal_2: "mahogany",
                    pedestal_3: "mahogany",
                    case: "mahogany",
                    banner: "ornate",
                    outfit: "mahogany",
                    statue: "ornate",
                    rug: "opulent",
                },
            ],
            [
                "throne",
                3,
                3,
                0,
                {
                    throne: "teak",
                    floor: "marble",
                    decoration: "gilded",
                    lever: "mahogany",
                    seats: "gilded",
                    trapdoor: "mahogany",
                },
            ],
            [
                "superior_garden",
                5,
                2,
                0,
                {
                    pool: "restoration",
                    teleport: "spirit",
                    topiary: "zulrah",
                    theme: "zen",
                    fence: "redwood",
                    seats: "gnome",
                },
            ],
            [
                "bedroom",
                1,
                2,
                2,
                {
                    bed: "large_oak",
                    wardrobe: "gilded",
                    dresser: "gilded",
                    curtains: "opulent",
                    rug: "opulent",
                    fireplace: "marble",
                    clock: "gilded",
                },
            ],
        ],
    ),
];
