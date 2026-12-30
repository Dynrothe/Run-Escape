import { useState } from "react";

import type { GameClient } from "../client/GameClient";
import type { UiSnapshot } from "../client/GameStore";
import {
    HOUSE_COMFORTS,
    HOUSE_COMFORT_BY_ID,
    HOUSE_FEASTS,
    HOUSE_FEAST_BY_ID,
    HOUSE_FEAST_RUNS,
    HouseBonus,
    HouseFeastDef,
    HouseKindDef,
    HouseNeed,
    describeHouseNeed,
    getHouseRank,
    getNextHouseRank,
    houseComfortName,
    houseFeastName,
    houseKindName,
    houseRankName,
} from "../content/house";
import { getComfortKind, getPieceIconLoc } from "../content/houseFurniture";
import { formatStats } from "../content/stats";
import {
    HousePlan,
    getActiveComforts,
    getFeastGrade,
    getHouseNeedProgress,
    getHousePlan,
    getHouseValue,
    getPlanComforts,
    getPlanFurniture,
    layFeast,
    toggleComfort,
} from "../core/house";
import type { SaveData } from "../core/save";
import { fmtNum, t, tp } from "../i18n";
import { Coins } from "./Coins";
import "./House.css";
import { ItemIcon } from "./ItemIcon";
import { StatLine } from "./StatLine";
import { releaseFocus } from "./menuKeys";

// The parts the House screen (HouseScreen.tsx) and the windows over a house (HouseHud.tsx) share

// What's just happened, over a house and over its screen
export function HouseToasts({ ui }: { ui: UiSnapshot }): JSX.Element {
    return (
        <div className="ui-toasts" role="status" aria-relevant="additions">
            {ui.toasts.map((toast) => (
                <div key={toast.id} className="ui-toast">
                    {toast.text}
                </div>
            ))}
        </div>
    );
}

export function BonusLines({ bonus }: { bonus: HouseBonus }): JSX.Element {
    return (
        <span className="ui-house-bonus">
            {formatStats(bonus).map((line) => (
                <StatLine key={line.text} text={line.text} english={line.english} />
            ))}
        </span>
    );
}

// How many coins short of a price, or nothing
export function CoinsShort({ save, cost }: { save: SaveData; cost: number }): JSX.Element | null {
    return save.coins < cost ? (
        <span className="ui-card-short">
            {t("ui.house.coins_short", { n: fmtNum(cost - save.coins) })}
        </span>
    ) : null;
}

// What has to be done before it's sold, and how far along that is
export function NeedLine({ save, need }: { save: SaveData; need: HouseNeed }): JSX.Element {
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

// The comfort a kind of furniture gives, if it gives one
export function Gives({ kind }: { kind: HouseKindDef }): JSX.Element | null {
    const comfort = kind.comfort && HOUSE_COMFORT_BY_ID.get(kind.comfort);
    return comfort ? (
        <span className="ui-house-gives">
            {t("ui.house.gives", { name: houseComfortName(comfort) })}
        </span>
    ) : null;
}

// The furniture a comfort comes from
export const describeComfortSource = (comfort: string): string =>
    houseKindName(getComfortKind(comfort)!);

// Its rank and worth, and how far it is to the next
export function RankProgress({ value }: { value: number }): JSX.Element {
    const rank = getHouseRank(value);
    const next = getNextHouseRank(value);
    const share = next ? (value - rank.value) / (next.value - rank.value) : 1;
    return (
        <div className="ui-house-rank">
            <div className="ui-house-rank-name">
                {t("ui.house.rank_value", { rank: houseRankName(rank), value: fmtNum(value) })}
            </div>
            <div
                className="ui-house-bar"
                role="progressbar"
                aria-label={
                    next
                        ? t("ui.house.rank_bar", { rank: houseRankName(next) })
                        : t("ui.house.top_rank")
                }
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.floor(share * 100)}
            >
                <div className="ui-house-bar-fill" style={{ width: `${share * 100}%` }} />
            </div>
            <div className="ui-house-dim">
                {next
                    ? t("ui.house.next_rank", {
                          value: fmtNum(next.value - value),
                          rank: houseRankName(next),
                      })
                    : t("ui.house.top_rank")}
            </div>
        </div>
    );
}

// Your comforts: those the furniture gives, to pick from, and the rest of them once they're asked for
export function ComfortList({
    save,
    client,
    titleId,
}: {
    save: SaveData;
    client: GameClient;
    titleId?: string;
}): JSX.Element | null {
    const { house } = save;
    const [all, setAll] = useState(false);
    if (!house) {
        return null;
    }
    const given = new Map(getPlanComforts(getHousePlan(house)).map(({ id, grade }) => [id, grade]));
    const active = getActiveComforts(house).map(({ id }) => id);
    const max = getHouseRank(getHouseValue(house)).comforts;
    const others = HOUSE_COMFORTS.filter(({ id }) => !given.has(id));
    const shown = [...HOUSE_COMFORTS.filter(({ id }) => given.has(id)), ...(all ? others : [])];
    return (
        <section className="ui-house-section">
            <h3 id={titleId} className="ui-house-heading">
                {t("ui.house.comforts")}
                <span className="ui-house-count">
                    {t("ui.house.comforts_in_use", { n: active.length, max })}
                </span>
            </h3>
            <p className="ui-house-dim">
                {t(given.size > 0 ? "ui.house.comforts_about" : "ui.house.comforts_none")}
            </p>
            <div className="ui-house-cards">
                {shown.map((comfort) => {
                    const grade = given.get(comfort.id);
                    const from = getComfortKind(comfort.id)!;
                    const inUse = active.includes(comfort.id);
                    const name = houseComfortName(comfort);
                    const piece = from.pieces.find((p) => p.grade === (grade ?? 1));
                    const body = (
                        <>
                            <ItemIcon locId={getPieceIconLoc(piece!)} standing size={36} />
                            <span className="ui-card-body">
                                <span className="ui-card-title">
                                    {name}
                                    {inUse && (
                                        <span className="ui-house-in-use">
                                            {t("ui.house.in_use")}
                                        </span>
                                    )}
                                </span>
                                <BonusLines bonus={comfort.grades[(grade ?? 1) - 1]} />
                                {grade === undefined && (
                                    <span className="ui-house-dim">
                                        {describeComfortSource(comfort.id)}
                                    </span>
                                )}
                            </span>
                        </>
                    );
                    return grade === undefined ? (
                        <div key={comfort.id} className="ui-card ui-card-locked ui-house-card">
                            {body}
                        </div>
                    ) : (
                        <button
                            key={comfort.id}
                            className={"ui-card ui-house-card" + (inUse ? " ui-card-selected" : "")}
                            aria-pressed={inUse}
                            title={t(inUse ? "ui.house.comfort_stop" : "ui.house.comfort_use", {
                                name,
                            })}
                            onClick={(e) => {
                                client.changeHouse(({ house }) =>
                                    house ? toggleComfort(house, comfort.id) : false,
                                );
                                releaseFocus(e);
                            }}
                        >
                            {body}
                        </button>
                    );
                })}
            </div>
            {others.length > 0 && (
                <button
                    className="ui-button ui-button-small ui-house-more"
                    aria-expanded={all}
                    onClick={(e) => {
                        setAll(!all);
                        releaseFocus(e);
                    }}
                >
                    {all
                        ? t("ui.house.comforts_less")
                        : tp("ui.house.comforts_more", others.length)}
                </button>
            )}
        </section>
    );
}

// What the house has to have before any feast can be laid in it
function getMissingForFeasts(plan: HousePlan): string[] {
    const uses = new Set([...getPlanFurniture(plan)].map(({ kind }) => kind.use));
    return [
        ...(uses.has("cook") ? [] : [t("ui.house.feast_needs_stove")]),
        ...(uses.has("feast") ? [] : [t("ui.house.feast_needs_table")]),
    ];
}

// Why a feast can't be laid here, coins aside
const getFeastBlock = (plan: HousePlan, feast: HouseFeastDef): string | undefined =>
    getFeastGrade(plan) < feast.grade ? t("ui.house.feast_needs_better") : undefined;

export function FeastList({
    save,
    client,
    titleId,
}: {
    save: SaveData;
    client: GameClient;
    titleId?: string;
}): JSX.Element | null {
    const { house, houseRest } = save;
    if (!house) {
        return null;
    }
    const plan = getHousePlan(house);
    // With no stove or no table there are none to pick from, only that to say
    const missing = getMissingForFeasts(plan);
    const laid = house.feast && HOUSE_FEAST_BY_ID.get(house.feast.id);
    return (
        <section className="ui-house-section">
            <h3 id={titleId} className="ui-house-heading">
                {t("ui.house.feasts")}
                <span className="ui-house-count">
                    {laid
                        ? tp("ui.house.feast_left", house.feast!.runs, {
                              name: houseFeastName(laid),
                          })
                        : t("ui.house.feast_none")}
                </span>
            </h3>
            <p className="ui-house-dim">
                {t("ui.house.feasts_about", { runs: HOUSE_FEAST_RUNS })}
                {laid && ` ${t("ui.house.feast_replaces")}`}
            </p>
            {houseRest && (
                <p className="ui-house-rested">
                    {tp("ui.house.rested", houseRest.runs, {
                        name: houseComfortName(HOUSE_COMFORT_BY_ID.get(houseRest.comfort)!),
                    })}
                </p>
            )}
            {missing.map((line) => (
                <p key={line} className="ui-card-short">
                    {line}
                </p>
            ))}
            <div className="ui-house-cards">
                {(missing.length > 0 ? [] : HOUSE_FEASTS).map((feast) => {
                    const block = getFeastBlock(plan, feast);
                    const name = houseFeastName(feast);
                    return (
                        <button
                            key={feast.id}
                            className={"ui-card ui-house-card" + (block ? " ui-card-locked" : "")}
                            title={t("ui.house.feast_lay", { name })}
                            disabled={block !== undefined || save.coins < feast.cost}
                            onClick={(e) => {
                                client.changeHouse((save) => layFeast(save, feast.id));
                                releaseFocus(e);
                            }}
                        >
                            <ItemIcon objId={feast.objId} size={36} />
                            <span className="ui-card-body">
                                <span className="ui-card-title">{name}</span>
                                <BonusLines bonus={feast.bonus} />
                                <Coins amount={feast.cost} />
                                {block ? (
                                    <span className="ui-card-short">{block}</span>
                                ) : (
                                    <CoinsShort save={save} cost={feast.cost} />
                                )}
                            </span>
                        </button>
                    );
                })}
            </div>
        </section>
    );
}
