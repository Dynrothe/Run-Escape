// The player-owned house's English (locales/en/house.json): its rooms, slots and furniture, its
// building styles and lands, ranks, comforts and feasts, and the words its name is made of. Read
// off content/house.ts and houseRooms.ts. Keys: house.*. The screens' own words are in ui-house.json.
import {
    HOUSE_COMFORTS,
    HOUSE_FEASTS,
    HOUSE_FIRST_NAMES,
    HOUSE_LANDS,
    HOUSE_MESSAGES,
    HOUSE_RANKS,
    HOUSE_SECOND_NAMES,
    HOUSE_STYLES,
} from "../../../src/game/content/house";
import { HOUSE_ROOMS } from "../../../src/game/content/houseRooms";

export default function extract(): Record<string, string> {
    const messages: Record<string, string> = { ...HOUSE_MESSAGES };
    for (const room of HOUSE_ROOMS) {
        messages[`house.room.${room.id}.name`] = room.name;
        messages[`house.room.${room.id}.desc`] = room.description;
        for (const slot of room.slots) {
            messages[`house.slot.${room.id}.${slot.id}`] = slot.name;
            for (const piece of slot.pieces) {
                messages[`house.piece.${room.id}.${slot.id}.${piece.id}`] = piece.name;
            }
        }
    }
    const named = {
        style: HOUSE_STYLES,
        land: HOUSE_LANDS,
        rank: HOUSE_RANKS,
        comfort: HOUSE_COMFORTS,
        feast: HOUSE_FEASTS,
    };
    for (const [kind, defs] of Object.entries(named)) {
        for (const { id, name } of defs) {
            messages[`house.${kind}.${id}`] = name;
        }
    }
    // By their places in the lists, which a house code goes by too, so they never move
    HOUSE_FIRST_NAMES.forEach((name, i) => (messages[`house.first.${i}`] = name));
    HOUSE_SECOND_NAMES.forEach((name, i) => (messages[`house.second.${i}`] = name));
    return messages;
}
