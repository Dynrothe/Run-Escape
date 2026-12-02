import {
    captureException,
    dedupeIntegration,
    eventFiltersIntegration,
    globalHandlersIntegration,
    init,
} from "@sentry/browser";

import { loadDisplaySettings } from "./game/client/DisplaySettings";

const dsn = import.meta.env.VITE_SENTRY_DSN;
// The installed apps also run the website's build, but only allow their configured services.
const enabled =
    import.meta.env.PROD &&
    dsn &&
    location.origin !== "https://run-escape.invalid" &&
    location.origin !== "https://appassets.androidplatform.net";

// Crash reports go out from this build (Settings shows Share run stats for them)
export const CRASH_REPORTS = !!enabled;

if (enabled) {
    init({
        dsn,
        release: __BUILD_ID__,
        defaultIntegrations: [
            globalHandlersIntegration(),
            eventFiltersIntegration(),
            dedupeIntegration(),
        ],
        sendClientReports: false,
        beforeSend: keepReport,
    });
}

// Share run stats turned off sends none. Read for each report, so it counts at once.
export function keepReport<T>(event: T): T | null {
    return loadDisplaySettings().runStats ? event : null;
}

export function reportStartupError(error: unknown, phase: "loadViewer" | "createGameClient") {
    if (enabled) {
        captureException(error, { tags: { startup: phase } });
    }
}
