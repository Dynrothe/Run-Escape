import { MouseEvent, useEffect, useRef, useState } from "react";

import type { GameClient } from "../client/GameClient";
import type { HouseView } from "../client/HouseSession";
import {
    HOUSE_FIRST_NAMES,
    HOUSE_LANDS,
    HOUSE_SECOND_NAMES,
    HOUSE_STYLES,
    HouseRoomDef,
    houseLandName,
    houseRoomName,
    houseStyleName,
} from "../content/house";
import {
    findFacing,
    findFreeCell,
    getHousePlan,
    isOnPlot,
    nameHouse,
    ownsLand,
    ownsStyle,
    roomAt,
    useLand,
    useStyle,
} from "../core/house";
import type { SaveData } from "../core/save";
import { t, tr } from "../i18n";
import { Dropdown } from "./Dropdown";
import "./House.css";
import { HouseBar } from "./HouseBar";
import { Furnish, FurnishView, getFirstView, getFurnishHint } from "./HouseFurnish";
import { Cell, Rooms } from "./HouseRooms";
import { HouseTile, ShowInfo, TileInfo, TilePrice, labelPrice } from "./HouseTiles";
import { TabBar } from "./TabBar";

// Building: a panel beside the house to pick things from, and a bar under it for whatever's been
// picked (HouseBar.tsx), so you can walk about the house as you change it. Everything's tried out in
// the house first, and paid for from the bar.

type Tab = "furnish" | "rooms" | "look";
type Props = { save: SaveData; house: HouseView; client: GameClient };
// Each of its pages. onInfo: says more about a tile at the panel's foot.
export type BuildPageProps = Props & { onInfo: ShowInfo };

// How many of the last things pressed useKeptPlace goes back through
const PLACES_KEPT = 6;

// Most presses here redraw what was pressed: a piece that's put away goes, Buy goes with its bar. With
// the keyboard or a controller that would put the highlight back at the start, so it goes to the
// last thing pressed that's still there (data-place names each), or else to the first of the tiles.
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
            panel.current.querySelector<HTMLElement>(".ui-house-tiles button:not(:disabled)");
        next?.focus();
    };
    // Whichever part of it it is that's drawn again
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
    const saved = save.house;
    const plan = saved && getHousePlan(saved);
    const { picked } = house;
    const hereX = house.cell?.[0];
    const hereY = house.cell?.[1];
    const [tab, setTab] = useState<Tab>("furnish");
    const [view, setView] = useState<FurnishView>(() =>
        getFirstView(plan && house.cell && roomAt(plan, house.cell[0], house.cell[1])?.room),
    );
    const [swapping, setSwapping] = useState(false);
    const [cell, setCell] = useState<Cell>();
    const [info, setInfo] = useState<TileInfo>();
    const kept = useKeptPlace(house.hand !== undefined);
    useEffect(() => {
        // Another's picked, or none is
        setSwapping(false);
        if (picked) {
            // The bar's for that now
            client.previewHouse(undefined);
        }
    }, [picked?.room, picked?.piece]);
    useEffect(() => {
        // The plan goes by where you are
        if (saved && hereX !== undefined && hereY !== undefined) {
            setCell(isOnPlot(saved.plot, hereX, hereY) ? [hereX, hereY] : undefined);
        }
    }, [hereX, hereY]);
    if (!saved || !plan) {
        return null;
    }
    const open = (next: Tab) => {
        client.previewHouse(undefined);
        client.furnish((builder) => {
            builder.close();
            return true;
        });
        setInfo(undefined);
        setTab(next);
    };
    const offer = (room: HouseRoomDef) => {
        const free = cell && isOnPlot(saved.plot, cell[0], cell[1]) && !roomAt(plan, ...cell);
        const at = free ? cell : findFreeCell(plan, room);
        if (!at) {
            setInfo({ name: houseRoomName(room), about: t("ui.house.plot_full") });
            return;
        }
        const [x, y] = at;
        const turn = findFacing(plan, { room, x, y, turn: 0, pieces: room.furnished });
        client.previewHouse({ kind: "room", id: room.id, x, y, turn });
        setCell(at);
        client.goToRoom(x, y);
    };
    const page = { save, house, client, onInfo: setInfo };
    return (
        <div {...kept}>
            <div
                className="ui-panel rs-border rs-background ui-house-build"
                data-pad-start
                role="region"
                aria-label={t("ui.house.build_title")}
            >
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
                <div
                    className="ui-house-build-page"
                    id={`ui-house-build-page-${tab}`}
                    role="tabpanel"
                    aria-labelledby={`ui-house-build-tab-${tab}`}
                >
                    {tab === "furnish" ? (
                        <Furnish
                            {...page}
                            view={view}
                            onView={(next) => {
                                setInfo(undefined);
                                setView(next);
                            }}
                            swapping={swapping}
                            onSwapped={() => setSwapping(false)}
                        />
                    ) : tab === "rooms" ? (
                        <Rooms {...page} cell={cell} onCell={setCell} onOffer={offer} />
                    ) : (
                        <Look {...page} />
                    )}
                </div>
                <Info info={info} hint={getHint(tab)} />
            </div>
            <div className="ui-house-bottom">
                <HouseBar
                    save={save}
                    house={house}
                    client={client}
                    onSwap={() => {
                        setTab("furnish");
                        setSwapping(true);
                    }}
                />
            </div>
        </div>
    );
}

const getHint = (tab: Tab): string =>
    tab === "furnish"
        ? getFurnishHint()
        : t(tab === "rooms" ? "ui.house.rooms_hint" : "ui.house.look_hint");

// The panel's foot: about the tile that's pointed at or highlighted, or what to do here. Always as
// tall, so that nothing over it moves.
function Info({ info, hint }: { info: TileInfo | undefined; hint: string }): JSX.Element {
    return (
        <div className="ui-house-info" aria-live="polite">
            {info ? (
                <>
                    <span className="ui-card-title">{info.name}</span>
                    {info.about}
                </>
            ) : (
                <span className="ui-house-dim">{hint}</span>
            )}
        </div>
    );
}

// ---- What it's built of, where, and its name ----

function Look({ save, house, client, onInfo }: BuildPageProps): JSX.Element {
    const saved = save.house!;
    // What's being tried is shown as picked
    const { style, land } = house.plan;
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
            <h3 className="ui-house-heading">{t("ui.house.style")}</h3>
            <LookTiles
                save={save}
                defs={HOUSE_STYLES}
                nameOf={houseStyleName}
                shown={style}
                owns={(id) => ownsStyle(saved, id)}
                onInfo={onInfo}
                onPick={(id) => {
                    if (id === saved.style) {
                        client.previewHouse(undefined);
                    } else if (ownsStyle(saved, id)) {
                        client.changeHouse((save) => useStyle(save, id));
                    } else {
                        client.previewHouse({ kind: "style", id });
                    }
                }}
            />
            <h3 className="ui-house-heading">{t("ui.house.land")}</h3>
            <LookTiles
                save={save}
                defs={HOUSE_LANDS}
                nameOf={houseLandName}
                shown={land}
                owns={(id) => ownsLand(saved, id)}
                onInfo={onInfo}
                onPick={(id) => {
                    if (id === saved.land) {
                        client.previewHouse(undefined);
                    } else if (ownsLand(saved, id)) {
                        client.changeHouse((save) => useLand(save, id));
                    } else {
                        client.previewHouse({ kind: "land", id });
                    }
                }}
            />
        </>
    );
}

function LookTiles<T extends { id: string; cost: number; iconLoc: number }>({
    save,
    defs,
    nameOf,
    shown,
    owns,
    onInfo,
    onPick,
}: {
    save: SaveData;
    defs: readonly T[];
    nameOf: (def: T) => string;
    shown: string;
    owns: (id: string) => boolean;
    onInfo: ShowInfo;
    onPick: (id: string) => void;
}): JSX.Element {
    return (
        <div className="ui-house-tiles ui-house-tiles-named">
            {defs.map((def) => {
                const name = nameOf(def);
                const owned = owns(def.id);
                return (
                    <HouseTile
                        key={def.id}
                        place={`look:${def.id}`}
                        iconLoc={def.iconLoc}
                        name={name}
                        named
                        label={
                            owned
                                ? `${name}, ${t("ui.house.piece_owned")}`
                                : labelPrice(name, def.cost)
                        }
                        note={
                            owned ? (
                                <span className="ui-house-owned">{t("ui.house.piece_owned")}</span>
                            ) : (
                                <TilePrice save={save} cost={def.cost} />
                            )
                        }
                        on={shown === def.id}
                        onInfo={onInfo}
                        onPress={() => onPick(def.id)}
                    />
                );
            })}
        </div>
    );
}
