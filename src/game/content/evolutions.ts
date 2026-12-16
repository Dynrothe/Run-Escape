import { t, tr } from "../i18n";
import { getPassive } from "./passives";
import { PassiveDef, WeaponDef, WeaponEvolution } from "./types";
import { WEAPONS, getWeapon } from "./weapons";

// Every evolution as a recipe, for what the game shows of them. Each is one
// result, with every weapon that evolves into it (any of the hilted godswords). A weapon with two
// evolutions (the Shortbow) is in two recipes.
export type EvolutionDef = {
    into: WeaponDef;
    passive: PassiveDef;
    weapons: WeaponDef[];
    // What's evolved, at the level it evolves from: "Dragon scimitar", or
    // "Any godsword" when it's a family
    name: string;
    iconObjId: number;
};

// The evolutions' words, for locales/en/gen.json: evo.any, and evo.family.<family> for the name
// of each family that a recipe takes any of (generated from EVOLUTIONS)
export const EVO_MESSAGES: Record<string, string> = {
    "evo.any": "Any {family}",
};

// What's evolved, in the active language: "Any godsword", or the weapon's name at the level
// it evolves from
function evolvedName(weapons: WeaponDef[]): string {
    const first = weapons[0];
    if (weapons.length > 1) {
        const family = first.family ?? "";
        return t("evo.any", { family: tr(`evo.family.${family}`, family) });
    }
    const top = first.levels[first.levels.length - 1];
    return top.name !== undefined
        ? tr(`weapon.${first.id}.level.${first.levels.length}.name`, top.name)
        : tr(`weapon.${first.id}.name`, first.name);
}

function describeWeapons(weapons: WeaponDef[]): { iconObjId: number } {
    const top = weapons[0].levels[weapons[0].levels.length - 1];
    return { iconObjId: top.objId ?? weapons[0].iconObjId };
}

// The weapon's evolution into this, if it has one
function evolutionInto(weapon: WeaponDef, into: string): WeaponEvolution | undefined {
    return weapon.evolutions?.find((e) => e.into === into);
}

export const EVOLUTIONS: EvolutionDef[] = [
    ...new Set(WEAPONS.flatMap((w) => (w.evolutions ?? []).map((e) => e.into))),
].map((into) => {
    const weapons = WEAPONS.filter((w) => evolutionInto(w, into));
    return {
        into: getWeapon(into),
        passive: getPassive(evolutionInto(weapons[0], into)!.requiresPassive),
        weapons,
        // Read when it's shown, so it follows the language
        get name() {
            return evolvedName(weapons);
        },
        ...describeWeapons(weapons),
    };
});

export function getEvolutionsWith(passiveId: string): EvolutionDef[] {
    return EVOLUTIONS.filter((e) => e.passive.id === passiveId);
}

// The recipes a weapon is in, in the order its evolutions are listed
export function getEvolutionsOf(weaponId: string): EvolutionDef[] {
    const weapon = getWeapon(weaponId);
    return (weapon.evolutions ?? []).map(
        (evolution) => EVOLUTIONS.find((e) => e.into.id === evolution.into)!,
    );
}
