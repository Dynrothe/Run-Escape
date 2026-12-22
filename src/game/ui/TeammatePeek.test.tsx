// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { HudView, ItemView, SlotView, TeammateView } from "../client/GameStore";
import { PartyFrames } from "./CoopScreen";

vi.mock("@foxglove/wasm-bz2/wasm/module.wasm?url", () => ({ default: "" }));

vi.mock("../client/GameView", () => ({
    formatTime: (seconds: number) => String(seconds),
}));

// A mouse moving onto or off it (React makes its enter and leave from over and out)
function mouse(element: HTMLElement, type: "pointerover" | "pointerout") {
    const event = new MouseEvent(type, { bubbles: true });
    Object.defineProperty(event, "pointerType", { value: "mouse" });
    fireEvent(element, event);
}

const teammate: TeammateView = {
    index: 1,
    name: "Zezima",
    characterId: "wizard",
    hp: 20,
    maxHp: 25,
    down: false,
    left: false,
    revivable: false,
    reviveProgress: 0,
    immune: false,
};

const weapon: SlotView = {
    id: "magic_missile",
    name: "Magic missile",
    level: 3,
    maxLevel: 8,
    iconObjId: 1,
    rarityColor: "#fff",
    stats: [{ text: "Damage 13", english: "Damage 13" }],
};

const helm: ItemView = {
    id: "helm_of_neitiznot",
    name: "Helm of neitiznot",
    objId: 10828,
    rarity: { name: "Rare", color: "#00f" },
    kindLabel: "Head slot",
    lines: [{ text: "+2 armour", english: "+2 armour" }],
};

const loadout: HudView = {
    mapId: "lumbridge",
    level: 7,
    maxWeapons: 6,
    maxPassives: 6,
    weapons: [weapon],
    passives: [],
    stats: [],
    statRows: [],
    gear: [
        { slot: "head", name: "Head", item: helm },
        { slot: "body", name: "Body" },
    ],
    inventory: [],
    rerolls: 0,
    banishes: 0,
};

afterEach(cleanup);

test("a teammate's weapons and gear show their cards when pointed at", () => {
    render(<PartyFrames party={[teammate]} loadoutOf={() => ({ hud: loadout })} />);
    fireEvent.click(screen.getByRole("button", { expanded: false }));

    const missile = screen.getByRole("button", { name: "Magic missile" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    mouse(missile, "pointerover");
    const card = screen.getByRole("tooltip");
    expect(card).toHaveTextContent("Magic missile");
    expect(card).toHaveTextContent("3");
    expect(card).toHaveTextContent("Damage 13");
    mouse(missile, "pointerout");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    const head = screen.getByRole("button", { name: "Helm of neitiznot" });
    mouse(head, "pointerover");
    expect(screen.getByRole("tooltip")).toHaveTextContent("Helm of neitiznot");
    expect(screen.getByRole("tooltip")).toHaveTextContent("+2 armour");
    // Only what they're wearing is shown
    expect(screen.queryByRole("button", { name: /Body/ })).not.toBeInTheDocument();
});
