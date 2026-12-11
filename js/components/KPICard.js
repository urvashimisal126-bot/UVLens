import { mean } from "../utils/stats.js";
import { formatAgeCompact, formatHours, formatNumber, formatPct } from "../utils/format.js";
import { setFilters, setUI } from "../core/store.js";

export function renderKPIs(container, visibleRows) {
  const openRows = visibleRows.filter(r => r.isOpen);
  const overdueRows = openRows.filter(r => r.openAgeHours !== null && r.openAgeHours > 48);
  const inProgressCount = openRows.filter(r => r.status.toLowerCase() === "in progress").length;
  const closedHours = visibleRows.map(r => r.elapsedHours).filter(Number.isFinite);
  const avgClose = mean(closedHours);

  const openRate = visibleRows.length ? openRows.length / visibleRows.length : 0;
  const overdueRate = openRows.length ? overdueRows.length / openRows.length : 0;

  let oldest = null;
  for (const r of openRows) {
    if (r.openAgeHours !== null && (!oldest || r.openAgeHours > oldest.openAgeHours)) {
      oldest = r;
    }
  }

  container.innerHTML = `
    <article class="kpi-card">
      <div class="soft-square-icon icon-blue" aria-hidden="true">▤</div>
      <div class="kpi-body">
        <span class="kpi-label">Open Issues</span>
        <strong class="kpi-value">${formatNumber(openRows.length)}</strong>
        <span class="kpi-trend blue">↗ ${formatPct(openRate)} <span class="kpi-trend-muted">of ${formatNumber(visibleRows.length)}</span></span>
      </div>
    </article>

    <article class="kpi-card">
      <div class="soft-square-icon icon-red" aria-hidden="true">◷</div>
      <div class="kpi-body">
        <span class="kpi-label">Overdue (&gt;48h)</span>
        <strong class="kpi-value">${formatNumber(overdueRows.length)}</strong>
        <span class="kpi-trend red">↗ ${formatPct(overdueRate)} <span class="kpi-trend-muted">of open</span></span>
      </div>
    </article>

    <article class="kpi-card">
      <div class="soft-square-icon icon-amber" aria-hidden="true">⇄</div>
      <div class="kpi-body">
        <span class="kpi-label">In Progress</span>
        <strong class="kpi-value">${formatNumber(inProgressCount)}</strong>
        <span class="kpi-trend amber">${formatNumber(openRows.length - inProgressCount)} <span class="kpi-trend-muted">open/assigned</span></span>
      </div>
    </article>

    <article class="kpi-card">
      <div class="soft-square-icon icon-purple" aria-hidden="true">⚡</div>
      <div class="kpi-body">
        <span class="kpi-label">Avg. Close Time</span>
        <strong class="kpi-value">${formatHours(avgClose)}</strong>
        <span class="kpi-trend purple">${formatNumber(closedHours.length)} <span class="kpi-trend-muted">resolved</span></span>
      </div>
    </article>

    <article class="kpi-card">
      <div class="soft-square-icon icon-green" aria-hidden="true">✓</div>
      <div class="kpi-body">
        <span class="kpi-label">Oldest Open</span>
        <strong class="kpi-value">${oldest ? formatAgeCompact(oldest.openAgeHours) : "—"}</strong>
        ${oldest
          ? `<button type="button" id="oldest-open-link" class="link-btn mono" style="font-size:11px;">#${oldest.id} · locate</button>`
          : `<span class="kpi-trend green">All resolved</span>`}
      </div>
    </article>
  `;

  const oldestBtn = container.querySelector("#oldest-open-link");
  if (oldestBtn && oldest) {
    oldestBtn.addEventListener("click", () => {
      setFilters({ status: "open" });
      setUI({ sortField: "createdStamp", sortDirection: "asc", page: 0, highlightedId: oldest.id });
      document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
}
