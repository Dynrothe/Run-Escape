import { useEffect, useRef, useState } from "react";

import type { GameClient } from "../client/GameClient";
import type { UiSnapshot } from "../client/GameStore";
import type { HouseDirectory, HouseDirectoryView, ListedHouse } from "../client/HouseDirectory";
import {
    HOUSE_COMFORT_BY_ID,
    HOUSE_LAND_BY_ID,
    HOUSE_PAID_GUESTS,
    HOUSE_REST_COST,
    HOUSE_REST_RUNS,
    HOUSE_TIP,
    getHouseRank,
    houseComfortName,
    houseLandName,
    houseName,
    houseRankName,
    houseRoomName,
    houseSlotName,
} from "../content/house";
import { getComfortSlot, getPieceIconLoc } from "../content/houseRooms";
import { dayKey } from "../content/periodicQuests";
import { SHOW_HOUSES } from "../content/showHouses";
import { getPlanComforts } from "../core/house";
import {
    MAX_HOUSE_CODE,
    SharedHouse,
    decodeHouse,
    encodeHouse,
    findHouseCode,
} from "../core/houseCode";
import type { SaveData } from "../core/save";
import { fmtNum, t, tp } from "../i18n";
import { Coins } from "./Coins";
import "./House.css";
import { BonusLines, CoinsShort } from "./HouseParts";
import { ItemIcon } from "./ItemIcon";
import { releaseFocus } from "./menuKeys";

// Other players' houses: the ways to one (a code or a link, the show houses, the directory), and
// what there is to do at it

type Props = { ui: UiSnapshot; client: GameClient };

export function HouseVisit({ ui, client }: Props): JSX.Element {
    return (
        <>
            {ui.save.house && <YourCode client={client} />}
            {ui.save.house && ui.houses?.available && client.houses && (
                <OpenHouse
                    save={ui.save}
                    houses={ui.houses}
                    directory={client.houses}
                    saving={!ui.saveBlock}
                />
            )}
            {ui.houses?.problem && (
                <p className="ui-house-warning" role="alert">
                    {t(
                        ui.houses.problem === "busy"
                            ? "ui.house.list_busy"
                            : "ui.house.list_offline",
                    )}
                </p>
            )}
            <VisitByCode client={client} />
            {ui.houses?.available && client.houses && (
                <Listed houses={ui.houses} directory={client.houses} client={client} />
            )}
            <section className="ui-house-section">
                <h3 className="ui-house-heading">{t("ui.house.show_houses")}</h3>
                <p className="ui-house-dim">{t("ui.house.show_houses_about")}</p>
                <div className="ui-house-cards">
                    {SHOW_HOUSES.map(({ id, shared }) => (
                        <HouseCard key={id} shared={shared} client={client} />
                    ))}
                </div>
            </section>
        </>
    );
}

// A house on offer to visit: its name and rank, how big it is, and what there is to rest at
export function HouseCard({
    shared,
    listed,
    client,
}: {
    shared: SharedHouse;
    listed?: ListedHouse;
    client: GameClient;
}): JSX.Element {
    const { plan, value } = shared;
    const land = HOUSE_LAND_BY_ID.get(plan.land)!;
    const comforts = getPlanComforts(plan);
    return (
        <button
            className="ui-card ui-house-card"
            title={t("ui.house.visit_name", { name: houseName(plan.name) })}
            onClick={() => void client.enterHouse(shared, undefined, listed?.id)}
        >
            <ItemIcon locId={land.iconLoc} standing size={36} />
            <span className="ui-card-body">
                <span className="ui-card-title">{houseName(plan.name)}</span>
                <span className="ui-house-card-rank">
                    {t("ui.house.card_rank", {
                        rank: houseRankName(getHouseRank(value)),
                        land: houseLandName(land),
                    })}
                </span>
                <span className="ui-house-dim">
                    {tp("ui.house.card_rooms", plan.rooms.length)}
                    {comforts.length > 0 && `, ${tp("ui.house.card_comforts", comforts.length)}`}
                </span>
                {listed && listed.guests > 0 && (
                    <span className="ui-house-dim">{tp("ui.house.guests", listed.guests)}</span>
                )}
            </span>
        </button>
    );
}

// Your own house on the list for anyone to visit, or not: only once you've said so
function OpenHouse({
    save,
    houses,
    directory,
    saving,
}: {
    save: SaveData;
    houses: HouseDirectoryView;
    directory: HouseDirectory;
    saving: boolean;
}): JSX.Element {
    const { listed } = save.house ?? {};
    // One that's to be shut is shut, though the list may not have heard yet
    const open = listed !== undefined && !listed.closing;
    return (
        <section className="ui-house-section">
            <h3 className="ui-house-heading">
                {t("ui.house.open_house")}
                {open && houses.guests !== undefined && (
                    <span className="ui-house-count">{tp("ui.house.guests", houses.guests)}</span>
                )}
            </h3>
            <div className="ui-house-open">
                <p className="ui-house-dim">
                    {t(open ? "ui.house.open_on" : "ui.house.open_off", {
                        coins: fmtNum(HOUSE_TIP),
                        guests: HOUSE_PAID_GUESTS,
                    })}
                </p>
                <button
                    className={`ui-button ui-button-small${open ? "" : " ui-button-go"}`}
                    disabled={houses.working || !saving}
                    onClick={(e) => {
                        void (open ? directory.unlist() : directory.list());
                        releaseFocus(e);
                    }}
                >
                    {t(open ? "ui.house.open_stop" : "ui.house.open_start")}
                </button>
            </div>
        </section>
    );
}

// Other players' houses that are open: the most visited, and some at random
function Listed({
    houses,
    directory,
    client,
}: {
    houses: HouseDirectoryView;
    directory: HouseDirectory;
    client: GameClient;
}): JSX.Element {
    useEffect(() => void directory.refresh(), [directory]);
    const { popular, neighbours, working, problem } = houses;
    const cards = (list: ListedHouse[]) => (
        <div className="ui-house-cards">
            {list.map((house) => (
                <HouseCard key={house.id} shared={house.shared} listed={house} client={client} />
            ))}
        </div>
    );
    return (
        <>
            {popular.length > 0 && (
                <section className="ui-house-section">
                    <h3 className="ui-house-heading">{t("ui.house.popular")}</h3>
                    {cards(popular)}
                </section>
            )}
            <section className="ui-house-section">
                <h3 className="ui-house-heading">
                    {t("ui.house.neighbours")}
                    <button
                        className="ui-button ui-button-small ui-house-count"
                        disabled={working}
                        onClick={(e) => {
                            void directory.refresh();
                            releaseFocus(e);
                        }}
                    >
                        {t("ui.house.show_others")}
                    </button>
                </h3>
                {neighbours.length > 0
                    ? cards(neighbours)
                    : !working &&
                      !problem &&
                      popular.length === 0 && (
                          <p className="ui-house-dim">{t("ui.house.no_neighbours")}</p>
                      )}
            </section>
        </>
    );
}

// The link to your house and its code, to send to someone
function YourCode({ client }: { client: GameClient }): JSX.Element | null {
    const [copied, setCopied] = useState<"link" | "code">();
    const timer = useRef<number | undefined>(undefined);
    useEffect(() => () => window.clearTimeout(timer.current), []);
    const shared = client.getSharedHouse();
    if (!shared) {
        return null;
    }
    const code = encodeHouse(shared);
    const link = client.getHouseLink(code);
    const copy = (what: "link" | "code") => {
        navigator.clipboard
            ?.writeText(what === "link" ? link! : code)
            .then(() => {
                setCopied(what);
                window.clearTimeout(timer.current);
                timer.current = window.setTimeout(() => setCopied(undefined), 1500);
            })
            .catch(() => {});
    };
    return (
        <section className="ui-house-section">
            <h3 className="ui-house-heading">{t("ui.house.your_code")}</h3>
            <p className="ui-house-dim">{t("ui.house.your_code_about")}</p>
            <div className="ui-house-code">
                <input
                    className="ui-coop-input"
                    readOnly
                    value={code}
                    aria-label={t("ui.house.your_code")}
                    onFocus={(e) => e.target.select()}
                />
                {link && (
                    <button
                        className="ui-button ui-button-small"
                        onClick={(e) => {
                            copy("link");
                            releaseFocus(e);
                        }}
                    >
                        {t(copied === "link" ? "ui.house.copied" : "ui.house.copy_link")}
                    </button>
                )}
                <button
                    className="ui-button ui-button-small"
                    onClick={(e) => {
                        copy("code");
                        releaseFocus(e);
                    }}
                >
                    {t(copied === "code" ? "ui.house.copied" : "ui.house.copy_code")}
                </button>
            </div>
        </section>
    );
}

function VisitByCode({ client }: { client: GameClient }): JSX.Element {
    const [text, setText] = useState("");
    const [bad, setBad] = useState(false);
    const visit = () => {
        const code = findHouseCode(text);
        const shared = code === undefined ? undefined : decodeHouse(code);
        if (shared) {
            void client.enterHouse(shared);
        } else {
            setBad(true);
        }
    };
    return (
        <section className="ui-house-section">
            <h3 className="ui-house-heading">{t("ui.house.by_code")}</h3>
            <form
                className="ui-house-code"
                onSubmit={(e) => {
                    e.preventDefault();
                    visit();
                }}
            >
                <input
                    className="ui-coop-input"
                    value={text}
                    // A whole link can be pasted
                    maxLength={MAX_HOUSE_CODE + 200}
                    placeholder={t("ui.house.code_placeholder")}
                    aria-label={t("ui.house.by_code")}
                    aria-invalid={bad}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => {
                        setText(e.target.value);
                        setBad(false);
                    }}
                />
                <button className="ui-button ui-button-small" disabled={!text.trim()}>
                    {t("ui.house.visit")}
                </button>
            </form>
            {bad && (
                <p className="ui-house-warning" role="alert">
                    {t("ui.house.bad_code")}
                </p>
            )}
        </section>
    );
}

// At someone else's house: whose it is, and a rest at one of its comforts, once a day
export function HouseGuest({
    shared,
    save,
    client,
    titleId,
}: {
    shared: SharedHouse;
    save: SaveData;
    client: GameClient;
    titleId: string;
}): JSX.Element {
    const comforts = getPlanComforts(shared.plan);
    const rested = save.houseRested === dayKey(Date.now());
    const rest = save.houseRest;
    return (
        <>
            <h3 id={titleId} className="ui-house-name">
                {houseName(shared.plan.name)}
            </h3>
            <p className="ui-house-rank-name">
                {t("ui.house.rank_value", {
                    rank: houseRankName(getHouseRank(shared.value)),
                    value: fmtNum(shared.value),
                })}
            </p>
            <section className="ui-house-section">
                <h3 className="ui-house-heading">{t("ui.house.rest")}</h3>
                <p className="ui-house-dim">
                    {comforts.length === 0
                        ? t("ui.house.rest_none")
                        : t("ui.house.rest_about", { runs: HOUSE_REST_RUNS })}
                </p>
                {rested && <p className="ui-house-rested">{t("ui.house.rest_done")}</p>}
                {rest && (
                    <p className="ui-house-rested">
                        {tp("ui.house.rested", rest.runs, {
                            name: houseComfortName(HOUSE_COMFORT_BY_ID.get(rest.comfort)!),
                        })}
                    </p>
                )}
                <div className="ui-house-cards">
                    {comforts.map(({ id, grade }) => {
                        const comfort = HOUSE_COMFORT_BY_ID.get(id)!;
                        const { room, slot } = getComfortSlot(id)!;
                        const piece = slot.pieces.find((p) => p.grade === grade)!;
                        const name = houseComfortName(comfort);
                        return (
                            <button
                                key={id}
                                className="ui-card ui-house-card"
                                title={t("ui.house.rest_at", { name })}
                                disabled={rested || save.coins < HOUSE_REST_COST}
                                onClick={(e) => {
                                    client.restAtHouse(id);
                                    releaseFocus(e);
                                }}
                            >
                                <ItemIcon locId={getPieceIconLoc(piece)} standing size={36} />
                                <span className="ui-card-body">
                                    <span className="ui-card-title">{name}</span>
                                    <BonusLines bonus={comfort.grades[grade - 1]} />
                                    <span className="ui-house-dim">
                                        {t("ui.house.comfort_from", {
                                            slot: houseSlotName(room, slot),
                                            room: houseRoomName(room),
                                        })}
                                    </span>
                                    <Coins amount={HOUSE_REST_COST} />
                                    {!rested && <CoinsShort save={save} cost={HOUSE_REST_COST} />}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </section>
        </>
    );
}
