import { renderDayHybridChart } from "../charts/line-chart.js";
import { countByField } from "../utils/stats.js";
import { getState, setFilters } from "../core/store.js";

export function renderDayChart(container, visibleRows, mode = "both") {
  const { filters } = getState();
  const entries = countByField(visibleRows, "day").sort(([a], [b]) => a.localeCompare(b));

  renderDayHybridChart(container, entries, {
    activeDay: filters.day,
    mode,
    onSelect: day => {
      setFilters({ day: filters.day === day ? "" : day });
    },
  });
}
