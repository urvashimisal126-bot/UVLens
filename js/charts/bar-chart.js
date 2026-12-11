import { svgEl, renderEmptyState, showTooltip, hideTooltip } from "./svg-chart.js";
import { formatDecimal, formatNumber, titleCase } from "../utils/format.js";

/**
 * Render an interactive horizontal bar chart.
 * entries: Array<{ key, label, value, rawCount, pct, tooltipExtra }>
 */
export function renderHorizontalBarChart(target, entries, {
  activeKey = "",
  valueFormatter = formatNumber,
  ariaTitle = "Horizontal bar chart",
  onSelect = null,
} = {}) {
  if (!entries.length) {
    renderEmptyState(target, "No data in this view.");
    return;
  }

  const left = 114;
  const rightPad = 68;
  const top = 12;
  const rowH = 34;
  const width = 460;
  const plotW = width - left - rightPad;
  const bottom = top + rowH * entries.length;
  const maxVal = Math.max(1e-6, ...entries.map(e => e.value));

  const svg = svgEl("svg", {
    viewBox: `0 0 ${width} ${bottom + 26}`,
    role: "img",
    "aria-label": `${ariaTitle}: ${entries.map(e => `${e.label} ${valueFormatter(e.value)}`).join(", ")}`,
  });

  for (let i = 0; i <= 4; i++) {
    const x = left + (plotW * i) / 4;
    const tickVal = (maxVal * i) / 4;
    svg.append(
      svgEl("line", { x1: x, x2: x, y1: 4, y2: bottom, class: "svg-guide" }),
      svgEl("text", { x, y: bottom + 17, "text-anchor": "middle", class: "svg-axis" }, valueFormatter(tickVal))
    );
  }

  entries.forEach((entry, idx) => {
    const y = top + idx * rowH;
    const barW = Math.max(2, (plotW * entry.value) / maxVal);
    const isActive = activeKey && activeKey === entry.key;
    const isDimmed = activeKey && activeKey !== entry.key;

    const bar = svgEl("rect", {
      x: left,
      y,
      width: barW,
      height: 20,
      rx: 4,
      class: `svg-bar${isActive ? " is-active" : ""}${isDimmed ? " is-dimmed" : ""}`,
      tabindex: "0",
      role: "button",
      "aria-label": `Filter by ${entry.label}: ${valueFormatter(entry.value)}`,
    });

    const tipHtml = `<strong>${entry.label || titleCase(entry.key)}</strong><br>` +
      `${valueFormatter(entry.value)} (${entry.pct.toFixed(1)}%)` +
      (entry.tooltipExtra ? `<br>${entry.tooltipExtra}` : "");

    bar.addEventListener("mousemove", ev => showTooltip(ev, tipHtml));
    bar.addEventListener("mouseleave", hideTooltip);
    if (onSelect) {
      bar.addEventListener("click", () => {
        hideTooltip();
        onSelect(entry.key);
      });
      bar.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          hideTooltip();
          onSelect(entry.key);
        }
      });
    }

    svg.append(
      svgEl("text", { x: left - 8, y: y + 14, "text-anchor": "end", class: "svg-label" }, entry.label),
      bar,
      svgEl("text", { x: left + barW + 6, y: y + 14, class: "svg-axis" }, valueFormatter(entry.value))
    );
  });

  target.replaceChildren(svg);
}
