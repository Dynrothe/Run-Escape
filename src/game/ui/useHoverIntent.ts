import { useCallback, useEffect, useRef } from "react";

// How long the pointer has to rest on a tile before its details take over: long enough that
// crossing tiles on the way to the details below doesn't change them, short enough that pointing
// at one still feels like it answers at once
export const HOVER_INTENT_MS = 150;

// Hover with intent: hover(value) calls set(value) only once the pointer has stayed on that value
// for HOVER_INTENT_MS. Moving on to another value starts the wait again; cancel() (the pointer
// leaving the tile, a click or focus taking over) drops what's waiting. Moving within the same
// tile doesn't restart it, so a slowly moving pointer still gets there.
export function useHoverIntent<T>(set: (value: T) => void): {
    hover: (value: T) => void;
    cancel: () => void;
} {
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const waiting = useRef<{ value: T } | undefined>(undefined);
    // The last value set, so resting on it again does nothing
    const shown = useRef<{ value: T } | undefined>(undefined);
    const setRef = useRef(set);
    setRef.current = set;

    const cancel = useCallback(() => {
        clearTimeout(timer.current);
        timer.current = undefined;
        waiting.current = undefined;
    }, []);

    const hover = useCallback(
        (value: T) => {
            if (waiting.current && Object.is(waiting.current.value, value)) {
                return;
            }
            cancel();
            if (shown.current && Object.is(shown.current.value, value)) {
                return;
            }
            waiting.current = { value };
            timer.current = setTimeout(() => {
                timer.current = undefined;
                waiting.current = undefined;
                shown.current = { value };
                setRef.current(value);
            }, HOVER_INTENT_MS);
        },
        [cancel],
    );

    useEffect(() => cancel, [cancel]);

    return {
        hover,
        // Also forgets what was shown, so the next hover of it counts again (after the details went
        // back to what's picked)
        cancel: useCallback(() => {
            cancel();
            shown.current = undefined;
        }, [cancel]),
    };
}
