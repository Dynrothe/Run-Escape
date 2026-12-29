// Requests and results for baking actor models (player, enemies, spot anims,
// pickups) into one vertex buffer. A frame is drawn by picking its draw range, the
// same way the map square loader bakes NPCs: a fully posed copy of the model, or,
// for most animations, a mesh of the model's faces that every frame shares, with
// the frame's vertex positions read from a texture (ActorBakeFrames.ts). Unlike
// map square NPCs, baked actors aren't tied to a map square, so any number of
// them can be drawn anywhere in the world.
//
// Indices are 16-bit where they can be: the vertices are cut into segments of
// up to 65,536, no frame crosses from one into the next, and each frame's
// indices count from its segment's first vertex.
import type { PlayerAppearance } from "../../../rs/model/player/PlayerModelLoader";

// Stand-ins in an NPC request's seqIds for the NPC's own idle and walk
// animations (from its type), for NPCs whose animations aren't known up front.
// The baked animations keep these as their seqIds.
export const NPC_IDLE_SEQ = -2;
export const NPC_WALK_SEQ = -3;

export type NpcBakeRequest = {
    kind: "npc";
    key: string;
    npcId: number;
    seqIds: number[];
};

export type PlayerBakeRequest = {
    kind: "player";
    key: string;
    appearance: PlayerAppearance;
    seqIds: number[];
    // Poses for while the player runs: each a frame of an attack on the upper
    // body over every frame of runSeqId on the legs, split where maskSeqId's
    // interleave order splits a body. Baked as anims with `runPose` set,
    // under the attack's seqId and timed as the run, after the rest.
    runPoses?: { poses: { seqId: number; frame: number }[]; runSeqId: number; maskSeqId: number };
};

// One animation: the spot anim's own sequence
export type SpotAnimBakeRequest = {
    kind: "spotanim";
    key: string;
    spotAnimId: number;
};

// A static ground item model (stack models are picked by count)
export type ObjBakeRequest = {
    kind: "obj";
    key: string;
    objId: number;
    count: number;
    // Centre its horizontal bounds on the origin without changing the cached model
    center?: boolean;
};

// A scenery model (e.g. the dwarf multicannon), static unless animated asks for
// its own animation (e.g. a fire's flicker), which it then has as its one anim.
// seqs: these animations instead, -1 for it standing still (a statue a boss
// fight plays its aim and fire on)
export type LocBakeRequest = {
    kind: "loc";
    key: string;
    locId: number;
    animated?: boolean;
    seqs?: number[];
    // Faces wholly lower than this (model units, down from its origin) left out
    cutBelow?: number;
    // Its model for this loc type, for one with several (a fence's corner), turned and then lit, as
    // the scene has it: from 4 up it's a corner's other half, or a normal one turned 45 degrees more
    modelType?: number;
    rotation?: number;
};

// A model made into a floor's tile (the game's FloorSkinDef): a spot animation's model (with its
// animation unless still), a loc's or a model id's, with colours and textures swapped after the
// cache's own swaps, and scaled
export type ModelBakeRequest = {
    kind: "model";
    key: string;
    spotAnimId?: number;
    locId?: number;
    modelId?: number;
    recolor?: [from: number, to: number][];
    retexture?: [from: number, to: number][];
    scale?: number;
    still?: boolean;
    // Only its top: the faces looking up near its top, for a tile whose sides and underside can't
    // be seen (the game's floor, at rest among others: client/FloorView.ts)
    topOnly?: boolean;
};

export type BakeRequest =
    | ModelBakeRequest
    | NpcBakeRequest
    | PlayerBakeRequest
    | SpotAnimBakeRequest
    | ObjBakeRequest
    | LocBakeRequest;

export type ActorBakeInput = {
    requests: BakeRequest[];
    loadedTextureIds: Set<number>;
    // Every frame a fully posed copy, none sharing a mesh, as before they could (?wholeFrames)
    wholeFrames?: boolean;
};

export type BakedAnim = {
    seqId: number;
    // Per frame: [opaqueByteOffset, opaqueCount, alphaByteOffset, alphaCount]
    ranges: Int32Array;
    // Per frame: the segment its vertices are in
    segments: Uint16Array;
    // Length of each frame in client ticks (20ms)
    frameLengths: Uint16Array;
    // Per frame: the texel of the page's positions where its vertices' positions start, -1
    // for a frame baked whole (ActorBakeFrames.ts)
    positionStarts: Int32Array;
    looping: boolean;
    // A frame of seqId over the run (PlayerBakeRequest.runPoses), not seqId
    // itself
    runPose?: boolean;
    // Per frame, in model units: how far out from its origin it gets over the ground, and its
    // lowest and highest points (up is positive). Sprite mode cuts a frame's cell to it
    // (ActorSprites); without it a cell's as big as the model's reach.
    bounds?: Float32Array;
};

export type BakedSet = {
    key: string;
    // Model height and footprint radius in model units (1/128 tile), from the
    // first frame of the first animation
    height: number;
    radius: number;
    // Furthest any vertex gets from the model's origin in any frame of any of
    // its animations, in model units: what its culling goes by
    reach: number;
    anims: BakedAnim[];
    // Drawn in layers by face priority, as the client paints a player (actor.vert.glsl)
    layered?: boolean;
};

export type ActorBakeResult = {
    vertices: Uint8Array;
    // 32-bit only for a model with more vertices in one frame than 16 bits reach
    indices: Uint16Array | Uint32Array;
    // The first vertex of each segment ([0] with 32-bit indices)
    segmentStarts: Int32Array;
    // The positions texture's texels, x, y and z each, POSITIONS_WIDTH to a row: every
    // frame's that shares a mesh (BakedAnim.positionStarts). Empty if none does.
    positions: Int16Array;
    sets: BakedSet[];
    loadedTextures: Map<number, Int32Array>;
};
