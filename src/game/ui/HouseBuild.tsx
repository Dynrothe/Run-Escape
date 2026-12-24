import { CSSProperties, MouseEvent, ReactNode, useEffect, useRef, useState } from "react";

import type { GameClient } from "../client/GameClient";
import type { HousePreview, HouseView } from "../client/HouseSession";
import {
    HOUSE_CELLS,
    HOUSE_COMFORT_BY_ID,
    HOUSE_FIRST_NAMES,
    HOUSE_LANDS,
    HOUSE_SECOND_NAMES,
    HOUSE_STYLES,
    HouseNeed,
    HousePieceDef,
    HouseRoomDef,
    HouseSide,
    HouseSlotDef,
    describeHouseNeed,
    houseComfortName,
    houseLandName,
    housePieceName,
    houseRoomDescription,
    houseRoomName,
    houseSlotName,
    houseStyleName,
} from "../content/house";
import {
    HOUSE_ROOMS,
    HOUSE_ROOM_BY_ID,
    getPieceIconLoc,
    getRoomIconLoc,
} from "../content/houseRooms";
import {
    HousePlan,
    PlacedRoom,
    SavedRoom,
    buyPiece,
    buyPlot,
    buyRoom,
    canHoldRoom,
    findRoomIndex,
    getCutOffRooms,
    getHouseNeedProgress,
    getHousePlan,
    getNextPlot,
    getPiece,
    getRoomSide,
    isLastGarden,
    isOnPlot,
    meetsHouseNeed,
    nameHouse,
    ownsLand,
    ownsPiece,
    ownsStyle,
    placeRoom,
    roomAt,
    showPiece,
    storeRoom,
    turnRoom,
    useLand,
    useStyle,
} from "../core/house";
import type { SaveData } from "../core/save";
import { fmtNum, t, tp, tr } from "../i18n";
import { Coins } from "./Coins";
import { Dropdown } from "./Dropdown";
import "./House.css";
import { BonusLines, CoinsShort } from "./HouseParts";
import { ItemIcon } from "./ItemIcon";
import { TabBar } from "./TabBar";
import { releaseFocus } from "./menuKeys";

// Building: a panel beside the house, so you can walk about it as you change it. Whatever costs
// coins is tried out first (GameClient.previewPiece), and bought from the bar at the bottom.

type Tab = "furnish" | "rooms" | "look";
type Props = { save: SaveData; house: HouseView; client: GameClient };
type Cell = readonly [x: number, y: number];

// How many of the last things pressed useKeptPlace goes back through
const PLACES_KEPT = 6;

// Most presses here redraw what was pressed: the slot opens its pieces, Buy goes with its bar. With
// the keyboard or a controller that would put the highlight back at the start, so it goes to the
// last thing pressed that's still there (data-place names each), or else to the first of the list.
function useKeptPlace() {
    const panel = useRef<HTMLDivElement>(null);
    const places = useRef<string[]>([]);
    const pressed = useRef(false);
    const restore = () => {
        const { activeElement, body } = document;
        if (!pressed.current || !panel.current) {
            return;
        }
        if (activeElement && activeElement !== body && !activeElement.matches(":disabled")) {
            return;
        }
        const there = [...panel.current.querySelectorAll<HTMLButtonElement>("[data-place]")].filter(
            (el) => !el.disabled,
        );
        const last = places.current.findLast((id) => there.some((el) => el.dataset.place === id));
        const next =
            there.find((el) => el.dataset.place === last) ??
            panel.current.querySelector<HTMLElement>(".ui-house-list button:not(:disabled)");
        next?.focus();
    };
    // Whichever part of the panel it is that's drawn again
    useEffect(() => {
        const observer = new MutationObserver(restore);
        observer.observe(panel.current!, { childList: true, subtree: true });
        return () => observer.disconnect();
    }, []);
    return {
        ref: panel,
        onClickCapture: (e: MouseEvent<HTMLElement>) => {
            const place = (e.target as HTMLElement).closest<HTMLElement>("[data-place]");
            if (place) {
                places.current = [...places.current, place.dataset.place!].slice(-PLACES_KEPT);
            }
            // A pointer's press leaves nothing highlighted (releaseFocus)
            pressed.current = e.detail === 0;
        },
    };
}

export function HouseBuild({ save, house, client }: Props): JSX.Element | null {
    const [tab, setTab] = useState<Tab>("furnish");
    const kept = useKeptPlace();
    const open = (next: Tab) => {
        client.previewPiece(undefined);
        setTab(next);
    };
    if (!save.house) {
        return null;
    }
    return (
        <div
            {...kept}
            className="ui-panel rs-border rs-background ui-house-build"
            role="region"
            aria-label={t("ui.house.build_title")}
        >
            <div className="ui-house-build-head">
                <TabBar
                    tabs={[
                        { id: "furnish", name: t("ui.house.tab_furnish") },
                        { id: "rooms", name: t("ui.house.tab_rooms") },
                        { id: "look", name: t("ui.house.tab_look") },
                    ]}
                    open={tab}
                    onOpen={open}
                    idPrefix="ui-house-build"
                    label={t("ui.house.build_tabs")}
                />
                <button
                    className="ui-button ui-house-close"
                    aria-label={t("ui.house.close")}
                    title={t("ui.house.close")}
                    onClick={() => client.openHouseWindow(undefined)}
                >
                    ×
                </button>
            </div>
            <div
                className="ui-house-build-page"
                id={`ui-house-build-page-${tab}`}
                role="tabpanel"
                aria-labelledby={`ui-house-build-tab-${tab}`}
            >
                {tab === "furnish" ? (
                    <Furnish save={save} house={house} client={client} />
                ) : tab === "rooms" ? (
                    <Rooms
                        save={save}
                        house={house}
                        client={client}
                        onFurnish={() => open("furnish")}
                    />
                ) : (
                    <Look save={save} house={house} client={client} />
                )}
            </div>
        </div>
    );
}

// The bar for what's being tried out or picked: what it is and does, and buying it
function BuyBar({
    save,
    name,
    cost,
    needs,
    children,
    onBuy,
    onCancel,
}: {
    save: SaveData;
    name: string;
    cost: number;
    needs?: HouseNeed;
    children?: ReactNode;
    onBuy: () => void;
    onCancel: () => void;
}): JSX.Element {
    const met = meetsHouseNeed(save, needs);
    return (
        <div className="ui-house-buy" role="status">
            <div className="ui-house-buy-what">
                <span className="ui-card-title">{name}</span>
                {children}
                {!met && <NeedLine save={save} need={needs!} />}
                {met && <CoinsShort save={save} cost={cost} />}
            </div>
            <div className="ui-house-buy-buttons">
                <button className="ui-button ui-button-small" onClick={onCancel}>
                    {t("ui.common.cancel")}
                </button>
                {/* Not ui-button-go: a controller's Start presses that wherever the highlight is, and
                    it's Start that opens and shuts this panel */}
                <button
                    className="ui-button ui-button-small ui-house-confirm"
                    disabled={!met || save.coins < cost}
                    onClick={onBuy}
                >
                    {t("ui.house.buy_for", { cost: fmtNum(cost) })}
                </button>
            </div>
        </div>
    );
}

function NeedLine({ save, need }: { save: SaveData; need: HouseNeed }): JSX.Element {
    const [n, total] = getHouseNeedProgress(save, need);
    return (
        <span className="ui-card-short">
            {total > 1
                ? t("ui.house.need_progress", {
                      need: describeHouseNeed(need),
                      n: fmtNum(n),
                      total: fmtNum(total),
                  })
                : describeHouseNeed(need)}
        </span>
    );
}

// ---- Furnishing the room you're in ----

function Furnish({ save, house, client }: Props): JSX.Element {
    const plan = getHousePlan(save.house!);
    const placed = house.cell && roomAt(plan, house.cell[0], house.cell[1]);
    const [slotId, setSlotId] = useState<string>();
    const key = placed && `${placed.x},${placed.y}`;
    // Walked into another room: its own list, and what was being tried is back in the shop
    useEffect(() => {
        setSlotId(undefined);
        client.previewPiece(undefined);
    }, [client, key]);
    const step = (by: number) => {
        const at = placed ? plan.rooms.indexOf(placed) : -1;
        const next = plan.rooms[(at + by + plan.rooms.length) % plan.rooms.length];
        client.goToRoom(next.x, next.y);
    };
    const slot = placed?.room.slots.find(({ id }) => id === slotId);
    return (
        <>
            <div className="ui-house-room-head">
                <button
                    className="ui-button ui-button-small"
                    aria-label={t("ui.house.previous_room")}
                    title={t("ui.house.previous_room")}
                    onClick={() => step(-1)}
                >
                    ◂
                </button>
                <span className="ui-house-name">
                    {placed ? houseRoomName(placed.room) : t("ui.house.cell_empty")}
                </span>
                <button
                    className="ui-button ui-button-small"
                    aria-label={t("ui.house.next_room")}
                    title={t("ui.house.next_room")}
                    onClick={() => step(1)}
                >
                    ▸
                </button>
            </div>
            {!placed ? (
                <p className="ui-house-dim">{t("ui.house.no_room_here")}</p>
            ) : slot ? (
                <Pieces
                    key={`${key}:${slot.id}`}
                    save={save}
                    client={client}
                    placed={placed}
                    slot={slot}
                    preview={house.preview}
                    onBack={() => {
                        client.previewPiece(undefined);
                        setSlotId(undefined);
                    }}
                />
            ) : (
                <div className="ui-house-list">
                    {placed.room.slots.map((slot) => {
                        const piece = getPiece(slot, placed.slots[slot.id]);
                        return (
                            <button
                                key={slot.id}
                                data-place={`slot:${slot.id}`}
                                className="ui-card ui-house-slot"
                                onClick={() => setSlotId(slot.id)}
                            >
                                <ItemIcon
                                    locId={getPieceIconLoc(piece ?? slot.pieces[0])}
                                    standing
                                    size={36}
                                />
                                <span className="ui-card-body">
                                    <span className="ui-card-title">
                                        {houseSlotName(placed.room, slot)}
                                    </span>
                                    <span className={piece ? undefined : "ui-house-dim"}>
                                        {piece
                                            ? housePieceName(placed.room, slot, piece)
                                            : t("ui.house.slot_empty")}
                                    </span>
                                    {slot.comfort && (
                                        <span className="ui-house-gives">
                                            {t("ui.house.gives", {
                                                name: houseComfortName(
                                                    HOUSE_COMFORT_BY_ID.get(slot.comfort)!,
                                                ),
                                            })}
                                        </span>
                                    )}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </>
    );
}

// What can go in a slot. An owned piece goes up at once, and one that isn't is tried out.
function Pieces({
    save,
    client,
    placed,
    slot,
    preview,
    onBack,
}: {
    save: SaveData;
    client: GameClient;
    placed: PlacedRoom;
    slot: HouseSlotDef;
    preview: HousePreview | undefined;
    onBack: () => void;
}): JSX.Element {
    const { room, x, y } = placed;
    const index = findRoomIndex(save.house!, x, y)!;
    const saved = save.house!.rooms[index];
    const shown = placed.slots[slot.id];
    const tried =
        preview?.kind === "piece" &&
        preview.x === x &&
        preview.y === y &&
        preview.slotId === slot.id
            ? getPiece(slot, preview.pieceId)
            : undefined;
    const pick = (piece: HousePieceDef) => {
        if (ownsPiece(saved, slot.id, piece.id)) {
            client.changeHouse(({ house }) => showPiece(house!, index, slot.id, piece.id));
        } else {
            client.previewPiece({ kind: "piece", x, y, slotId: slot.id, pieceId: piece.id });
        }
    };
    return (
        <>
            <button className="ui-button ui-button-small ui-house-back" onClick={onBack}>
                ◂ {t("ui.house.back_to_slots")}
            </button>
            <h3 className="ui-house-heading">{houseSlotName(room, slot)}</h3>
            <div className="ui-house-list">
                {slot.pieces.map((piece) => {
                    const owned = ownsPiece(saved, slot.id, piece.id);
                    const on = tried ? tried === piece : shown === piece.id;
                    return (
                        <button
                            key={piece.id}
                            data-place={`piece:${piece.id}`}
                            className={
                                "ui-card ui-house-slot" +
                                (on ? " ui-card-selected" : "") +
                                (owned || meetsHouseNeed(save, piece.needs)
                                    ? ""
                                    : " ui-house-unmet")
                            }
                            aria-pressed={on}
                            onClick={(e) => {
                                pick(piece);
                                releaseFocus(e);
                            }}
                        >
                            <ItemIcon locId={getPieceIconLoc(piece)} standing size={36} />
                            <span className="ui-card-body">
                                <span className="ui-card-title">
                                    {housePieceName(room, slot, piece)}
                                </span>
                                <PieceBonus slot={slot} piece={piece} />
                                {owned ? (
                                    <span className="ui-house-owned">
                                        {t(
                                            shown === piece.id
                                                ? "ui.house.piece_shown"
                                                : "ui.house.piece_owned",
                                        )}
                                    </span>
                                ) : (
                                    <Coins amount={piece.cost} />
                                )}
                            </span>
                        </button>
                    );
                })}
                {shown !== undefined && (
                    <button
                        className="ui-card ui-house-slot"
                        onClick={(e) => {
                            client.changeHouse(({ house }) => showPiece(house!, index, slot.id));
                            releaseFocus(e);
                        }}
                    >
                        {t("ui.house.piece_none")}
                    </button>
                )}
            </div>
            {tried && (
                <BuyBar
                    save={save}
                    name={housePieceName(room, slot, tried)}
                    cost={tried.cost}
                    needs={tried.needs}
                    onCancel={() => client.previewPiece(undefined)}
                    onBuy={() =>
                        client.changeHouse((save) => buyPiece(save, index, slot.id, tried.id))
                    }
                >
                    <span className="ui-house-dim">{t("ui.house.trying")}</span>
                </BuyBar>
            )}
        </>
    );
}

function PieceBonus({
    slot,
    piece,
}: {
    slot: HouseSlotDef;
    piece: HousePieceDef;
}): JSX.Element | null {
    const comfort = slot.comfort && HOUSE_COMFORT_BY_ID.get(slot.comfort);
    return comfort && piece.grade ? <BonusLines bonus={comfort.grades[piece.grade - 1]} /> : null;
}

// ---- The plan: which rooms, and where ----

const SIDES: readonly HouseSide[] = ["north", "east", "south", "west"];

function Rooms({ save, house, client, onFurnish }: Props & { onFurnish: () => void }): JSX.Element {
    const saved = save.house!;
    const plan = getHousePlan(saved);
    const [picked, setPicked] = useState<Cell>(() => house.cell ?? [3, 3]);
    // The room being moved, by its place in the house's rooms
    const [moving, setMoving] = useState<number>();
    // The room that's about to be bought
    const [offered, setOffered] = useState<HouseRoomDef>();
    const cutOff = getCutOffRooms(plan);
    const placed = roomAt(plan, picked[0], picked[1]);
    const free = !placed && isOnPlot(saved.plot, picked[0], picked[1]);
    const pick = (x: number, y: number) => {
        setOffered(undefined);
        if (moving !== undefined) {
            client.changeHouse(({ house }) => placeRoom(house!, moving, x, y));
            setMoving(undefined);
        }
        setPicked([x, y]);
    };
    return (
        <>
            <Plan
                plan={plan}
                cutOff={cutOff}
                picked={picked}
                here={house.cell}
                moving={moving !== undefined}
                onPick={pick}
            />
            {cutOff.length > 0 && (
                <p className="ui-house-warning">{tp("ui.house.cut_off_rooms", cutOff.length)}</p>
            )}
            {moving !== undefined ? (
                <div className="ui-house-moving" role="status">
                    {t("ui.house.move_to")}
                    <button
                        className="ui-button ui-button-small"
                        onClick={() => setMoving(undefined)}
                    >
                        {t("ui.common.cancel")}
                    </button>
                </div>
            ) : placed ? (
                <RoomActions
                    save={save}
                    client={client}
                    placed={placed}
                    cutOff={cutOff.includes(placed)}
                    onMove={setMoving}
                    onFurnish={() => {
                        client.goToRoom(placed.x, placed.y);
                        onFurnish();
                    }}
                />
            ) : (
                <RoomShop
                    save={save}
                    client={client}
                    cell={free ? picked : undefined}
                    offered={offered}
                    onOffer={setOffered}
                />
            )}
        </>
    );
}

function Plan({
    plan,
    cutOff,
    picked,
    here,
    moving,
    onPick,
}: {
    plan: HousePlan;
    cutOff: readonly PlacedRoom[];
    picked: Cell;
    here: Cell | undefined;
    moving: boolean;
    onPick: (x: number, y: number) => void;
}): JSX.Element {
    const cells: JSX.Element[] = [];
    // North at the top, as the house stands on screen
    for (let y = HOUSE_CELLS - 1; y >= 0; y--) {
        for (let x = 0; x < HOUSE_CELLS; x++) {
            const placed = roomAt(plan, x, y);
            const onPlot = isOnPlot(plan.plot, x, y);
            const isHere = here?.[0] === x && here[1] === y;
            const names = [
                placed
                    ? houseRoomName(placed.room)
                    : t(onPlot ? "ui.house.cell_empty" : "ui.house.cell_off_plot"),
                ...(isHere ? [t("ui.house.you_are_here")] : []),
                ...(placed && cutOff.includes(placed) ? [t("ui.house.cut_off")] : []),
            ];
            cells.push(
                <button
                    key={`${x},${y}`}
                    data-place={`cell:${x},${y}`}
                    className={[
                        "ui-house-cell",
                        placed ? "ui-house-cell-room" : onPlot ? "ui-house-cell-free" : "",
                        placed?.room.outdoors ? "ui-house-cell-garden" : "",
                        placed && cutOff.includes(placed) ? "ui-house-cell-cut" : "",
                        picked[0] === x && picked[1] === y ? "ui-house-cell-picked" : "",
                        moving && onPlot ? "ui-house-cell-target" : "",
                    ].join(" ")}
                    disabled={!onPlot}
                    aria-pressed={picked[0] === x && picked[1] === y}
                    aria-label={names.join(", ")}
                    title={names.join(", ")}
                    onClick={(e) => {
                        onPick(x, y);
                        releaseFocus(e);
                    }}
                >
                    {placed && <ItemIcon locId={getRoomIconLoc(placed.room)} standing size={28} />}
                    {placed &&
                        SIDES.map((side) => {
                            const kind = getRoomSide(plan, placed, side);
                            return (
                                <span
                                    key={side}
                                    className={`ui-house-side ui-house-side-${side} ui-house-side-${kind}`}
                                />
                            );
                        })}
                    {isHere && <span className="ui-house-here" />}
                </button>,
            );
        }
    }
    return (
        <div
            className="ui-house-plan"
            role="group"
            aria-label={t("ui.house.plan")}
            style={{ "--house-cells": HOUSE_CELLS } as CSSProperties}
        >
            {cells}
        </div>
    );
}

function RoomActions({
    save,
    client,
    placed,
    cutOff,
    onMove,
    onFurnish,
}: {
    save: SaveData;
    client: GameClient;
    placed: PlacedRoom;
    cutOff: boolean;
    onMove: (index: number) => void;
    onFurnish: () => void;
}): JSX.Element {
    const index = findRoomIndex(save.house!, placed.x, placed.y)!;
    const last = isLastGarden(save.house!, index);
    return (
        <div className="ui-house-room">
            <h3 className="ui-house-heading">{houseRoomName(placed.room)}</h3>
            <p className="ui-house-dim">{houseRoomDescription(placed.room)}</p>
            {cutOff && <p className="ui-house-warning">{t("ui.house.cut_off")}</p>}
            <div className="ui-house-room-buttons">
                <button className="ui-button ui-button-small ui-button-go" onClick={onFurnish}>
                    {t("ui.house.go_and_furnish")}
                </button>
                <button
                    className="ui-button ui-button-small"
                    onClick={(e) => {
                        client.changeHouse(({ house }) => turnRoom(house!, index));
                        releaseFocus(e);
                    }}
                >
                    {t("ui.house.turn")}
                </button>
                <button className="ui-button ui-button-small" onClick={() => onMove(index)}>
                    {t("ui.house.move")}
                </button>
                <button
                    className="ui-button ui-button-small"
                    disabled={last}
                    title={last ? t("ui.house.last_garden") : undefined}
                    onClick={() => client.changeHouse(({ house }) => storeRoom(house!, index))}
                >
                    {t("ui.house.put_away")}
                </button>
            </div>
            {last && <p className="ui-house-dim">{t("ui.house.last_garden")}</p>}
        </div>
    );
}

// What can go on an empty cell: a room that's put away, or a new one
function RoomShop({
    save,
    client,
    cell,
    offered,
    onOffer,
}: {
    save: SaveData;
    client: GameClient;
    cell: Cell | undefined;
    offered: HouseRoomDef | undefined;
    onOffer: (room: HouseRoomDef | undefined) => void;
}): JSX.Element {
    const house = save.house!;
    const stored = house.rooms
        .map((room, index): [SavedRoom, number] => [room, index])
        .filter(([room]) => !room.at);
    return (
        <>
            {!cell && <p className="ui-house-dim">{t("ui.house.pick_cell")}</p>}
            {stored.length > 0 && (
                <>
                    <h3 className="ui-house-heading">{t("ui.house.stored")}</h3>
                    <div className="ui-house-list">
                        {stored.map(([{ id }, index]) => {
                            const room = HOUSE_ROOM_BY_ID.get(id)!;
                            return (
                                <button
                                    key={index}
                                    className="ui-card ui-house-slot"
                                    disabled={!cell}
                                    onClick={() =>
                                        client.changeHouse(({ house }) =>
                                            placeRoom(house!, index, cell![0], cell![1]),
                                        )
                                    }
                                >
                                    <ItemIcon locId={getRoomIconLoc(room)} standing size={36} />
                                    <span className="ui-card-title">{houseRoomName(room)}</span>
                                </button>
                            );
                        })}
                    </div>
                </>
            )}
            <h3 className="ui-house-heading">{t("ui.house.new_rooms")}</h3>
            <div className="ui-house-list">
                {HOUSE_ROOMS.map((room) => {
                    const full = !canHoldRoom(house, room);
                    const met = meetsHouseNeed(save, room.needs);
                    return (
                        <button
                            key={room.id}
                            data-place={`room:${room.id}`}
                            className={
                                "ui-card ui-house-slot" +
                                (offered === room ? " ui-card-selected" : "") +
                                (met && !full ? "" : " ui-house-unmet")
                            }
                            aria-pressed={offered === room}
                            disabled={full}
                            onClick={(e) => {
                                onOffer(room);
                                releaseFocus(e);
                            }}
                        >
                            <ItemIcon locId={getRoomIconLoc(room)} standing size={36} />
                            <span className="ui-card-body">
                                <span className="ui-card-title">{houseRoomName(room)}</span>
                                {full ? (
                                    <span className="ui-house-owned">{t("ui.house.have_max")}</span>
                                ) : (
                                    <Coins amount={room.cost} />
                                )}
                            </span>
                        </button>
                    );
                })}
            </div>
            {offered && (
                <BuyBar
                    save={save}
                    name={houseRoomName(offered)}
                    cost={offered.cost}
                    needs={offered.needs}
                    onCancel={() => onOffer(undefined)}
                    onBuy={() => {
                        if (client.changeHouse((save) => buyRoom(save, offered.id, cell) >= 0)) {
                            onOffer(undefined);
                        }
                    }}
                >
                    <span className="ui-house-dim">{houseRoomDescription(offered)}</span>
                </BuyBar>
            )}
        </>
    );
}

// ---- What it's built of, where, and its name ----

function Look({ save, house, client }: Props): JSX.Element {
    const saved = save.house!;
    const { preview } = house;
    const next = getNextPlot(saved);
    // More land, about to be bought
    const [offered, setOffered] = useState(false);
    const style =
        preview?.kind === "style" ? HOUSE_STYLES.find(({ id }) => id === preview.id) : undefined;
    const land =
        preview?.kind === "land" ? HOUSE_LANDS.find(({ id }) => id === preview.id) : undefined;
    const [first, second] = saved.name;
    return (
        <>
            <h3 className="ui-house-heading">{t("ui.house.name")}</h3>
            <div className="ui-house-names">
                <Dropdown
                    value={String(first)}
                    options={HOUSE_FIRST_NAMES.map((_, i) => String(i))}
                    label={t("ui.house.name_first")}
                    renderOption={(i) => tr(`house.first.${i}`, HOUSE_FIRST_NAMES[Number(i)])}
                    onPick={(i) =>
                        client.changeHouse(({ house }) => nameHouse(house!, [Number(i), second]))
                    }
                />
                <Dropdown
                    value={String(second)}
                    options={HOUSE_SECOND_NAMES.map((_, i) => String(i))}
                    label={t("ui.house.name_second")}
                    renderOption={(i) => tr(`house.second.${i}`, HOUSE_SECOND_NAMES[Number(i)])}
                    onPick={(i) =>
                        client.changeHouse(({ house }) => nameHouse(house!, [first, Number(i)]))
                    }
                />
            </div>
            <h3 className="ui-house-heading">
                {t("ui.house.plot")}
                <span className="ui-house-count">{t("ui.house.plot_now", { n: saved.plot })}</span>
            </h3>
            {next ? (
                <button
                    data-place="plot"
                    className={"ui-card ui-house-slot" + (offered ? " ui-card-selected" : "")}
                    aria-pressed={offered}
                    onClick={(e) => {
                        client.previewPiece(undefined);
                        setOffered(true);
                        releaseFocus(e);
                    }}
                >
                    <span className="ui-card-body">
                        <span className="ui-card-title">
                            {t("ui.house.plot_next", { n: next.size })}
                        </span>
                        <Coins amount={next.cost} />
                    </span>
                </button>
            ) : (
                <p className="ui-house-dim">{t("ui.house.plot_max")}</p>
            )}
            <h3 className="ui-house-heading">{t("ui.house.style")}</h3>
            <LookList
                defs={HOUSE_STYLES}
                nameOf={houseStyleName}
                shown={style?.id ?? saved.style}
                owns={(id) => ownsStyle(saved, id)}
                onPick={(id) => {
                    setOffered(false);
                    if (ownsStyle(saved, id)) {
                        client.changeHouse((save) => useStyle(save, id));
                    } else {
                        client.previewPiece({ kind: "style", id });
                    }
                }}
            />
            <h3 className="ui-house-heading">{t("ui.house.land")}</h3>
            <LookList
                defs={HOUSE_LANDS}
                nameOf={houseLandName}
                shown={land?.id ?? saved.land}
                owns={(id) => ownsLand(saved, id)}
                onPick={(id) => {
                    setOffered(false);
                    if (ownsLand(saved, id)) {
                        client.changeHouse((save) => useLand(save, id));
                    } else {
                        client.previewPiece({ kind: "land", id });
                    }
                }}
            />
            {offered && next && (
                <BuyBar
                    save={save}
                    name={t("ui.house.plot_next", { n: next.size })}
                    cost={next.cost}
                    onCancel={() => setOffered(false)}
                    onBuy={() => {
                        client.changeHouse(buyPlot);
                        setOffered(false);
                    }}
                />
            )}
            {(style ?? land) && (
                <BuyBar
                    save={save}
                    name={style ? houseStyleName(style) : houseLandName(land!)}
                    cost={(style ?? land)!.cost}
                    onCancel={() => client.previewPiece(undefined)}
                    onBuy={() =>
                        client.changeHouse((save) =>
                            style ? useStyle(save, style.id) : useLand(save, land!.id),
                        )
                    }
                >
                    <span className="ui-house-dim">{t("ui.house.trying")}</span>
                </BuyBar>
            )}
        </>
    );
}

function LookList<T extends { id: string; cost: number; iconLoc: number }>({
    defs,
    nameOf,
    shown,
    owns,
    onPick,
}: {
    defs: readonly T[];
    nameOf: (def: T) => string;
    shown: string;
    owns: (id: string) => boolean;
    onPick: (id: string) => void;
}): JSX.Element {
    return (
        <div className="ui-house-list">
            {defs.map((def) => (
                <button
                    key={def.id}
                    data-place={`look:${def.id}`}
                    className={
                        "ui-card ui-house-slot" + (shown === def.id ? " ui-card-selected" : "")
                    }
                    aria-pressed={shown === def.id}
                    onClick={(e) => {
                        onPick(def.id);
                        releaseFocus(e);
                    }}
                >
                    <ItemIcon locId={def.iconLoc} standing size={36} />
                    <span className="ui-card-body">
                        <span className="ui-card-title">{nameOf(def)}</span>
                        {owns(def.id) ? (
                            <span className="ui-house-owned">
                                {def.cost === 0 ? t("ui.house.free") : t("ui.house.piece_owned")}
                            </span>
                        ) : (
                            <Coins amount={def.cost} />
                        )}
                    </span>
                </button>
            ))}
        </div>
    );
}
