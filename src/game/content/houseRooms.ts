import { WALKABLE_LOCS } from "../../rs/config/loctype/LocOverrides";
import type {
    HouseComfortId,
    HouseGrade,
    HouseNeed,
    HousePieceDef,
    HouseRoomDef,
    HouseSlotDef,
} from "./house";

// The player-owned house's rooms, and the furniture that goes in each. A slot's `spots` are the
// markers in OSRS's own room templates ("Chair space"), and a piece's `locs` the scenery that takes
// their place, as it was made to: scripts/cache/check-house.ts checks every one against the cache.
//
// Slots and pieces go in a house code by their place in their list, so add at the end of one, and
// never reorder or remove (houseCode.test.ts holds them to that).

type PieceExtra = Partial<Pick<HousePieceDef, "needs" | "grade" | "iconLoc">>;

function piece(
    id: string,
    name: string,
    cost: number,
    locs: HousePieceDef["locs"],
    extra: PieceExtra = {},
): HousePieceDef {
    return { id, name, cost, locs, ...extra };
}

const kills = (enemy: string, count = 1): HouseNeed => ({ kind: "kills", enemy, count });
const maps = (count: number): HouseNeed => ({ kind: "maps", count });
const beat = (map: string): HouseNeed => ({ kind: "map", map });
const graded = (grade: HouseGrade, extra: PieceExtra = {}): PieceExtra => ({ grade, ...extra });

// ---- Furniture that goes in more than one room ----

// A rug's three parts, as its spots are given: the middle, the edges, the corners
function rugs(middle: number, edge: number, corner: number, dear = 1): HousePieceDef[] {
    const rug = (id: string, name: string, cost: number, m: number, e: number, c: number) =>
        piece(
            id,
            name,
            cost * dear,
            { [middle]: m, [edge]: e, [corner]: c },
            {
                iconLoc: m,
            },
        );
    return [
        rug("brown", "Brown rug", 200, 6761, 6760, 6759),
        rug("red", "Red rug", 1_500, 6764, 6763, 6762),
        rug("opulent", "Opulent rug", 12_000, 6767, 6766, 6765),
    ];
}

const CURTAINS = [
    piece("torn", "Torn curtains", 100, 6774),
    piece("plain", "Curtains", 800, 6775),
    piece("opulent", "Opulent curtains", 6_000, 6776),
];

const FIREPLACES = [
    piece("clay", "Clay fireplace", 300, 6781),
    piece("limestone", "Limestone fireplace", 2_000, 6783),
    piece("marble", "Marble fireplace", 15_000, 6785),
];

const BOOKCASES = [
    piece("wooden", "Wooden bookcase", 250, 6768),
    piece("oak", "Oak bookcase", 1_500, 6769),
    piece("mahogany", "Mahogany bookcase", 8_000, 6770),
];

const WALL_DECORATIONS = [
    piece("oak", "Oak decoration", 400, 6777),
    piece("teak", "Teak decoration", 2_500, 6778),
    piece("gilded", "Gilded decoration", 20_000, 6779),
];

// Ground everything in a garden can go in, both of its trees
const TREES = {
    dead: "Dead tree",
    tree: "Nice tree",
    oak: "Oak tree",
    willow: "Willow tree",
    maple: "Maple tree",
    yew: "Yew tree",
    magic: "Magic tree",
};

function rug(id: string, middle: number, edge: number, corner: number, dear = 1): HouseSlotDef {
    return {
        id,
        name: "Rug",
        spots: [middle, edge, corner],
        pieces: rugs(middle, edge, corner, dear),
    };
}

export const HOUSE_ROOMS: readonly HouseRoomDef[] = [
    {
        id: "garden",
        wire: 0,
        name: "Garden",
        description: "A patch of your own, and the way in. Every house has one.",
        cost: 500,
        chunk: [110, 0, 1],
        doors: ["west", "north", "east", "south"],
        outdoors: true,
        max: 6,
        slots: [
            {
                id: "centre",
                name: "Centrepiece",
                spots: [15361],
                pieces: [
                    piece("rock", "Decorative rock", 200, 4526),
                    piece("pond", "Pond", 800, 4527),
                    piece("statue", "Imp statue", 2_500, 4528),
                    piece("fountain", "Small fountain", 6_000, 6749),
                    piece("gazebo", "Gazebo", 12_000, 6748),
                    piece("large_fountain", "Large fountain", 25_000, 6750),
                    piece("ornamental", "Posh fountain", 60_000, 6751),
                    piece("greenman", "Greenman statue", 90_000, 57014, { needs: maps(6) }),
                ],
            },
            {
                id: "big_tree",
                name: "Big tree",
                spots: [15362],
                pieces: [
                    piece("dead", TREES.dead, 100, 4531),
                    piece("tree", TREES.tree, 200, 4532),
                    piece("oak", TREES.oak, 400, 4533),
                    piece("willow", TREES.willow, 1_000, 4534),
                    piece("maple", TREES.maple, 2_500, 4535),
                    piece("yew", TREES.yew, 6_000, 4536),
                    piece("magic", TREES.magic, 15_000, 4537),
                ],
            },
            {
                id: "tree",
                name: "Tree",
                spots: [15363],
                pieces: [
                    piece("dead", TREES.dead, 100, 4538),
                    piece("tree", TREES.tree, 200, 4539),
                    piece("oak", TREES.oak, 400, 4540),
                    piece("willow", TREES.willow, 1_000, 4541),
                    piece("maple", TREES.maple, 2_500, 5126),
                    piece("yew", TREES.yew, 6_000, 5121),
                    piece("magic", TREES.magic, 15_000, 5127),
                ],
            },
            {
                id: "big_plant",
                name: "Big plant",
                spots: [15364],
                pieces: [
                    piece("fern", "Fern", 100, 5128),
                    piece("bush", "Bush", 400, 5129),
                    piece("tall", "Tall plant", 1_500, 5130),
                ],
            },
            {
                id: "big_plant_2",
                name: "Other big plant",
                spots: [15365],
                pieces: [
                    piece("short", "Short plant", 100, 5131),
                    piece("large_leaf", "Large-leaf plant", 400, 5132),
                    piece("huge", "Huge plant", 1_500, 5133),
                ],
            },
            {
                id: "small_plant",
                name: "Small plant",
                spots: [15366],
                pieces: [
                    piece("plant", "Plant", 50, 5134),
                    piece("small_fern", "Small fern", 200, 5135),
                    piece("fern", "Fern", 800, 5136),
                ],
            },
            {
                id: "small_plant_2",
                name: "Other small plant",
                spots: [15367],
                pieces: [
                    piece("dock", "Dock leaf", 50, 5137),
                    piece("thistle", "Thistle", 200, 5138),
                    piece("reeds", "Reeds", 800, 5139),
                ],
            },
        ],
    },
    {
        id: "parlour",
        wire: 1,
        name: "Parlour",
        description: "Chairs, a fire and books on the monsters you've met.",
        cost: 500,
        chunk: [110, 0, 7],
        doors: ["west", "east", "south"],
        max: 3,
        slots: [
            {
                id: "chairs",
                name: "Chairs",
                spots: [4515, 4516, 4517],
                pieces: [
                    piece("crude", "Crude wooden chairs", 100, 6752),
                    piece("wooden", "Wooden chairs", 250, 6753),
                    piece("rocking", "Rocking chairs", 600, 6754),
                    piece("oak", "Oak chairs", 1_200, 6755),
                    piece("oak_armchair", "Oak armchairs", 3_000, 6756),
                    piece("teak_armchair", "Teak armchairs", 7_500, 6757),
                    piece("mahogany_armchair", "Mahogany armchairs", 20_000, 6758),
                ],
            },
            rug("rug", 4518, 4519, 4520),
            {
                id: "bookcases",
                name: "Bookcases",
                spots: [4521],
                pieces: BOOKCASES,
                use: "diary",
            },
            { id: "fireplace", name: "Fireplace", spots: [4523], pieces: FIREPLACES },
            { id: "curtains", name: "Curtains", spots: [4524], pieces: CURTAINS },
        ],
    },
    {
        id: "kitchen",
        wire: 2,
        name: "Kitchen",
        description: "Its stove cooks the feasts you lay in the dining room.",
        cost: 1_000,
        chunk: [110, 2, 7],
        doors: ["west", "south"],
        slots: [
            {
                id: "stove",
                name: "Stove",
                spots: [15398],
                use: "cook",
                pieces: [
                    piece("firepit", "Firepit", 200, 13528, graded(1)),
                    piece("hook", "Firepit with hook", 500, 13529, graded(1)),
                    piece("pot", "Firepit with pot", 1_000, 13531, graded(1)),
                    piece("small_oven", "Small oven", 4_000, 13533, graded(2)),
                    piece("large_oven", "Large oven", 8_000, 13536, graded(2)),
                    piece("range", "Steel range", 25_000, 13539, graded(3)),
                    piece("fancy_range", "Fancy range", 60_000, 13542, graded(3)),
                ],
            },
            {
                id: "shelves",
                name: "Shelves",
                spots: [15399, 15400],
                pieces: [
                    piece("wooden", "Wooden shelves", 150, 13545),
                    piece("oak", "Oak shelves", 1_000, 13549),
                    piece("teak", "Teak shelves", 6_000, 13553),
                ],
            },
            {
                id: "barrel",
                name: "Barrel",
                spots: [15401],
                pieces: [
                    piece("beer", "Beer barrel", 100, 13568),
                    piece("cider", "Cider barrel", 300, 13569),
                    piece("asgarnian", "Asgarnian ale", 1_000, 13570),
                    piece("greenman", "Greenman's ale", 2_500, 13571),
                    piece("dragon", "Dragon bitter", 5_000, 13572),
                    piece("chef", "Chef's Delight", 10_000, 13573),
                ],
            },
            {
                id: "basket",
                name: "Cat basket",
                spots: [15402],
                pieces: [
                    piece("blanket", "Cat blanket", 50, 13574),
                    piece("basket", "Cat basket", 300, 13575),
                    piece("cushioned", "Cushioned basket", 1_500, 13576),
                ],
            },
            {
                id: "larder",
                name: "Larder",
                spots: [15403],
                pieces: [
                    piece("wooden", "Wooden larder", 300, 13565),
                    piece("oak", "Oak larder", 2_000, 13566),
                    piece("teak", "Teak larder", 9_000, 13567),
                ],
            },
            {
                id: "sink",
                name: "Sink",
                spots: [15404],
                pieces: [
                    piece("drain", "Pump and drain", 200, 13559),
                    piece("tub", "Pump and tub", 1_000, 13561),
                    piece("sink", "Sink", 5_000, 13563),
                    // The joke of it all: the cache's own, and the dearest thing in the house
                    piece("gold", "Gold sink", 1_000_000, 42852),
                ],
            },
            {
                id: "table",
                name: "Table",
                spots: [15405],
                pieces: [
                    piece("wooden", "Kitchen table", 150, 13577),
                    piece("oak", "Oak kitchen table", 1_200, 13578),
                    piece("teak", "Teak kitchen table", 7_000, 13579),
                ],
            },
            {
                id: "spices",
                name: "Spice rack",
                spots: [37620],
                pieces: [piece("rack", "Spice rack", 3_000, 37621)],
            },
        ],
    },
    {
        id: "dining",
        wire: 3,
        name: "Dining room",
        description: "Lay a feast here: a bonus for your next few runs.",
        cost: 1_500,
        chunk: [110, 4, 7],
        doors: ["west", "east", "south"],
        slots: [
            {
                id: "table",
                name: "Table",
                spots: [15298],
                use: "feast",
                pieces: [
                    piece("wooden", "Wooden table", 300, 13293),
                    piece("oak", "Oak table", 1_200, 13294),
                    piece("carved_oak", "Carved oak table", 2_500, 13295),
                    piece("teak", "Teak table", 5_000, 13296),
                    piece("carved_teak", "Carved teak table", 9_000, 13297),
                    piece("mahogany", "Mahogany table", 20_000, 13298),
                    piece("opulent", "Opulent table", 60_000, 13299),
                ],
            },
            {
                id: "seats",
                name: "Seats",
                spots: [15299, 15300],
                pieces: [
                    piece("wooden", "Wooden benches", 200, 13300),
                    piece("oak", "Oak benches", 1_000, 13301),
                    piece("carved_oak", "Carved oak benches", 2_000, 13302),
                    piece("teak", "Teak benches", 4_500, 13303),
                    piece("carved_teak", "Carved teak benches", 8_000, 13304),
                    piece("mahogany", "Mahogany benches", 18_000, 13305),
                    piece("gilded", "Gilded benches", 50_000, 13306),
                ],
            },
            { id: "fireplace", name: "Fireplace", spots: [15301], pieces: FIREPLACES },
            { id: "curtains", name: "Curtains", spots: [15302], pieces: CURTAINS },
            {
                id: "decoration",
                name: "Wall decoration",
                spots: [15303],
                pieces: WALL_DECORATIONS,
            },
            {
                id: "bell",
                name: "Bell pull",
                spots: [15304],
                pieces: [
                    piece("rope", "Rope bell-pull", 100, 13307),
                    piece("plain", "Bell-pull", 1_000, 13308),
                    piece("posh", "Posh bell-pull", 7_500, 13309),
                ],
            },
        ],
    },
    {
        id: "bedroom",
        wire: 4,
        name: "Bedroom",
        description: "A good night's sleep is a comfort, and the wardrobe opens your Wardrobe.",
        cost: 2_500,
        chunk: [110, 6, 7],
        doors: ["west", "south"],
        max: 3,
        slots: [
            {
                id: "bed",
                name: "Bed",
                spots: [15260],
                comfort: "bed",
                pieces: [
                    piece("wooden", "Wooden bed", 500, 13148, graded(1)),
                    piece("oak", "Oak bed", 1_500, 13149, graded(1)),
                    piece("large_oak", "Large oak bed", 3_000, 13150, graded(1)),
                    piece("teak", "Teak bed", 10_000, 13151, graded(2)),
                    piece("large_teak", "Large teak bed", 20_000, 13152, graded(2)),
                    piece("poster", "Four-poster bed", 60_000, 13153, graded(3)),
                    piece("gilded", "Gilded four-poster", 120_000, 13154, graded(3)),
                ],
            },
            {
                id: "wardrobe",
                name: "Wardrobe",
                spots: [15261],
                use: "wardrobe",
                pieces: [
                    piece("shoe_box", "Shoe box", 100, 13155),
                    piece("oak_drawers", "Oak drawers", 600, 13156),
                    piece("oak", "Oak wardrobe", 1_200, 13157),
                    piece("teak_drawers", "Teak drawers", 3_000, 13158),
                    piece("teak", "Teak wardrobe", 6_000, 13159),
                    piece("mahogany", "Mahogany wardrobe", 15_000, 13160),
                    piece("gilded", "Gilded wardrobe", 45_000, 13161),
                ],
            },
            {
                id: "dresser",
                name: "Dresser",
                spots: [15262],
                pieces: [
                    piece("stand", "Shaving stand", 100, 13162),
                    piece("oak_stand", "Oak shaving stand", 600, 13163),
                    piece("oak", "Oak dresser", 1_200, 13164),
                    piece("teak", "Teak dresser", 3_000, 13165),
                    piece("fancy_teak", "Fancy teak dresser", 6_000, 13166),
                    piece("mahogany", "Mahogany dresser", 15_000, 13167),
                    piece("gilded", "Gilded dresser", 45_000, 13168),
                ],
            },
            { id: "curtains", name: "Curtains", spots: [15263], pieces: CURTAINS },
            rug("rug", 15264, 15265, 15266),
            { id: "fireplace", name: "Fireplace", spots: [15267], pieces: FIREPLACES },
            {
                id: "clock",
                name: "Clock",
                spots: [15268],
                pieces: [
                    piece("oak", "Oak clock", 1_500, 13169),
                    piece("teak", "Teak clock", 7_500, 13170),
                    piece("gilded", "Gilded clock", 40_000, 13171),
                ],
            },
        ],
    },
    {
        id: "workshop",
        wire: 5,
        name: "Workshop",
        description: "A workbench to see to your gear at, which is a comfort.",
        cost: 2_500,
        chunk: [110, 0, 5],
        doors: ["south", "north"],
        slots: [
            {
                id: "workbench",
                name: "Workbench",
                spots: [15439],
                comfort: "workbench",
                pieces: [
                    piece("wooden", "Wooden workbench", 750, 6791, graded(1)),
                    piece("oak", "Oak workbench", 3_000, 6792, graded(1)),
                    piece("steel", "Steel framed workbench", 15_000, 6793, graded(2)),
                    piece("vice", "Bench with vice", 35_000, 6794, graded(2)),
                    piece("lathe", "Bench with lathe", 90_000, 6795, graded(3)),
                ],
            },
            {
                id: "clockmaking",
                name: "Clockmaker's bench",
                spots: [15441],
                pieces: [
                    piece("one", "Crafting table", 500, 6796),
                    piece("two", "Crafting table with tools", 2_000, 6797),
                    piece("three", "Clockmaker's bench", 6_000, 6798),
                    piece("four", "Master's bench", 18_000, 6799),
                ],
            },
            {
                id: "tools",
                name: "Tool store",
                spots: [15443, 15444, 15445, 15446, 15447],
                pieces: [
                    piece("one", "Tool store", 500, { 15443: 6786 }),
                    piece("two", "Two tool stores", 1_500, { 15443: 6786, 15444: 6787 }),
                    piece("three", "Three tool stores", 4_000, {
                        15443: 6786,
                        15444: 6787,
                        15445: 6788,
                    }),
                    piece("four", "Four tool stores", 9_000, {
                        15443: 6786,
                        15444: 6787,
                        15445: 6788,
                        15446: 6789,
                    }),
                    piece("five", "Every tool there is", 20_000, {
                        15443: 6786,
                        15444: 6787,
                        15445: 6788,
                        15446: 6789,
                        15447: 6790,
                    }),
                ],
            },
            {
                id: "repair",
                name: "Repair stand",
                spots: [15448],
                pieces: [
                    piece("bench", "Repair bench", 1_000, 6800),
                    piece("whetstone", "Whetstone", 4_000, 6801),
                    piece("stand", "Armour repair stand", 12_000, 6802),
                ],
            },
            {
                id: "heraldry",
                name: "Heraldry",
                spots: [15450],
                pieces: [
                    piece("pluming", "Pluming stand", 1_500, 6803),
                    piece("painting", "Shield easel", 6_000, 6804),
                    piece("banner", "Banner easel", 18_000, 6805),
                ],
            },
        ],
    },
    {
        id: "skill_hall",
        wire: 6,
        name: "Skill hall",
        description: "Armour on show, and the heads of what you've beaten.",
        cost: 4_000,
        chunk: [110, 1, 6],
        doors: ["west", "north", "east", "south"],
        max: 2,
        slots: [
            rug("rug", 15377, 15378, 15379, 1.5),
            {
                id: "head",
                name: "Head trophy",
                spots: [15382],
                pieces: [
                    piece("cockatrice", "Mounted cockatrice", 3_000, 56117, {
                        needs: kills("cockatrice", 50),
                    }),
                    piece("basilisk", "Mounted basilisk", 6_000, 56120, {
                        needs: kills("basilisk", 50),
                    }),
                    piece("kurask", "Mounted kurask", 12_000, 56122, {
                        needs: kills("kurask", 50),
                    }),
                    piece("kq", "Kalphite Queen's head", 40_000, 56127, {
                        needs: kills("kalphite_queen_risen", 3),
                    }),
                    piece("kbd", "King Black Dragon's heads", 60_000, 56126, {
                        needs: kills("king_black_dragon", 3),
                    }),
                    piece("vorkath", "Vorkath's head", 90_000, 56128, {
                        needs: kills("vorkath", 5),
                    }),
                    piece("hydra", "Alchemical Hydra's heads", 120_000, 56129, {
                        needs: kills("alchemical_hydra", 5),
                    }),
                ],
            },
            {
                id: "fish",
                name: "Mounted fish",
                spots: [15383],
                pieces: [
                    piece("bass", "Mounted bass", 1_000, 56133),
                    piece("swordfish", "Mounted swordfish", 5_000, 56136),
                    piece("shark", "Mounted shark", 20_000, 56138),
                    piece("harpoonfish", "Mounted harpoonfish", 45_000, 56140),
                ],
            },
            {
                id: "armour",
                name: "Suit of armour",
                spots: [15384],
                pieces: [
                    piece("mithril", "Mithril armour", 1_500, 13491),
                    piece("adamant", "Adamant armour", 6_000, 13492),
                    piece("rune", "Rune armour", 25_000, 13493),
                ],
            },
            {
                id: "armour_2",
                name: "Castle Wars armour",
                spots: [15385],
                pieces: [
                    piece("red", "Red decorative armour", 2_500, 13494),
                    piece("white", "White decorative armour", 10_000, 13495),
                    piece("gold", "Gold decorative armour", 40_000, 13496),
                ],
            },
            {
                id: "runes",
                name: "Rune case",
                spots: [15386],
                pieces: [
                    piece("one", "Rune display case", 1_500, 13507),
                    piece("two", "Catalytic rune case", 6_000, 13508),
                    piece("three", "Every rune on show", 18_000, 13509),
                ],
            },
        ],
    },
    {
        id: "games",
        wire: 7,
        name: "Games room",
        description: "A round or two sharpens the mind. The game's a comfort.",
        cost: 5_000,
        chunk: [110, 5, 4],
        doors: ["west", "east", "south"],
        slots: [
            {
                id: "game",
                name: "Game",
                spots: [15342],
                comfort: "games",
                pieces: [
                    piece("jester", "Jacky Jester", 8_000, 13390, graded(1)),
                    piece("fairy", "Treasure hunt", 35_000, 13379, graded(2)),
                    piece("hangman", "Hangman", 95_000, 13404, graded(3)),
                ],
            },
            {
                id: "chest",
                name: "Prize chest",
                spots: [15343],
                pieces: [
                    piece("oak", "Oak prize chest", 1_500, 13385),
                    piece("teak", "Teak prize chest", 6_000, 13387),
                    piece("mahogany", "Mahogany prize chest", 25_000, 13389),
                ],
            },
            {
                id: "stone",
                name: "Attack stone",
                spots: [15344],
                pieces: [
                    piece("clay", "Clay attack stone", 1_000, 13392),
                    piece("limestone", "Limestone attack stone", 5_000, 13393),
                    piece("marble", "Marble attack stone", 20_000, 13394),
                ],
            },
            {
                id: "balance",
                name: "Elemental balance",
                spots: [15345],
                pieces: [
                    piece("one", "Lesser magical balance", 1_500, 13395),
                    piece("two", "Medium magical balance", 6_000, 13396),
                    piece("three", "Greater magical balance", 24_000, 13397),
                ],
            },
            {
                id: "ranging",
                name: "Ranging game",
                spots: [15346],
                pieces: [
                    piece("hoop", "Hoop and stick", 500, 13399),
                    piece("darts", "Dartboard", 3_000, 13401),
                    piece("archery", "Archery target", 12_000, 13403),
                ],
            },
        ],
    },
    {
        id: "combat",
        wire: 8,
        name: "Combat room",
        description: "Spar before you set out. The ring's a comfort.",
        cost: 7_500,
        chunk: [110, 3, 4],
        doors: ["west", "east", "south"],
        slots: [
            {
                id: "ring",
                name: "Ring",
                spots: [
                    15277, 15278, 15279, 15280, 15281, 15282, 15286, 15287, 15288, 15289, 15290,
                    15291, 15292, 15293, 15294, 15295,
                ],
                comfort: "ring",
                pieces: [
                    piece("boxing", "Boxing ring", 8_000, ring(13129, 13127, 13128, 13126), {
                        grade: 1,
                        iconLoc: 13129,
                    }),
                    piece("fencing", "Fencing ring", 35_000, ring(13133, 13136, 13135, 13134), {
                        grade: 2,
                        iconLoc: 13133,
                    }),
                    piece("combat", "Combat ring", 100_000, ring(13137, 13140, 13139, 13138), {
                        grade: 3,
                        iconLoc: 13137,
                    }),
                ],
            },
            {
                id: "rack",
                name: "Weapon rack",
                spots: [15296],
                pieces: [
                    piece("gloves", "Glove rack", 1_000, 13381),
                    piece("weapons", "Weapons rack", 5_000, 13382),
                    piece("extra", "Extra weapons rack", 18_000, 13383),
                ],
            },
            {
                id: "decoration",
                name: "Wall decoration",
                spots: [15297],
                pieces: WALL_DECORATIONS,
            },
            {
                id: "dummy",
                name: "Combat dummy",
                spots: [29335],
                pieces: [
                    piece("dummy", "Combat dummy", 5_000, 29336),
                    piece("undead", "Undead combat dummy", 20_000, 29337),
                ],
            },
        ],
    },
    {
        id: "quest_hall",
        wire: 9,
        name: "Quest hall",
        description: "Paintings, maps and relics of the adventures behind you.",
        cost: 7_500,
        chunk: [110, 5, 6],
        doors: ["west", "north", "east", "south"],
        max: 2,
        slots: [
            rug("rug", 15387, 15388, 15389, 1.5),
            {
                id: "portrait",
                name: "Portrait",
                spots: [15392],
                pieces: [
                    piece("arthur", "King Arthur", 1_000, 13510),
                    piece("elena", "Elena", 4_000, 13511),
                    piece("dwarf", "Giant Dwarf", 9_000, 13512),
                    piece("miscellanians", "Miscellanians", 20_000, 13513),
                ],
            },
            {
                id: "landscape",
                name: "Landscape",
                spots: [15393],
                pieces: [
                    piece("lumbridge", "Lumbridge", 1_000, 13517, { needs: beat("lumbridge") }),
                    piece("desert", "The desert", 4_000, 13514, { needs: beat("desert") }),
                    piece("karamja", "Karamja", 8_000, 13516, { needs: beat("karamja") }),
                    piece("morytania", "Morytania", 15_000, 13518, { needs: beat("morytania") }),
                    piece("isafdar", "Isafdar", 30_000, 13515, { needs: beat("prifddinas") }),
                ],
            },
            {
                id: "guild",
                name: "Guild trophy",
                spots: [15394],
                pieces: [
                    piece("shield", "Anti-dragon shield", 3_000, 13522),
                    piece("glory", "Amulet of glory", 15_000, 13523),
                    piece("cape", "Cape of legends", 50_000, 13524, { needs: maps(8) }),
                    piece("mythical", "Mythical cape", 150_000, 31986, { needs: maps(12) }),
                ],
            },
            {
                id: "sword",
                name: "Sword",
                spots: [15395],
                pieces: [
                    piece("silverlight", "Silverlight", 3_000, 13519),
                    piece("excalibur", "Excalibur", 12_000, 13521),
                    piece("darklight", "Darklight", 40_000, 13520),
                ],
            },
            {
                id: "map",
                name: "Map",
                spots: [15396],
                use: "maps",
                pieces: [
                    piece("small", "Small map", 1_500, 13525),
                    piece("medium", "Medium map", 6_000, 13526),
                    piece("large", "Large map", 25_000, 13527),
                ],
            },
            {
                id: "bookcase",
                name: "Bookcase",
                spots: [15397],
                pieces: BOOKCASES,
                use: "diary",
            },
        ],
    },
    {
        id: "menagerie",
        wire: 10,
        name: "Menagerie",
        description: "The pets you've found live here. Good company's a comfort.",
        cost: 10_000,
        chunk: [110, 7, 0],
        doors: ["west", "north", "east", "south"],
        outdoors: true,
        slots: [
            {
                id: "house",
                name: "Pet house",
                spots: [26296],
                comfort: "menagerie",
                pieces: [
                    piece("oak", "Oak house", 5_000, 26297, graded(1)),
                    piece("teak", "Teak house", 15_000, 26298, graded(1)),
                    piece("mahogany", "Mahogany house", 35_000, 26299, graded(2)),
                    piece("consecrated", "Consecrated house", 90_000, 26830, graded(3)),
                    piece("desecrated", "Desecrated house", 90_000, 26831, graded(3)),
                    piece("nature", "Nature house", 90_000, 26832, graded(3)),
                ],
            },
            {
                id: "habitat",
                name: "Habitat",
                spots: [26833, 26839, 26845, 26851],
                pieces: [
                    habitat("grassland", "Grassland", 5_000, 0),
                    habitat("forest", "Forest", 10_000, 1),
                    habitat("desert", "Desert", 10_000, 2),
                    habitat("polar", "Polar", 20_000, 3),
                    habitat("volcanic", "Volcanic", 30_000, 4),
                ],
            },
            {
                id: "post",
                name: "Scratching post",
                spots: [26857],
                pieces: [
                    piece("oak", "Oak scratching post", 1_000, 26858),
                    piece("teak", "Teak scratching post", 5_000, 26859),
                    piece("mahogany", "Mahogany scratching post", 20_000, 26860),
                ],
            },
            {
                id: "arena",
                name: "Pet arena",
                spots: [26861, 26865],
                pieces: [
                    piece("simple", "Simple arena", 5_000, arena(26862), { iconLoc: 26862 }),
                    piece("advanced", "Advanced arena", 20_000, arena(26863), { iconLoc: 26863 }),
                    piece("glorious", "Glorious arena", 60_000, arena(26864), { iconLoc: 26864 }),
                ],
            },
            {
                id: "list",
                name: "Pet list",
                spots: [26867],
                use: "log",
                pieces: [piece("list", "Pet list", 2_000, 26868)],
            },
            {
                id: "feeder",
                name: "Pet feeder",
                spots: [26869],
                pieces: [
                    piece("oak", "Oak feeder", 1_500, 26870),
                    piece("teak", "Teak feeder", 7_500, 26871),
                    piece("mahogany", "Mahogany feeder", 25_000, 26872),
                ],
            },
        ],
    },
    {
        id: "study",
        wire: 11,
        name: "Study",
        description: "Read up before a run. The lectern's a comfort.",
        cost: 10_000,
        chunk: [110, 4, 5],
        doors: ["west", "east", "south"],
        slots: [
            {
                id: "lectern",
                name: "Lectern",
                spots: [15420],
                comfort: "lectern",
                pieces: [
                    piece("oak", "Oak lectern", 5_000, 13642, graded(1)),
                    piece("eagle", "Eagle lectern", 10_000, 13643, graded(1)),
                    piece("demon", "Demon lectern", 10_000, 13644, graded(1)),
                    piece("teak_eagle", "Teak eagle lectern", 35_000, 13645, graded(2)),
                    piece("teak_demon", "Teak demon lectern", 35_000, 13646, graded(2)),
                    piece("mahogany_eagle", "Mahogany eagle lectern", 110_000, 13647, graded(3)),
                    piece("mahogany_demon", "Mahogany demon lectern", 110_000, 13648, graded(3)),
                    piece("marble", "Marble lectern", 200_000, 37349, graded(3)),
                ],
            },
            {
                id: "globe",
                name: "Globe",
                spots: [15421],
                pieces: [
                    piece("globe", "Globe", 2_500, 13649),
                    piece("ornamental", "Ornamental globe", 7_500, 13650),
                    piece("lunar", "Lunar globe", 15_000, 13651),
                    piece("celestial", "Celestial globe", 25_000, 13652),
                    piece("armillary", "Armillary sphere", 45_000, 13653),
                    piece("small_orrery", "Small orrery", 80_000, 13654),
                    piece("large_orrery", "Large orrery", 150_000, 13655),
                ],
            },
            {
                id: "ball",
                name: "Crystal ball",
                spots: [15422],
                pieces: [
                    piece("ball", "Crystal ball", 5_000, 13659),
                    piece("sphere", "Elemental sphere", 20_000, 13660),
                    piece("power", "Crystal of power", 70_000, 13661),
                ],
            },
            {
                id: "charts",
                name: "Wall charts",
                spots: [15423],
                pieces: [
                    piece("alchemical", "Alchemical charts", 1_500, 13662),
                    piece("astronomical", "Astronomical charts", 6_000, 13663),
                    piece("infernal", "Infernal charts", 25_000, 13664),
                ],
            },
            {
                id: "telescope",
                name: "Telescope",
                spots: [15424],
                pieces: [
                    piece("oak", "Oak telescope", 2_000, 13656),
                    piece("teak", "Teak telescope", 9_000, 13657),
                    piece("mahogany", "Mahogany telescope", 35_000, 13658),
                ],
            },
            {
                id: "bookcases",
                name: "Bookcases",
                spots: [15425],
                pieces: BOOKCASES,
                use: "diary",
            },
        ],
    },
    {
        id: "costume",
        wire: 12,
        name: "Costume room",
        description: "Everything you own to wear, put away properly.",
        cost: 12_500,
        chunk: [110, 6, 1],
        doors: ["south"],
        slots: [
            {
                id: "wardrobe",
                name: "Magic wardrobe",
                spots: [18811],
                use: "wardrobe",
                pieces: [
                    piece("oak", "Oak magic wardrobe", 3_000, 18784),
                    piece("carved_oak", "Carved oak magic wardrobe", 6_000, 18786),
                    piece("teak", "Teak magic wardrobe", 12_000, 18788),
                    piece("carved_teak", "Carved teak magic wardrobe", 20_000, 18790),
                    piece("mahogany", "Mahogany magic wardrobe", 40_000, 18792),
                    piece("gilded", "Gilded magic wardrobe", 80_000, 18794),
                    piece("marble", "Marble magic wardrobe", 150_000, 18796),
                ],
            },
            {
                id: "capes",
                name: "Cape rack",
                spots: [18810],
                pieces: [
                    piece("oak", "Oak cape rack", 2_000, 18766),
                    piece("teak", "Teak cape rack", 6_000, 18767),
                    piece("mahogany", "Mahogany cape rack", 15_000, 18768),
                    piece("gilded", "Gilded cape rack", 35_000, 18769),
                    piece("marble", "Marble cape rack", 70_000, 18770),
                    piece("magic", "Magic cape rack", 120_000, 18771),
                ],
            },
            {
                id: "toys",
                name: "Toy box",
                spots: [18812],
                pieces: [
                    piece("oak", "Oak toy box", 2_000, 18798),
                    piece("teak", "Teak toy box", 9_000, 18800),
                    piece("mahogany", "Mahogany toy box", 30_000, 18802),
                ],
            },
            {
                id: "treasure",
                name: "Treasure chest",
                spots: [18813],
                use: "cards",
                pieces: [
                    piece("oak", "Oak treasure chest", 3_000, 18804),
                    piece("teak", "Teak treasure chest", 12_000, 18806),
                    piece("mahogany", "Mahogany treasure chest", 45_000, 18808),
                ],
            },
            {
                id: "fancy",
                name: "Fancy dress box",
                spots: [18814],
                pieces: [
                    piece("oak", "Oak fancy dress box", 2_000, 18772),
                    piece("teak", "Teak fancy dress box", 9_000, 18774),
                    piece("mahogany", "Mahogany fancy dress box", 30_000, 18776),
                ],
            },
            {
                id: "case",
                name: "Armour case",
                spots: [18815],
                pieces: [
                    piece("oak", "Oak armour case", 2_000, 18778),
                    piece("teak", "Teak armour case", 9_000, 18780),
                    piece("mahogany", "Mahogany armour case", 30_000, 18782),
                ],
            },
        ],
    },
    {
        id: "chapel",
        wire: 13,
        name: "Chapel",
        description: "Pray at your own altar, which is a comfort.",
        cost: 15_000,
        chunk: [110, 2, 5],
        doors: ["west", "south"],
        slots: [
            {
                id: "altar",
                name: "Altar",
                spots: [15270],
                comfort: "altar",
                pieces: [
                    piece("oak", "Oak altar", 5_000, 13179, graded(1)),
                    piece("teak", "Teak altar", 10_000, 13182, graded(1)),
                    piece("cloth", "Cloth-covered altar", 20_000, 13185, graded(1)),
                    piece("mahogany", "Mahogany altar", 40_000, 13188, graded(2)),
                    piece("limestone", "Limestone altar", 60_000, 13191, graded(2)),
                    piece("marble", "Marble altar", 100_000, 13194, graded(3)),
                    piece("gilded", "Gilded altar", 180_000, 13197, graded(3)),
                    piece("gilded_zamorak", "Gilded altar of Zamorak", 180_000, 13198, graded(3)),
                    piece("gilded_guthix", "Gilded altar of Guthix", 180_000, 13199, graded(3)),
                ],
            },
            {
                id: "icon",
                name: "Icon",
                spots: [15269],
                pieces: [
                    piece("saradomin", "Symbol of Saradomin", 2_000, 13172),
                    piece("zamorak", "Symbol of Zamorak", 2_000, 13173),
                    piece("guthix", "Symbol of Guthix", 2_000, 13174),
                    piece("icon_saradomin", "Icon of Saradomin", 15_000, 13175),
                    piece("icon_zamorak", "Icon of Zamorak", 15_000, 13176),
                    piece("icon_guthix", "Icon of Guthix", 15_000, 13177),
                    piece("bob", "Icon of Bob", 99_000, 13178),
                ],
            },
            {
                id: "lamps",
                name: "Lamps",
                spots: [15271],
                pieces: [
                    piece("steel", "Steel torches", 500, 13201),
                    piece("wooden", "Wooden torches", 1_000, 13203),
                    piece("steel_candles", "Steel candlesticks", 2_500, 13205),
                    piece("gold_candles", "Gold candlesticks", 6_000, 13207),
                    piece("oak_burner", "Incense burners", 12_000, 13209),
                    piece("mahogany_burner", "Mahogany burners", 25_000, 13211),
                    piece("marble_burner", "Marble burners", 60_000, 13213),
                ],
            },
            {
                id: "rug",
                name: "Rug",
                spots: [15273, 15274],
                pieces: [
                    piece("carpet", "Brown rug", 1_000, { 15273: 6760, 15274: 6759 }),
                    piece("red", "Red rug", 5_000, { 15273: 6763, 15274: 6762 }),
                    piece("opulent", "Opulent rug", 20_000, { 15273: 6766, 15274: 6765 }),
                ],
            },
            {
                id: "statues",
                name: "Statues",
                spots: [15275],
                pieces: [
                    piece("small", "Small statues", 4_000, 13271),
                    piece("medium", "Medium statues", 15_000, 13275),
                    piece("large", "Large statues", 50_000, 13279),
                ],
            },
            {
                id: "music",
                name: "Music",
                spots: [15276],
                pieces: [
                    piece("chimes", "Windchimes", 2_000, 13214),
                    piece("bells", "Bells", 10_000, 13215),
                    piece("organ", "Organ", 50_000, 13216),
                ],
            },
        ],
    },
    {
        id: "portal_chamber",
        wire: 14,
        name: "Portal chamber",
        description: "Three portals to the places you've been.",
        cost: 20_000,
        chunk: [110, 1, 4],
        doors: ["south"],
        max: 2,
        slots: [
            { id: "portal", name: "West portal", spots: [15406], use: "maps", pieces: portals() },
            {
                id: "portal_2",
                name: "North portal",
                spots: [15407],
                use: "maps",
                pieces: portals(),
            },
            { id: "portal_3", name: "East portal", spots: [15408], use: "maps", pieces: portals() },
            {
                id: "centre",
                name: "Centrepiece",
                spots: [15409],
                pieces: [
                    piece("focus", "Teleport focus", 5_000, 13640),
                    piece("greater", "Greater focus", 20_000, 13641),
                    piece("scrying", "Scrying pool", 75_000, 13639),
                ],
            },
        ],
    },
    {
        id: "formal_garden",
        wire: 15,
        name: "Formal garden",
        description: "Hedges, fences and flowers, all in their place.",
        cost: 10_000,
        chunk: [110, 2, 1],
        doors: ["west", "north", "east", "south"],
        outdoors: true,
        max: 4,
        slots: [
            {
                id: "centre",
                name: "Centrepiece",
                spots: [15368],
                pieces: [
                    piece("gazebo", "Gazebo", 12_000, 6748),
                    piece("fountain", "Small fountain", 6_000, 6749),
                    piece("large_fountain", "Large fountain", 25_000, 6750),
                    piece("ornamental", "Posh fountain", 60_000, 6751),
                ],
            },
            {
                id: "fence",
                name: "Fence",
                spots: [15369],
                pieces: [
                    piece("stones", "Boundary stones", 500, 5152),
                    piece("wooden", "Wooden fence", 1_500, 5153),
                    piece("wall", "Stone wall", 5_000, 5154),
                    piece("railings", "Iron railings", 12_000, 5155),
                    piece("picket", "Picket fence", 20_000, 5631),
                    piece("garden", "Garden fence", 35_000, 5632),
                    piece("marble", "Marble wall", 75_000, 5907),
                ],
            },
            {
                id: "hedge",
                name: "Hedge",
                spots: [15370, 15371, 15372],
                pieces: [
                    hedge("thorny", "Thorny hedge", 1_000, 6727),
                    hedge("nice", "Nice hedge", 3_000, 6730),
                    hedge("box", "Small box hedge", 6_000, 6733),
                    hedge("topiary", "Topiary hedge", 12_000, 6736),
                    hedge("fancy", "Fancy hedge", 20_000, 6739),
                    hedge("tall_fancy", "Tall fancy hedge", 35_000, 6742),
                    hedge("tall_box", "Tall box hedge", 60_000, 6745),
                ],
            },
            {
                id: "tall_flowers",
                name: "Tall flowers",
                spots: [15373],
                pieces: [
                    piece("sunflower", "Sunflowers", 500, 5146),
                    piece("marigolds", "Marigolds", 2_000, 5147),
                    piece("roses", "Roses", 8_000, 5148),
                ],
            },
            {
                id: "tall_flowers_2",
                name: "More tall flowers",
                spots: [15374],
                pieces: [
                    piece("rosemary", "Rosemary", 500, 5143),
                    piece("daffodils", "Daffodils", 2_000, 5144),
                    piece("bluebells", "Bluebells", 8_000, 5145),
                ],
            },
            {
                id: "flowers",
                name: "Flowers",
                spots: [15375],
                pieces: [
                    piece("sunflower", "Small sunflowers", 300, 5149),
                    piece("marigolds", "Small marigolds", 1_200, 5150),
                    piece("roses", "Small roses", 5_000, 5151),
                ],
            },
            {
                id: "flowers_2",
                name: "More flowers",
                spots: [15376],
                pieces: [
                    piece("rosemary", "Small rosemary", 300, 5140),
                    piece("daffodils", "Small daffodils", 1_200, 5141),
                    piece("bluebells", "Small bluebells", 5_000, 5142),
                ],
            },
        ],
    },
    {
        id: "throne",
        wire: 16,
        name: "Throne room",
        description: "Sit in state. Bosses fear whoever sits on that throne: it's a comfort.",
        cost: 50_000,
        chunk: [110, 6, 5],
        doors: ["south"],
        slots: [
            {
                id: "throne",
                name: "Thrones",
                spots: [15426],
                comfort: "throne",
                pieces: [
                    piece("oak", "Oak thrones", 15_000, 13665, graded(1)),
                    piece("teak", "Teak thrones", 30_000, 13666, graded(1)),
                    piece("mahogany", "Mahogany thrones", 60_000, 13667, graded(2)),
                    piece("gilded", "Gilded thrones", 100_000, 13668, graded(2)),
                    piece("skeleton", "Skeleton thrones", 180_000, 13669, graded(3)),
                    piece("crystal", "Crystal thrones", 300_000, 13670, graded(3)),
                    piece("demonic", "Demonic thrones", 500_000, 13671, graded(3)),
                ],
            },
            {
                id: "floor",
                name: "Floor",
                // One in each building style
                spots: [15427, 15428, 15429, 15430, 15431, 15432, 27071],
                pieces: [
                    piece("timber", "Timber floor", 2_000, 13689),
                    piece("dark", "Dark timber floor", 6_000, 13688),
                    piece("slatted", "Slatted floor", 15_000, 13687),
                    piece("sandstone", "Sandstone floor", 30_000, 13685),
                    piece("leaded", "Leaded floor", 50_000, 13684),
                    piece("marble", "Marble floor", 80_000, 13686),
                ],
            },
            {
                id: "decoration",
                name: "Wall decoration",
                spots: [15434],
                pieces: WALL_DECORATIONS,
            },
            {
                id: "lever",
                name: "Lever",
                spots: [15435],
                pieces: [
                    piece("oak", "Oak lever", 5_000, 13672),
                    piece("teak", "Teak lever", 20_000, 13673),
                    piece("mahogany", "Mahogany lever", 60_000, 13674),
                ],
            },
            {
                id: "seats",
                name: "Seats",
                spots: [15436, 15437],
                pieces: [
                    piece("carved_teak", "Carved teak benches", 10_000, 13694),
                    piece("mahogany", "Mahogany benches", 25_000, 13695),
                    piece("gilded", "Gilded benches", 75_000, 13696),
                ],
            },
            {
                id: "trapdoor",
                name: "Trapdoor",
                spots: [15438],
                pieces: [
                    piece("oak", "Oak trapdoor", 5_000, 13675),
                    piece("teak", "Teak trapdoor", 20_000, 13676),
                    piece("mahogany", "Mahogany trapdoor", 60_000, 13677),
                ],
            },
        ],
    },
    {
        id: "nexus",
        wire: 17,
        name: "Portal nexus",
        description: "Every portal in one. Travelling light's a comfort.",
        cost: 60_000,
        chunk: [111, 3, 0],
        doors: ["west", "north", "east", "south"],
        slots: [
            {
                id: "nexus",
                name: "Nexus",
                spots: [33346],
                comfort: "nexus",
                pieces: [
                    piece("marble", "Marble portal nexus", 25_000, 33408, graded(1)),
                    piece("gilded", "Gilded portal nexus", 60_000, 33409, graded(2)),
                    piece("crystalline", "Crystalline portal nexus", 160_000, 33410, graded(3)),
                ],
            },
            rug("rug", 33347, 33349, 33350, 2),
            { id: "curtains", name: "Curtains", spots: [33351], pieces: CURTAINS },
            {
                id: "amulet",
                name: "Xeric's talisman",
                spots: [33352],
                pieces: [piece("talisman", "Mounted Xeric's talisman", 25_000, 33419)],
            },
            {
                id: "amulet_2",
                name: "Digsite pendant",
                spots: [33353],
                pieces: [piece("pendant", "Mounted digsite pendant", 25_000, 33420)],
            },
        ],
    },
    {
        id: "league_hall",
        wire: 18,
        name: "Trophy hall",
        description: "Statues, banners and outfits, for whoever's done it all.",
        cost: 40_000,
        chunk: [111, 5, 0],
        doors: ["west", "east", "south"],
        slots: [
            {
                id: "pedestal",
                name: "West pedestal",
                spots: [41024],
                pieces: [
                    piece("oak", "Oak pedestal", 5_000, 41036),
                    piece("mahogany", "Mahogany pedestal", 25_000, 41051),
                ],
            },
            {
                id: "pedestal_2",
                name: "Middle pedestal",
                spots: [41025],
                pieces: [
                    piece("oak", "Oak pedestal", 5_000, 41042),
                    piece("mahogany", "Mahogany pedestal", 25_000, 41057),
                ],
            },
            {
                id: "pedestal_3",
                name: "East pedestal",
                spots: [41026],
                pieces: [
                    piece("oak", "Oak pedestal", 5_000, 41039),
                    piece("mahogany", "Mahogany pedestal", 25_000, 41058),
                ],
            },
            {
                id: "case",
                name: "Trophy case",
                spots: [41027],
                use: "log",
                pieces: [
                    piece("oak", "Oak trophy case", 10_000, 41155),
                    piece("mahogany", "Mahogany trophy case", 60_000, 41157),
                ],
            },
            {
                id: "banner",
                name: "Banner stand",
                spots: [41028],
                pieces: [
                    piece("banner", "Banner stand", 5_000, 41160),
                    piece("ornate", "Ornate banner stand", 40_000, 41163),
                ],
            },
            {
                id: "outfit",
                name: "Outfit stand",
                spots: [41029],
                pieces: [
                    piece("oak", "Oak outfit stand", 8_000, 41166),
                    piece("mahogany", "Mahogany outfit stand", 50_000, 41173),
                ],
            },
            {
                id: "statue",
                name: "Statue",
                spots: [41030],
                pieces: [
                    piece("statue", "Champion's statue", 20_000, 41179, { needs: maps(10) }),
                    piece("ornate", "Ornate champion's statue", 150_000, 41180, {
                        needs: beat("inferno"),
                    }),
                    piece("globe", "Trailblazer globe", 75_000, 41181),
                ],
            },
            {
                id: "rug",
                name: "Rug",
                spots: [41031, 41032, 41033],
                pieces: rugs(41031, 41032, 41033, 1.5),
            },
        ],
    },
    {
        id: "gallery",
        wire: 19,
        name: "Achievement gallery",
        description: "The lairs you've cleared, in miniature. The jewellery box is a comfort.",
        cost: 75_000,
        chunk: [111, 1, 0],
        doors: ["south", "north"],
        slots: [
            {
                id: "jewellery",
                name: "Jewellery box",
                spots: [29142],
                comfort: "jewellery",
                pieces: [
                    piece("basic", "Basic jewellery box", 20_000, 37492, graded(1)),
                    piece("fancy", "Fancy jewellery box", 60_000, 37501, graded(2)),
                    piece("ornate", "Ornate jewellery box", 150_000, 37520, graded(3)),
                ],
            },
            {
                id: "lair",
                name: "Boss lair",
                spots: [29143],
                pieces: [
                    piece("kq", "Kalphite Queen display", 40_000, 29160, {
                        needs: kills("kalphite_queen_risen", 5),
                    }),
                    piece("skotizo", "Skotizo display", 60_000, 29163, {
                        needs: kills("skotizo", 5),
                    }),
                    piece("sarachnis", "Sarachnis display", 60_000, 34833, {
                        needs: kills("sarachnis", 5),
                    }),
                    piece("zulrah", "Zulrah display", 80_000, 29159, {
                        needs: kills("zulrah", 5),
                    }),
                    piece("vorkath", "Vorkath display", 100_000, 31978, {
                        needs: kills("vorkath", 10),
                    }),
                    piece("hydra", "Alchemical Hydra display", 140_000, 34653, {
                        needs: kills("alchemical_hydra", 10),
                    }),
                    piece("nightmare", "Nightmare display", 250_000, 37629, {
                        needs: beat("phosani"),
                    }),
                ],
            },
            {
                id: "display",
                name: "Mounted display",
                spots: [29144],
                pieces: [
                    piece("emblem", "Mounted emblem", 15_000, 29164),
                    piece("coins", "Mounted coins", 100_000, 29165),
                    piece("fire", "Mounted fire cape", 60_000, 29169, { needs: beat("karamja") }),
                    piece("quest", "Mounted quest cape", 80_000, 29178, { needs: maps(8) }),
                    piece("max", "Mounted max cape", 250_000, 29170, { needs: maps(12) }),
                ],
            },
            {
                id: "altar",
                name: "Altar",
                spots: [29140],
                pieces: [
                    piece("ancient", "Ancient altar", 50_000, 29147),
                    piece("lunar", "Lunar altar", 50_000, 29148),
                    piece("dark", "Dark altar", 50_000, 29149),
                    piece("occult", "Occult altar", 200_000, 31858),
                ],
            },
            {
                id: "log",
                name: "Adventure log",
                spots: [29141],
                use: "log",
                pieces: [
                    piece("mahogany", "Mahogany adventure log", 15_000, 29151),
                    piece("gilded", "Gilded adventure log", 50_000, 29152),
                    piece("marble", "Marble adventure log", 120_000, 29153),
                ],
            },
            {
                id: "quests",
                name: "Quest list",
                spots: [29145],
                pieces: [piece("list", "Quest list", 10_000, 29226)],
            },
        ],
    },
    {
        id: "superior_garden",
        wire: 20,
        name: "Superior garden",
        description: "The best garden there is. Its pool's a comfort.",
        cost: 75_000,
        chunk: [110, 5, 0],
        doors: ["west", "north", "east", "south"],
        outdoors: true,
        slots: [
            {
                id: "pool",
                name: "Pool",
                spots: [29122],
                comfort: "pool",
                pieces: [
                    piece("restoration", "Pool of restoration", 20_000, 29237, graded(1)),
                    piece("revitalisation", "Pool of revitalisation", 35_000, 29238, graded(1)),
                    piece("rejuvenation", "Pool of rejuvenation", 70_000, 29239, graded(2)),
                    piece("fancy", "Fancy pool", 120_000, 29240, graded(2)),
                    piece("ornate", "Ornate pool", 250_000, 29241, graded(3)),
                ],
            },
            {
                id: "teleport",
                name: "Teleport",
                spots: [29120],
                use: "maps",
                pieces: [
                    piece("spirit", "Spirit tree", 40_000, 29227),
                    piece("obelisk", "Obelisk", 60_000, 31554),
                    piece("fairy", "Fairy ring", 80_000, 29228),
                    piece("both", "Spiritual fairy tree", 200_000, 29229),
                ],
            },
            {
                id: "topiary",
                name: "Topiary",
                spots: [29121],
                pieces: [
                    piece("bush", "Topiary bush", 10_000, 29230),
                    piece("kq", "Kalphite Queen topiary", 40_000, 29233, {
                        needs: kills("kalphite_queen_risen", 3),
                    }),
                    piece("skotizo", "Skotizo topiary", 50_000, 29236, {
                        needs: kills("skotizo", 3),
                    }),
                    piece("zulrah", "Zulrah topiary", 60_000, 29232, {
                        needs: kills("zulrah", 3),
                    }),
                ],
            },
            {
                id: "theme",
                name: "Theme",
                spots: [29123, 29124, 29125, 29126, 29127, 29128, 29129, 29130],
                pieces: [
                    piece(
                        "zen",
                        "Zen garden",
                        40_000,
                        theme(29242, 29243, 29244, 29245, 29245, 29245, 29246, 29247),
                        { iconLoc: 29247 },
                    ),
                    piece(
                        "otherworldly",
                        "Otherworldly garden",
                        90_000,
                        theme(29248, 29249, 29250, 29251, 29251, 29251, 29252, 29253),
                        { iconLoc: 29253 },
                    ),
                    piece(
                        "volcanic",
                        "Volcanic garden",
                        160_000,
                        theme(29254, 29255, 29256, 29257, 29258, 29259, 29260, 29261),
                        { iconLoc: 29261 },
                    ),
                ],
            },
            {
                id: "fence",
                name: "Fence",
                spots: [29131, 29132, 29133],
                pieces: [
                    piece("redwood", "Redwood fence", 30_000, {
                        29131: 29262,
                        29132: 29263,
                        29133: 29264,
                    }),
                    piece("obsidian", "Obsidian fence", 90_000, {
                        29131: 29267,
                        29132: 29268,
                        29133: 29269,
                    }),
                ],
            },
            {
                id: "seats",
                name: "Benches",
                spots: [29136, 29137, 29138, 29139],
                pieces: [
                    benches("teak", "Teak garden benches", 10_000, 29270, 29271),
                    benches("gnome", "Gnome benches", 25_000, 29272, 29273),
                    benches("marble", "Marble benches", 60_000, 29274, 29275),
                    benches("obsidian", "Obsidian benches", 120_000, 29276, 29277),
                ],
            },
        ],
    },
];

// ---- Pieces in parts ----

// The ring's ropes, which are stepped through rather than climbed: on the floor plan it's most of
// the room
function ring(ropes: number, middle: number, edge: number, corner: number): Record<number, number> {
    const rope = WALKABLE_LOCS + ropes;
    return {
        15277: rope,
        15278: rope,
        15279: rope,
        15280: rope,
        15281: rope,
        15282: rope,
        15286: rope,
        15287: rope,
        15288: edge,
        15291: edge,
        15293: edge,
        15289: corner,
        15290: corner,
        15294: corner,
        15295: corner,
        15292: middle,
    };
}

function arena(fence: number): Record<number, number> {
    return { 26861: WALKABLE_LOCS + fence, 26865: 26866 };
}

// The five habitats go in the cache's order: grassland, forest, desert, polar, volcanic
function habitat(id: string, name: string, cost: number, kind: number): HousePieceDef {
    return piece(
        id,
        name,
        cost,
        {
            26833: 26834 + kind,
            26839: 26840 + kind,
            26845: 26846 + kind,
            26851: 26852 + kind,
        },
        { iconLoc: 26834 + kind },
    );
}

// A hedge's end, middle and corner follow one another
function hedge(id: string, name: string, cost: number, first: number): HousePieceDef {
    return piece(id, name, cost, { 15370: first, 15371: first + 1, 15372: first + 2 });
}

function theme(...locs: number[]): Record<number, number> {
    return Object.fromEntries(locs.map((loc, i) => [29123 + i, loc]));
}

function benches(id: string, name: string, cost: number, left: number, right: number) {
    return piece(id, name, cost, { 29136: left, 29137: right, 29138: left, 29139: right });
}

// The marble frames' portals, by where they go. Each needs its map beaten, if the game has one.
function portals(): HousePieceDef[] {
    return [
        piece("varrock", "Varrock portal", 4_000, 33104),
        piece("lumbridge", "Lumbridge portal", 4_000, 13630, { needs: beat("lumbridge") }),
        piece("falador", "Falador portal", 6_000, 13631),
        piece("camelot", "Camelot portal", 6_000, 33106),
        piece("ardougne", "Ardougne portal", 8_000, 13633),
        piece("yanille", "Yanille portal", 8_000, 33108),
        piece("kharyrll", "Kharyrll portal", 15_000, 29354, { needs: beat("morytania") }),
        piece("lunar", "Lunar Isle portal", 20_000, 29355),
        piece("waterbirth", "Waterbirth Island portal", 25_000, 29358, {
            needs: beat("fremennik"),
        }),
        piece("kourend", "Kourend portal", 25_000, 29361, { needs: beat("kourend") }),
        piece("barrows", "Barrows portal", 40_000, 37615, { needs: beat("barrows") }),
    ];
}

export const HOUSE_ROOM_BY_ID: ReadonlyMap<string, HouseRoomDef> = new Map(
    HOUSE_ROOMS.map((room) => [room.id, room]),
);

export const HOUSE_ROOM_BY_WIRE: ReadonlyMap<number, HouseRoomDef> = new Map(
    HOUSE_ROOMS.map((room) => [room.wire, room]),
);

// Every loc a house can be built of, bar its rooms' own walls and floors: what the slim cache keeps
export function getHouseLocIds(): number[] {
    const ids = new Set<number>();
    for (const room of HOUSE_ROOMS) {
        for (const slot of room.slots) {
            for (const { locs, iconLoc } of slot.pieces) {
                for (const id of typeof locs === "number" ? [locs] : Object.values(locs)) {
                    ids.add(id);
                }
                if (iconLoc !== undefined) {
                    ids.add(iconLoc);
                }
            }
        }
    }
    return [...ids];
}

// ---- For the shop's lists ----

// The scenery a piece is drawn as in a list
export function getPieceIconLoc({ iconLoc, locs }: HousePieceDef): number {
    return iconLoc ?? (typeof locs === "number" ? locs : Object.values(locs)[0]);
}

// The piece each room's known by on the plan: its slot, and the piece in it
const ROOM_ICONS: Readonly<Record<string, readonly [slot: string, piece: string]>> = {
    garden: ["centre", "fountain"],
    parlour: ["chairs", "mahogany_armchair"],
    kitchen: ["stove", "range"],
    dining: ["table", "teak"],
    bedroom: ["bed", "teak"],
    workshop: ["workbench", "vice"],
    skill_hall: ["armour", "rune"],
    games: ["game", "fairy"],
    combat: ["rack", "weapons"],
    quest_hall: ["landscape", "karamja"],
    menagerie: ["house", "mahogany"],
    study: ["globe", "armillary"],
    costume: ["wardrobe", "mahogany"],
    chapel: ["altar", "gilded"],
    portal_chamber: ["portal", "varrock"],
    formal_garden: ["flowers", "roses"],
    throne: ["throne", "gilded"],
    nexus: ["nexus", "gilded"],
    league_hall: ["pedestal", "mahogany"],
    gallery: ["jewellery", "ornate"],
    superior_garden: ["pool", "ornate"],
};

export function getRoomIconLoc(room: HouseRoomDef): number {
    const [slotId, pieceId] = ROOM_ICONS[room.id] ?? [];
    const slot = room.slots.find(({ id }) => id === slotId) ?? room.slots[0];
    return getPieceIconLoc(slot.pieces.find(({ id }) => id === pieceId) ?? slot.pieces[0]);
}

// Where a comfort comes from: the room, and the slot in it
export function getComfortSlot(
    id: HouseComfortId,
): { room: HouseRoomDef; slot: HouseSlotDef } | undefined {
    for (const room of HOUSE_ROOMS) {
        const slot = room.slots.find(({ comfort }) => comfort === id);
        if (slot) {
            return { room, slot };
        }
    }
    return undefined;
}
