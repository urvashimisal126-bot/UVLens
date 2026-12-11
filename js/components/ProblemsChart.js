import { renderHorizontalBarChart } from "../charts/bar-chart.js";
import { countByField } from "../utils/stats.js";
import { formatNumber } from "../utils/format.js";
import { getState, setFilters } from "../core/store.js";

export function renderProblemsChart(container, visibleRows) {
  const { filters } = getState();
  const total = visibleRows.length || 1;
  const counts = countByField(visibleRows, "problem")
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 15);

  const entries = counts.map(([problem, count]) => ({
    key: problem,
    label: problem.length > 18 ? problem.slice(0, 16) + "…" : problem,
    value: count,
    rawCount: count,
    pct: (count / total) * 100,
    tooltipExtra: problem,
  }));

  renderHorizontalBarChart(container, entries, {
    activeKey: filters.problem,
    valueFormatter: formatNumber,
    ariaTitle: "Top 15 Problems",
    onSelect: prob => {
      setFilters({ problem: filters.problem === prob ? "" : prob, problemContains: "" });
    },
  });
}
