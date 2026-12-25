import { ReactNode } from "react";

import { isCoarsePointer } from "../../util/DeviceUtil";
import type { GameClient } from "../client/GameClient";
import type { PadButton } from "../client/GamePad";
import type { HouseHandView } from "../client/HouseBuilder";
import { housePieceName } from "../content/house";
import { getFurniture, getPieceIconLoc } from "../content/houseFurniture";
import type { FurnishProblem } from "../core/house";
import type { SaveData } from "../core/save";
import { fmtNum, t } from "../i18n";
import { Coins } from "./Coins";
import "./House.css";
import { describeKindRooms } from "./HouseFurnish";
import { CoinsShort, NeedLine } from "./HouseParts";
import { ItemIcon } from "./ItemIcon";
import { KeyHint } from "./PadHint";

// The bar for the furniture in hand (client/HouseBuilder.ts): what it is and costs, why it can't go
// where it is, and what can be done with it. The mouse and the keys do all of it without the bar.

export function HouseHand({
    save,
    hand,
    client,
}: {
    save: SaveData;
    hand: HouseHandView;
    client: GameClient;
}): JSX.Element {
    const { kind, piece } = getFurniture(hand.key)!;
    const { problem, cost, laid, resting } = hand;
    return (
        <div className="ui-panel rs-border rs-background ui-house-hand">
            <div className="ui-house-hand-what" role="status">
                <ItemIcon locId={getPieceIconLoc(piece)} standing size={36} />
                <span className="ui-card-body">
                    <span className="ui-card-title">{housePieceName(kind, piece)}</span>
                    {problem === "need" ? (
                        <NeedLine save={save} need={piece.needs!} />
                    ) : problem === "coins" ? (
                        <CoinsShort save={save} cost={cost} />
                    ) : problem ? (
                        <span className="ui-card-short">
                            {problem === "locked"
                                ? describeKindRooms(kind)
                                : t(
                                      `ui.house.problem.${problem satisfies Exclude<FurnishProblem, "need" | "coins" | "locked">}`,
                                  )}
                        </span>
                    ) : resting ? (
                        <span className="ui-house-dim">{t("ui.house.place_another")}</span>
                    ) : cost > 0 ? (
                        <Coins amount={cost} />
                    ) : (
                        <span className="ui-house-owned">
                            {t(hand.moving ? "ui.house.moving" : "ui.house.piece_owned")}
                        </span>
                    )}
                </span>
            </div>
            <div className="ui-house-hand-buttons">
                <HandButton
                    keyLabel="Enter"
                    pad="south"
                    className="ui-house-confirm"
                    disabled={problem !== undefined || resting}
                    onPress={() => client.placeFurniture()}
                >
                    {t("ui.house.place")}
                </HandButton>
                {hand.canTurn && (
                    <HandButton
                        keyLabel="R"
                        pad="west"
                        onPress={() => client.furnish((builder) => builder.turn())}
                    >
                        {t("ui.house.turn")}
                    </HandButton>
                )}
                {laid && (
                    <Size
                        label={t(laid.across ? "ui.house.width" : "ui.house.length")}
                        size={laid.w}
                        keys="Q E"
                        onStep={(by) => client.furnish((builder) => builder.resize(by, 0))}
                    />
                )}
                {laid?.across && (
                    <Size
                        label={t("ui.house.depth")}
                        size={laid.h}
                        keys="Z C"
                        onStep={(by) => client.furnish((builder) => builder.resize(0, by))}
                    />
                )}
                {hand.moving && !hand.swapping && (
                    <HandButton
                        keyLabel="X"
                        pad="north"
                        onPress={() => client.furnish((builder) => builder.putAway())}
                    >
                        {t("ui.house.put_away")}
                    </HandButton>
                )}
                <HandButton
                    keyLabel="Esc"
                    pad="east"
                    onPress={() => client.furnish((builder) => builder.drop())}
                >
                    {t("ui.common.cancel")}
                </HandButton>
            </div>
        </div>
    );
}

function HandButton({
    keyLabel,
    pad,
    className = "",
    disabled,
    onPress,
    children,
}: {
    keyLabel: string;
    pad: PadButton;
    className?: string;
    disabled?: boolean;
    onPress: () => void;
    children: ReactNode;
}): JSX.Element {
    return (
        <button
            className={"ui-button ui-button-small " + className}
            disabled={disabled}
            // The keys stay the piece's
            onMouseDown={(e) => e.preventDefault()}
            onClick={onPress}
        >
            {children}
            {!isCoarsePointer && <KeyHint keyLabel={keyLabel} pad={pad} className="ui-house-key" />}
        </button>
    );
}

function Size({
    label,
    size,
    keys,
    onStep,
}: {
    label: string;
    size: number;
    keys: string;
    onStep: (by: number) => void;
}): JSX.Element {
    return (
        <span className="ui-house-size" role="group" aria-label={label}>
            <button
                className="ui-button ui-button-small"
                aria-label={t("ui.house.less", { name: label })}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onStep(-1)}
            >
                −
            </button>
            <span title={isCoarsePointer ? label : `${label} (${keys})`}>{fmtNum(size)}</span>
            <button
                className="ui-button ui-button-small"
                aria-label={t("ui.house.more", { name: label })}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onStep(1)}
            >
                +
            </button>
        </span>
    );
}
