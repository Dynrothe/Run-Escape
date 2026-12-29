import { WALKABLE_LOCS } from "../../rs/config/loctype/LocOverrides";
import type { HouseGroupDef, HouseKindDef, HouseNeed, HousePart, HousePieceDef } from "./house";

// The player-owned house's furniture: kinds of thing, each with the pieces that come of it, from the
// cheapest up. Every piece of a kind takes the same room, so one can be swapped for another where
// it stands. Any of them can go in any room (core/housePlacing.ts has the rules), once one of the
// rooms it comes with has been bought. scripts/cache/check-house.ts holds every one to the cache.
//
// A kind goes in a house code by its place in this list, and a piece by its place in its kind's, so
// add at the end of one, and never reorder or remove (houseCode.test.ts holds them to that).

type PieceExtra = Partial<Pick<HousePieceDef, "needs" | "grade" | "iconLoc">>;

// cost is for one of it, or a tile of what's laid by the tile (a rug, a floor, a fence, a hedge)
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

// ---- Furniture of several locs, as OSRS lays them out ----

// "part type rotation x,y size; ...": which of the piece's locs, and where it goes from the set's
// south-west corner, unturned. One tile a side, unless it says.
function parts(text: string): HousePart[] {
    return text.split(";").map((one) => {
        const [part, type, rotation, x, y, size = 1] = one.trim().split(/[ ,]/).map(Number);
        return { part, type, rotation, x, y, size };
    });
}

// Its ropes, and its mats: the edges, the corners and the middle. The ropes are walked through, as
// the cache's own only open for a fight.
const RING = parts(`
    0 0 2 0,1; 0 0 2 0,2; 0 0 2 0,3; 0 0 1 1,0; 0 0 1 2,0; 0 0 1 3,0; 0 0 0 5,2; 0 0 0 5,3;
    0 3 0 5,0; 0 3 1 0,0; 0 0 2 0,4; 0 0 3 1,5; 0 3 2 0,5; 0 3 3 5,5; 0 0 3 2,5; 0 0 3 3,5;
    0 0 3 4,5; 0 0 0 5,4; 0 0 1 4,0; 0 0 0 5,1; 1 22 1 2,4; 1 22 1 3,4; 2 22 2 4,4; 2 22 1 1,4;
    1 22 0 1,2; 1 22 0 1,3; 1 22 2 4,2; 1 22 2 4,3; 3 22 0 2,2; 3 22 0 2,3; 3 22 0 3,2; 3 22 0 3,3;
    1 22 3 2,1; 1 22 3 3,1; 2 22 0 1,1; 2 22 3 4,1
`);

// Its fence, and the mats in it
const PET_ARENA = parts(`
    0 3 1 0,0; 0 0 2 0,1; 0 0 2 0,2; 0 3 2 0,3; 0 0 1 1,0; 0 0 3 1,3; 0 3 0 2,0; 0 0 0 2,1;
    0 0 0 2,2; 0 3 3 2,3; 1 22 2 1,1; 1 22 0 1,2
`);

// The left half and the right
const BENCH = parts("0 10 2 1,0; 1 10 2 0,0");

// The water or whatever's in it, and the ground: inside, along the edges and in the corners. OSRS
// leaves the pet arena's two mats out of it, but here that can stand anywhere, or not at all.
const HABITAT = parts(`
    0 10 0 4,1 2; 1 22 0 1,1; 1 22 3 1,2; 1 22 0 1,3; 1 22 3 1,4; 1 22 0 1,5; 1 22 1 2,1; 1 22 2 2,4;
    1 22 1 2,2; 1 22 3 2,3;
    1 22 1 2,5; 1 22 2 3,1; 1 22 2 3,2; 1 22 1 3,3; 1 22 1 3,4; 1 22 2 3,5; 1 22 3 4,1; 1 22 0 4,2;
    1 22 2 4,3; 1 22 0 4,4; 1 22 3 4,5; 1 22 2 5,1; 1 22 1 5,2; 1 22 3 5,3; 1 22 3 5,4; 1 22 0 5,5;
    1 22 3 6,1; 1 22 1 6,2; 1 22 0 6,3; 1 22 2 6,4; 1 22 1 6,5; 2 22 3 0,1; 2 22 3 0,2; 2 22 3 0,3;
    2 22 3 0,4; 2 22 3 0,5; 2 22 2 1,0; 2 22 0 1,6; 2 22 2 2,0; 2 22 0 2,6; 2 22 2 3,0; 2 22 0 3,6;
    2 22 2 4,0; 2 22 0 4,6; 2 22 2 5,0; 2 22 0 5,6; 2 22 2 6,0; 2 22 0 6,6; 2 22 1 7,1; 2 22 1 7,2;
    2 22 1 7,3; 2 22 1 7,4; 2 22 1 7,5; 3 22 3 0,0; 3 22 0 0,6; 3 22 2 7,0; 3 22 1 7,6
`);

// Its grass or the like: the outer corners, the corners round the middle, and the edges. Then the
// path through it: three straight stretches in turn, and its corners. Last, what stands in it.
const THEME = parts(`
    0 22 2 0,0; 0 22 3 0,7; 0 22 1 7,0; 0 22 0 7,7; 1 22 0 2,2; 1 22 1 2,5; 1 22 3 5,2; 1 22 2 5,5;
    2 22 3 0,1; 2 22 3 0,2; 2 22 3 0,3; 2 22 3 0,4; 2 22 3 0,5; 2 22 3 0,6; 2 22 2 1,0; 2 22 0 1,7;
    2 22 2 2,0; 2 22 1 2,3; 2 22 1 2,4; 2 22 0 2,7; 2 22 2 3,0; 2 22 0 3,2; 2 22 2 3,5; 2 22 0 3,7;
    2 22 2 4,0; 2 22 0 4,2; 2 22 2 4,5; 2 22 0 4,7; 2 22 2 5,0; 2 22 3 5,3; 2 22 3 5,4; 2 22 0 5,7;
    2 22 2 6,0; 2 22 0 6,7; 2 22 1 7,1; 2 22 1 7,2; 2 22 1 7,3; 2 22 1 7,4; 2 22 1 7,5; 2 22 1 7,6;
    3 22 3 1,2; 3 22 3 1,5; 3 22 0 2,6; 3 22 2 4,1; 3 22 0 5,6; 3 22 1 6,3; 4 22 3 1,3; 4 22 2 3,1;
    4 22 0 3,6; 4 22 1 6,2; 4 22 1 6,5; 5 22 3 1,4; 5 22 2 2,1; 5 22 0 4,6; 5 22 2 5,1; 5 22 1 6,4;
    6 22 0 1,1; 6 22 1 1,6; 6 22 3 6,1; 6 22 2 6,6; 7 10 0 6,6 2
`);

// The five habitats go in the cache's order: grassland, forest, desert, polar, volcanic
const habitat = (kind: number) => [26834, 26840, 26846, 26852].map((first) => first + kind);

export const HOUSE_GROUPS: readonly HouseGroupDef[] = [
    { id: "seats", name: "Seats and tables" },
    { id: "floors", name: "Rugs and floors" },
    { id: "walls", name: "On the walls" },
    { id: "kitchen", name: "Kitchen" },
    { id: "bedroom", name: "Bedroom and storage" },
    { id: "study", name: "Workshop and study" },
    { id: "trophies", name: "Trophies" },
    { id: "games", name: "Games and combat" },
    { id: "magic", name: "Magic and worship" },
    { id: "garden", name: "Garden" },
    { id: "pets", name: "Pets" },
];

export const HOUSE_KINDS: readonly HouseKindDef[] = [
    {
        id: "chair",
        name: "Chair",
        group: "seats",
        rooms: ["parlour"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("crude", "Crude wooden chair", 35, 6752),
            piece("wooden", "Wooden chair", 85, 6753),
            piece("rocking", "Rocking chair", 200, 6754),
            piece("oak", "Oak chair", 400, 6755),
            piece("oak_armchair", "Oak armchair", 1_000, 6756),
            piece("teak_armchair", "Teak armchair", 2_500, 6757),
            piece("mahogany_armchair", "Mahogany armchair", 7_000, 6758),
        ],
    },
    {
        id: "bench",
        name: "Bench",
        group: "seats",
        rooms: ["dining", "throne"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("wooden", "Wooden bench", 25, 13300),
            piece("oak", "Oak bench", 125, 13301),
            piece("carved_oak", "Carved oak bench", 250, 13302),
            piece("teak", "Teak bench", 550, 13303),
            piece("carved_teak", "Carved teak bench", 1_000, 13304),
            piece("mahogany", "Mahogany bench", 2_250, 13305),
            piece("gilded", "Gilded bench", 6_500, 13306),
        ],
    },
    {
        id: "dining_table",
        name: "Dining table",
        group: "seats",
        rooms: ["dining"],
        place: { on: "floor", w: 4, h: 2 },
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
        id: "kitchen_table",
        name: "Kitchen table",
        group: "seats",
        rooms: ["kitchen"],
        place: { on: "floor", w: 2, h: 2 },
        pieces: [
            piece("wooden", "Kitchen table", 150, 13577),
            piece("oak", "Oak kitchen table", 1_200, 13578),
            piece("teak", "Teak kitchen table", 7_000, 13579),
        ],
    },
    {
        id: "throne",
        name: "Throne",
        group: "seats",
        rooms: ["throne"],
        place: { on: "floor", w: 1, h: 1 },
        comfort: "throne",
        pieces: [
            piece("oak", "Oak throne", 10_000, 13665, { grade: 1 }),
            piece("teak", "Teak throne", 20_000, 13666, { grade: 1 }),
            piece("mahogany", "Mahogany throne", 40_000, 13667, { grade: 2 }),
            piece("gilded", "Gilded throne", 70_000, 13668, { grade: 2 }),
            piece("skeleton", "Skeleton throne", 120_000, 13669, { grade: 3 }),
            piece("crystal", "Crystal throne", 200_000, 13670, { grade: 3 }),
            piece("demonic", "Demonic throne", 350_000, 13671, { grade: 3 }),
        ],
    },
    {
        id: "rug",
        name: "Rug",
        group: "floors",
        rooms: ["parlour", "bedroom", "skill_hall", "quest_hall", "chapel", "nexus", "league_hall"],
        place: { on: "rug" },
        pieces: [
            piece("brown", "Brown rug", 10, [6761, 6760, 6759]),
            piece("red", "Red rug", 75, [6764, 6763, 6762]),
            piece("opulent", "Opulent rug", 600, [6767, 6766, 6765]),
        ],
    },
    {
        id: "floor",
        name: "Floor",
        group: "floors",
        rooms: ["throne"],
        place: { on: "tiles" },
        pieces: [
            piece("timber", "Timber floor", 100, 13689),
            piece("dark", "Dark timber floor", 300, 13688),
            piece("slatted", "Slatted floor", 800, 13687),
            piece("sandstone", "Sandstone floor", 1_500, 13685),
            piece("leaded", "Leaded floor", 2_500, 13684),
            piece("marble", "Marble floor", 4_000, 13686),
        ],
    },
    {
        id: "bookcase",
        name: "Bookcase",
        group: "bedroom",
        rooms: ["parlour", "quest_hall", "study"],
        place: { on: "floor", w: 1, h: 1 },
        use: "diary",
        pieces: [
            piece("wooden", "Wooden bookcase", 150, 6768),
            piece("oak", "Oak bookcase", 800, 6769),
            piece("mahogany", "Mahogany bookcase", 4_500, 6770),
        ],
    },
    {
        id: "fireplace",
        name: "Fireplace",
        group: "kitchen",
        rooms: ["parlour", "dining", "bedroom"],
        place: { on: "floor", w: 1, h: 2 },
        pieces: [
            piece("clay", "Clay fireplace", 300, 6781),
            piece("limestone", "Limestone fireplace", 2_000, 6783),
            piece("marble", "Marble fireplace", 15_000, 6785),
        ],
    },
    {
        id: "curtains",
        name: "Curtains",
        group: "walls",
        rooms: ["parlour", "dining", "bedroom", "nexus"],
        place: { on: "wall" },
        pieces: [
            piece("torn", "Torn curtains", 15, 6774),
            piece("plain", "Curtains", 100, 6775),
            piece("opulent", "Opulent curtains", 750, 6776),
        ],
    },
    {
        id: "wall_decoration",
        name: "Wall decoration",
        group: "walls",
        rooms: ["dining", "combat", "throne"],
        place: { on: "wall" },
        pieces: [
            piece("oak", "Oak decoration", 200, 6777),
            piece("teak", "Teak decoration", 1_250, 6778),
            piece("gilded", "Gilded decoration", 10_000, 6779),
        ],
    },
    {
        id: "portrait",
        name: "Portrait",
        group: "walls",
        rooms: ["quest_hall"],
        place: { on: "wall" },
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
        group: "walls",
        rooms: ["quest_hall"],
        place: { on: "wall" },
        pieces: [
            piece("lumbridge", "Lumbridge", 1_000, 13517, { needs: beat("lumbridge") }),
            piece("desert", "The desert", 4_000, 13514, { needs: beat("desert") }),
            piece("karamja", "Karamja", 8_000, 13516, { needs: beat("karamja") }),
            piece("morytania", "Morytania", 15_000, 13518, { needs: beat("morytania") }),
            piece("isafdar", "Isafdar", 30_000, 13515, { needs: beat("prifddinas") }),
        ],
    },
    {
        id: "map",
        name: "Map",
        group: "walls",
        rooms: ["quest_hall"],
        place: { on: "wall" },
        use: "maps",
        pieces: [
            piece("small", "Small map", 1_500, 13525),
            piece("medium", "Medium map", 6_000, 13526),
            piece("large", "Large map", 25_000, 13527),
        ],
    },
    {
        id: "sword",
        name: "Mounted sword",
        group: "walls",
        rooms: ["quest_hall"],
        place: { on: "wall" },
        pieces: [
            piece("silverlight", "Silverlight", 3_000, 13519),
            piece("excalibur", "Excalibur", 12_000, 13521),
            piece("darklight", "Darklight", 40_000, 13520),
        ],
    },
    {
        id: "guild_trophy",
        name: "Guild trophy",
        group: "walls",
        rooms: ["quest_hall"],
        place: { on: "wall" },
        pieces: [
            piece("shield", "Anti-dragon shield", 3_000, 13522),
            piece("glory", "Amulet of glory", 15_000, 13523),
            piece("cape", "Cape of legends", 50_000, 13524, { needs: maps(8) }),
            piece("mythical", "Mythical cape", 150_000, 31986, { needs: maps(12) }),
        ],
    },
    {
        id: "charts",
        name: "Wall chart",
        group: "walls",
        rooms: ["study"],
        place: { on: "wall" },
        pieces: [
            piece("alchemical", "Alchemical chart", 400, 13662),
            piece("astronomical", "Astronomical chart", 1_500, 13663),
            piece("infernal", "Infernal chart", 6_500, 13664),
        ],
    },
    {
        id: "shelves",
        name: "Shelves",
        group: "walls",
        rooms: ["kitchen"],
        place: { on: "wall" },
        pieces: [
            piece("wooden", "Wooden shelves", 50, 13545),
            piece("oak", "Oak shelves", 350, 13549),
            piece("teak", "Teak shelves", 2_000, 13553),
        ],
    },
    {
        id: "spice_rack",
        name: "Spice rack",
        group: "walls",
        rooms: ["kitchen"],
        place: { on: "wall" },
        pieces: [piece("rack", "Spice rack", 3_000, 37621)],
    },
    {
        id: "tools",
        name: "Tool store",
        group: "walls",
        rooms: ["workshop"],
        place: { on: "wall" },
        pieces: [
            piece("builder", "Builder's tools", 500, 6786),
            piece("household", "Household tools", 1_000, 6787),
            piece("crafter", "Crafter's tools", 2_500, 6788),
            piece("jeweller", "Jeweller's moulds", 5_000, 6789),
            piece("gardener", "Gardener's tools", 11_000, 6790),
        ],
    },
    {
        id: "amulet",
        name: "Mounted amulet",
        group: "walls",
        rooms: ["nexus"],
        place: { on: "wall" },
        pieces: [
            piece("talisman", "Mounted Xeric's talisman", 25_000, 33419),
            piece("pendant", "Mounted digsite pendant", 25_000, 33420),
        ],
    },
    {
        id: "head",
        name: "Head trophy",
        group: "trophies",
        rooms: ["skill_hall"],
        place: { on: "floor", w: 1, h: 1, mounted: true },
        pieces: [
            piece("cockatrice", "Mounted cockatrice", 3_000, 56117, {
                needs: kills("cockatrice", 50),
            }),
            piece("basilisk", "Mounted basilisk", 6_000, 56120, { needs: kills("basilisk", 50) }),
            piece("kurask", "Mounted kurask", 12_000, 56122, { needs: kills("kurask", 50) }),
            piece("kq", "Kalphite Queen's head", 40_000, 56127, {
                needs: kills("kalphite_queen_risen", 3),
            }),
            piece("kbd", "King Black Dragon's heads", 60_000, 56126, {
                needs: kills("king_black_dragon", 3),
            }),
            piece("vorkath", "Vorkath's head", 90_000, 56128, { needs: kills("vorkath", 5) }),
            piece("hydra", "Alchemical Hydra's heads", 120_000, 56129, {
                needs: kills("alchemical_hydra", 5),
            }),
        ],
    },
    {
        id: "fish",
        name: "Mounted fish",
        group: "trophies",
        rooms: ["skill_hall"],
        place: { on: "floor", w: 1, h: 1, mounted: true, soft: true },
        pieces: [
            piece("bass", "Mounted bass", 1_000, 56133),
            piece("swordfish", "Mounted swordfish", 5_000, 56136),
            piece("shark", "Mounted shark", 20_000, 56138),
            piece("harpoonfish", "Mounted harpoonfish", 45_000, 56140),
        ],
    },
    {
        id: "display",
        name: "Mounted display",
        group: "trophies",
        rooms: ["gallery"],
        place: { on: "floor", w: 2, h: 2, mounted: true },
        pieces: [
            piece("emblem", "Mounted emblem", 15_000, 29164),
            piece("coins", "Mounted coins", 100_000, 29165),
            piece("fire", "Mounted fire cape", 60_000, 29169, { needs: beat("karamja") }),
            piece("quest", "Mounted quest cape", 80_000, 29178, { needs: maps(8) }),
            piece("max", "Mounted max cape", 250_000, 29170, { needs: maps(12) }),
        ],
    },
    {
        id: "bell_pull",
        name: "Bell pull",
        group: "kitchen",
        rooms: ["dining"],
        place: { on: "floor", w: 1, h: 1, mounted: true },
        pieces: [
            piece("rope", "Rope bell-pull", 100, 13307),
            piece("plain", "Bell-pull", 1_000, 13308),
            piece("posh", "Posh bell-pull", 7_500, 13309),
        ],
    },
    {
        id: "stove",
        name: "Stove",
        group: "kitchen",
        rooms: ["kitchen"],
        place: { on: "floor", w: 1, h: 2 },
        use: "cook",
        pieces: [
            piece("firepit", "Firepit", 200, 13528, { grade: 1 }),
            piece("hook", "Firepit with hook", 500, 13529, { grade: 1 }),
            piece("pot", "Firepit with pot", 1_000, 13531, { grade: 1 }),
            piece("small_oven", "Small oven", 4_000, 13533, { grade: 2 }),
            piece("large_oven", "Large oven", 8_000, 13536, { grade: 2 }),
            piece("range", "Steel range", 25_000, 13539, { grade: 3 }),
            piece("fancy_range", "Fancy range", 60_000, 13542, { grade: 3 }),
        ],
    },
    {
        id: "sink",
        name: "Sink",
        group: "kitchen",
        rooms: ["kitchen"],
        place: { on: "floor", w: 1, h: 2 },
        pieces: [
            piece("drain", "Pump and drain", 200, 13559),
            piece("tub", "Pump and tub", 1_000, 13561),
            piece("sink", "Sink", 5_000, 13563),
            piece("gold", "Gold sink", 1_000_000, 42852),
        ],
    },
    {
        id: "larder",
        name: "Larder",
        group: "kitchen",
        rooms: ["kitchen"],
        place: { on: "floor", w: 2, h: 2 },
        pieces: [
            piece("wooden", "Wooden larder", 300, 13565),
            piece("oak", "Oak larder", 2_000, 13566),
            piece("teak", "Teak larder", 9_000, 13567),
        ],
    },
    {
        id: "barrel",
        name: "Barrel",
        group: "kitchen",
        rooms: ["kitchen"],
        place: { on: "floor", w: 1, h: 1 },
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
        id: "bed",
        name: "Bed",
        group: "bedroom",
        rooms: ["bedroom"],
        place: { on: "floor", w: 2, h: 2 },
        comfort: "bed",
        pieces: [
            piece("wooden", "Wooden bed", 500, 13148, { grade: 1 }),
            piece("oak", "Oak bed", 1_500, 13149, { grade: 1 }),
            piece("large_oak", "Large oak bed", 3_000, 13150, { grade: 1 }),
            piece("teak", "Teak bed", 10_000, 13151, { grade: 2 }),
            piece("large_teak", "Large teak bed", 20_000, 13152, { grade: 2 }),
            piece("poster", "Four-poster bed", 60_000, 13153, { grade: 3 }),
            piece("gilded", "Gilded four-poster", 120_000, 13154, { grade: 3 }),
        ],
    },
    {
        id: "wardrobe",
        name: "Wardrobe",
        group: "bedroom",
        rooms: ["bedroom"],
        place: { on: "floor", w: 1, h: 1 },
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
        group: "bedroom",
        rooms: ["bedroom"],
        place: { on: "floor", w: 2, h: 1 },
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
    {
        id: "clock",
        name: "Clock",
        group: "bedroom",
        rooms: ["bedroom"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("oak", "Oak clock", 1_500, 13169),
            piece("teak", "Teak clock", 7_500, 13170),
            piece("gilded", "Gilded clock", 40_000, 13171),
        ],
    },
    {
        id: "magic_wardrobe",
        name: "Magic wardrobe",
        group: "bedroom",
        rooms: ["costume"],
        place: { on: "floor", w: 1, h: 3 },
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
        id: "cape_rack",
        name: "Cape rack",
        group: "bedroom",
        rooms: ["costume"],
        place: { on: "floor", w: 1, h: 1 },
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
        id: "toy_box",
        name: "Toy box",
        group: "bedroom",
        rooms: ["costume"],
        place: { on: "floor", w: 2, h: 1 },
        pieces: [
            piece("oak", "Oak toy box", 2_000, 18798),
            piece("teak", "Teak toy box", 9_000, 18800),
            piece("mahogany", "Mahogany toy box", 30_000, 18802),
        ],
    },
    {
        id: "treasure_chest",
        name: "Treasure chest",
        group: "bedroom",
        rooms: ["costume"],
        place: { on: "floor", w: 2, h: 1 },
        use: "cards",
        pieces: [
            piece("oak", "Oak treasure chest", 3_000, 18804),
            piece("teak", "Teak treasure chest", 12_000, 18806),
            piece("mahogany", "Mahogany treasure chest", 45_000, 18808),
        ],
    },
    {
        id: "fancy_dress_box",
        name: "Fancy dress box",
        group: "bedroom",
        rooms: ["costume"],
        place: { on: "floor", w: 2, h: 2 },
        pieces: [
            piece("oak", "Oak fancy dress box", 2_000, 18772),
            piece("teak", "Teak fancy dress box", 9_000, 18774),
            piece("mahogany", "Mahogany fancy dress box", 30_000, 18776),
        ],
    },
    {
        id: "armour_case",
        name: "Armour case",
        group: "bedroom",
        rooms: ["costume"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("oak", "Oak armour case", 2_000, 18778),
            piece("teak", "Teak armour case", 9_000, 18780),
            piece("mahogany", "Mahogany armour case", 30_000, 18782),
        ],
    },
    {
        id: "workbench",
        name: "Workbench",
        group: "study",
        rooms: ["workshop"],
        place: { on: "floor", w: 2, h: 1 },
        comfort: "workbench",
        pieces: [
            piece("wooden", "Wooden workbench", 750, 6791, { grade: 1 }),
            piece("oak", "Oak workbench", 3_000, 6792, { grade: 1 }),
            piece("steel", "Steel framed workbench", 15_000, 6793, { grade: 2 }),
            piece("vice", "Bench with vice", 35_000, 6794, { grade: 2 }),
            piece("lathe", "Bench with lathe", 90_000, 6795, { grade: 3 }),
        ],
    },
    {
        id: "clockmaking",
        name: "Clockmaker's bench",
        group: "study",
        rooms: ["workshop"],
        place: { on: "floor", w: 2, h: 1 },
        pieces: [
            piece("one", "Crafting table", 500, 6796),
            piece("two", "Crafting table with tools", 2_000, 6797),
            piece("three", "Clockmaker's bench", 6_000, 6798),
            piece("four", "Master's bench", 18_000, 6799),
        ],
    },
    {
        id: "repair",
        name: "Repair stand",
        group: "study",
        rooms: ["workshop"],
        place: { on: "floor", w: 2, h: 1 },
        pieces: [
            piece("bench", "Repair bench", 1_000, 6800),
            piece("whetstone", "Whetstone", 4_000, 6801),
            piece("stand", "Armour repair stand", 12_000, 6802),
        ],
    },
    {
        id: "heraldry",
        name: "Heraldry stand",
        group: "study",
        rooms: ["workshop"],
        place: { on: "floor", w: 2, h: 1 },
        pieces: [
            piece("pluming", "Pluming stand", 1_500, 6803),
            piece("painting", "Shield easel", 6_000, 6804),
            piece("banner", "Banner easel", 18_000, 6805),
        ],
    },
    {
        id: "lectern",
        name: "Lectern",
        group: "study",
        rooms: ["study"],
        place: { on: "floor", w: 1, h: 1 },
        comfort: "lectern",
        pieces: [
            piece("oak", "Oak lectern", 5_000, 13642, { grade: 1 }),
            piece("eagle", "Eagle lectern", 10_000, 13643, { grade: 1 }),
            piece("demon", "Demon lectern", 10_000, 13644, { grade: 1 }),
            piece("teak_eagle", "Teak eagle lectern", 35_000, 13645, { grade: 2 }),
            piece("teak_demon", "Teak demon lectern", 35_000, 13646, { grade: 2 }),
            piece("mahogany_eagle", "Mahogany eagle lectern", 110_000, 13647, { grade: 3 }),
            piece("mahogany_demon", "Mahogany demon lectern", 110_000, 13648, { grade: 3 }),
            piece("marble", "Marble lectern", 200_000, 37349, { grade: 3 }),
        ],
    },
    {
        id: "globe",
        name: "Globe",
        group: "study",
        rooms: ["study"],
        place: { on: "floor", w: 3, h: 3 },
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
        id: "crystal_ball",
        name: "Crystal ball",
        group: "study",
        rooms: ["study"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("ball", "Crystal ball", 5_000, 13659),
            piece("sphere", "Elemental sphere", 20_000, 13660),
            piece("power", "Crystal of power", 70_000, 13661),
        ],
    },
    {
        id: "telescope",
        name: "Telescope",
        group: "study",
        rooms: ["study"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("oak", "Oak telescope", 2_000, 13656),
            piece("teak", "Teak telescope", 9_000, 13657),
            piece("mahogany", "Mahogany telescope", 35_000, 13658),
        ],
    },
    {
        id: "armour",
        name: "Suit of armour",
        group: "trophies",
        rooms: ["skill_hall"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("mithril", "Mithril armour", 1_500, 13491),
            piece("adamant", "Adamant armour", 6_000, 13492),
            piece("rune", "Rune armour", 25_000, 13493),
            piece("red", "Red decorative armour", 2_500, 13494),
            piece("white", "White decorative armour", 10_000, 13495),
            piece("gold", "Gold decorative armour", 40_000, 13496),
        ],
    },
    {
        id: "rune_case",
        name: "Rune case",
        group: "trophies",
        rooms: ["skill_hall"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("one", "Rune display case", 1_500, 13507),
            piece("two", "Catalytic rune case", 6_000, 13508),
            piece("three", "Every rune on show", 18_000, 13509),
        ],
    },
    {
        id: "pedestal",
        name: "Trophy pedestal",
        group: "trophies",
        rooms: ["league_hall"],
        place: { on: "floor", w: 2, h: 2 },
        pieces: [
            piece("oak", "Oak pedestal", 5_000, 41036),
            piece("mahogany", "Mahogany pedestal", 25_000, 41051),
            piece("oak_2", "Tall oak pedestal", 5_000, 41042),
            piece("mahogany_2", "Tall mahogany pedestal", 25_000, 41057),
            piece("oak_3", "Dark oak pedestal", 5_000, 41039),
            piece("mahogany_3", "Dark mahogany pedestal", 25_000, 41058),
        ],
    },
    {
        id: "trophy_case",
        name: "Trophy case",
        group: "trophies",
        rooms: ["league_hall"],
        place: { on: "floor", w: 2, h: 2 },
        use: "log",
        pieces: [
            piece("oak", "Oak trophy case", 10_000, 41155),
            piece("mahogany", "Mahogany trophy case", 60_000, 41157),
        ],
    },
    {
        id: "banner",
        name: "Banner stand",
        group: "trophies",
        rooms: ["league_hall"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("banner", "Banner stand", 5_000, 41160),
            piece("ornate", "Ornate banner stand", 40_000, 41163),
        ],
    },
    {
        id: "outfit",
        name: "Outfit stand",
        group: "trophies",
        rooms: ["league_hall"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("oak", "Oak outfit stand", 8_000, 41166),
            piece("mahogany", "Mahogany outfit stand", 50_000, 41173),
        ],
    },
    {
        id: "champion",
        name: "Champion's statue",
        group: "trophies",
        rooms: ["league_hall"],
        place: { on: "floor", w: 2, h: 2 },
        pieces: [
            piece("statue", "Champion's statue", 20_000, 41179, { needs: maps(10) }),
            piece("ornate", "Ornate champion's statue", 150_000, 41180, { needs: beat("inferno") }),
            piece("globe", "Trailblazer globe", 75_000, 41181),
        ],
    },
    {
        id: "lair",
        name: "Boss lair",
        group: "trophies",
        rooms: ["gallery"],
        place: { on: "floor", w: 3, h: 3 },
        pieces: [
            piece("kq", "Kalphite Queen display", 40_000, 29160, {
                needs: kills("kalphite_queen_risen", 5),
            }),
            piece("skotizo", "Skotizo display", 60_000, 29163, { needs: kills("skotizo", 5) }),
            piece("sarachnis", "Sarachnis display", 60_000, 34833, {
                needs: kills("sarachnis", 5),
            }),
            piece("zulrah", "Zulrah display", 80_000, 29159, { needs: kills("zulrah", 5) }),
            piece("vorkath", "Vorkath display", 100_000, 31978, { needs: kills("vorkath", 10) }),
            piece("hydra", "Alchemical Hydra display", 140_000, 34653, {
                needs: kills("alchemical_hydra", 10),
            }),
            piece("nightmare", "Nightmare display", 250_000, 37629, { needs: beat("phosani") }),
        ],
    },
    {
        id: "adventure_log",
        name: "Adventure log",
        group: "trophies",
        rooms: ["gallery"],
        place: { on: "floor", w: 2, h: 2 },
        use: "log",
        pieces: [
            piece("mahogany", "Mahogany adventure log", 15_000, 29151),
            piece("gilded", "Gilded adventure log", 50_000, 29152),
            piece("marble", "Marble adventure log", 120_000, 29153),
        ],
    },
    {
        id: "quest_list",
        name: "Quest list",
        group: "trophies",
        rooms: ["gallery"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [piece("list", "Quest list", 10_000, 29226)],
    },
    {
        id: "game",
        name: "Game",
        group: "games",
        rooms: ["games"],
        place: { on: "floor", w: 2, h: 2 },
        comfort: "games",
        pieces: [
            piece("jester", "Jacky Jester", 8_000, 13390, { grade: 1 }),
            piece("fairy", "Treasure hunt", 35_000, 13379, { grade: 2 }),
            piece("hangman", "Hangman", 95_000, 13404, { grade: 3 }),
        ],
    },
    {
        id: "prize_chest",
        name: "Prize chest",
        group: "games",
        rooms: ["games"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("oak", "Oak prize chest", 1_500, 13385),
            piece("teak", "Teak prize chest", 6_000, 13387),
            piece("mahogany", "Mahogany prize chest", 25_000, 13389),
        ],
    },
    {
        id: "attack_stone",
        name: "Attack stone",
        group: "games",
        rooms: ["games"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("clay", "Clay attack stone", 1_000, 13392),
            piece("limestone", "Limestone attack stone", 5_000, 13393),
            piece("marble", "Marble attack stone", 20_000, 13394),
        ],
    },
    {
        id: "balance",
        name: "Elemental balance",
        group: "games",
        rooms: ["games"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("one", "Lesser magical balance", 1_500, 13395),
            piece("two", "Medium magical balance", 6_000, 13396),
            piece("three", "Greater magical balance", 24_000, 13397),
        ],
    },
    {
        id: "ranging",
        name: "Ranging game",
        group: "games",
        rooms: ["games"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("hoop", "Hoop and stick", 500, 13399),
            piece("darts", "Dartboard", 3_000, 13401),
            piece("archery", "Archery target", 12_000, 13403),
        ],
    },
    {
        id: "ring",
        name: "Combat ring",
        group: "games",
        rooms: ["combat"],
        place: { on: "set", w: 6, h: 6, parts: RING },
        comfort: "ring",
        pieces: [
            piece("boxing", "Boxing ring", 8_000, [WALKABLE_LOCS + 13129, 13128, 13126, 13127], {
                grade: 1,
            }),
            piece("fencing", "Fencing ring", 35_000, [WALKABLE_LOCS + 13133, 13134, 13135, 13136], {
                grade: 2,
            }),
            piece("combat", "Combat ring", 100_000, [WALKABLE_LOCS + 13137, 13139, 13138, 13140], {
                grade: 3,
            }),
        ],
    },
    {
        id: "weapon_rack",
        name: "Weapon rack",
        group: "games",
        rooms: ["combat"],
        place: { on: "floor", w: 2, h: 1 },
        pieces: [
            piece("gloves", "Glove rack", 1_000, 13381),
            piece("weapons", "Weapons rack", 5_000, 13382),
            piece("extra", "Extra weapons rack", 18_000, 13383),
        ],
    },
    {
        id: "dummy",
        name: "Combat dummy",
        group: "games",
        rooms: ["combat"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("dummy", "Combat dummy", 5_000, 29336),
            piece("undead", "Undead combat dummy", 20_000, 29337),
        ],
    },
    {
        id: "altar",
        name: "Altar",
        group: "magic",
        rooms: ["chapel"],
        place: { on: "floor", w: 2, h: 1 },
        comfort: "altar",
        pieces: [
            piece("oak", "Oak altar", 5_000, 13179, { grade: 1 }),
            piece("teak", "Teak altar", 10_000, 13182, { grade: 1 }),
            piece("cloth", "Cloth-covered altar", 20_000, 13185, { grade: 1 }),
            piece("mahogany", "Mahogany altar", 40_000, 13188, { grade: 2 }),
            piece("limestone", "Limestone altar", 60_000, 13191, { grade: 2 }),
            piece("marble", "Marble altar", 100_000, 13194, { grade: 3 }),
            piece("gilded", "Gilded altar", 180_000, 13197, { grade: 3 }),
            piece("gilded_zamorak", "Gilded altar of Zamorak", 180_000, 13198, { grade: 3 }),
            piece("gilded_guthix", "Gilded altar of Guthix", 180_000, 13199, { grade: 3 }),
        ],
    },
    {
        id: "spell_altar",
        name: "Spellbook altar",
        group: "magic",
        rooms: ["gallery"],
        place: { on: "floor", w: 2, h: 2 },
        pieces: [
            piece("ancient", "Ancient altar", 50_000, 29147),
            piece("lunar", "Lunar altar", 50_000, 29148),
            piece("dark", "Dark altar", 50_000, 29149),
            piece("occult", "Occult altar", 200_000, 31858),
        ],
    },
    {
        id: "icon",
        name: "Icon",
        group: "magic",
        rooms: ["chapel"],
        place: { on: "floor", w: 2, h: 1 },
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
        id: "lamp",
        name: "Lamp",
        group: "magic",
        rooms: ["chapel"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("steel", "Steel torch", 250, 13201),
            piece("wooden", "Wooden torch", 500, 13203),
            piece("steel_candles", "Steel candlestick", 1_250, 13205),
            piece("gold_candles", "Gold candlestick", 3_000, 13207),
            piece("oak_burner", "Incense burner", 6_000, 13209),
            piece("mahogany_burner", "Mahogany burner", 12_500, 13211),
            piece("marble_burner", "Marble burner", 30_000, 13213),
        ],
    },
    {
        id: "statue",
        name: "Statue",
        group: "magic",
        rooms: ["chapel"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("small", "Small statue", 2_000, 13271),
            piece("medium", "Medium statue", 7_500, 13275),
            piece("large", "Large statue", 25_000, 13279),
        ],
    },
    {
        id: "music",
        name: "Music",
        group: "magic",
        rooms: ["chapel"],
        place: { on: "floor", w: 2, h: 1 },
        pieces: [
            piece("chimes", "Windchimes", 2_000, 13214),
            piece("bells", "Bells", 10_000, 13215),
            piece("organ", "Organ", 50_000, 13216),
        ],
    },
    {
        id: "portal",
        name: "Portal",
        group: "magic",
        rooms: ["portal_chamber"],
        place: { on: "floor", w: 2, h: 1 },
        use: "maps",
        pieces: [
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
        ],
    },
    {
        id: "focus",
        name: "Portal centrepiece",
        group: "magic",
        rooms: ["portal_chamber"],
        place: { on: "floor", w: 2, h: 2 },
        pieces: [
            piece("focus", "Teleport focus", 5_000, 13640),
            piece("greater", "Greater focus", 20_000, 13641),
            piece("scrying", "Scrying pool", 75_000, 13639),
        ],
    },
    {
        id: "nexus",
        name: "Portal nexus",
        group: "magic",
        rooms: ["nexus"],
        place: { on: "floor", w: 2, h: 2 },
        comfort: "nexus",
        pieces: [
            piece("marble", "Marble portal nexus", 25_000, 33408, { grade: 1 }),
            piece("gilded", "Gilded portal nexus", 60_000, 33409, { grade: 2 }),
            piece("crystalline", "Crystalline portal nexus", 160_000, 33410, { grade: 3 }),
        ],
    },
    {
        id: "jewellery",
        name: "Jewellery box",
        group: "magic",
        rooms: ["gallery"],
        place: { on: "floor", w: 1, h: 1 },
        comfort: "jewellery",
        pieces: [
            piece("basic", "Basic jewellery box", 20_000, 37492, { grade: 1 }),
            piece("fancy", "Fancy jewellery box", 60_000, 37501, { grade: 2 }),
            piece("ornate", "Ornate jewellery box", 150_000, 37520, { grade: 3 }),
        ],
    },
    {
        id: "lever",
        name: "Lever",
        group: "magic",
        rooms: ["throne"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("oak", "Oak lever", 5_000, 13672),
            piece("teak", "Teak lever", 20_000, 13673),
            piece("mahogany", "Mahogany lever", 60_000, 13674),
        ],
    },
    {
        id: "trapdoor",
        name: "Trapdoor",
        group: "floors",
        rooms: ["throne"],
        place: { on: "mat", solid: true },
        pieces: [
            piece("oak", "Oak trapdoor", 5_000, 13675),
            piece("teak", "Teak trapdoor", 20_000, 13676),
            piece("mahogany", "Mahogany trapdoor", 60_000, 13677),
        ],
    },
    {
        id: "garden_centre",
        name: "Garden centrepiece",
        group: "garden",
        rooms: ["garden", "formal_garden"],
        place: { on: "floor", w: 2, h: 2 },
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
        id: "tree",
        name: "Tree",
        group: "garden",
        rooms: ["garden"],
        place: { on: "floor", w: 2, h: 2 },
        pieces: [
            piece("dead", "Dead tree", 100, 4538),
            piece("tree", "Nice tree", 200, 4539),
            piece("oak", "Oak tree", 400, 4540),
            piece("willow", "Willow tree", 1_000, 4541),
            piece("maple", "Maple tree", 2_500, 5126),
            piece("yew", "Yew tree", 6_000, 5121),
            piece("magic", "Magic tree", 15_000, 5127),
            piece("big_dead", "Big dead tree", 150, 4531),
            piece("big_tree", "Big nice tree", 300, 4532),
            piece("big_oak", "Big oak tree", 600, 4533),
            piece("big_willow", "Big willow tree", 1_500, 4534),
            piece("big_maple", "Big maple tree", 3_500, 4535),
            piece("big_yew", "Big yew tree", 9_000, 4536),
            piece("big_magic", "Big magic tree", 22_500, 4537),
        ],
    },
    {
        id: "big_plant",
        name: "Big plant",
        group: "garden",
        rooms: ["garden"],
        place: { on: "floor", w: 2, h: 2 },
        pieces: [
            piece("fern", "Fern", 100, 5128),
            piece("bush", "Bush", 400, 5129),
            piece("tall", "Tall plant", 1_500, 5130),
            piece("short", "Short plant", 100, 5131),
            piece("large_leaf", "Large-leaf plant", 400, 5132),
            piece("huge", "Huge plant", 1_500, 5133),
        ],
    },
    {
        id: "plant",
        name: "Small plant",
        group: "garden",
        rooms: ["garden"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("plant", "Plant", 50, 5134),
            piece("small_fern", "Small fern", 200, 5135),
            piece("fern", "Fern", 800, 5136),
            piece("dock", "Dock leaf", 50, 5137),
            piece("thistle", "Thistle", 200, 5138),
            piece("reeds", "Reeds", 800, 5139),
        ],
    },
    {
        id: "tall_flowers",
        name: "Tall flowers",
        group: "garden",
        rooms: ["formal_garden"],
        place: { on: "floor", w: 1, h: 1, soft: true },
        pieces: [
            piece("sunflower", "Sunflowers", 250, 5146),
            piece("marigolds", "Marigolds", 1_000, 5147),
            piece("roses", "Roses", 4_000, 5148),
            piece("rosemary", "Rosemary", 250, 5143),
            piece("daffodils", "Daffodils", 1_000, 5144),
            piece("bluebells", "Bluebells", 4_000, 5145),
        ],
    },
    {
        id: "flowers",
        name: "Flowers",
        group: "garden",
        rooms: ["formal_garden"],
        place: { on: "floor", w: 1, h: 1, soft: true },
        pieces: [
            piece("sunflower", "Small sunflowers", 75, 5149),
            piece("marigolds", "Small marigolds", 300, 5150),
            piece("roses", "Small roses", 1_250, 5151),
            piece("rosemary", "Small rosemary", 75, 5140),
            piece("daffodils", "Small daffodils", 300, 5141),
            piece("bluebells", "Small bluebells", 1_250, 5142),
        ],
    },
    {
        id: "fence",
        name: "Fence",
        group: "garden",
        rooms: ["formal_garden", "superior_garden"],
        place: { on: "fence" },
        pieces: [
            piece("stones", "Boundary stones", 25, 5152),
            piece("wooden", "Wooden fence", 75, 5153),
            piece("wall", "Stone wall", 250, 5154),
            piece("railings", "Iron railings", 600, 5155),
            piece("picket", "Picket fence", 1_000, 5631),
            piece("garden", "Garden fence", 1_750, 5632),
            piece("marble", "Marble wall", 3_750, 5907),
            piece("redwood", "Redwood fence", 1_250, [29262, 29263, 29264]),
            piece("obsidian", "Obsidian fence", 3_750, [29267, 29268, 29269]),
        ],
    },
    {
        id: "hedge",
        name: "Hedge",
        group: "garden",
        rooms: ["formal_garden"],
        place: { on: "hedge" },
        // An end, a middle and a corner. The cache has the corner before the middle.
        pieces: [
            piece("thorny", "Thorny hedge", 50, [6727, 6729, 6728]),
            piece("nice", "Nice hedge", 150, [6730, 6732, 6731]),
            piece("box", "Small box hedge", 300, [6733, 6735, 6734]),
            piece("topiary", "Topiary hedge", 600, [6736, 6738, 6737]),
            piece("fancy", "Fancy hedge", 1_000, [6739, 6741, 6740]),
            piece("tall_fancy", "Tall fancy hedge", 1_750, [6742, 6744, 6743]),
            piece("tall_box", "Tall box hedge", 3_000, [6745, 6747, 6746]),
        ],
    },
    {
        id: "pool",
        name: "Pool",
        group: "garden",
        rooms: ["superior_garden"],
        place: { on: "floor", w: 2, h: 2 },
        comfort: "pool",
        pieces: [
            piece("restoration", "Pool of restoration", 20_000, 29237, { grade: 1 }),
            piece("revitalisation", "Pool of revitalisation", 35_000, 29238, { grade: 1 }),
            piece("rejuvenation", "Pool of rejuvenation", 70_000, 29239, { grade: 2 }),
            piece("fancy", "Fancy pool", 120_000, 29240, { grade: 2 }),
            piece("ornate", "Ornate pool", 250_000, 29241, { grade: 3 }),
        ],
    },
    {
        id: "teleport",
        name: "Garden teleport",
        group: "garden",
        rooms: ["superior_garden"],
        place: { on: "floor", w: 2, h: 2 },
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
        group: "garden",
        rooms: ["superior_garden"],
        place: { on: "floor", w: 2, h: 2 },
        pieces: [
            piece("bush", "Topiary bush", 10_000, 29230),
            piece("kq", "Kalphite Queen topiary", 40_000, 29233, {
                needs: kills("kalphite_queen_risen", 3),
            }),
            piece("skotizo", "Skotizo topiary", 50_000, 29236, { needs: kills("skotizo", 3) }),
            piece("zulrah", "Zulrah topiary", 60_000, 29232, { needs: kills("zulrah", 3) }),
        ],
    },
    {
        id: "garden_bench",
        name: "Garden bench",
        group: "garden",
        rooms: ["superior_garden"],
        place: { on: "set", w: 2, h: 1, parts: BENCH, solid: [0, 1] },
        pieces: [
            piece("teak", "Teak garden bench", 5_000, [29270, 29271]),
            piece("gnome", "Gnome bench", 12_500, [29272, 29273]),
            piece("marble", "Marble bench", 30_000, [29274, 29275]),
            piece("obsidian", "Obsidian bench", 60_000, [29276, 29277]),
        ],
    },
    {
        id: "theme",
        name: "Garden theme",
        group: "garden",
        rooms: ["superior_garden"],
        place: { on: "ground", parts: THEME, solid: [7] },
        pieces: [
            piece(
                "zen",
                "Zen garden",
                40_000,
                [29246, 29245, 29244, 29242, 29242, 29242, 29243, 29247],
            ),
            piece(
                "otherworldly",
                "Otherworldly garden",
                90_000,
                [29252, 29251, 29250, 29248, 29248, 29248, 29249, 29253],
            ),
            piece(
                "volcanic",
                "Volcanic garden",
                160_000,
                [29260, 29259, 29258, 29254, 29255, 29256, 29257, 29261],
            ),
        ],
    },
    {
        id: "pet_house",
        name: "Pet house",
        group: "pets",
        rooms: ["menagerie"],
        place: { on: "floor", w: 2, h: 2 },
        comfort: "menagerie",
        pieces: [
            piece("oak", "Oak house", 5_000, 26297, { grade: 1 }),
            piece("teak", "Teak house", 15_000, 26298, { grade: 1 }),
            piece("mahogany", "Mahogany house", 35_000, 26299, { grade: 2 }),
            piece("consecrated", "Consecrated house", 90_000, 26830, { grade: 3 }),
            piece("desecrated", "Desecrated house", 90_000, 26831, { grade: 3 }),
            piece("nature", "Nature house", 90_000, 26832, { grade: 3 }),
        ],
    },
    {
        id: "habitat",
        name: "Habitat",
        group: "pets",
        rooms: ["menagerie"],
        place: { on: "ground", parts: HABITAT, solid: [0] },
        pieces: [
            piece("grassland", "Grassland", 5_000, habitat(0)),
            piece("forest", "Forest", 10_000, habitat(1)),
            piece("desert", "Desert", 10_000, habitat(2)),
            piece("polar", "Polar", 20_000, habitat(3)),
            piece("volcanic", "Volcanic", 30_000, habitat(4)),
        ],
    },
    {
        id: "scratching_post",
        name: "Scratching post",
        group: "pets",
        rooms: ["menagerie"],
        place: { on: "floor", w: 1, h: 1 },
        pieces: [
            piece("oak", "Oak scratching post", 1_000, 26858),
            piece("teak", "Teak scratching post", 5_000, 26859),
            piece("mahogany", "Mahogany scratching post", 20_000, 26860),
        ],
    },
    {
        id: "pet_arena",
        name: "Pet arena",
        group: "pets",
        rooms: ["menagerie"],
        place: { on: "set", w: 3, h: 4, parts: PET_ARENA, solid: [1] },
        pieces: [
            piece("simple", "Simple arena", 5_000, [WALKABLE_LOCS + 26862, 26866]),
            piece("advanced", "Advanced arena", 20_000, [WALKABLE_LOCS + 26863, 26866]),
            piece("glorious", "Glorious arena", 60_000, [WALKABLE_LOCS + 26864, 26866]),
        ],
    },
    {
        id: "pet_list",
        name: "Pet list",
        group: "pets",
        rooms: ["menagerie"],
        place: { on: "floor", w: 1, h: 1 },
        use: "log",
        pieces: [piece("list", "Pet list", 2_000, 26868)],
    },
    {
        id: "feeder",
        name: "Pet feeder",
        group: "pets",
        rooms: ["menagerie"],
        place: { on: "floor", w: 2, h: 2 },
        pieces: [
            piece("oak", "Oak feeder", 1_500, 26870),
            piece("teak", "Teak feeder", 7_500, 26871),
            piece("mahogany", "Mahogany feeder", 25_000, 26872),
        ],
    },
    {
        id: "cat_basket",
        name: "Cat basket",
        group: "pets",
        rooms: ["kitchen"],
        place: { on: "mat" },
        pieces: [
            piece("blanket", "Cat blanket", 50, 13574),
            piece("basket", "Cat basket", 300, 13575),
            piece("cushioned", "Cushioned basket", 1_500, 13576),
        ],
    },
];

export const HOUSE_KIND_BY_ID: ReadonlyMap<string, HouseKindDef> = new Map(
    HOUSE_KINDS.map((kind) => [kind.id, kind]),
);

export type HouseFurniture = { kind: HouseKindDef; piece: HousePieceDef };

const FURNITURE: ReadonlyMap<string, HouseFurniture> = new Map(
    HOUSE_KINDS.flatMap((kind) =>
        kind.pieces.map((piece) => [`${kind.id}.${piece.id}`, { kind, piece }] as const),
    ),
);

// A piece by what a save calls it: its kind's id and its own, "chair.oak"
export function getFurniture(key: string): HouseFurniture | undefined {
    return FURNITURE.get(key);
}

export const getPieceKey = (kind: HouseKindDef, piece: HousePieceDef): string =>
    `${kind.id}.${piece.id}`;

// Every loc a house's furniture can be built of
export function getHouseLocIds(): number[] {
    const ids = HOUSE_KINDS.flatMap(({ pieces }) =>
        pieces.flatMap(({ locs, iconLoc }) => [
            ...(typeof locs === "number" ? [locs] : locs),
            ...(iconLoc === undefined ? [] : [iconLoc]),
        ]),
    );
    return [...new Set(ids)];
}

// The scenery a piece is drawn as in a list
export function getPieceIconLoc({ iconLoc, locs }: HousePieceDef): number {
    return iconLoc ?? (typeof locs === "number" ? locs : locs[0]);
}

// What a comfort comes from
export function getComfortKind(id: string): HouseKindDef | undefined {
    return HOUSE_KINDS.find(({ comfort }) => comfort === id);
}
