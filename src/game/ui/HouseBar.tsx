import { ReactNode } from "react";

import { isCoarsePointer } from "../../util/DeviceUtil";
import type { GameClient } from "../client/GameClient";
import type { PadButton } from "../client/GamePad";
import type { HouseHandView } from "../client/HouseBuilder";
import type { HousePreview, HouseView } from "../client/HouseSession";
import {
    HOUSE_LAND_BY_ID,
    HOUSE_STYLE_BY_ID,
    houseLandName,
    housePieceName,
    houseRoomDescription,
    houseRoomName,
    houseStyleName,
} from "../content/house";
import { getFurniture, getPieceIconLoc } from "../content/houseFurniture";
import { HOUSE_ROOM_BY_ID, getRoomIconLoc } from "../content/houseRooms";
import {
    FurnishProblem,
    PiecePlace,
    buyPlot,
    buyRoom,
    canHoldPieces,
    furnishRoom,
    getCutOffRooms,
    getFurnishCost,
    getNextPlot,
    roomAt,
    useLand,
    useStyle,
} from "../core/house";
import { getTurns } from "../core/housePlacing";
import type { SaveData } from "../core/save";
import { fmtNum, t } from "../i18n";
import { Coins } from "./Coins";
import "./House.css";
import { CoinsShort, Gives, NeedLine } from "./HouseParts";
import { ItemIcon } from "./ItemIcon";
import { KeyHint } from "./PadHint";

// The bar under the house while it's being built: whatever's being handled, and all that can be
// done with it. That's the furniture in hand (client/HouseBuilder.ts), or what's being tried out
// before it's bought, or the piece that's picked. With none of those it goes from room to room, takes
// back the last change, and ends the building.

type Props = { save: SaveData; house: HouseView; client: GameClient };

export function HouseBar({ save, house, client, onSwap }: Props & { onSwap: () => void }) {
    const { hand, preview, picked } = house;
    if (hand) {
        return <HandBar save={save} hand={hand} client={client} />;
    }
    if (preview) {
        return <OfferBar save={save} house={house} preview={preview} client={client} />;
    }
    if (picked) {
        return <PickedBar save={save} picked={picked} client={client} onSwap={onSwap} />;
    }
    return <ToolBar house={house} client={client} />;
}

function Bar({
    iconLoc,
    title,
    lines,
    children,
}: {
    iconLoc?: number;
    title: string;
    lines?: ReactNode;
    // Its buttons
    children: ReactNode;
}): JSX.Element {
    return (
        <div className="ui-panel rs-border rs-background ui-house-tray">
            <div className="ui-house-tray-what" role="status">
                {iconLoc !== undefined && <ItemIcon locId={iconLoc} standing size={36} />}
                <span className="ui-card-body">
                    <span className="ui-card-title">{title}</span>
                    {lines}
                </span>
            </div>
            <div className="ui-house-tray-buttons">{children}</div>
        </div>
    );
}

function BarButton({
    place,
    keyLabel,
    pad,
    main,
    disabled,
    onPress,
    children,
}: {
    place: string;
    keyLabel?: string;
    pad?: PadButton;
    // What the bar's there for. Not ui-button-go: a controller's Start presses that wherever the
    // highlight is, and it's Start that ends the building.
    main?: boolean;
    disabled?: boolean;
    onPress: () => void;
    children: ReactNode;
}): JSX.Element {
    return (
        <button
            data-place={`bar:${place}`}
            className={"ui-button ui-button-small" + (main ? " ui-house-confirm" : "")}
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

// ---- The furniture in hand: what it costs, or why it can't go where it is ----

function HandBar({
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
        <Bar
            iconLoc={getPieceIconLoc(piece)}
            title={housePieceName(kind, piece)}
            lines={
                problem === "need" ? (
                    <NeedLine save={save} need={piece.needs!} />
                ) : problem === "coins" ? (
                    <CoinsShort save={save} cost={cost} />
                ) : problem ? (
                    <span className="ui-card-short">
                        {t(
                            `ui.house.problem.${problem satisfies Exclude<FurnishProblem, "need" | "coins">}`,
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
                )
            }
        >
            <BarButton
                place="put"
                keyLabel="Enter"
                pad="south"
                main
                disabled={problem !== undefined || resting}
                onPress={() => client.placeFurniture()}
            >
                {t("ui.house.place")}
            </BarButton>
            {hand.canTurn && (
                <BarButton
                    place="turn"
                    keyLabel="R"
                    pad="west"
                    onPress={() => client.furnish((builder) => builder.turn())}
                >
                    {t("ui.house.turn")}
                </BarButton>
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
                <BarButton
                    place="away"
                    keyLabel="X"
                    pad="north"
                    onPress={() => client.furnish((builder) => builder.putAway())}
                >
                    {t("ui.house.put_away")}
                </BarButton>
            )}
            <BarButton
                place="cancel"
                keyLabel="Esc"
                pad="east"
                onPress={() => client.furnish((builder) => builder.drop())}
            >
                {t("ui.common.cancel")}
            </BarButton>
        </Bar>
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

// ---- A piece in the house that's picked ----

function PickedBar({
    save,
    picked,
    client,
    onSwap,
}: {
    save: SaveData;
    picked: PiecePlace;
    client: GameClient;
    onSwap: () => void;
}): JSX.Element | null {
    const placed = save.house?.rooms[picked.room]?.pieces?.[picked.piece];
    const furniture = placed && getFurniture(placed[0]);
    if (!furniture) {
        return null;
    }
    const { kind, piece } = furniture;
    return (
        <Bar
            iconLoc={getPieceIconLoc(piece)}
            title={housePieceName(kind, piece)}
            lines={<Gives kind={kind} />}
        >
            <BarButton
                place="move"
                main
                onPress={() => client.furnish((builder) => builder.takePicked())}
            >
                {t("ui.house.move")}
            </BarButton>
            {getTurns(kind.place).length > 1 && (
                <BarButton
                    place="turn"
                    keyLabel="R"
                    pad="west"
                    onPress={() => client.furnish((builder) => builder.turnPicked())}
                >
                    {t("ui.house.turn")}
                </BarButton>
            )}
            {kind.pieces.length > 1 && (
                <BarButton place="swap" onPress={onSwap}>
                    {t("ui.house.swap")}
                </BarButton>
            )}
            <BarButton
                place="away"
                keyLabel="X"
                pad="north"
                onPress={() => client.furnish((builder) => builder.putAway())}
            >
                {t("ui.house.put_away")}
            </BarButton>
            <BarButton
                place="cancel"
                keyLabel="Esc"
                pad="east"
                onPress={() => client.furnish((builder) => builder.pick(undefined))}
            >
                {t("ui.house.let_go")}
            </BarButton>
        </Bar>
    );
}

// ---- What's being tried out, to buy ----

function OfferBar({
    save,
    house,
    preview,
    client,
}: Props & { preview: HousePreview }): JSX.Element {
    const cancel = (
        <BarButton
            place="cancel"
            keyLabel="Esc"
            pad="east"
            onPress={() => client.previewHouse(undefined)}
        >
            {t("ui.common.cancel")}
        </BarButton>
    );
    if (preview.kind === "room") {
        return (
            <RoomOffer save={save} house={house} preview={preview} client={client}>
                {cancel}
            </RoomOffer>
        );
    }
    const { name, cost, iconLoc, buy } = describeOffer(save, preview);
    return (
        <Bar
            iconLoc={iconLoc}
            title={name}
            lines={
                <>
                    <span className="ui-house-dim">{t("ui.house.trying")}</span>
                    <CoinsShort save={save} cost={cost} />
                </>
            }
        >
            <BarButton
                place="buy"
                main
                disabled={save.coins < cost}
                onPress={() => client.changeHouse(buy)}
            >
                {t("ui.house.buy_for", { cost: fmtNum(cost) })}
            </BarButton>
            {cancel}
        </Bar>
    );
}

function describeOffer(
    save: SaveData,
    preview: Exclude<HousePreview, { kind: "room" }>,
): { name: string; cost: number; iconLoc?: number; buy: (save: SaveData) => boolean } {
    if (preview.kind === "plot") {
        const name = t("ui.house.plot_next", { n: preview.id });
        return { name, cost: getNextPlot(save.house!)?.cost ?? 0, buy: buyPlot };
    }
    const { id } = preview;
    if (preview.kind === "style") {
        const style = HOUSE_STYLE_BY_ID.get(id)!;
        return { ...style, name: houseStyleName(style), buy: (save) => useStyle(save, id) };
    }
    const land = HOUSE_LAND_BY_ID.get(id)!;
    return { ...land, name: houseLandName(land), buy: (save) => useLand(save, id) };
}

// A room on the cell it'd go on: empty, or with the furniture it's shown with
function RoomOffer({
    save,
    house,
    preview,
    client,
    children,
}: Props & {
    preview: Extract<HousePreview, { kind: "room" }>;
    children: ReactNode;
}): JSX.Element {
    const { id, x, y, turn } = preview;
    const room = HOUSE_ROOM_BY_ID.get(id)!;
    const furnished = room.cost + getFurnishCost(save.house!, room);
    const isCutOff = getCutOffRooms(house.plan).some((it) => it.x === x && it.y === y);
    const buy = (isFurnished: boolean) =>
        client.changeHouse((save) => {
            const index = buyRoom(save, id, [x, y], turn);
            if (index >= 0 && isFurnished) {
                furnishRoom(save, index);
            }
            return index >= 0;
        });
    return (
        <Bar
            iconLoc={getRoomIconLoc(room)}
            title={houseRoomName(room)}
            lines={
                <>
                    {isCutOff ? (
                        <span className="ui-house-warning">{t("ui.house.cut_off_here")}</span>
                    ) : (
                        <span className="ui-house-dim">{houseRoomDescription(room)}</span>
                    )}
                    <CoinsShort save={save} cost={room.cost} />
                </>
            }
        >
            {room.furnished.length > 0 && canHoldPieces(save.house!, room.furnished) && (
                <BarButton
                    place="furnished"
                    main
                    disabled={save.coins < furnished}
                    onPress={() => buy(true)}
                >
                    {t("ui.house.buy_furnished_for", { cost: fmtNum(furnished) })}
                </BarButton>
            )}
            <BarButton
                place="empty"
                main
                disabled={save.coins < room.cost}
                onPress={() => buy(false)}
            >
                {t("ui.house.buy_empty_for", { cost: fmtNum(room.cost) })}
            </BarButton>
            <BarButton
                place="turn"
                onPress={() => client.previewHouse({ ...preview, turn: (turn + 1) & 3 })}
            >
                {t("ui.house.turn")}
            </BarButton>
            {children}
        </Bar>
    );
}

// ---- With nothing in hand ----

function ToolBar({ house, client }: { house: HouseView; client: GameClient }): JSX.Element {
    const { cell, plan, canUndo } = house;
    const placed = cell && roomAt(plan, cell[0], cell[1]);
    return (
        <div className="ui-panel rs-border rs-background ui-house-tray">
            <div className="ui-house-stepper">
                <button
                    data-place="bar:previous"
                    className="ui-button ui-button-small"
                    aria-label={t("ui.house.previous_room")}
                    title={`${t("ui.house.previous_room")} (Q)`}
                    onClick={() => client.stepRoom(-1)}
                >
                    ◂
                </button>
                <span className="ui-house-name">
                    {placed ? houseRoomName(placed.room) : t("ui.house.outside")}
                </span>
                <button
                    data-place="bar:next"
                    className="ui-button ui-button-small"
                    aria-label={t("ui.house.next_room")}
                    title={`${t("ui.house.next_room")} (E)`}
                    onClick={() => client.stepRoom(1)}
                >
                    ▸
                </button>
            </div>
            <div className="ui-house-tray-buttons">
                <BarButton
                    place="undo"
                    keyLabel="Z"
                    disabled={!canUndo}
                    onPress={() => client.furnish((builder) => builder.undo())}
                >
                    {t("ui.house.undo")}
                </BarButton>
                <BarButton
                    place="done"
                    keyLabel="B"
                    pad="start"
                    main
                    onPress={() => client.openHouseWindow(undefined)}
                >
                    {t("ui.house.done")}
                </BarButton>
            </div>
        </div>
    );
}
