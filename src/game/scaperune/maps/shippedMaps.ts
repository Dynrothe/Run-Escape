import { MapRecipe } from "../recipe";
import { ARCHIVE_HEART_RECIPE } from "./archiveHeart";
import { BATTLE_FOR_VARROCK_RECIPE } from "./battleForVarrock";
import { CHAMBERS_OF_XERIC } from "./chambersOfXeric";
import { CHRISTMAS_EVE } from "./christmasEve";
import { DUKES_ROOM_RECIPE } from "./dukesRoom";
import { GHORROCK_RECIPE } from "./ghorrock";
import { HALLOWED_NIGHT } from "./hallowedNight";
import { LASSAR_RECIPE } from "./lassarUndercity";
import { OWLS_COURT_RECIPE } from "./owlsCourt";
import { SCAR_RECIPE } from "./scar";
import { SISTERHOOD_SANCTUARY } from "./sisterhoodSanctuary";
import { STRANGLEWOOD_RECIPE } from "./stranglewood";
import { THEATRE_OF_BLOOD } from "./theatreOfBlood";
import { BENEATH_CURSED_SANDS_RECIPE, TOMBS_OF_AMASCUT } from "./tombsOfAmascut";

// Recipes behind real maps in MAPS: these ship, and DEV_MAPS has nothing to do with them
export const SCAPERUNE_MAPS: MapRecipe[] = [
    HALLOWED_NIGHT,
    SISTERHOOD_SANCTUARY,
    THEATRE_OF_BLOOD,
    OWLS_COURT_RECIPE,
    STRANGLEWOOD_RECIPE,
    LASSAR_RECIPE,
    GHORROCK_RECIPE,
    DUKES_ROOM_RECIPE,
    SCAR_RECIPE,
    TOMBS_OF_AMASCUT,
    BENEATH_CURSED_SANDS_RECIPE,
    BATTLE_FOR_VARROCK_RECIPE,
    ARCHIVE_HEART_RECIPE,
    CHAMBERS_OF_XERIC,
    CHRISTMAS_EVE,
];
