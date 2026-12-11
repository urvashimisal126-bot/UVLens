import { showTooltip, hideTooltip } from "./svg-chart.js";
import { formatAgeCompact, titleCase } from "../utils/format.js";

function agingColorToken(medianHours) {
  if (medianHours === null) return { bg: "var(--bg-subtle)", fg: "var(--text-muted)" };
  if (medianHours < 24) return { bg: "rgba(16, 185, 129, 0.22)", fg: "var(--text-primary)" };
  if (medianHours < 36) return { bg: "rgba(132, 204, 22, 0.25)", fg: "var(--text-primary)" };
  if (medianHours < 48) return { bg: "rgba(245, 158, 11, 0.28)", fg: "var(--text-primary)" };
  if (medianHours < 72) return { bg: "rgba(249, 115, 22, 0.32)", fg: "var(--text-primary)" };
  return { bg: "rgba(239, 68, 68, 0.34)", fg: "var(--text-primary)" };
}

/**
 * Render Borough x Problem Aging Heatmap for open requests.
 */
export function renderHeatmapMatrix(target, { boroughs, problems, matrix, onSelect }) {
  if (!boroughs.length || !problems.length) {
    target.innerHTML = `<p class="no-data">Not enough open requests with ≥3 cases per borough/problem in the current view to display the aging matrix.</p>`;
    return;
  }

  const wrap = document.createElement("div");
  wrap.className = "heatmap-wrap";

  const table = document.createElement("table");
  table.className = "heatmap-table";
  table.setAttribute("aria-label", "Aging heatmap of open requests by borough and problem");

  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  const corner = document.createElement("th");
  corner.className = "row-head";
  corner.textContent = "Borough \\ Problem";
  headRow.append(corner);

  for (const prob of problems) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = prob.length > 20 ? prob.slice(0, 18) + "…" : prob;
    th.title = prob;
    headRow.append(th);
  }
  thead.append(headRow);
  table.append(thead);

  const tbody = document.createElement("tbody");
  for (const boro of boroughs) {
    const tr = document.createElement("tr");
    const rowHead = document.createElement("th");
    rowHead.scope = "row";
    rowHead.className = "row-head";
    rowHead.textContent = titleCase(boro);
    tr.append(rowHead);

    for (const prob of problems) {
      const td = document.createElement("td");
      const summary = matrix.get(`${boro}||${prob}`) || null;
      const colors = agingColorToken(summary ? summary.median : null);
      td.className = `heatmap-cell${summary ? " is-clickable" : ""}`;
      td.style.background = colors.bg;
      td.style.color = colors.fg;

      if (!summary) {
        td.innerHTML = `<span class="heatmap-hrs">—</span>`;
      } else {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "heatmap-cell-btn";
        btn.setAttribute("aria-label", `${titleCase(boro)}, ${prob}: median ${formatAgeCompact(summary.median)}, ${summary.count} open requests`);
        btn.innerHTML = `<span class="heatmap-hrs">${formatAgeCompact(summary.median)}</span><span class="heatmap-cnt">${summary.count} open</span>`;

        const tipHtml = `<strong>${titleCase(boro)} · ${prob}</strong><br>` +
          `Open: ${summary.count}<br>` +
          `Min: ${formatAgeCompact(summary.min)} · P25: ${formatAgeCompact(summary.p25)}<br>` +
          `Median: <strong>${formatAgeCompact(summary.median)}</strong> · P75: ${formatAgeCompact(summary.p75)}<br>` +
          `Max: ${formatAgeCompact(summary.max)}`;

        btn.addEventListener("mousemove", ev => showTooltip(ev, tipHtml));
        btn.addEventListener("mouseleave", hideTooltip);
        btn.addEventListener("click", () => {
          hideTooltip();
          onSelect(boro, prob);
        });
        td.append(btn);
      }
      tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(tbody);
  wrap.append(table);

  const legend = document.createElement("div");
  legend.className = "heatmap-legend";
  legend.innerHTML = `
    <span>Median Open Age:</span>
    <span class="legend-item"><span class="legend-swatch" style="background: rgba(16,185,129,0.45)"></span>&lt;24h</span>
    <span class="legend-item"><span class="legend-swatch" style="background: rgba(132,204,22,0.45)"></span>24–36h</span>
    <span class="legend-item"><span class="legend-swatch" style="background: rgba(245,158,11,0.5)"></span>36–48h</span>
    <span class="legend-item"><span class="legend-swatch" style="background: rgba(249,115,22,0.55)"></span>48–72h</span>
    <span class="legend-item"><span class="legend-swatch" style="background: rgba(239,68,68,0.6)"></span>&gt;72h</span>
    <span class="legend-item"><span class="legend-swatch" style="background: var(--bg-subtle); border: 1px solid var(--border-light)"></span>No open</span>
  `;

  target.replaceChildren(wrap, legend);
}
