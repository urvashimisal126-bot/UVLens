import { getState, setFilters, setUI } from "../core/store.js";
import { formatAgeCompact, formatNumber, titleCase } from "../utils/format.js";

function computeBrief(rows) {
  if (!rows.length) {
    return {
      headline: "No matching requests in current filter — adjust or clear filters.",
      chips: [],
    };
  }

  const days = [...new Set(rows.map(r => r.day).filter(Boolean))].sort();
  const chips = [];
  const parts = [];

  // 1. Trend Spike
  if (days.length >= 2) {
    const latestDay = days[days.length - 1];
    const priorDay = days[days.length - 2];
    const pairs = new Map();
    for (const r of rows) {
      if (r.day !== latestDay && r.day !== priorDay) continue;
      const key = `${r.borough}||${r.problem}`;
      if (!pairs.has(key)) pairs.set(key, { latest: 0, prior: 0, borough: r.borough, problem: r.problem });
      const e = pairs.get(key);
      if (r.day === latestDay) e.latest++;
      else e.prior++;
    }
    let best = null;
    for (const e of pairs.values()) {
      if (e.prior >= 5 && e.latest > e.prior) {
        const pct = ((e.latest - e.prior) / e.prior) * 100;
        if (pct >= 20 && (!best || pct * Math.log10(e.latest + 1) > best.score)) {
          best = { ...e, pct, score: pct * Math.log10(e.latest + 1) };
        }
      }
    }
    if (best) {
      const bLabel = titleCase(best.borough);
      parts.push(`${bLabel} ${best.problem} up +${Math.round(best.pct)}% vs prior day`);
      chips.push({
        icon: "↗",
        text: `${bLabel} ${best.problem} (+${Math.round(best.pct)}%)`,
        action: () => {
          setFilters({ borough: best.borough, problem: best.problem, status: "", minAgeHours: null, day: "" });
          document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
        },
      });
    }
  }

  // 2. Aging >48h Alert
  const agingByBoro = new Map();
  let totalOverdue = 0;
  for (const r of rows) {
    if (r.isOpen && r.openAgeHours !== null && r.openAgeHours > 48) {
      totalOverdue++;
      agingByBoro.set(r.borough, (agingByBoro.get(r.borough) || 0) + 1);
    }
  }
  if (agingByBoro.size) {
    const [topBoro, topCount] = [...agingByBoro.entries()].sort((a, b) => b[1] - a[1])[0];
    parts.push(`${formatNumber(totalOverdue)} open >48h`);
    chips.push({
      icon: "◷",
      text: `${formatNumber(topCount)} open >48h in ${titleCase(topBoro)}`,
      action: () => {
        setFilters({ borough: topBoro, status: "open", minAgeHours: 48, problem: "", day: "" });
        setUI({ sortField: "createdStamp", sortDirection: "asc" });
        document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
      },
    });
  }

  // 3. Top Daily Cluster
  const clusters = new Map();
  for (const r of rows) {
    if (!r.day) continue;
    const key = `${r.borough}||${r.problem}||${r.day}`;
    clusters.set(key, (clusters.get(key) || 0) + 1);
  }
  const topCluster = [...clusters.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topCluster && topCluster[1] >= 3) {
    const [boro, prob, day] = topCluster[0].split("||");
    chips.push({
      icon: "◎",
      text: `${topCluster[1]}× ${prob} in ${titleCase(boro)} (${day.slice(5)})`,
      action: () => {
        setFilters({ borough: boro, problem: prob, day, status: "", minAgeHours: null });
        document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
      },
    });
  }

  const headline = parts.length
    ? parts.join("; ") + ` across ${days.length}-day sample`
    : `Requests stable across ${days.length}-day sample (${formatNumber(rows.length)} total)`;

  return { headline, chips: chips.slice(0, 3) };
}

export function renderMorningBrief(container, visibleRows) {
  const { headline, chips } = computeBrief(visibleRows);

  container.innerHTML = `
    <div class="brief-bulb" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M9 18h6"/><path d="M10 22h4"/>
        <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/>
      </svg>
    </div>
    <div style="flex:1; min-width:0;">
      <p class="brief-headline">${headline}</p>
      <div class="brief-chips" id="brief-chips-host"></div>
    </div>
  `;

  const host = container.querySelector("#brief-chips-host");
  for (const chip of chips) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "insight-chip";
    btn.innerHTML = `<span style="color:var(--color-primary); font-weight:700;">${chip.icon}</span><span>${chip.text}</span>`;
    btn.addEventListener("click", chip.action);
    host.append(btn);
  }
}
