import { renderHorizontalBarChart } from "../charts/bar-chart.js";
import { countByField, normalizeBoroughValue } from "../utils/stats.js";
import { formatDecimal, formatNumber, titleCase } from "../utils/format.js";
import { getState, setFilters } from "../core/store.js";

function buildEntries(visibleRows, mode) {
  const counts = countByField(visibleRows, "borough");
  const total = visibleRows.length || 1;

  return counts
    .map(([boro, count]) => {
      const val = normalizeBoroughValue(boro, count, mode);
      if (val === null) return null;
      const pct = (count / total) * 100;
      const extra =
        mode === "per100k" || mode === "perSqMi"
          ? `Raw count: ${formatNumber(count)} requests`
          : "";
      return {
        key: boro,
        label: titleCase(boro),
        value: val,
        rawCount: count,
        pct,
        tooltipExtra: extra,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

export function renderBoroughChart(container, visibleRows) {
  const { filters, ui } = getState();
  const mode = ui.normMode;
  const compareMode = ui.compareMode;
  const sub = document.getElementById("viz-card-sub");

  const toggleBorough = boro => {
    setFilters({ borough: filters.borough === boro ? "" : boro });
  };

  const formatter = mode === "absolute" ? formatNumber : formatDecimal;
  const modeLabel =
    mode === "per100k"
      ? "Requests per 100k residents"
      : mode === "perSqMi"
      ? "Requests per sq mile"
      : "Absolute request count";

  if (!compareMode) {
    if (sub) sub.textContent = `${modeLabel} · click a bar to filter`;
    renderHorizontalBarChart(container, buildEntries(visibleRows, mode), {
      activeKey: filters.borough,
      valueFormatter: formatter,
      ariaTitle: modeLabel,
      onSelect: toggleBorough,
    });
    return;
  }

  const normMode = mode === "absolute" ? "per100k" : mode;
  const normTitle = normMode === "perSqMi" ? "Per sq mile" : "Per 100k residents";
  if (sub) sub.textContent = `Compare Mode: Raw Volume vs ${normTitle}`;

  const wrap = document.createElement("div");
  wrap.className = "compare-split";
  wrap.innerHTML = `
    <div><h4 class="compare-sub-title">Raw Volume</h4><div class="compare-left"></div></div>
    <div><h4 class="compare-sub-title">${normTitle}</h4><div class="compare-right"></div></div>
  `;
  container.replaceChildren(wrap);

  renderHorizontalBarChart(wrap.querySelector(".compare-left"), buildEntries(visibleRows, "absolute"), {
    activeKey: filters.borough,
    valueFormatter: formatNumber,
    ariaTitle: "Raw request volume by borough",
    onSelect: toggleBorough,
  });

  renderHorizontalBarChart(wrap.querySelector(".compare-right"), buildEntries(visibleRows, normMode), {
    activeKey: filters.borough,
    valueFormatter: formatDecimal,
    ariaTitle: `${normTitle} by borough`,
    onSelect: toggleBorough,
  });
}
