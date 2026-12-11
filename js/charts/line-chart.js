import { svgEl, renderEmptyState, showTooltip, hideTooltip } from "./svg-chart.js";
import { formatNumber, formatShortDay } from "../utils/format.js";

/**
 * Render a hybrid bar + line chart for daily request counts (last 20 days).
 * entries: Array<[isoDay, count]>
 */
export function renderDayHybridChart(target, entries, {
  activeDay = "",
  mode = "both", // "both" | "bars" | "line"
  onSelect = null,
} = {}) {
  if (!entries.length) {
    renderEmptyState(target, "No readable dates in this view.");
    return;
  }

  const shown = entries.slice(-20);
  const width = 460;
  const height = 210;
  const left = 46;
  const right = 14;
  const top = 16;
  const floor = 172;
  const plotW = width - left - right;
  const plotH = floor - top;
  const maxVal = Math.max(1, ...shown.map(([, c]) => c));
  const step = plotW / shown.length;

  const svg = svgEl("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": `Requests by day: ${shown.map(([d, c]) => `${formatShortDay(d)}: ${c}`).join(", ")}`,
  });

  for (let i = 0; i <= 3; i++) {
    const y = floor - (plotH * i) / 3;
    const tick = Math.round((maxVal * i) / 3);
    svg.append(
      svgEl("line", { x1: left, x2: left + plotW, y1: y, y2: y, class: "svg-guide" }),
      svgEl("text", { x: left - 8, y: y + 4, "text-anchor": "end", class: "svg-axis" }, formatNumber(tick))
    );
  }

  const linePoints = [];

  shown.forEach(([day, count], idx) => {
    const cx = left + idx * step + step / 2;
    const barW = Math.min(step * 0.62, 42);
    const barH = (plotH * count) / maxVal;
    const y = floor - barH;
    linePoints.push(`${cx.toFixed(1)},${y.toFixed(1)}`);

    const isActive = activeDay === day;
    const bar = svgEl("rect", {
      x: cx - barW / 2,
      y,
      width: barW,
      height: Math.max(2, barH),
      rx: 3,
      class: `svg-day-bar${isActive ? " is-active" : ""}`,
      tabindex: "0",
      role: "button",
      "aria-label": `Filter by ${day}: ${formatNumber(count)} requests`,
    });

    const tipHtml = `<strong>${day}</strong><br>${formatNumber(count)} requests`;
    bar.addEventListener("mousemove", ev => showTooltip(ev, tipHtml));
    bar.addEventListener("mouseleave", hideTooltip);
    if (onSelect) {
      bar.addEventListener("click", () => {
        hideTooltip();
        onSelect(day);
      });
      bar.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          hideTooltip();
          onSelect(day);
        }
      });
    }

    if (mode !== "line") {
      svg.append(bar);
    }

    const labelStep = Math.max(1, Math.ceil(shown.length / 7));
    if (idx % labelStep === 0 || shown.length <= 7) {
      svg.append(
        svgEl("text", { x: cx, y: floor + 20, "text-anchor": "middle", class: "svg-axis" }, formatShortDay(day))
      );
    }
  });

  if (mode !== "bars" && linePoints.length > 1) {
    svg.append(svgEl("polyline", { points: linePoints.join(" "), class: "svg-day-line" }));
  }

  if (mode !== "bars") {
    shown.forEach(([day, count], idx) => {
      const cx = left + idx * step + step / 2;
      const y = floor - (plotH * count) / maxVal;
      const dot = svgEl("circle", { cx, cy: y, r: 3.5, class: "svg-day-dot" });
      dot.addEventListener("mousemove", ev => showTooltip(ev, `<strong>${day}</strong><br>${formatNumber(count)} requests`));
      dot.addEventListener("mouseleave", hideTooltip);
      if (onSelect) {
        dot.addEventListener("click", () => {
          hideTooltip();
          onSelect(day);
        });
      }
      svg.append(dot);
    });
  }

  target.replaceChildren(svg);
}
