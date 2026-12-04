import { useEffect, useRef, useState } from "react";

import type { Screen } from "../client/GameStore";
import { t } from "../i18n";

export type GraphicsLossReport = {
    version: string;
    build: string;
    browser: string;
    screen: Screen;
    mapId?: string;
    loading?: { text: string; progress: number };
    run: "solo" | "coop" | "none";
    visibility: DocumentVisibilityState;
    visibilityChangedSecondsAgo?: number;
    canvasWidth: number;
    canvasHeight: number;
    browserRestored: boolean;
};

function formatReport(report: GraphicsLossReport): string {
    const changed = report.visibilityChangedSecondsAgo;
    return [
        "Run Escape — graphics lost",
        `Game version: ${report.version} (${report.build})`,
        `Browser/OS (user agent): ${report.browser}`,
        `Screen: ${report.screen}`,
        ...(report.mapId ? [`Map: ${report.mapId}`] : []),
        ...(report.loading
            ? [`Loading: ${report.loading.text} (${report.loading.progress}%)`]
            : []),
        `Active run: ${report.run === "coop" ? "co-op" : report.run}`,
        `Tab visibility at loss: ${report.visibility}`,
        `Last visibility change: ${changed === undefined ? "not observed" : `${changed} s before loss`}`,
        `Canvas backing size: ${report.canvasWidth} x ${report.canvasHeight}`,
        `Browser restored WebGL: ${report.browserRestored ? "yes" : "not observed"}`,
    ].join("\n");
}

export function GraphicsLossScreen({
    report,
    onReload,
}: {
    report: GraphicsLossReport;
    onReload: () => void;
}): JSX.Element {
    const [copyStatus, setCopyStatus] = useState<"copied" | "manual">();
    const screenRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        screenRef.current?.focus();
    }, []);

    const copyDiagnostics = async () => {
        if (!navigator.clipboard) {
            setCopyStatus("manual");
            return;
        }
        try {
            await navigator.clipboard.writeText(formatReport(report));
            setCopyStatus("copied");
        } catch {
            setCopyStatus("manual");
        }
    };

    return (
        <div
            ref={screenRef}
            className="game-status game-status-lost content-text"
            tabIndex={-1}
            onKeyDown={(event) => event.stopPropagation()}
        >
            <p>
                {t("canvas.graphics_lost")}
                {report.run === "solo" && t("canvas.run_paused")}
                {report.run === "none" ? t("canvas.reload_continue") : t("canvas.reload_kept")}
            </p>
            <div className="game-status-actions">
                <button className="ui-button" onClick={onReload}>
                    {t("save.reload")}
                </button>
                <button className="ui-button" onClick={copyDiagnostics}>
                    {t("canvas.copy_diagnostics")}
                </button>
            </div>
            <p role="status">
                {copyStatus === "copied" && t("canvas.diagnostics_copied")}
                {copyStatus === "manual" && t("canvas.diagnostics_copy_failed")}
            </p>
            {copyStatus === "manual" && (
                <textarea
                    aria-label={t("canvas.diagnostics_report")}
                    readOnly
                    rows={4}
                    value={formatReport(report)}
                    onFocus={(event) => event.currentTarget.select()}
                />
            )}
        </div>
    );
}
