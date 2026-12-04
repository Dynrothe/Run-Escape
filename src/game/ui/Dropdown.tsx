import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

import "./Dropdown.css";
import { releaseFocus } from "./menuKeys";

// Settings' dropdowns (the language, the screen filters): what's picked, and the list over what's
// below it. Escape closes the list without the menu it's in hearing it, as does a press outside
// it, or a panel it's in scrolling (the list would be left behind). With `multiple`, several can be picked: each option has a tick box, and picking one turns it
// on or off and leaves the list open (what `closes` says closes it, a "none" say).
export function Dropdown<T extends string>({
    value,
    options,
    label,
    renderOption,
    onPick,
    current,
    multiple = false,
    closes,
}: {
    // The option picked, or with `multiple` those picked
    value: T | readonly T[];
    options: readonly T[];
    // The list's name, for a screen reader
    label: string;
    renderOption: (option: T) => ReactNode;
    onPick: (option: T) => void;
    // What the closed dropdown shows, if not the option picked
    current?: ReactNode;
    multiple?: boolean;
    closes?: (option: T) => boolean;
}): JSX.Element {
    const [open, setOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const isPicked = (option: T) =>
        typeof value === "string" ? value === option : value.includes(option);

    // Placed before it's drawn, and again when the window's resized
    useLayoutEffect(() => {
        const list = listRef.current;
        const button = buttonRef.current;
        if (!open || !list || !button) {
            return;
        }
        const place = () => placeList(button, list);
        place();
        window.addEventListener("resize", place);
        return () => window.removeEventListener("resize", place);
    }, [open]);

    useEffect(() => {
        if (!open) {
            return;
        }
        // The focus on the first option picked, so a pad's d-pad starts from there
        const picked = listRef.current?.querySelector<HTMLElement>("[aria-selected=true]");
        picked?.focus({ preventScroll: true });
        picked?.scrollIntoView?.({ block: "nearest" });
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.stopPropagation();
                setOpen(false);
            }
        };
        const onPointerDown = (e: PointerEvent) => {
            if (!wrapperRef.current?.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        // A panel it's in scrolling, or the page; not the list itself, or anything beside it (co-op
        // chat's log)
        const onScroll = (e: Event) => {
            if (e.target instanceof Node && e.target.contains(wrapperRef.current)) {
                setOpen(false);
            }
        };
        window.addEventListener("keydown", onKeyDown, true);
        window.addEventListener("pointerdown", onPointerDown);
        window.addEventListener("scroll", onScroll, true);
        return () => {
            window.removeEventListener("keydown", onKeyDown, true);
            window.removeEventListener("pointerdown", onPointerDown);
            window.removeEventListener("scroll", onScroll, true);
        };
    }, [open]);

    return (
        <div ref={wrapperRef} className="ui-dropdown">
            <button
                ref={buttonRef}
                type="button"
                className={"ui-button ui-dropdown-current" + (open ? " ui-dropdown-open" : "")}
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={(e) => {
                    setOpen(!open);
                    releaseFocus(e);
                }}
            >
                <span className="ui-dropdown-text">
                    {current ?? (typeof value === "string" ? renderOption(value) : undefined)}
                </span>
                <span className="ui-dropdown-caret" aria-hidden="true" />
            </button>
            {open && (
                <div
                    ref={listRef}
                    className="ui-dropdown-list rs-border rs-background"
                    role="listbox"
                    aria-label={label}
                    aria-multiselectable={multiple || undefined}
                >
                    {options.map((option) => (
                        <button
                            key={option}
                            type="button"
                            role="option"
                            aria-selected={isPicked(option)}
                            className={
                                "ui-dropdown-option" +
                                (isPicked(option) ? " ui-dropdown-active" : "")
                            }
                            onClick={(e) => {
                                releaseFocus(e);
                                if (!multiple || closes?.(option)) {
                                    setOpen(false);
                                }
                                onPick(option);
                            }}
                        >
                            {multiple && <span className="ui-dropdown-tick" aria-hidden="true" />}
                            {renderOption(option)}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

// Between the list and its button, and the screen's edge, in pixels on screen
const LIST_GAP = 4;
const SCREEN_EDGE = 8;
// The least room under the button, in CSS pixels (some six options), that the list goes in cut
// short rather than over the button
const LEAST_BELOW = 200;

// The list's fixed to the screen rather than in its panel's flow, so a panel that scrolls neither
// grows to make room for it nor scrolls to show it. It goes under its button, its right edge with
// the button's, or over the button when it's short of room under it and there's more over it, and
// is cut short to fit. The UI's zoom (--ui-scale) is measured, not assumed: where the list's CSS
// origin lands on screen, and its size on screen over its size in CSS pixels.
function placeList(button: HTMLElement, list: HTMLElement): void {
    list.style.minWidth = `${button.offsetWidth}px`;
    list.style.maxHeight = "";
    list.style.top = "0px";
    list.style.left = "0px";
    const origin = list.getBoundingClientRect();
    const scale = list.offsetWidth > 0 ? origin.width / list.offsetWidth : 1;
    const at = button.getBoundingClientRect();
    const below = window.innerHeight - at.bottom - LIST_GAP - SCREEN_EDGE;
    const above = at.top - LIST_GAP - SCREEN_EDGE;
    const up = below < Math.min(origin.height, LEAST_BELOW * scale) && above > below;
    const height = Math.max(0, Math.min(origin.height, up ? above : below));
    const top = up ? at.top - LIST_GAP - height : at.bottom + LIST_GAP;
    const left = Math.max(SCREEN_EDGE, at.right - origin.width);
    list.style.maxHeight = `${height / scale}px`;
    list.style.top = `${(top - origin.top) / scale}px`;
    list.style.left = `${(left - origin.left) / scale}px`;
}
