import { isPeaceful } from "./maps";
import { MapDef } from "./types";

// Fast mode: a beaten map again with its waves twice as fast, and closer. Wave monsters come
// twice as often, twice as many are about at once, and they turn up just off the screen rather
// than well off it. Bosses, events and the run's length keep the normal clock. Experience isn't
// changed, so the bigger crowd brings more of it, but coins are worth less (FAST_COINS). It keeps
// its own records (SaveData.fastRecords), goes with hard mode and endless, and does no Combat
// Achievements (CombatTracker.forRun).

// Multiplies the waves' spawn rate and how many are about at once (MAX_ENEMIES still caps it)
export const FAST_CROWD = 2;

// Multiplies the coins a run finds: twice the crowd drops more of them, so a fast run would
// otherwise be the way to farm them. In sims of seven maps it found about 1.47 times a normal run's
// a minute (1.2 on Karamja to 1.7 in the Chambers), so this brings the two about level. A raid
// room's points pay as ever: they go by its boss, not its crowd.
export const FAST_COINS = 0.7;

// How far from a hero a wave's monster turns up, tiles: a normal run's are 19 to 24, well off the
// screen; these are just off its edge, on a phone too
export const FAST_SPAWN_MIN_DISTANCE = 17;
export const FAST_SPAWN_MAX_DISTANCE = 21;

// Whether fast mode does anything on a map: one with waves. A map that's one boss fight
// (MapDef.fight) has none, nor one to walk round.
export function takesFast(map: MapDef): boolean {
    return !map.fight && !isPeaceful(map);
}
