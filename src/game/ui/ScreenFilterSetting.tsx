import { t } from "../i18n";
import { SCREEN_FILTERS, ScreenFilter, drawOrder } from "../render/ScreenFilters";
import { Dropdown } from "./Dropdown";

type Option = ScreenFilter | "none";
const OPTIONS: readonly Option[] = ["none", ...SCREEN_FILTERS];

// Settings' and the pause menu's: the screen filters (ScreenFilters.ts), as many on as the player
// likes. Picking one turns it on or off; None turns them all off. Shut, it names those on in the
// order they're drawn ("Oil painting + CRT").
export function ScreenFilterSetting({
    filters,
    onChange,
}: {
    filters: readonly ScreenFilter[];
    onChange: (filters: ScreenFilter[]) => void;
}): JSX.Element {
    const name = (option: Option) => t(`settings.screen_filter.${option}`);
    return (
        <div className="ui-setting">
            <div className="ui-setting-label">
                <div className="ui-setting-name">{t("settings.screen_filter.name")}</div>
                <div className="ui-setting-text">{t("settings.screen_filter.desc")}</div>
            </div>
            <div className="ui-setting-control">
                <Dropdown<Option>
                    value={filters.length > 0 ? filters : ["none"]}
                    options={OPTIONS}
                    label={t("settings.screen_filter.name")}
                    renderOption={name}
                    current={
                        filters.length > 0 ? drawOrder(filters).map(name).join(" + ") : name("none")
                    }
                    multiple
                    closes={(option) => option === "none"}
                    onPick={(option) => {
                        if (option === "none") {
                            onChange([]);
                        } else if (filters.includes(option)) {
                            onChange(filters.filter((filter) => filter !== option));
                        } else {
                            // Kept in Settings' order, as they're loaded
                            onChange(
                                SCREEN_FILTERS.filter(
                                    (filter) => filter === option || filters.includes(filter),
                                ),
                            );
                        }
                    }}
                />
            </div>
        </div>
    );
}
