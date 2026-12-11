import { renderDayHybridChart } from "../charts/line-chart.js";
import { countByField } from "../utils/stats.js";
import { getState, setFilters } from "../core/store.js";

export function renderDayChart(container, visibleRows) {
  const { filters } = getState();
  const entries = countByField(visibleRows, "day").sort(([a], [b]) => a.localeCompare(b));

  renderDayHybridChart(container, entries, {
    activeDay: filters.day,
    onSelect: day => {
      setFilters({ day: filters.day === day ? "" : day });
    },
  });
}
