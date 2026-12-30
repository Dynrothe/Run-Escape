import { useState } from "react";

import type { GameClient } from "../client/GameClient";
import type { UiSnapshot } from "../client/GameStore";
import {
    HOUSE_DEED_COST,
    HOUSE_FIRST_NAMES,
    HOUSE_SECOND_NAMES,
    HouseName,
    houseName,
} from "../content/house";
import { buyHouse, getHouseValue } from "../core/house";
import { t } from "../i18n";
import { Coins } from "./Coins";
import "./House.css";
import { CoinsShort, ComfortList, FeastList, HouseToasts, RankProgress } from "./HouseParts";
import { HouseShare, HouseVisit } from "./HouseVisit";
import { TabBar } from "./TabBar";
import { useMenuKeys } from "./menuKeys";

// The House screen, from the title or a co-op room's Menu: buying the deed, what the house does for
// your runs, the way into it, other players' houses to visit, and yours for them to

type Props = { ui: UiSnapshot; client: GameClient };
type Tab = "home" | "visit" | "share";

function rollName(): HouseName {
    const roll = (names: readonly string[]) => Math.floor(Math.random() * names.length);
    return [roll(HOUSE_FIRST_NAMES), roll(HOUSE_SECOND_NAMES)];
}

export function HouseScreen({ ui, client }: Props): JSX.Element {
    const [tab, setTab] = useState<Tab>(client.visitTab ? "visit" : "home");
    const { save } = ui;
    const open = (next: Tab) => {
        client.visitTab = next === "visit";
        setTab(next);
    };
    useMenuKeys({
        onBack: () => client.leaveMenu(),
        onConfirm: tab === "home" && save.house ? () => void client.enterHouse() : undefined,
    });
    return (
        <div className="ui-fill ui-center">
            <div className="ui-panel rs-border rs-background ui-house">
                <h2>{t("ui.house.title")}</h2>
                <TabBar
                    tabs={[
                        { id: "home", name: t("ui.house.tab_home") },
                        { id: "visit", name: t("ui.house.tab_visit") },
                        ...(save.house
                            ? [{ id: "share" as const, name: t("ui.house.tab_share") }]
                            : []),
                    ]}
                    open={tab}
                    onOpen={open}
                    idPrefix="ui-house"
                    label={t("ui.house.tabs")}
                />
                <div
                    className="ui-house-body"
                    id={`ui-house-page-${tab}`}
                    role="tabpanel"
                    aria-labelledby={`ui-house-tab-${tab}`}
                >
                    {tab === "visit" ? (
                        <HouseVisit ui={ui} client={client} />
                    ) : tab === "share" && save.house ? (
                        <HouseShare ui={ui} client={client} />
                    ) : save.house ? (
                        <>
                            <div className="ui-house-front">
                                <h3 className="ui-house-name">{houseName(save.house.name)}</h3>
                                <RankProgress value={getHouseValue(save.house)} />
                            </div>
                            <ComfortList save={save} client={client} />
                            <FeastList save={save} client={client} />
                        </>
                    ) : (
                        <Deed ui={ui} client={client} />
                    )}
                </div>
                <div className="ui-row ui-house-foot">
                    <button className="ui-button" onClick={() => client.leaveMenu()}>
                        {t("canvas.back")}
                    </button>
                    <Coins amount={save.coins} />
                    {tab === "home" && save.house ? (
                        <button
                            className="ui-button ui-button-go"
                            onClick={() => void client.enterHouse()}
                        >
                            {t("ui.house.enter")}
                        </button>
                    ) : (
                        <span />
                    )}
                </div>
            </div>
            <HouseToasts ui={ui} />
        </div>
    );
}

// Before there's a house: what one's for, and the deed to it
function Deed({ ui, client }: Props): JSX.Element {
    const [name, setName] = useState(rollName);
    const short = ui.save.coins < HOUSE_DEED_COST;
    return (
        <div className="ui-house-deed">
            <p>{t("ui.house.intro")}</p>
            <ul>
                <li>{t("ui.house.why_comforts")}</li>
                <li>{t("ui.house.why_feasts")}</li>
                <li>{t("ui.house.why_ranks")}</li>
                <li>{t("ui.house.why_visit")}</li>
            </ul>
            <div className="ui-house-deed-name">
                <span className="ui-house-dim">{t("ui.house.deed")}</span>
                <span className="ui-house-name">{houseName(name)}</span>
                <button className="ui-button ui-button-small" onClick={() => setName(rollName())}>
                    {t("ui.house.another_name")}
                </button>
            </div>
            <div className="ui-house-deed-buy">
                <Coins amount={HOUSE_DEED_COST} />
                <button
                    className="ui-button ui-button-go"
                    disabled={short}
                    onClick={() => {
                        if (client.changeHouse((save) => buyHouse(save, name))) {
                            void client.enterHouse();
                        }
                    }}
                >
                    {t("ui.house.buy_deed")}
                </button>
                <CoinsShort save={ui.save} cost={HOUSE_DEED_COST} />
            </div>
        </div>
    );
}
