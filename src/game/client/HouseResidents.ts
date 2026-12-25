import { PET_BY_ID, PetDef } from "../content/pets";
import { walkToward } from "../core/PlayerMovement";
import { PLAYER_SPEED } from "../core/Sim";
import type { ArenaGrid } from "../core/world/ArenaGrid";
import { findFreeSpot, isCircleFree } from "../core/world/Collision";
import { PET_RADIUS } from "./PetFollowers";

// Who's at home in a player-owned house: its pets, wandering about the rooms they're kept in, and
// the owner of a house that's visited, standing in theirs. They're only for show, so they're walked
// here on the sim's ticks and the sim knows nothing of them.

// The player model (GameAssets.setPlayerAppearance) an owner's drawn with, after the player's own
export const HOUSE_OWNER_SLOT = 1;

// A pet walks somewhere, stands a while, then walks somewhere else
const STAND_TICKS = [60, 260] as const;
// Given up on after this long: there's furniture in the way
const WALK_TICKS = 150;
const PET_SPEED = 0.55;
const PET_STILL = 0.005;
// Tiles from a room's middle its pets keep within
const ROAM = 2.8;
const OWNER_RADIUS = 0.4;
const TICKS_CAUGHT_UP = 20;

export type HousePet = {
    def: PetDef;
    x: number;
    y: number;
    prevX: number;
    prevY: number;
    yaw: number;
    moving: boolean;
    // The middle of the room it's kept in
    home: { x: number; y: number };
    goal?: { x: number; y: number };
    // When it's next to set off, or to give up on its goal
    until: number;
};

export type HouseOwner = { x: number; y: number; yaw: number };

export class HouseResidents {
    pets: HousePet[] = [];
    owner?: HouseOwner;
    private tick = -1;

    // homes: the middles of the rooms the pets are kept in, taken turn about
    setPets(ids: readonly string[], homes: readonly { x: number; y: number }[], grid: ArenaGrid) {
        const defs = ids.flatMap((id) => PET_BY_ID.get(id) ?? []);
        const before = new Map(this.pets.map((pet) => [pet.def.id, pet]));
        this.pets =
            homes.length === 0
                ? []
                : defs.map((def, i) => {
                      const home = homes[i % homes.length];
                      const last = before.get(def.id);
                      // One that's where it lives already stays where it is, unless it's been built over
                      if (
                          last &&
                          Math.hypot(last.x - home.x, last.y - home.y) < ROAM * 2 &&
                          isCircleFree(grid, last.x, last.y, PET_RADIUS)
                      ) {
                          last.home = home;
                          return last;
                      }
                      const angle = (i / defs.length) * 2 * Math.PI;
                      const at = findFreeSpot(
                          grid,
                          home.x + Math.cos(angle) * 2,
                          home.y + Math.sin(angle) * 2,
                          PET_RADIUS,
                      );
                      return {
                          def,
                          x: at.x,
                          y: at.y,
                          prevX: at.x,
                          prevY: at.y,
                          yaw: (i * 512) & 2047,
                          moving: false,
                          home,
                          until: 0,
                      };
                  });
    }

    // The owner, as near the middle of a room as there's space to stand, facing south
    setOwner(at: { x: number; y: number } | undefined, grid: ArenaGrid): void {
        this.owner = at && { ...findFreeSpot(grid, at.x, at.y, OWNER_RADIUS), yaw: 0 };
    }

    update(tick: number, grid: ArenaGrid, visitor: { x: number; y: number }): void {
        if (this.tick < 0 || tick - this.tick > TICKS_CAUGHT_UP || tick < this.tick) {
            this.tick = tick;
        }
        for (; this.tick < tick; this.tick++) {
            for (const pet of this.pets) {
                this.step(pet, grid);
            }
        }
        const { owner } = this;
        // Turns to whoever's come near
        if (owner && Math.hypot(visitor.x - owner.x, visitor.y - owner.y) < 6) {
            const dx = visitor.x - owner.x;
            const dy = visitor.y - owner.y;
            owner.yaw = Math.round((Math.atan2(-dx, -dy) / (2 * Math.PI)) * 2048) & 2047;
        }
    }

    private step(pet: HousePet, grid: ArenaGrid): void {
        pet.prevX = pet.x;
        pet.prevY = pet.y;
        const { goal } = pet;
        if (goal) {
            const walks = walkToward(
                grid,
                pet,
                goal.x,
                goal.y,
                0.1,
                PLAYER_SPEED * PET_SPEED,
                PET_RADIUS,
            );
            pet.moving = Math.hypot(pet.x - pet.prevX, pet.y - pet.prevY) > PET_STILL;
            if (!walks || this.tick >= pet.until || !pet.moving) {
                pet.goal = undefined;
                pet.moving = false;
                pet.until = this.tick + pick(STAND_TICKS[0], STAND_TICKS[1]);
            }
        } else if (this.tick >= pet.until) {
            pet.until = this.tick + WALK_TICKS;
            pet.goal = {
                x: pet.home.x + pick(-ROAM, ROAM),
                y: pet.home.y + pick(-ROAM, ROAM),
            };
        }
    }
}

// Only for show, so it needn't come out the same twice
function pick(from: number, to: number): number {
    return from + Math.random() * (to - from);
}
