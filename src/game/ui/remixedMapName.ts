import { mapName } from "../content/maps";
import { RemixId, remixPrefix } from "../content/remixes";
import type { MapDef } from "../content/types";
import { getLang, t } from "../i18n";

// A map with remixes in its name: theirs before it ("Frozen Lumbridge", "Fallen Inferno")
export function remixedMapName(map: MapDef, remixes: readonly RemixId[]): string {
    const name = mapName(map);
    if (remixes.length === 0) {
        return name;
    }
    return t("ui.remix.map_name", {
        remixes: remixPrefix(remixes),
        map: getLang() === "en" ? name.replace(/^The /, "") : name,
    });
}
