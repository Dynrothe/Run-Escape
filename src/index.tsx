import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";

import { isolateWithServiceWorker } from "./crossOriginIsolation";
import "./errorReporting";
import { GameApp } from "./game/GameApp";
import "./index.css";
import reportWebVitals from "./reportWebVitals";
import { Bzip2 } from "./rs/compression/Bzip2";
import { Gzip } from "./rs/compression/Gzip";

Bzip2.initWasm();
Gzip.initWasm();

window.wallpaperPropertyListener = {
    applyGeneralProperties: (properties: any) => {
        if (properties.fps) {
            window.wallpaperFpsLimit = properties.fps;
        }
    },
};

// The game has no use for the browser's right click menu, but a text box's is for pasting (a room
// code, a cloud save's sync code), on a phone's long press too
const TEXT_BOXES = 'textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="range"])';
document.addEventListener("contextmenu", (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || target.closest(TEXT_BOXES))) {
        return;
    }
    event.preventDefault();
});

// Dev only: drive frames with timers instead of requestAnimationFrame, so the
// game keeps running in a browser pane that isn't being painted (automated
// testing).
if (import.meta.env.DEV && new URLSearchParams(window.location.search).has("bgtick")) {
    window.requestAnimationFrame = (callback) =>
        window.setTimeout(() => callback(performance.now()), 16) as unknown as number;
    window.cancelAnimationFrame = (id) => window.clearTimeout(id);
}

// The original map viewer stays available for debugging the world. It's only
// loaded when asked for: importing it starts its own render workers.
const showViewer = new URLSearchParams(window.location.search).has("viewer");
const MapViewerApp = lazy(() => import("./mapviewer/MapViewerApp"));
// Dev only: ?floorpreview, the floor preview (a floor's tiles and script, and its checks)
const showFloorPreview =
    import.meta.env.DEV && new URLSearchParams(window.location.search).has("floorpreview");
// (a build leaves it out: DEV is false there, so the import's never made)
const FloorPreview = import.meta.env.DEV ? lazy(() => import("./game/ui/FloorPreview")) : undefined;

function render(): void {
    const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);
    root.render(
        // <React.StrictMode>
        showFloorPreview && FloorPreview ? (
            <Suspense>
                <FloorPreview />
            </Suspense>
        ) : showViewer ? (
            <Suspense>
                <MapViewerApp />
            </Suspense>
        ) : (
            <GameApp />
        ),
        // </React.StrictMode>,
    );
}

// GitHub Pages' build isolates the page with a service worker first, which may load it again
if (import.meta.env.VITE_COI_SERVICE_WORKER === "1") {
    void isolateWithServiceWorker().then((reloading) => {
        if (!reloading) {
            render();
        }
    });
} else {
    render();
}

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
