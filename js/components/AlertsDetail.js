import { countByField, mean } from "../utils/stats.js";
import { formatAgeCompact, formatHours, formatNumber, formatPct, titleCase } from "../utils/format.js";
import { setFilters } from "../core/store.js";
import { renderDayChart } from "./DayChart.js";

export function renderAlertsDetail(container, rows, onGoToReports) {
  if (!container) return;
  const openRows = rows.filter(r => r.isOpen);
  const overdue = openRows.filter(r => r.openAgeHours !== null && r.openAgeHours > 48);
  const closedHrs = rows.map(r => r.elapsedHours).filter(Number.isFinite);
  const avgClose = mean(closedHrs);
  const openRate = rows.length ? openRows.length / rows.length : 0;
  const oldest = openRows.reduce((b, r) => (!b || (r.openAgeHours ?? 0) > (b.openAgeHours ?? 0) ? r : b), null);
  const peakDay = countByField(rows, "day").sort((a, b) => b[1] - a[1])[0];

  const boroOverdue = new Map();
  for (const r of overdue) boroOverdue.set(r.borough, (boroOverdue.get(r.borough) || 0) + 1);
  const topOverdueBoro = [...boroOverdue.entries()].sort((a, b) => b[1] - a[1])[0];

  container.innerHTML = `
    <div class="panel" style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px;">
      <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
        <h1 class="panel-title" style="font-size:18px;">SLA &amp; Backlog Alert</h1>
        <span class="pill pill-red">${overdue.length > 50 ? "Critical" : "Elevated"}</span>
        <span class="pill pill-green">✓ Monitoring Active</span>
      </div>
      <div style="text-align:right;">
        <div class="mono" style="font-size:16px; font-weight:700;">${oldest ? formatAgeCompact(oldest.openAgeHours) : "0h"}</div>
        <div class="panel-subtitle">Oldest Open Case</div>
      </div>
    </div>

    <div class="split-2">
      <article class="panel">
        <h2 class="panel-title" style="margin-bottom:12px;">Operational Snapshot</h2>
        <div class="tile-grid-6">
          <div class="ice-tile"><div class="ice-tile-lbl">Total</div><div class="ice-tile-val">${formatNumber(rows.length)}</div><div class="ice-tile-sub">requests</div></div>
          <div class="ice-tile"><div class="ice-tile-lbl">Open</div><div class="ice-tile-val">${formatNumber(openRows.length)}</div><div class="ice-tile-sub">active</div></div>
          <div class="ice-tile"><div class="ice-tile-lbl">Overdue</div><div class="ice-tile-val" style="color:var(--color-danger);">${formatNumber(overdue.length)}</div><div class="ice-tile-sub">&gt;48h</div></div>
          <div class="ice-tile"><div class="ice-tile-lbl">Avg Close</div><div class="ice-tile-val">${avgClose !== null ? avgClose.toFixed(1) : "—"}</div><div class="ice-tile-sub">hours</div></div>
          <div class="ice-tile"><div class="ice-tile-lbl">Open Rate</div><div class="ice-tile-val">${formatPct(openRate)}</div><div class="ice-tile-sub">of total</div></div>
          <div class="ice-tile"><div class="ice-tile-lbl">Peak Day</div><div class="ice-tile-val">${peakDay ? formatNumber(peakDay[1]) : "—"}</div><div class="ice-tile-sub">${peakDay ? peakDay[0].slice(5) : ""}</div></div>
        </div>
      </article>

      <article class="panel">
        <h2 class="panel-title" style="margin-bottom:12px;">Alert Timeline &amp; Actions</h2>
        <div class="timeline-list">
          <div class="timeline-row" id="tl-overdue">
            <span><strong>● Overdue Queue</strong> · ${formatNumber(overdue.length)} cases &gt;48h</span>
            <span class="pill pill-red">Filter →</span>
          </div>
          <div class="timeline-row" id="tl-boro">
            <span><strong>● Top Backlog</strong> · ${topOverdueBoro ? `${titleCase(topOverdueBoro[0])} (${topOverdueBoro[1]})` : "None"}</span>
            <span class="pill pill-amber">Inspect →</span>
          </div>
          <div class="timeline-row" id="tl-oldest">
            <span><strong>● Oldest Open</strong> · ${oldest ? `#${oldest.id} (${oldest.problem})` : "None"}</span>
            <span class="pill pill-blue">Locate →</span>
          </div>
        </div>
        <div style="display:flex; gap:8px; margin-top:14px;">
          <button id="al-btn-overdue" type="button" class="btn btn-navy">Review Overdue</button>
          <button id="al-btn-open" type="button" class="btn btn-primary">All Open Cases</button>
        </div>
      </article>
    </div>

    <article class="panel">
      <div class="panel-header">
        <h2 class="panel-title">Daily Request Trend</h2>
        <span class="panel-subtitle">Click any day bar to filter</span>
      </div>
      <div id="alerts-day-chart" class="chart-host"></div>
    </article>
  `;

  renderDayChart(container.querySelector("#alerts-day-chart"), rows, "both");

  container.querySelector("#tl-overdue").onclick =
  container.querySelector("#al-btn-overdue").onclick = () => {
    setFilters({ status: "open", minAgeHours: 48 });
    if (onGoToReports) onGoToReports();
  };
  container.querySelector("#tl-boro").onclick = () => {
    if (topOverdueBoro) setFilters({ borough: topOverdueBoro[0], status: "open" });
    if (onGoToReports) onGoToReports();
  };
  container.querySelector("#tl-oldest").onclick = () => {
    if (oldest) setFilters({ status: "open", borough: oldest.borough });
    if (onGoToReports) onGoToReports();
  };
  container.querySelector("#al-btn-open").onclick = () => {
    setFilters({ status: "open", minAgeHours: null });
    if (onGoToReports) onGoToReports();
  };
}
