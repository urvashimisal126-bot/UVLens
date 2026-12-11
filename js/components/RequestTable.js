import { getState, setUI } from "../core/store.js";
import { formatAgeCompact, formatHours, titleCase } from "../utils/format.js";

const COLUMNS = [
  { key: "id", label: "Request ID" },
  { key: "createdStamp", label: "Created" },
  { key: "problem", label: "Problem" },
  { key: "borough", label: "Borough" },
  { key: "agency", label: "Agency" },
  { key: "status", label: "Status" },
  { key: "elapsedHours", label: "Close Time" },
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
  const prevBtn = document.getElementById("hdr-prev");
  const nextBtn = document.getElementById("hdr-next");
  if (pageLabel) {
    pageLabel.textContent = `Page ${currentPage + 1} of ${totalPages}`;
  }
  if (prevBtn) {
    prevBtn.disabled = currentPage === 0;
    prevBtn.onclick = () => setUI({ page: Math.max(0, currentPage - 1) });
  }
  if (nextBtn) {
    nextBtn.disabled = currentPage >= totalPages - 1;
    nextBtn.onclick = () => setUI({ page: Math.min(totalPages - 1, currentPage + 1) });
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
      const sLower = r.status.toLowerCase();
      const tr = document.createElement("tr");
      if (isOverdue) tr.classList.add("row-overdue");
      if (highlightedId && r.id === highlightedId) tr.classList.add("row-highlighted");

      let badgeCls = "open";
      if (!r.isOpen) badgeCls = "closed";
      else if (isOverdue) badgeCls = "overdue";
      else if (sLower === "in progress") badgeCls = "progress";

      const statusBadge = `<span class="status-badge ${badgeCls}">${r.status}</span>`;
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
      tr.style.cursor = "pointer";
      tr.title = "Click to highlight & copy Request ID";
      tr.addEventListener("click", () => {
        setUI({ highlightedId: highlightedId === r.id ? null : r.id });
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(r.id).catch(() => {});
        }
        const toast = document.getElementById("toast");
        if (toast) {
          toast.textContent = `Copied Request #${r.id}`;
          toast.classList.add("visible");
          clearTimeout(toast._timer);
          toast._timer = setTimeout(() => toast.classList.remove("visible"), 1800);
        }
      });
      tbody.append(tr);
    }
  }
  table.append(tbody);
  scrollWrap.append(table);
  container.replaceChildren(scrollWrap);
}
