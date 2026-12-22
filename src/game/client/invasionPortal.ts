import type { Sim } from "../core/Sim";
import type { RealmHole } from "../core/rules/RealmRule";

export function getInvasionPortal(sim: Sim): RealmHole | undefined {
    const realm = sim.realm;
    if (!realm || sim.pocket?.rule !== realm || sim.pocket.over || sim.runOver) {
        return undefined;
    }
    return realm.layer === 0 ? realm.puddle : realm.portal;
}
