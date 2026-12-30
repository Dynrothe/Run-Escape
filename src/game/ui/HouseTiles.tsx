import { ReactNode } from "react";

import type { SaveData } from "../core/save";
import { fmtNum, t } from "../i18n";
import { ItemIcon } from "./ItemIcon";
import { releaseFocus } from "./menuKeys";

// What there is to pick in the building panel (HouseBuild.tsx), as tiles: a picture and a price.
// The rest is said at the panel's foot for the one that's pointed at or highlighted.

export type TileInfo = { name: string; about?: ReactNode };
export type ShowInfo = (info: TileInfo | undefined) => void;

export function HouseTile({
    place,
    iconLoc,
    name,
    named,
    note,
    label = name,
    on,
    locked,
    gives,
    disabled,
    about,
    onInfo,
    onPress,
}: {
    // What useKeptPlace knows it by
    place: string;
    iconLoc: number;
    name: string;
    // With its name on it, where the picture isn't enough
    named?: boolean;
    note?: ReactNode;
    // For a screen reader, with what the note says
    label?: string;
    on?: boolean;
    locked?: boolean;
    // It's one of those that do something for you
    gives?: boolean;
    disabled?: boolean;
    about?: ReactNode;
    onInfo: ShowInfo;
    onPress: () => void;
}): JSX.Element {
    const show = () => onInfo({ name, about });
    const hide = () => onInfo(undefined);
    return (
        <button
            data-place={place}
            className={
                "ui-card ui-house-tile" +
                (named ? " ui-house-tile-named" : "") +
                (on ? " ui-card-selected" : "") +
                (locked ? " ui-card-locked" : "") +
                (gives ? " ui-house-tile-gives" : "")
            }
            aria-label={label}
            aria-pressed={on ?? false}
            disabled={disabled}
            onPointerEnter={show}
            onPointerLeave={hide}
            onFocus={show}
            onBlur={hide}
            onClick={(e) => {
                onPress();
                releaseFocus(e);
            }}
        >
            <ItemIcon locId={iconLoc} standing size={36} />
            {named && <span className="ui-house-tile-name">{name}</span>}
            {note !== undefined && <span className="ui-house-tile-note">{note}</span>}
        </button>
    );
}

// What a tile costs: red with too few coins for it
export function TilePrice({ save, cost }: { save: SaveData; cost: number }): JSX.Element {
    return (
        <span className={save.coins < cost ? "ui-card-short" : "ui-card-cost"}>{fmtNum(cost)}</span>
    );
}

export const labelPrice = (name: string, cost: number): string =>
    `${name}, ${t("ui.house.price", { n: fmtNum(cost) })}`;
