import { useEffect, useRef, useState } from "react";

import type { GameClient } from "../client/GameClient";
import type { HouseView } from "../client/HouseSession";
import {
    HOUSE_COMFORT_BY_ID,
    HouseGroupId,
    HouseKindDef,
    HousePieceDef,
    MAX_ROOM_PIECES,
    PlacedPiece,
    houseComfortName,
    houseGroupName,
    houseKindName,
    housePieceName,
    houseRoomName,
} from "../content/house";
import {
    HOUSE_GROUPS,
    HOUSE_KINDS,
    getFurniture,
    getPieceIconLoc,
    getPieceKey,
} from "../content/houseFurniture";
import { HOUSE_ROOM_BY_ID } from "../content/houseRooms";
import {
    PlacedRoom,
    canHoldPieces,
    countStored,
    emptyRoom,
    findRoomIndex,
    furnishRoom,
    getFurnishCost,
    getHouseFill,
    getHousePlan,
    hasKind,
    meetsHouseNeed,
    roomAt,
} from "../core/house";
import { getTurns, isLaidByTile } from "../core/housePlacing";
import type { SaveData } from "../core/save";
import { fmtNum, t } from "../i18n";
import { Coins } from "./Coins";
import { Dropdown } from "./Dropdown";
import { BonusLines, CoinsShort, NeedLine } from "./HouseParts";
import { ItemIcon } from "./ItemIcon";
import { releaseFocus } from "./menuKeys";

// The building panel's Furnish page (HouseBuild.tsx): what's in the room, to move, turn, swap or
// put away, and what there is to put in it. A piece that's pressed goes into the player's hand
// (client/HouseBuilder.ts), and HouseHud.tsx has the bar for that.

type Props = { save: SaveData; house: HouseView; client: GameClient };
// What's put away has a place in the list of its own
type Group = HouseGroupId | "stored";

export function Furnish({ save, house, client }: Props): JSX.Element {
    const saved = save.house!;
    const plan = getHousePlan(saved);
    const { picked } = house;
    // The shop, or what there is of a piece's own kind to go in its place
    const [page, setPage] = useState<"room" | "shop" | "swap">("room");
    const [group, setGroup] = useState<Group>("seats");
    // The room with the piece that's picked, or else the one you're in
    const index =
        picked?.room ?? (house.cell && findRoomIndex(saved, house.cell[0], house.cell[1]));
    const at = index === undefined ? undefined : saved.rooms[index]?.at;
    const placed = at && roomAt(plan, at[0], at[1]);
    const pickedPiece = picked && placed?.pieces[picked.piece];
    const swapped = page === "swap" && pickedPiece ? getFurniture(pickedPiece[0]) : undefined;
    useEffect(() => {
        // One picked in the house while the shop's open is shown in its room
        setPage((page) => (picked || page === "swap" ? "room" : page));
    }, [picked?.room, picked?.piece]);
    const step = (by: number) => {
        const from = placed ? plan.rooms.indexOf(placed) : -1;
        const next = plan.rooms[(from + by + plan.rooms.length) % plan.rooms.length];
        client.furnish((builder) => builder.pick(undefined));
        client.goToRoom(next.x, next.y);
    };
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
            ) : page === "room" || (page === "swap" && !swapped) ? (
                <RoomFurniture
                    save={save}
                    house={house}
                    client={client}
                    placed={placed}
                    index={index!}
                    onShop={() => {
                        client.furnish((builder) => builder.pick(undefined));
                        setPage("shop");
                    }}
                    onSwap={() => setPage("swap")}
                />
            ) : (
                <>
                    <button
                        className="ui-button ui-button-small ui-house-back"
                        data-place="back"
                        onClick={() => setPage("room")}
                    >
                        ◂ {t("ui.house.back_to_room")}
                    </button>
                    {swapped ? (
                        <Kind
                            save={save}
                            kind={swapped.kind}
                            shown={swapped.piece}
                            onTake={(key) => client.furnish((builder) => builder.takePicked(key))}
                        />
                    ) : (
                        <Shop
                            save={save}
                            group={group}
                            inHand={house.hand?.key}
                            onGroup={setGroup}
                            onTake={(key) =>
                                client.furnish((builder) => builder.take(key, placed.x, placed.y))
                            }
                        />
                    )}
                </>
            )}
        </>
    );
}

// ---- What's in the room ----

// Says how full the house is from here on
const FILL_SHOWN = 0.7;

function RoomFurniture({
    save,
    house,
    client,
    placed,
    index,
    onShop,
    onSwap,
}: Props & {
    placed: PlacedRoom;
    index: number;
    onShop: () => void;
    onSwap: () => void;
}): JSX.Element {
    const { room, pieces } = placed;
    const { picked } = house;
    const cost = getFurnishCost(save.house!, HOUSE_ROOM_BY_ID.get(room.id)!);
    const fits = canHoldPieces(save.house!, room.furnished);
    const fill = getHouseFill(save.house!);
    return (
        <>
            <div className="ui-house-room-buttons">
                <button
                    className="ui-button ui-button-small ui-house-confirm"
                    data-place="shop"
                    onClick={onShop}
                >
                    {t("ui.house.add_furniture")}
                </button>
                <button
                    className="ui-button ui-button-small"
                    data-place="undo"
                    disabled={!house.canUndo}
                    onClick={(e) => {
                        client.furnish((builder) => builder.undo());
                        releaseFocus(e);
                    }}
                >
                    {t("ui.house.undo")}
                </button>
                {pieces.length > 0 && (
                    <button
                        className="ui-button ui-button-small"
                        data-place="empty"
                        onClick={(e) => {
                            client.furnish((builder) =>
                                builder.change(({ house }) => emptyRoom(house!, index)),
                            );
                            releaseFocus(e);
                        }}
                    >
                        {t("ui.house.empty_room")}
                    </button>
                )}
            </div>
            {pieces.length === 0 ? (
                <div className="ui-house-empty">
                    <p className="ui-house-dim">{t("ui.house.room_empty")}</p>
                    {room.furnished.length > 0 && (
                        <>
                            <button
                                className="ui-button ui-button-small"
                                data-place="furnish"
                                disabled={save.coins < cost || !fits}
                                onClick={(e) => {
                                    client.furnish((builder) =>
                                        builder.change((save) => furnishRoom(save, index)),
                                    );
                                    releaseFocus(e);
                                }}
                            >
                                {cost > 0
                                    ? t("ui.house.furnish_for", { cost: fmtNum(cost) })
                                    : t("ui.house.furnish_free")}
                            </button>
                            {fits ? (
                                <CoinsShort save={save} cost={cost} />
                            ) : (
                                <span className="ui-card-short">{t("ui.house.problem.house")}</span>
                            )}
                        </>
                    )}
                </div>
            ) : (
                <>
                    <p className="ui-house-dim">
                        {t("ui.house.pick_piece")}{" "}
                        {t("ui.house.piece_count", { n: pieces.length, max: MAX_ROOM_PIECES })}
                        {fill >= FILL_SHOWN &&
                            ` ${t("ui.house.fill", { n: Math.floor(fill * 100) })}`}
                    </p>
                    <div className="ui-house-list">
                        {pieces.map((piece, i) => (
                            <RoomPiece
                                key={i}
                                client={client}
                                piece={piece}
                                index={i}
                                picked={picked?.room === index && picked.piece === i}
                                onPick={(on) =>
                                    client.furnish((builder) =>
                                        builder.pick(on ? { room: index, piece: i } : undefined),
                                    )
                                }
                                onSwap={onSwap}
                            />
                        ))}
                    </div>
                </>
            )}
        </>
    );
}

function RoomPiece({
    client,
    piece: placed,
    index,
    picked,
    onPick,
    onSwap,
}: {
    client: GameClient;
    piece: PlacedPiece;
    index: number;
    picked: boolean;
    onPick: (on: boolean) => void;
    onSwap: () => void;
}): JSX.Element {
    const [key, , , , w = 1, h = 1] = placed;
    const { kind, piece } = getFurniture(key)!;
    const card = useRef<HTMLDivElement>(null);
    // One picked in the house itself comes into view
    useEffect(() => {
        if (picked) {
            // Optional in jsdom
            card.current?.scrollIntoView?.({ block: "nearest" });
        }
    }, [picked]);
    return (
        <div ref={card} className="ui-house-piece">
            <button
                data-place={`piece:${index}`}
                className={"ui-card ui-house-slot" + (picked ? " ui-card-selected" : "")}
                aria-pressed={picked}
                onClick={(e) => {
                    onPick(!picked);
                    releaseFocus(e);
                }}
            >
                <ItemIcon locId={getPieceIconLoc(piece)} standing size={36} />
                <span className="ui-card-body">
                    <span className="ui-card-title">{housePieceName(kind, piece)}</span>
                    {isLaidByTile(kind.place) && (
                        <span className="ui-house-dim">
                            {t("ui.house.size", { w: fmtNum(w), h: fmtNum(h) })}
                        </span>
                    )}
                    <Gives kind={kind} />
                </span>
            </button>
            {picked && (
                <div className="ui-house-room-buttons">
                    <button
                        className="ui-button ui-button-small"
                        data-place="move"
                        onClick={() => client.furnish((builder) => builder.takePicked())}
                    >
                        {t("ui.house.move")}
                    </button>
                    {getTurns(kind.place).length > 1 && (
                        <button
                            className="ui-button ui-button-small"
                            data-place="turn"
                            onClick={(e) => {
                                client.furnish((builder) => builder.turnPicked());
                                releaseFocus(e);
                            }}
                        >
                            {t("ui.house.turn")}
                        </button>
                    )}
                    {kind.pieces.length > 1 && (
                        <button
                            className="ui-button ui-button-small"
                            data-place="swap"
                            onClick={onSwap}
                        >
                            {t("ui.house.swap")}
                        </button>
                    )}
                    <button
                        className="ui-button ui-button-small"
                        data-place="away"
                        onClick={() => client.furnish((builder) => builder.putAway())}
                    >
                        {t("ui.house.put_away")}
                    </button>
                </div>
            )}
        </div>
    );
}

function Gives({ kind }: { kind: HouseKindDef }): JSX.Element | null {
    const comfort = kind.comfort && HOUSE_COMFORT_BY_ID.get(kind.comfort);
    return comfort ? (
        <span className="ui-house-gives">
            {t("ui.house.gives", { name: houseComfortName(comfort) })}
        </span>
    ) : null;
}

// ---- What there is to put in it ----

function Shop({
    save,
    group,
    inHand,
    onGroup,
    onTake,
}: {
    save: SaveData;
    group: Group;
    inHand: string | undefined;
    onGroup: (group: Group) => void;
    onTake: (key: string) => void;
}): JSX.Element {
    const house = save.house!;
    const hasStored = Object.keys(house.stored ?? {}).length > 0;
    const shown: Group = group === "stored" && !hasStored ? "seats" : group;
    const groups: Group[] = [
        ...(hasStored ? (["stored"] as const) : []),
        ...HOUSE_GROUPS.map(({ id }) => id),
    ];
    const kinds = HOUSE_KINDS.filter((kind) =>
        shown === "stored"
            ? kind.pieces.some((piece) => countStored(house, getPieceKey(kind, piece)) > 0)
            : kind.group === shown,
    );
    const sold = kinds.filter((kind) => shown === "stored" || hasKind(house, kind));
    const locked = kinds.filter((kind) => !sold.includes(kind));
    // One kind's pieces at a time, as some groups have dozens. The first of them to begin with.
    const [picked, setPicked] = useState<{ group: Group; kind?: string }>();
    const open = picked?.group === shown ? picked.kind : sold[0]?.id;
    return (
        <>
            <Dropdown
                value={shown}
                options={groups}
                label={t("ui.house.furniture_groups")}
                renderOption={(id) =>
                    id === "stored"
                        ? t("ui.house.stored")
                        : houseGroupName(HOUSE_GROUPS.find((group) => group.id === id)!)
                }
                onPick={onGroup}
            />
            {sold.map((kind) =>
                shown === "stored" ? (
                    <Kind
                        key={kind.id}
                        save={save}
                        kind={kind}
                        onlyStored
                        inHand={inHand}
                        onTake={onTake}
                    />
                ) : (
                    <Kind
                        key={kind.id}
                        save={save}
                        kind={kind}
                        open={kind.id === open}
                        onOpen={(isOpen) =>
                            setPicked({ group: shown, kind: isOpen ? kind.id : undefined })
                        }
                        inHand={inHand}
                        onTake={onTake}
                    />
                ),
            )}
            {locked.length > 0 && (
                <>
                    <h3 className="ui-house-heading">{t("ui.house.more_with_rooms")}</h3>
                    <div className="ui-house-list">
                        {locked.map((kind) => (
                            <div key={kind.id} className="ui-card ui-card-locked ui-house-slot">
                                <ItemIcon
                                    locId={getPieceIconLoc(kind.pieces[0])}
                                    standing
                                    size={36}
                                />
                                <span className="ui-card-body">
                                    <span className="ui-card-title">{houseKindName(kind)}</span>
                                    <span className="ui-house-dim">{describeKindRooms(kind)}</span>
                                    <Gives kind={kind} />
                                </span>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </>
    );
}

// The rooms that bring a kind in, any one of them
export const describeKindRooms = (kind: HouseKindDef): string =>
    t("ui.house.comes_with", {
        rooms: kind.rooms.map((id) => houseRoomName(HOUSE_ROOM_BY_ID.get(id)!)).join(", "),
    });

// A kind's pieces, each taken in hand as it's pressed. onOpen: they're only listed while it's open.
// shown: the one that's there to be swapped.
function Kind({
    save,
    kind,
    onlyStored,
    open = true,
    onOpen,
    shown,
    inHand,
    onTake,
}: {
    save: SaveData;
    kind: HouseKindDef;
    onlyStored?: boolean;
    open?: boolean;
    onOpen?: (open: boolean) => void;
    shown?: HousePieceDef;
    inHand?: string;
    onTake: (key: string) => void;
}): JSX.Element {
    const house = save.house!;
    const comfort = kind.comfort && HOUSE_COMFORT_BY_ID.get(kind.comfort);
    return (
        <>
            {onOpen ? (
                <button
                    data-place={`kind:${kind.id}`}
                    className="ui-button ui-house-kind"
                    aria-expanded={open}
                    onClick={(e) => {
                        onOpen(!open);
                        releaseFocus(e);
                    }}
                >
                    <span>{houseKindName(kind)}</span>
                    {comfort && <Gives kind={kind} />}
                    <span className="ui-house-kind-caret" aria-hidden />
                </button>
            ) : (
                <h3 className="ui-house-heading">
                    {houseKindName(kind)}
                    {comfort && <Gives kind={kind} />}
                </h3>
            )}
            <div className="ui-house-list" hidden={!open}>
                {(open ? kind.pieces : []).map((piece) => {
                    const key = getPieceKey(kind, piece);
                    const stored = countStored(house, key);
                    if (onlyStored && stored === 0) {
                        return null;
                    }
                    const met = stored > 0 || meetsHouseNeed(save, piece.needs);
                    const on = piece === shown || key === inHand;
                    return (
                        <button
                            key={piece.id}
                            data-place={`take:${key}`}
                            className={
                                "ui-card ui-house-slot" +
                                (on ? " ui-card-selected" : "") +
                                (met ? "" : " ui-house-unmet")
                            }
                            aria-pressed={on}
                            disabled={piece === shown}
                            onClick={() => onTake(key)}
                        >
                            <ItemIcon locId={getPieceIconLoc(piece)} standing size={36} />
                            <span className="ui-card-body">
                                <span className="ui-card-title">{housePieceName(kind, piece)}</span>
                                {comfort && piece.grade && (
                                    <BonusLines bonus={comfort.grades[piece.grade - 1]} />
                                )}
                                {!met && <NeedLine save={save} need={piece.needs!} />}
                                {stored > 0 ? (
                                    <span className="ui-house-owned">
                                        {t("ui.house.stored_count", { n: fmtNum(stored) })}
                                    </span>
                                ) : (
                                    <span className="ui-house-price">
                                        <Coins amount={piece.cost} />
                                        {isLaidByTile(kind.place) && (
                                            <span className="ui-house-dim">
                                                {t("ui.house.a_tile")}
                                            </span>
                                        )}
                                    </span>
                                )}
                            </span>
                        </button>
                    );
                })}
            </div>
        </>
    );
}
