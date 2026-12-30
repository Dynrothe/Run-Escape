import { CSSProperties, useEffect, useRef, useState } from "react";

import {
    HOUSE_CELLS,
    HouseRoomDef,
    HouseSide,
    houseRoomDescription,
    houseRoomName,
} from "../content/house";
import { HOUSE_ROOMS, HOUSE_ROOM_BY_ID, getRoomIconLoc } from "../content/houseRooms";
import {
    HousePlan,
    PlacedRoom,
    canHoldRoom,
    findRoomIndex,
    getCutOffRooms,
    getHousePlan,
    getNextPlot,
    getRoomSide,
    hasDoorwayTo,
    hasRoomForPieces,
    isLastGarden,
    isOnPlot,
    moveRoom,
    roomAt,
    storeRoom,
    turnRoom,
} from "../core/house";
import { t, tp } from "../i18n";
import { Coins } from "./Coins";
import type { BuildPageProps } from "./HouseBuild";
import { HouseTile, TilePrice, labelPrice } from "./HouseTiles";
import { ItemIcon } from "./ItemIcon";
import { releaseFocus } from "./menuKeys";

// The building panel's Rooms page (HouseBuild.tsx): the plan, and under it what can be done with the
// room that's picked, or what could go on the empty cell that is

export type Cell = readonly [x: number, y: number];

type Props = BuildPageProps & {
    cell: Cell | undefined;
    onCell: (cell: Cell) => void;
    // Shows a room where it'd go, to be bought from the bar
    onOffer: (room: HouseRoomDef) => void;
};

export function Rooms({ save, house, client, cell, onCell, onOffer, onInfo }: Props): JSX.Element {
    const saved = save.house!;
    const { preview } = house;
    // The room being moved, by its place in the house's rooms
    const [moving, setMoving] = useState<number>();
    // With the room or the land that's being tried out
    const cutOff = getCutOffRooms(house.plan);
    const placed = cell && roomAt(getHousePlan(saved), cell[0], cell[1]);
    const next = getNextPlot(saved);
    // What a cell that's just been picked can have, in view under a plan that fills a phone's panel
    const choices = useRef<HTMLDivElement>(null);
    const picked = useRef(false);
    useEffect(() => {
        if (picked.current) {
            picked.current = false;
            choices.current?.querySelector("button")?.scrollIntoView?.({ block: "nearest" });
        }
    });
    const pick = (x: number, y: number) => {
        picked.current = true;
        if (moving === undefined) {
            client.previewHouse(undefined);
        } else {
            client.changeHouse(({ house }) => moveRoom(house!, moving, x, y));
            setMoving(undefined);
        }
        onCell([x, y]);
        client.goToRoom(x, y);
    };
    return (
        <>
            <Plan
                plan={house.plan}
                plot={saved.plot}
                cutOff={cutOff}
                picked={cell}
                here={house.cell}
                offered={preview?.kind === "room" ? [preview.x, preview.y] : undefined}
                moving={moving !== undefined}
                onPick={pick}
            />
            {cutOff.length > 0 && (
                <p className="ui-house-warning">{tp("ui.house.cut_off_rooms", cutOff.length)}</p>
            )}
            <div ref={choices}>
                {moving !== undefined ? (
                    <div className="ui-house-moving" role="status">
                        {t("ui.house.move_to")}
                        <button
                            className="ui-button ui-button-small"
                            data-place="move"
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
                        cutOff={cutOff.some(({ x, y }) => x === placed.x && y === placed.y)}
                        onMove={setMoving}
                    />
                ) : (
                    <RoomShop
                        save={save}
                        house={house}
                        client={client}
                        cell={cell}
                        onOffer={onOffer}
                        onInfo={onInfo}
                    />
                )}
            </div>
            {next && (
                <button
                    data-place="plot"
                    className={
                        "ui-card ui-house-land" +
                        (preview?.kind === "plot" ? " ui-card-selected" : "")
                    }
                    aria-pressed={preview?.kind === "plot"}
                    onClick={(e) => {
                        client.previewHouse({ kind: "plot", id: next.size });
                        releaseFocus(e);
                    }}
                >
                    <span className="ui-card-title">
                        {t("ui.house.plot_next", { n: next.size })}
                    </span>
                    <Coins amount={next.cost} />
                </button>
            )}
        </>
    );
}

const SIDES: readonly HouseSide[] = ["north", "east", "south", "west"];

function Plan({
    plan,
    plot,
    cutOff,
    picked,
    here,
    offered,
    moving,
    onPick,
}: {
    plan: HousePlan;
    // What's owned of it
    plot: number;
    cutOff: readonly PlacedRoom[];
    picked: Cell | undefined;
    here: Cell | undefined;
    offered: Cell | undefined;
    moving: boolean;
    onPick: (x: number, y: number) => void;
}): JSX.Element {
    const isAt = (cell: Cell | undefined, x: number, y: number) => cell?.[0] === x && cell[1] === y;
    // Only the plot, so its rooms are as big as there's space for. North at the top, as the house
    // stands on screen.
    const first = (HOUSE_CELLS - plan.plot) / 2;
    const cells = Array.from({ length: plan.plot ** 2 }, (_, i) => {
        const x = first + (i % plan.plot);
        const y = first + plan.plot - 1 - Math.floor(i / plan.plot);
        const placed = roomAt(plan, x, y);
        const isOwned = isOnPlot(plot, x, y);
        const isHere = isAt(here, x, y);
        const isPicked = isAt(picked, x, y);
        const isCutOff = placed !== undefined && cutOff.includes(placed);
        const names = [
            placed
                ? houseRoomName(placed.room)
                : t(isOwned ? "ui.house.cell_empty" : "ui.house.cell_off_plot"),
            ...(isHere ? [t("ui.house.you_are_here")] : []),
            ...(isCutOff ? [t("ui.house.cut_off")] : []),
        ];
        return (
            <button
                key={`${x},${y}`}
                data-place={`cell:${x},${y}`}
                className={[
                    "ui-house-cell",
                    placed ? "ui-house-cell-room" : isOwned ? "ui-house-cell-free" : "",
                    placed?.room.outdoors ? "ui-house-cell-garden" : "",
                    isCutOff ? "ui-house-cell-cut" : "",
                    isAt(offered, x, y) ? "ui-house-cell-offered" : "",
                    isPicked ? "ui-house-cell-picked" : "",
                    moving && isOwned ? "ui-house-cell-target" : "",
                ].join(" ")}
                disabled={!isOwned}
                aria-pressed={isPicked}
                aria-label={names.join(", ")}
                title={names.join(", ")}
                onClick={(e) => {
                    onPick(x, y);
                    releaseFocus(e);
                }}
            >
                {placed && <ItemIcon locId={getRoomIconLoc(placed.room)} standing size={32} />}
                {placed &&
                    SIDES.map((side) => (
                        <span
                            key={side}
                            className={`ui-house-side ui-house-side-${side} ui-house-side-${getRoomSide(plan, placed, side)}`}
                        />
                    ))}
                {!placed && isOwned && (
                    <span
                        className={
                            "ui-house-plus" +
                            (hasDoorwayTo(plan, x, y) ? " ui-house-plus-doorway" : "")
                        }
                        aria-hidden
                    >
                        +
                    </span>
                )}
                {isHere && <span className="ui-house-here" />}
            </button>
        );
    });
    return (
        <div
            className="ui-house-plan"
            role="group"
            aria-label={t("ui.house.plan")}
            style={{ "--house-cells": plan.plot } as CSSProperties}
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
}: Pick<Props, "save" | "client"> & {
    placed: PlacedRoom;
    cutOff: boolean;
    onMove: (index: number) => void;
}): JSX.Element {
    const index = findRoomIndex(save.house!, placed.x, placed.y)!;
    const last = isLastGarden(save.house!, index);
    return (
        <div>
            <h3 className="ui-house-heading">{houseRoomName(placed.room)}</h3>
            <p className="ui-house-dim">{houseRoomDescription(placed.room)}</p>
            {cutOff && <p className="ui-house-warning">{t("ui.house.cut_off")}</p>}
            <div className="ui-house-room-buttons">
                <button
                    className="ui-button ui-button-small"
                    data-place="turn"
                    onClick={(e) => {
                        client.changeHouse(({ house }) => turnRoom(house!, index));
                        releaseFocus(e);
                    }}
                >
                    {t("ui.house.turn")}
                </button>
                <button
                    className="ui-button ui-button-small"
                    data-place="move"
                    onClick={(e) => {
                        onMove(index);
                        releaseFocus(e);
                    }}
                >
                    {t("ui.house.move")}
                </button>
                <button
                    className="ui-button ui-button-small"
                    data-place="away"
                    disabled={last}
                    onClick={(e) => {
                        client.changeHouse(({ house }) => storeRoom(house!, index));
                        releaseFocus(e);
                    }}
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
    house: { preview },
    client,
    cell,
    onOffer,
    onInfo,
}: Omit<Props, "onCell">): JSX.Element {
    const house = save.house!;
    const stored = house.rooms.flatMap(({ id, at }, index) => (at ? [] : [{ id, index }]));
    const offered = preview?.kind === "room" ? preview.id : undefined;
    return (
        <>
            {stored.length > 0 && (
                <>
                    <h3 className="ui-house-heading">{t("ui.house.stored")}</h3>
                    <div className="ui-house-tiles ui-house-tiles-named">
                        {stored.map(({ id, index }) => {
                            const room = HOUSE_ROOM_BY_ID.get(id)!;
                            const fits = hasRoomForPieces(house, index);
                            return (
                                <HouseTile
                                    key={index}
                                    place={`stored:${index}`}
                                    iconLoc={getRoomIconLoc(room)}
                                    name={houseRoomName(room)}
                                    named
                                    disabled={!cell || !fits}
                                    about={
                                        <span className="ui-house-dim">
                                            {fits
                                                ? houseRoomDescription(room)
                                                : t("ui.house.problem.house")}
                                        </span>
                                    }
                                    onInfo={onInfo}
                                    onPress={() =>
                                        client.changeHouse(({ house }) =>
                                            moveRoom(house!, index, cell![0], cell![1]),
                                        )
                                    }
                                />
                            );
                        })}
                    </div>
                </>
            )}
            <h3 className="ui-house-heading">{t("ui.house.new_rooms")}</h3>
            <div className="ui-house-tiles ui-house-tiles-named">
                {HOUSE_ROOMS.map((room) => {
                    const full = !canHoldRoom(house, room);
                    const name = houseRoomName(room);
                    return (
                        <HouseTile
                            key={room.id}
                            place={`room:${room.id}`}
                            iconLoc={getRoomIconLoc(room)}
                            name={name}
                            named
                            label={
                                full
                                    ? `${name}, ${t("ui.house.have_max")}`
                                    : labelPrice(name, room.cost)
                            }
                            note={
                                full ? (
                                    <span className="ui-house-owned">
                                        {t("ui.house.piece_owned")}
                                    </span>
                                ) : (
                                    <TilePrice save={save} cost={room.cost} />
                                )
                            }
                            on={offered === room.id}
                            disabled={full}
                            about={
                                <span className="ui-house-dim">{houseRoomDescription(room)}</span>
                            }
                            onInfo={onInfo}
                            onPress={() => onOffer(room)}
                        />
                    );
                })}
            </div>
        </>
    );
}
