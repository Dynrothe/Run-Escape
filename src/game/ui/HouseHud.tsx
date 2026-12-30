import { ReactNode } from "react";

import { isCoarsePointer } from "../../util/DeviceUtil";
import type { GameClient } from "../client/GameClient";
import type { UiSnapshot } from "../client/GameStore";
import type { HouseNear, HouseView } from "../client/HouseSession";
import { getHouseRank, houseName, houseRankName } from "../content/house";
import { getHouseValue } from "../core/house";
import { t } from "../i18n";
import { Coins } from "./Coins";
import { CameraZoomSlider, Minimap } from "./GameUi";
import "./House.css";
import { HouseBuild } from "./HouseBuild";
import { ComfortList, FeastList, HouseToasts } from "./HouseParts";
import { HouseGuest } from "./HouseVisit";
import { KeyHint } from "./PadHint";
import { TouchStick } from "./TouchControls";
import { useDialog } from "./useDialog";

// Walking round a house (GameClient.enterHouse): in place of a run's HUD, its name, the minimap,
// what the furniture in reach does, and the way to build or leave. The windows open over it, and
// the building one leaves room to walk about beside it.

type Props = { ui: UiSnapshot; house: HouseView; client: GameClient };

export function HouseRun({ ui, house, client }: Props): JSX.Element {
    const { save } = ui;
    const mine = house.shared === undefined;
    const value = house.shared?.value ?? (save.house ? getHouseValue(save.house) : 0);
    const { window, near, hand } = house;
    return (
        <div
            className={
                "ui-fill ui-run" +
                (window === "build" ? " ui-house-building" : "") +
                (hand ? " ui-house-carrying" : "")
            }
        >
            {/* With furniture in hand, a finger's for that (client/HousePointer.ts) */}
            {isCoarsePointer && !hand && (
                <div className="ui-touch">
                    <TouchStick
                        client={client}
                        onTap={
                            window === "build" ? (x, y) => client.pickFurniture(x, y) : undefined
                        }
                    />
                </div>
            )}
            <div className="ui-house-top">
                <div className="ui-house-title">
                    <span className="ui-house-name">{houseName(house.plan.name)}</span>
                    <span className="ui-house-title-rank">
                        {houseRankName(getHouseRank(value))}
                    </span>
                    {mine && <Coins amount={save.coins} />}
                    {house.building && (
                        <span className="ui-house-busy" role="status">
                            {t("ui.house.building")}
                        </span>
                    )}
                </div>
                <div className="ui-hud-right">
                    <Minimap client={client} muted={ui.audio.muted} />
                    {isCoarsePointer && <CameraZoomSlider client={client} disabled={false} />}
                </div>
            </div>
            {window !== "build" && (
                <div className="ui-house-bottom">
                    {near && !window && (
                        <button
                            className="ui-button ui-button-go ui-house-act"
                            onClick={() => client.useHouse()}
                        >
                            {describeNear(near, mine)}
                            {!isCoarsePointer && (
                                <KeyHint
                                    keyLabel={t("controls.key.space")}
                                    pad="south"
                                    className="ui-house-key"
                                />
                            )}
                        </button>
                    )}
                    <div className="ui-house-actions">
                        <button
                            className="ui-button ui-house-act"
                            onClick={() =>
                                client.openHouseWindow(
                                    window ? undefined : mine ? "build" : "visit",
                                )
                            }
                        >
                            {t(mine ? "ui.house.build" : "ui.house.about")}
                            {!isCoarsePointer && (
                                <KeyHint keyLabel="B" pad="start" className="ui-house-key" />
                            )}
                        </button>
                        <button className="ui-button" onClick={() => client.leaveHouse()}>
                            {t("ui.house.leave")}
                        </button>
                    </div>
                </div>
            )}
            {window === "build" && <HouseBuild save={save} house={house} client={client} />}
            {window === "feast" && (
                <HouseWindow client={client}>
                    {(titleId) => <FeastList save={save} client={client} titleId={titleId} />}
                </HouseWindow>
            )}
            {window === "comfort" && (
                <HouseWindow client={client}>
                    {(titleId) => <ComfortList save={save} client={client} titleId={titleId} />}
                </HouseWindow>
            )}
            {window === "visit" && house.shared && (
                <HouseWindow client={client} leaves>
                    {(titleId) => (
                        <HouseGuest
                            shared={house.shared!}
                            save={save}
                            client={client}
                            titleId={titleId}
                        />
                    )}
                </HouseWindow>
            )}
            <HouseToasts ui={ui} />
        </div>
    );
}

function describeNear({ use }: HouseNear, mine: boolean): string {
    return use ? t(`ui.house.act.${use}`) : t(mine ? "ui.house.act.comfort" : "ui.house.act.rest");
}

// children: given the id its heading has to have, which names the window. leaves: with the way out
// of the house in it, as a controller only gets to what's in a window.
function HouseWindow({
    client,
    leaves,
    children,
}: {
    client: GameClient;
    leaves?: boolean;
    children: (titleId: string) => ReactNode;
}): JSX.Element {
    const { titleId, dialogProps } = useDialog<HTMLDivElement>();
    return (
        <div className="ui-modal">
            <div {...dialogProps} className="ui-panel rs-border rs-background ui-house-window">
                <div className="ui-house-body">{children(titleId)}</div>
                <div className="ui-row ui-house-foot">
                    <button className="ui-button" onClick={() => client.openHouseWindow(undefined)}>
                        {t("canvas.back")}
                    </button>
                    {leaves && (
                        <button className="ui-button" onClick={() => client.leaveHouse()}>
                            {t("ui.house.leave")}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
