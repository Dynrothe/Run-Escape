import { FLOOR_SKINS } from "./floorSkins";
import { COLLAPSE_IDS } from "./ocellus";
import {
    OCELLUS_SLICES_ASCII,
    OCELLUS_SLICES_HEIGHTS,
    OCELLUS_SLICES_LEVEL,
    OCELLUS_SLICES_MIDDLE,
    OCELLUS_SLICES_PIECES,
    OCELLUS_SLICES_RAMPS,
} from "./ocellusSlicesLayout";
import type {
    FloorDef,
    FloorPieceDef,
    FloorPieceLocDef,
    FloorTileRuleDef,
    LightingDef,
} from "./types";
import { createWardensFloor } from "./wardensFloor";

// A prototype for Ocellus's arena (dev server only, scaperune/maps/ocellusSlices.ts): the real
// Fractured Archive's floor, its slices (9 by 12, two to a quadrant) and straights (3 by 11) and
// its centre, as big pieces over the floor's groups (FloorDef.pieces), laid out our own way
// (scripts/cache/ocellus-slices-layout.ts): the quadrants pushed apart over the void at heights
// of their own, the straights out from a plateau round the centre, bridges of our own tiles from
// each quadrant to the straights beside it. A quadrant falls as the real one does, its three
// collapse pieces (SLICE_COLLAPSE_*), the inner first; a straight cracks through its warning
// (STRAIGHT_COLLAPSE, CRACKING_IDLE) and collapses (CRACK_EMPTY, CRACKING_COLLAPSING), its
// tiles going as the pieces are seen to drop away. ?devtools has a button for each.

// Seconds a falling group shakes first (the fight's earth, EARTH_FALL)
const FALL_WARN = 3;
// Tiles under the floor past which the pieces' faces are left out (FloorDef.piecesCut)
const PIECES_CUT = 2;
const SKIN = { tile: 0, plain: 1, ruin: 2, bridge: 3 };

const chars = (list: string) => ({ kind: "chars" as const, chars: list });

const TILES: FloorTileRuleDef[] = [
    { skin: SKIN.tile, turn: "random", height: OCELLUS_SLICES_LEVEL },
    { share: 0.2, skin: SKIN.plain },
    ...Object.entries(OCELLUS_SLICES_HEIGHTS).map(([ch, height]) => ({
        where: chars(ch),
        height,
    })),
    // The bridges, ramps from a straight up or down to a quadrant
    ...OCELLUS_SLICES_RAMPS.map(
        ({ ramp, height, ...rect }): FloorTileRuleDef => ({
            where: { kind: "rect", ...rect },
            skin: SKIN.bridge,
            height,
            ramp,
        }),
    ),
    // A ruined pillar at each of the plateau's corners
    { where: chars("R"), skin: SKIN.ruin, type: "pillar", turn: 0 },
    { where: chars("H"), group: "heart", type: "solid" },
    { where: chars("abc"), group: "quadrant_sw" },
    { where: chars("def"), group: "quadrant_nw" },
    { where: chars("ghi"), group: "quadrant_ne" },
    { where: chars("jkl"), group: "quadrant_se" },
    ..."abcdefghijkl".split("").map((ch, i) => ({
        where: chars(ch),
        group: `quadrant_${["sw", "nw", "ne", "se"][Math.floor(i / 3)]}_${i % 3}`,
    })),
    ...(["NOQ", "EFG", "STU", "WXY"] as const).flatMap((bands, k): FloorTileRuleDef[] => {
        const name = `straight_${"nesw"[k]}`;
        return [
            { where: chars(bands), group: name },
            ...[...bands].map((ch, band) => ({ where: chars(ch), group: `${name}_${band}` })),
        ];
    }),
    { where: chars("r"), group: "bridges" },
];

// The layout's pieces, in world tiles
function pieces(rect: FloorDef["rect"]): FloorPieceDef[] {
    const world = <T extends FloorPieceLocDef>(at: T): T => ({
        ...at,
        x: rect.x0 + at.x,
        y: rect.y0 + at.y,
    });
    return OCELLUS_SLICES_PIECES.map((piece) => ({
        ...piece,
        whole: piece.whole.map(world),
        parts: piece.parts.map((part) => ({
            group: part.group,
            warn: part.warn && world(part.warn),
            fall: world(part.fall),
        })),
    }));
}

export function createOcellusSlicesFloor(rect: FloorDef["rect"]): FloorDef {
    const wardens = createWardensFloor(rect);
    return {
        ...wardens,
        ascii: OCELLUS_SLICES_ASCII,
        step: 0.2,
        pillarsStopBullets: true,
        skins: [
            FLOOR_SKINS.archiveTile,
            { loc: COLLAPSE_IDS.tiles[1] },
            // TFA_PILLAR, on a tile of its own
            { loc: 63200, under: SKIN.tile },
            FLOOR_SKINS.archiveInsetTile,
        ],
        tiles: TILES,
        seed: 6121,
        glow: 0x8a4dff,
        under: undefined,
        pieces: pieces(rect),
        // The slices' rock hangs 12 tiles down: below this it's left out, for a phone
        piecesCut: PIECES_CUT,
        // Rubble adrift in the void round it, as the Heart's
        drift: {
            locs: COLLAPSE_IDS.jumpPlatforms,
            every: 6,
            reach: 5,
            depth: [2.5, 8],
            scale: [0.7, 1.6],
            tint: 0x6e6690,
        },
        drop: { ...wardens.drop, warn: FALL_WARN, islands: true },
        script: [],
        loopSeconds: 60,
    };
}

export function createOcellusSlicesLighting(rect: FloorDef["rect"]): LightingDef {
    const middle = {
        x: rect.x0 + OCELLUS_SLICES_MIDDLE.x + 0.5,
        y: rect.y0 + OCELLUS_SLICES_MIDDLE.y + 0.5,
    };
    return {
        ambient: 0.72,
        ambientColor: 0xd6d0ff,
        lights: [
            { ...middle, radius: 4, color: 0x9cf08a, intensity: 0.8 },
            ...[
                [-9, -9],
                [-9, 9],
                [9, 9],
                [9, -9],
            ].map(([dx, dy]) => ({
                x: middle.x + dx,
                y: middle.y + dy,
                radius: 5,
                color: 0xff9a4a,
                intensity: 0.7,
            })),
        ],
        player: { radius: 3, color: 0xfff0d8, intensity: 0.5 },
    };
}
