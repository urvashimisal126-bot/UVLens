import { mean } from "../utils/stats.js";
import { formatAgeCompact, formatHours, formatNumber } from "../utils/format.js";
import { setFilters, setUI } from "../core/store.js";

function buildAreaSparkline(values) {
  if (values.length < 2) return "";
  const w = 110;
  const h = 42;
  const max = Math.max(1, ...values);
  const min = Math.min(...values) * 0.85;
  const span = Math.max(1, max - min);
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - 4 - ((v - min) / span) * (h - 10);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const areaPts = `0,${h} ${pts.join(" ")} ${w},${h}`;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Request volume sparkline">
    <defs>
      <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--color-primary)" stop-opacity="0.38"/>
        <stop offset="100%" stop-color="var(--color-primary)" stop-opacity="0.02"/>
      </linearGradient>
    </defs>
    <polygon fill="url(#sparkFill)" points="${areaPts}"/>
    <polyline fill="none" stroke="var(--color-primary)" stroke-width="2.2" points="${pts.join(" ")}"/>
  </svg>`;
}

function buildSemiGauge(ratio) {
  const pct = Math.max(0, Math.min(1, ratio || 0));
  const r = 42;
  const circ = Math.PI * r;
  const dash = (pct * circ).toFixed(1);
  return `<svg width="110" height="62" viewBox="0 0 110 62" role="img" aria-label="Open rate ${(pct * 100).toFixed(1)}%">
    <path d="M 13 54 A 42 42 0 0 1 97 54" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="10" stroke-linecap="round"/>
    <path d="M 13 54 A 42 42 0 0 1 97 54" fill="none" stroke="var(--color-primary)" stroke-width="10" stroke-linecap="round"
      stroke-dasharray="${dash} ${circ.toFixed(1)}"/>
  </svg>`;
}

export function renderKPIs(container, visibleRows) {
  const byDay = new Map();
  for (const r of visibleRows) {
    if (!r.day) continue;
    if (!byDay.has(r.day)) byDay.set(r.day, []);
    byDay.get(r.day).push(r);
  }
  const sortedDays = [...byDay.keys()].sort();
  const dailyCounts = sortedDays.map(d => byDay.get(d).length);

  let countDeltaHtml = `<div class="kpi-delta muted">${sortedDays.length} day${sortedDays.length === 1 ? "" : "s"} in view</div>`;
  if (sortedDays.length >= 2) {
    const prev = byDay.get(sortedDays[sortedDays.length - 2]).length;
    const curr = byDay.get(sortedDays[sortedDays.length - 1]).length;
    if (prev > 0) {
      const pct = ((curr - prev) / prev) * 100;
      const cls = pct >= 0 ? "up" : "down";
      const arrow = pct >= 0 ? "▲" : "▼";
      countDeltaHtml = `<div class="kpi-delta ${cls}">${arrow} ${pct >= 0 ? "+" : ""}${pct.toFixed(1)}% vs prior</div>`;
    }
  }

  const closedHours = visibleRows.map(r => r.elapsedHours).filter(Number.isFinite);
  const avgClose = mean(closedHours);

  const openRows = visibleRows.filter(r => r.isOpen);
  let oldest = null;
  for (const r of openRows) {
    if (r.openAgeHours !== null && (!oldest || r.openAgeHours > oldest.openAgeHours)) {
      oldest = r;
    }
  }

  const openRate = visibleRows.length ? openRows.length / visibleRows.length : 0;

  container.innerHTML = `
    <article class="kpi-card">
      <div class="kpi-head">
        <span style="display:inline-flex;align-items:center;gap:6px;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-primary)" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          Total Requests
        </span>
      </div>
      <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:8px;">
        <div>
          <div class="kpi-value">${formatNumber(visibleRows.length)}</div>
          ${countDeltaHtml}
        </div>
        ${buildAreaSparkline(dailyCounts)}
      </div>
    </article>

    <article class="kpi-card">
      <div class="kpi-head">
        <span style="display:inline-flex;align-items:center;gap:6px;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-primary)" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          Avg Close Time
        </span>
      </div>
      <div>
        <div class="kpi-value">${formatHours(avgClose)}</div>
        <div class="kpi-delta muted">${formatNumber(closedHours.length)} closed cases</div>
      </div>
    </article>

    <article class="kpi-card">
      <div class="kpi-head">
        <span style="display:inline-flex;align-items:center;gap:6px;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-warning)" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          Oldest Open
        </span>
      </div>
      <div>
        <div class="kpi-value">${oldest ? formatAgeCompact(oldest.openAgeHours) : "—"}</div>
        ${oldest
          ? `<button type="button" id="oldest-open-link" class="kpi-delta up" style="background:none;border:none;padding:0;cursor:pointer;text-decoration:underline;font-family:var(--font-mono);">ID #${oldest.id}</button>`
          : `<div class="kpi-delta muted">All cases closed</div>`}
      </div>
    </article>

    <article class="kpi-card">
      <div class="kpi-head">
        <span style="display:inline-flex;align-items:center;gap:6px;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-primary)" stroke-width="2"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></svg>
          Open Rate
        </span>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div class="kpi-value">${visibleRows.length ? (openRate * 100).toFixed(1) + "%" : "—"}</div>
        ${buildSemiGauge(openRate)}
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
