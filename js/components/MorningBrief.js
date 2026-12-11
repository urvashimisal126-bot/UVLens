import { setFilters, setUI } from "../core/store.js";
import { formatAgeCompact, formatNumber, titleCase } from "../utils/format.js";

function computeAttentionItems(rows) {
  const overdueRows = rows.filter(r => r.isOpen && r.openAgeHours !== null && r.openAgeHours > 48);
  const openRows = rows.filter(r => r.isOpen);

  // 1. Overdue >48h
  const oldest = overdueRows.reduce((best, r) => (!best || r.openAgeHours > best.openAgeHours ? r : best), null);
  const card1 = {
    iconClass: "icon-red",
    iconChar: "△",
    title: `${formatNumber(overdueRows.length)} overdue (>48h)`,
    tag: "",
    desc: oldest
      ? `Oldest open case is ${formatAgeCompact(oldest.openAgeHours)} (#${oldest.id} · ${titleCase(oldest.borough)}).`
      : "No open requests exceed the 48-hour SLA window.",
    btnText: "Resolve now",
    btnClass: "btn btn-sm btn-rose-soft",
    action: () => {
      setFilters({ status: "open", minAgeHours: 48, borough: "", problem: "", day: "" });
      setUI({ sortField: "createdStamp", sortDirection: "asc" });
      document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
  };

  // 2. Trend spike (latest vs prior day)
  const days = [...new Set(rows.map(r => r.day).filter(Boolean))].sort();
  let bestSpike = null;
  if (days.length >= 2) {
    const latestDay = days[days.length - 1];
    const priorDay = days[days.length - 2];
    const pairs = new Map();
    for (const r of rows) {
      if (r.day !== latestDay && r.day !== priorDay) continue;
      const key = `${r.borough}||${r.problem}`;
      if (!pairs.has(key)) pairs.set(key, { latest: 0, prior: 0, borough: r.borough, problem: r.problem });
      const entry = pairs.get(key);
      if (r.day === latestDay) entry.latest++;
      else entry.prior++;
    }
    for (const entry of pairs.values()) {
      if (entry.prior >= 5 && entry.latest > entry.prior) {
        const pct = ((entry.latest - entry.prior) / entry.prior) * 100;
        if (pct >= 20 && (!bestSpike || pct * Math.log10(entry.latest + 1) > bestSpike.score)) {
          bestSpike = { ...entry, pct, score: pct * Math.log10(entry.latest + 1) };
        }
      }
    }
  }

  const card2 = bestSpike
    ? {
        iconClass: "icon-amber",
        iconChar: "▲",
        title: `${titleCase(bestSpike.borough)} ${bestSpike.problem}`,
        tag: `↑ +${Math.round(bestSpike.pct)}% VS PRIOR DAY`,
        desc: `${bestSpike.latest} requests vs ${bestSpike.prior} on the prior day.`,
        btnText: "Inspect now",
        btnClass: "btn btn-sm btn-amber",
        action: () => {
          setFilters({ borough: bestSpike.borough, problem: bestSpike.problem, status: "", minAgeHours: null, day: "" });
          document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
        },
      }
    : {
        iconClass: "icon-amber",
        iconChar: "⚡",
        title: `${formatNumber(openRows.length)} active open cases`,
        tag: "NEEDS AN OWNER",
        desc: "Filter open cases to review active agency assignments.",
        btnText: "Assign / Review",
        btnClass: "btn btn-sm btn-amber",
        action: () => {
          setFilters({ status: "open", minAgeHours: null, borough: "", problem: "", day: "" });
          document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
        },
      };

  // 3. Borough with heaviest open backlog
  const boroOpen = new Map();
  for (const r of openRows) {
    boroOpen.set(r.borough, (boroOpen.get(r.borough) || 0) + 1);
  }
  const topBoro = [...boroOpen.entries()].sort((a, b) => b[1] - a[1])[0];

  const card3 = topBoro
    ? {
        iconClass: "icon-amber",
        iconChar: "◷",
        title: `${formatNumber(topBoro[1])} open in ${titleCase(topBoro[0])}`,
        tag: "HEAVIEST BOROUGH BACKLOG",
        desc: `Highest unresolved queue across ${boroOpen.size} active boroughs.`,
        btnText: "Review now",
        btnClass: "btn btn-sm btn-amber",
        action: () => {
          setFilters({ borough: topBoro[0], status: "open", minAgeHours: null, problem: "", day: "" });
          document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
        },
      }
    : {
        iconClass: "icon-green",
        iconChar: "✓",
        title: "All queues cleared",
        tag: "ON TRACK",
        desc: "Every matching request in this view is closed.",
        btnText: "View closed",
        btnClass: "btn btn-sm",
        action: () => setFilters({ status: "closed" }),
      };

  return [card1, card2, card3];
}

export function renderMorningBrief(container, visibleRows) {
  const cards = computeAttentionItems(visibleRows);

  container.innerHTML = `
    <div class="attention-head">
      <div class="attention-icon" aria-hidden="true">!</div>
      <div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <h2 class="attention-title">Needs Attention</h2>
          <span class="pill-tag pill-orange">Action Required</span>
        </div>
        <p class="panel-subtitle" style="margin-top:2px;">3 priority items computed from the active view</p>
      </div>
    </div>
    <div class="attention-grid" id="attention-grid-host"></div>
  `;

  const grid = container.querySelector("#attention-grid-host");
  for (const c of cards) {
    const el = document.createElement("article");
    el.className = "attention-card";
    el.innerHTML = `
      <div class="attention-card-top">
        <div class="soft-square-icon ${c.iconClass}" aria-hidden="true">${c.iconChar}</div>
        <div>
          <h3 class="attention-card-title">${c.title}</h3>
          ${c.tag ? `<span class="pill-tag pill-amber-soft" style="margin-top:4px;">${c.tag}</span>` : ""}
          <p class="attention-card-desc">${c.desc}</p>
        </div>
      </div>
      <div><button type="button" class="${c.btnClass}">${c.btnText}</button></div>
    `;
    el.querySelector("button").addEventListener("click", c.action);
    grid.append(el);
  }
}
