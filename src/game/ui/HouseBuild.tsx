import { CSSProperties, MouseEvent, ReactNode, useEffect, useRef, useState } from "react";

import type { GameClient } from "../client/GameClient";
import type { HouseView } from "../client/HouseSession";
import {
    HOUSE_CELLS,
    HOUSE_FIRST_NAMES,
    HOUSE_LANDS,
    HOUSE_SECOND_NAMES,
    HOUSE_STYLES,
    HouseRoomDef,
    HouseSide,
    houseLandName,
    houseRoomDescription,
    houseRoomName,
    houseStyleName,
} from "../content/house";
import { HOUSE_ROOMS, HOUSE_ROOM_BY_ID, getRoomIconLoc } from "../content/houseRooms";
import {
    HousePlan,
    PlacedRoom,
    SavedRoom,
    buyPlot,
    buyRoom,
    canHoldPieces,
    canHoldRoom,
    findRoomIndex,
    furnishRoom,
    getCutOffRooms,
    getFurnishCost,
    getHousePlan,
    getNextPlot,
    getRoomSide,
    hasRoomForPieces,
    isLastGarden,
    isOnPlot,
    nameHouse,
    ownsLand,
    ownsStyle,
    placeRoom,
    roomAt,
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
import { Furnish } from "./HouseFurnish";
import { CoinsShort } from "./HouseParts";
import { ItemIcon } from "./ItemIcon";
import { TabBar } from "./TabBar";
import { releaseFocus } from "./menuKeys";

// Building: a panel beside the house, so you can walk about it as you change it. Whatever costs
// coins is tried out first (GameClient.previewHouse), and bought from the bar at the bottom.

type Tab = "furnish" | "rooms" | "look";
type Props = { save: SaveData; house: HouseView; client: GameClient };
type Cell = readonly [x: number, y: number];

// How many of the last things pressed useKeptPlace goes back through
const PLACES_KEPT = 6;

// Most presses here redraw what was pressed: a piece that's put away goes, Buy goes with its bar. With
// the keyboard or a controller that would put the highlight back at the start, so it goes to the
// last thing pressed that's still there (data-place names each), or else to the first of the list.
// away: the keys are the furniture's that's in hand.
function useKeptPlace(away: boolean) {
    const panel = useRef<HTMLDivElement>(null);
    const places = useRef<string[]>([]);
    const pressed = useRef(false);
    const hold = useRef(away);
    hold.current = away;
    const restore = () => {
        const { activeElement, body } = document;
        if (!pressed.current || !panel.current || hold.current) {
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
    // Back from putting furniture down, which nothing's highlighted for
    useEffect(() => {
        if (!away) {
            restore();
        }
    }, [away]);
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
    const kept = useKeptPlace(house.hand !== undefined);
    const open = (next: Tab) => {
        client.previewHouse(undefined);
        client.furnish((builder) => {
            builder.close();
            return true;
        });
        setTab(next);
    };
    if (!save.house) {
        return null;
    }
    return (
        <div
            {...kept}
            className="ui-panel rs-border rs-background ui-house-build"
            data-pad-start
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
    label = t("ui.house.buy_for", { cost: fmtNum(cost) }),
    children,
    more,
    onBuy,
    onCancel,
}: {
    save: SaveData;
    name: string;
    cost: number;
    // On its button
    label?: string;
    children?: ReactNode;
    // Another way to buy it
    more?: ReactNode;
    onBuy: () => void;
    onCancel: () => void;
}): JSX.Element {
    return (
        <div className="ui-house-buy" role="status">
            <div className="ui-house-buy-what">
                <span className="ui-card-title">{name}</span>
                {children}
                <CoinsShort save={save} cost={cost} />
            </div>
            <div className="ui-house-buy-buttons">
                <button className="ui-button ui-button-small" onClick={onCancel}>
                    {t("ui.common.cancel")}
                </button>
                {/* Not ui-button-go: a controller's Start presses that wherever the highlight is, and
                    it's Start that opens and shuts this panel */}
                <button
                    className="ui-button ui-button-small ui-house-confirm"
                    disabled={save.coins < cost}
                    onClick={onBuy}
                >
                    {label}
                </button>
                {more}
            </div>
        </div>
    );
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
    const furnished = offered ? offered.cost + getFurnishCost(house, offered) : 0;
    const buy = (room: HouseRoomDef, isFurnished: boolean) => {
        const bought = client.changeHouse((save) => {
            const index = buyRoom(save, room.id, cell);
            if (index >= 0 && isFurnished) {
                furnishRoom(save, index);
            }
            return index >= 0;
        });
        if (bought) {
            onOffer(undefined);
        }
    };
    return (
        <>
            {!cell && <p className="ui-house-dim">{t("ui.house.pick_cell")}</p>}
            {stored.length > 0 && (
                <>
                    <h3 className="ui-house-heading">{t("ui.house.stored")}</h3>
                    <div className="ui-house-list">
                        {stored.map(([{ id }, index]) => {
                            const room = HOUSE_ROOM_BY_ID.get(id)!;
                            const fits = hasRoomForPieces(house, index);
                            return (
                                <button
                                    key={index}
                                    className="ui-card ui-house-slot"
                                    disabled={!cell || !fits}
                                    onClick={() =>
                                        client.changeHouse(({ house }) =>
                                            placeRoom(house!, index, cell![0], cell![1]),
                                        )
                                    }
                                >
                                    <ItemIcon locId={getRoomIconLoc(room)} standing size={36} />
                                    <span className="ui-card-body">
                                        <span className="ui-card-title">{houseRoomName(room)}</span>
                                        {!fits && (
                                            <span className="ui-card-short">
                                                {t("ui.house.problem.house")}
                                            </span>
                                        )}
                                    </span>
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
                    return (
                        <button
                            key={room.id}
                            data-place={`room:${room.id}`}
                            className={
                                "ui-card ui-house-slot" +
                                (offered === room ? " ui-card-selected" : "") +
                                (full ? " ui-house-unmet" : "")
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
                    label={t("ui.house.buy_empty_for", { cost: fmtNum(offered.cost) })}
                    onCancel={() => onOffer(undefined)}
                    onBuy={() => buy(offered, false)}
                    more={
                        offered.furnished.length > 0 &&
                        canHoldPieces(house, offered.furnished) && (
                            <button
                                className="ui-button ui-button-small ui-house-confirm"
                                disabled={save.coins < furnished}
                                onClick={() => buy(offered, true)}
                            >
                                {t("ui.house.buy_furnished_for", { cost: fmtNum(furnished) })}
                            </button>
                        )
                    }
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
                        client.previewHouse(undefined);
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
                        client.previewHouse({ kind: "style", id });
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
                        client.previewHouse({ kind: "land", id });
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
                    onCancel={() => client.previewHouse(undefined)}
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
