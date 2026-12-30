import { ReactNode } from "react";

import { isCoarsePointer } from "../../util/DeviceUtil";
import {
    HOUSE_COMFORT_BY_ID,
    HOUSE_STYLE_BY_ID,
    HouseGroupId,
    HouseKindDef,
    HousePieceDef,
    HouseRoomDef,
    MAX_ROOM_PIECES,
    houseGroupName,
    housePieceName,
} from "../content/house";
import {
    HOUSE_GROUPS,
    HOUSE_KINDS,
    getFurniture,
    getPieceIconLoc,
    getPieceKey,
} from "../content/houseFurniture";
import {
    canHoldPieces,
    countStored,
    emptyRoom,
    findRoomIndex,
    furnishRoom,
    getFurnishCost,
    getHouseFill,
    getHousePlan,
    meetsHouseNeed,
    roomAt,
} from "../core/house";
import { isLaidByTile } from "../core/housePlacing";
import type { SaveData } from "../core/save";
import { fmtNum, t } from "../i18n";
import type { BuildPageProps } from "./HouseBuild";
import { BonusLines, CoinsShort, Gives, NeedLine } from "./HouseParts";
import { HouseTile, ShowInfo, TilePrice, labelPrice } from "./HouseTiles";
import { ItemIcon } from "./ItemIcon";
import { releaseFocus } from "./menuKeys";

// The building panel's Furniture page (HouseBuild.tsx): everything there is to put in the house, a
// kind of thing at a time, and what's in the room already. One that's pressed goes into the player's
// hand (client/HouseBuilder.ts), and HouseBar.tsx has the bar for that.

// What the page has on it: a group of the furniture, what's been put away, or what's in the room
export type FurnishView = HouseGroupId | "stored" | "room";

// The group with the most in it that suits a room, to begin with
export function getFirstView(room: HouseRoomDef | undefined): FurnishView {
    const count = (group: HouseGroupId) =>
        HOUSE_KINDS.filter((kind) => kind.group === group && kind.rooms.includes(room?.id ?? ""))
            .length;
    const [first] = [...HOUSE_GROUPS].sort((a, b) => count(b.id) - count(a.id));
    return first.id;
}

export function Furnish({
    save,
    house,
    client,
    view,
    onView,
    swapping,
    onSwapped,
    onInfo,
}: BuildPageProps & {
    view: FurnishView;
    onView: (view: FurnishView) => void;
    // Another of the kind of the piece that's picked is being picked in its place
    swapping: boolean;
    onSwapped: () => void;
}): JSX.Element {
    const saved = save.house!;
    const plan = getHousePlan(saved);
    const { picked, hand, cell } = house;
    const placed = cell && roomAt(plan, cell[0], cell[1]);
    const index = placed && findRoomIndex(saved, placed.x, placed.y);

    const pickedPiece = picked && saved.rooms[picked.room]?.pieces?.[picked.piece];
    const swapped = getFurniture(
        hand?.swapping ? hand.key : swapping && pickedPiece ? pickedPiece[0] : "",
    );
    if (swapped) {
        return (
            <>
                <div className="ui-house-heading">
                    {t("ui.house.swap_for")}
                    <button
                        className="ui-button ui-button-small"
                        data-place="back"
                        onClick={() => {
                            client.furnish((builder) => builder.drop());
                            onSwapped();
                        }}
                    >
                        {t("canvas.back")}
                    </button>
                </div>
                <div className="ui-house-tiles">
                    {swapped.kind.pieces.map((piece) => (
                        <PieceTile
                            key={piece.id}
                            save={save}
                            kind={swapped.kind}
                            piece={piece}
                            on={piece === swapped.piece}
                            onInfo={onInfo}
                            onTake={(key) =>
                                client.furnish((builder) => {
                                    // One tried there already goes back first
                                    builder.drop();
                                    return builder.takePicked(key);
                                })
                            }
                        />
                    ))}
                </div>
            </>
        );
    }

    const hasStored = Object.keys(saved.stored ?? {}).length > 0;
    const shown = view === "stored" && !hasStored ? "room" : view;
    // Over the room you're in, or your first with none here
    const over = placed ?? plan.rooms[0];
    const take = (key: string) => client.furnish((builder) => builder.take(key, over.x, over.y));
    const isEmpty = placed !== undefined && placed.pieces.length === 0;
    return (
        <>
            {isEmpty && placed.room.furnished.length > 0 && (
                <FurnishAll save={save} client={client} room={placed.room} index={index!} />
            )}
            <Views
                style={saved.style}
                shown={shown}
                hasStored={hasStored}
                onView={onView}
                onInfo={onInfo}
            />
            {shown === "room" ? (
                <RoomPieces
                    save={save}
                    house={house}
                    client={client}
                    index={index}
                    onInfo={onInfo}
                />
            ) : (
                <Shop save={save} shown={shown} inHand={hand?.key} onInfo={onInfo} onTake={take} />
            )}
        </>
    );
}

// ---- What to look at ----

const STORED_ICON = getPieceIconLoc(getFurniture("wardrobe.oak_drawers")!.piece);

function Views({
    style,
    shown,
    hasStored,
    onView,
    onInfo,
}: {
    // The house's: a room is drawn as one of its walls
    style: string;
    shown: FurnishView;
    hasStored: boolean;
    onView: (view: FurnishView) => void;
    onInfo: ShowInfo;
}): JSX.Element {
    const views: { id: FurnishView; name: string; iconLoc: number }[] = [
        { id: "room", name: t("ui.house.in_room"), iconLoc: HOUSE_STYLE_BY_ID.get(style)!.iconLoc },
        ...(hasStored
            ? [{ id: "stored" as const, name: t("ui.house.stored"), iconLoc: STORED_ICON }]
            : []),
        ...HOUSE_GROUPS.map((group) => ({
            id: group.id,
            name: houseGroupName(group),
            iconLoc: getPieceIconLoc(
                HOUSE_KINDS.find((kind) => kind.group === group.id)!.pieces[0],
            ),
        })),
    ];
    return (
        <div className="ui-house-views" role="group" aria-label={t("ui.house.furniture_groups")}>
            {views.map(({ id, name, iconLoc }) => (
                <button
                    key={id}
                    data-place={`view:${id}`}
                    className={"ui-card ui-house-view" + (shown === id ? " ui-card-selected" : "")}
                    aria-label={name}
                    aria-pressed={shown === id}
                    onPointerEnter={() => onInfo({ name })}
                    onPointerLeave={() => onInfo(undefined)}
                    onFocus={() => onInfo({ name })}
                    onBlur={() => onInfo(undefined)}
                    onClick={(e) => {
                        onView(id);
                        releaseFocus(e);
                    }}
                >
                    <ItemIcon locId={iconLoc} standing size={28} />
                </button>
            ))}
        </div>
    );
}

function Heading({ children, aside }: { children: ReactNode; aside?: ReactNode }): JSX.Element {
    return (
        <h3 className="ui-house-heading">
            {children}
            {aside !== undefined && <span className="ui-house-count">{aside}</span>}
        </h3>
    );
}

// ---- What's in the room ----

// Says how full the house is from here on
const FILL_SHOWN = 0.7;

// A room with nothing in it can be had with its furniture in it
function FurnishAll({
    save,
    client,
    room,
    index,
}: {
    save: SaveData;
    client: BuildPageProps["client"];
    room: HouseRoomDef;
    index: number;
}): JSX.Element {
    const cost = getFurnishCost(save.house!, room);
    const fits = canHoldPieces(save.house!, room.furnished);
    return (
        <div className="ui-house-offer">
            <span className="ui-house-dim">{t("ui.house.room_empty")}</span>
            <button
                className="ui-button ui-button-small ui-house-confirm"
                data-place="furnish"
                disabled={save.coins < cost || !fits}
                onClick={(e) => {
                    client.furnish((builder) => builder.change((save) => furnishRoom(save, index)));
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
        </div>
    );
}

function RoomPieces({
    save,
    house,
    client,
    index,
    onInfo,
}: BuildPageProps & { index: number | undefined }): JSX.Element {
    const pieces = index === undefined ? undefined : (save.house!.rooms[index].pieces ?? []);
    if (!pieces) {
        return (
            <>
                <Heading>{t("ui.house.in_room")}</Heading>
                <p className="ui-house-dim">{t("ui.house.no_room_here")}</p>
            </>
        );
    }
    const { picked } = house;
    const fill = getHouseFill(save.house!);
    return (
        <>
            <Heading aside={t("ui.house.piece_count", { n: pieces.length, max: MAX_ROOM_PIECES })}>
                {t("ui.house.in_room")}
            </Heading>
            {fill >= FILL_SHOWN && (
                <p className="ui-house-dim">{t("ui.house.fill", { n: Math.floor(fill * 100) })}</p>
            )}
            <div className="ui-house-tiles">
                {pieces.map(([key, , , , w = 1, h = 1], i) => {
                    const { kind, piece } = getFurniture(key)!;
                    const on = picked?.room === index && picked?.piece === i;
                    return (
                        <HouseTile
                            key={i}
                            place={`piece:${i}`}
                            iconLoc={getPieceIconLoc(piece)}
                            name={housePieceName(kind, piece)}
                            note={
                                isLaidByTile(kind.place)
                                    ? t("ui.house.size", { w: fmtNum(w), h: fmtNum(h) })
                                    : undefined
                            }
                            on={on}
                            gives={kind.comfort !== undefined}
                            about={<Gives kind={kind} />}
                            onInfo={onInfo}
                            // As in the house itself: once to pick it, again to take it up
                            onPress={() =>
                                client.furnish((builder) =>
                                    on
                                        ? builder.takePicked()
                                        : builder.pick({ room: index!, piece: i }),
                                )
                            }
                        />
                    );
                })}
            </div>
            {pieces.length > 0 && (
                <button
                    className="ui-button ui-button-small ui-house-aside"
                    data-place="empty"
                    onClick={(e) => {
                        client.furnish((builder) =>
                            builder.change(({ house }) => emptyRoom(house!, index!)),
                        );
                        releaseFocus(e);
                    }}
                >
                    {t("ui.house.empty_room")}
                </button>
            )}
        </>
    );
}

// ---- What there is to put in it ----

function Shop({
    save,
    shown,
    inHand,
    onInfo,
    onTake,
}: {
    save: SaveData;
    shown: HouseGroupId | "stored";
    inHand: string | undefined;
    onInfo: ShowInfo;
    onTake: (key: string) => void;
}): JSX.Element {
    const house = save.house!;
    const isStored = shown === "stored";
    const kinds = HOUSE_KINDS.filter((kind) => isStored || kind.group === shown);
    const group = HOUSE_GROUPS.find(({ id }) => id === shown);
    return (
        <>
            <Heading>{group ? houseGroupName(group) : t("ui.house.stored")}</Heading>
            <div className="ui-house-tiles">
                {kinds.flatMap((kind) =>
                    kind.pieces
                        .filter(
                            (piece) =>
                                !isStored || countStored(house, getPieceKey(kind, piece)) > 0,
                        )
                        .map((piece) => (
                            <PieceTile
                                key={getPieceKey(kind, piece)}
                                save={save}
                                kind={kind}
                                piece={piece}
                                on={getPieceKey(kind, piece) === inHand}
                                onInfo={onInfo}
                                onTake={onTake}
                            />
                        )),
                )}
            </div>
        </>
    );
}

// One piece there is to have, taken in hand as it's pressed. One that needs something done first can
// be too, to see it in place: it's only not sold.
function PieceTile({
    save,
    kind,
    piece,
    on,
    onInfo,
    onTake,
}: {
    save: SaveData;
    kind: HouseKindDef;
    piece: HousePieceDef;
    on: boolean;
    onInfo: ShowInfo;
    onTake: (key: string) => void;
}): JSX.Element {
    const key = getPieceKey(kind, piece);
    const stored = countStored(save.house!, key);
    const met = stored > 0 || meetsHouseNeed(save, piece.needs);
    const name = housePieceName(kind, piece);
    const comfort = kind.comfort && HOUSE_COMFORT_BY_ID.get(kind.comfort);
    const owned = t("ui.house.stored_count", { n: fmtNum(stored) });
    return (
        <HouseTile
            place={`take:${key}`}
            iconLoc={getPieceIconLoc(piece)}
            name={name}
            label={stored > 0 ? `${name}, ${owned}` : labelPrice(name, piece.cost)}
            note={
                stored > 0 ? (
                    <span className="ui-house-owned">×{fmtNum(stored)}</span>
                ) : (
                    <TilePrice save={save} cost={piece.cost} />
                )
            }
            on={on}
            locked={!met}
            gives={comfort !== undefined && piece.grade !== undefined}
            about={
                <>
                    {stored > 0 && <span className="ui-house-owned">{owned}</span>}
                    {stored === 0 && isLaidByTile(kind.place) && (
                        <span className="ui-house-dim">
                            {t("ui.house.a_tile", { cost: fmtNum(piece.cost) })}
                        </span>
                    )}
                    {comfort && piece.grade && (
                        <>
                            <Gives kind={kind} />
                            <BonusLines bonus={comfort.grades[piece.grade - 1]} />
                        </>
                    )}
                    {!met && <NeedLine save={save} need={piece.needs!} />}
                </>
            }
            onInfo={onInfo}
            onPress={() => onTake(key)}
        />
    );
}

// What the panel's foot says with nothing pointed at
export const getFurnishHint = (): string =>
    t(isCoarsePointer ? "ui.house.furnish_hint_touch" : "ui.house.furnish_hint");
