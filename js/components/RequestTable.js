import { getState, setUI } from "../core/store.js";
import { formatAgeCompact, formatHours, formatNumber, titleCase } from "../utils/format.js";

const COLUMNS = [
  { key: "id", label: "ID" },
  { key: "createdStamp", label: "Created" },
  { key: "problem", label: "Problem" },
  { key: "borough", label: "Borough" },
  { key: "agency", label: "Agency" },
  { key: "status", label: "Status" },
  { key: "elapsedHours", label: "Close / Age" },
];

function getSortValue(row, field) {
  if (field === "elapsedHours") {
    return row.isOpen ? row.openAgeHours : row.elapsedHours;
  }
  return row[field];
}

function compareRows(left, right, field, direction) {
  const a = getSortValue(left, field);
  const b = getSortValue(right, field);
  if (a === b) return left.id.localeCompare(right.id);
  if (a === null || a === undefined || a === "") return 1;
  if (b === null || b === undefined || b === "") return -1;
  const cmp = typeof a === "number" ? a - b : String(a).localeCompare(String(b));
  return cmp * (direction === "asc" ? 1 : -1);
}

export function renderRequestTable(container, visibleRows) {
  const { ui } = getState();
  const { sortField, sortDirection, pageSize, highlightedId } = ui;

  const sorted =
    sortDirection === "none"
      ? visibleRows
      : [...visibleRows].sort((a, b) => compareRows(a, b, sortField, sortDirection));

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.max(0, Math.min(ui.page, totalPages - 1));
  const start = currentPage * pageSize;
  const pageRows = sorted.slice(start, start + pageSize);

  const pageLabel = document.getElementById("page-label");
  const summaryEl = document.getElementById("table-summary");
  if (pageLabel) {
    pageLabel.textContent = sorted.length
      ? `${formatNumber(start + 1)}–${formatNumber(Math.min(sorted.length, start + pageSize))} of ${formatNumber(sorted.length)}`
      : "0 requests";
  }
  if (summaryEl) {
    summaryEl.textContent = `${formatNumber(sorted.length)} matching request${sorted.length === 1 ? "" : "s"}`;
  }

  const scrollWrap = document.createElement("div");
  scrollWrap.className = "table-scroll";
  scrollWrap.tabIndex = 0;

  const table = document.createElement("table");
  table.className = "data-table";

  const thead = document.createElement("thead");
  const headTr = document.createElement("tr");

  for (const col of COLUMNS) {
    const th = document.createElement("th");
    th.scope = "col";
    const isSorted = sortField === col.key && sortDirection !== "none";
    if (isSorted) {
      th.setAttribute("aria-sort", sortDirection === "asc" ? "ascending" : "descending");
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sort-btn";
    const arrow = isSorted ? (sortDirection === "asc" ? " ▲" : " ▼") : "";
    btn.textContent = col.label + arrow;
    btn.addEventListener("click", () => {
      let nextDir = "desc";
      if (sortField === col.key) {
        if (sortDirection === "desc") nextDir = "asc";
        else if (sortDirection === "asc") nextDir = "none";
        else nextDir = "desc";
      }
      setUI({ sortField: col.key, sortDirection: nextDir, page: 0 });
    });

    th.append(btn);
    headTr.append(th);
  }
  thead.append(headTr);
  table.append(thead);

  const tbody = document.createElement("tbody");
  if (!pageRows.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = COLUMNS.length;
    td.className = "no-data";
    td.textContent = "No requests match the active filters.";
    tr.append(td);
    tbody.append(tr);
  } else {
    for (const r of pageRows) {
      const isOverdue = r.isOpen && r.openAgeHours !== null && r.openAgeHours > 48;
      const tr = document.createElement("tr");
      tr.className = isOverdue
        ? "row-overdue"
        : r.isOpen
        ? "row-open"
        : "row-closed";
      if (highlightedId && r.id === highlightedId) {
        tr.classList.add("row-highlighted");
      }

      const statusBadge = isOverdue
        ? `<span class="status-badge overdue"><span class="pulse-dot" aria-hidden="true"></span>${r.status}</span>`
        : r.isOpen
        ? `<span class="status-badge open">${r.status}</span>`
        : `<span class="status-badge closed">${r.status}</span>`;

      const timeCell = r.isOpen
        ? `Open ${formatAgeCompact(r.openAgeHours)}`
        : formatHours(r.elapsedHours);

      tr.innerHTML = `
        <td class="mono">${r.id}</td>
        <td class="mono">${r.created || "—"}</td>
        <td>${r.problem}</td>
        <td>${titleCase(r.borough)}</td>
        <td>${r.agency}</td>
        <td>${statusBadge}</td>
        <td class="mono">${timeCell}</td>
      `;
      tbody.append(tr);
    }
  }
  table.append(tbody);
  scrollWrap.append(table);

  const pager = document.createElement("nav");
  pager.className = "pager";
  pager.setAttribute("aria-label", "Request table pagination");
  pager.innerHTML = `
    <span class="panel-subtitle">Page ${currentPage + 1} of ${totalPages}</span>
    <div class="pager-controls">
      <button id="pager-prev" type="button" class="btn btn-sm" ${currentPage === 0 ? "disabled" : ""}>Previous</button>
      <button id="pager-next" type="button" class="btn btn-sm" ${currentPage >= totalPages - 1 ? "disabled" : ""}>Next</button>
    </div>
  `;

  pager.querySelector("#pager-prev").addEventListener("click", () => {
    setUI({ page: Math.max(0, currentPage - 1) });
  });
  pager.querySelector("#pager-next").addEventListener("click", () => {
    setUI({ page: Math.min(totalPages - 1, currentPage + 1) });
  });

  container.replaceChildren(scrollWrap, pager);
}
