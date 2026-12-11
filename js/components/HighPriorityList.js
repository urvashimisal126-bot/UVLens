import { setFilters, setUI } from "../core/store.js";
import { formatAgeCompact, formatNumber, titleCase } from "../utils/format.js";

function statusClass(status) {
  const s = (status || "").toLowerCase();
  if (s === "closed") return "st-closed";
  if (s === "in progress") return "st-progress";
  if (s === "assigned") return "st-assigned";
  return "st-open";
}

function priorityInfo(row) {
  if (!row.isOpen) return { label: "Low", cls: "prio-low", iconCls: "icon-green" };
  if (row.openAgeHours !== null && row.openAgeHours > 72) return { label: "High", cls: "prio-high", iconCls: "icon-red" };
  if (row.openAgeHours !== null && row.openAgeHours > 24) return { label: "Medium", cls: "prio-med", iconCls: "icon-amber" };
  return { label: "Normal", cls: "prio-low", iconCls: "icon-blue" };
}

export function renderHighPriorityList(container, visibleRows) {
  const openSorted = visibleRows
    .filter(r => r.isOpen)
    .sort((a, b) => (b.openAgeHours ?? 0) - (a.openAgeHours ?? 0));

  const top5 = openSorted.slice(0, 5);

  container.innerHTML = `
    <div class="panel-header">
      <div style="display:flex; align-items:center; gap:8px;">
        <h2 class="panel-title">High-priority issues</h2>
        <span class="priority-pill prio-high">● High</span>
      </div>
      <button id="hp-view-all" type="button" class="link-btn">View all</button>
    </div>
    <div class="priority-list" id="hp-list-host"></div>
    <p class="panel-subtitle" style="margin-top:10px;">
      Showing ${top5.length ? `1–${top5.length}` : "0"} of ${formatNumber(openSorted.length)} open issues
    </p>
  `;

  container.querySelector("#hp-view-all").addEventListener("click", () => {
    setFilters({ status: "open" });
    setUI({ sortField: "createdStamp", sortDirection: "asc" });
    document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  const host = container.querySelector("#hp-list-host");
  if (!top5.length) {
    host.innerHTML = `<p class="no-data">No open high-priority requests in the current filter.</p>`;
    return;
  }

  for (const r of top5) {
    const prio = priorityInfo(r);
    const row = document.createElement("div");
    row.className = "priority-row";
    row.innerHTML = `
      <div class="priority-left">
        <div class="soft-square-icon ${prio.iconCls}" aria-hidden="true">!</div>
        <div style="min-width:0;">
          <div class="priority-title">${r.problem} — ${titleCase(r.borough)}</div>
          <div class="priority-sub">#${r.id} · ${r.agency} · ${r.created}</div>
        </div>
      </div>
      <div class="priority-meta">
        <span class="priority-pill ${prio.cls}">● ${prio.label}</span>
        <span class="mono" style="font-size:11px; color:var(--text-muted);">${formatAgeCompact(r.openAgeHours)}</span>
        <span class="status-pill ${statusClass(r.status)}">${r.status}</span>
        <button type="button" class="btn btn-sm">Inspect</button>
      </div>
    `;
    row.querySelector("button").addEventListener("click", () => {
      setFilters({ status: "open", borough: r.borough, problem: r.problem });
      setUI({ highlightedId: r.id, sortField: "createdStamp", sortDirection: "asc", page: 0 });
      document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    host.append(row);
  }
}
