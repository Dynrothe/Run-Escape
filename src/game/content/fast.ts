import { isPeaceful } from "./maps";
import { MapDef } from "./types";

// Fast mode: a beaten map again with its waves twice as fast, and closer. Wave monsters come
// twice as often, twice as many are about at once, and they turn up just off the screen rather
// than well off it. Bosses, events and the run's length keep the normal clock, and experience
// and coins aren't changed: the bigger crowd brings more of both by itself. It keeps its own
// records (SaveData.fastRecords), and goes with hard mode and endless.

// Multiplies the waves' spawn rate and how many are about at once (MAX_ENEMIES still caps it)
export const FAST_CROWD = 2;

// How far from a hero a wave's monster turns up, tiles: a normal run's are 19 to 24, well off the
// screen; these are just off its edge, on a phone too
export const FAST_SPAWN_MIN_DISTANCE = 17;
export const FAST_SPAWN_MAX_DISTANCE = 21;

// Whether fast mode does anything on a map: one with waves. A map that's one boss fight
// (MapDef.fight) has none, nor one to walk round.
export function takesFast(map: MapDef): boolean {
    return !map.fight && !isPeaceful(map);
}
