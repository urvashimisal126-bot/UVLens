import { BOROUGH_META, distinctValues } from "../utils/stats.js";
import { formatNumber, titleCase } from "../utils/format.js";
import { getState, hasActiveFilters, resetFilters, setFilters } from "../core/store.js";

export function parseNaturalQuery(rawQuery, allProblems) {
  const q = (rawQuery || "").trim().toLowerCase();
  if (!q) return {};
  const parsed = { nlQuery: rawQuery.trim() };

  for (const boro of Object.keys(BOROUGH_META)) {
    const bLower = boro.toLowerCase();
    if (q.includes(bLower) || (bLower === "staten island" && q.includes("staten"))) {
      parsed.borough = boro;
      break;
    }
  }

  if (/\b(open|unresolved|pending|assigned|in progress|overdue)\b/.test(q)) {
    parsed.status = "open";
  } else if (/\b(closed|resolved)\b/.test(q)) {
    parsed.status = "closed";
  }

  const daysMatch = /(?:older than|>|>=)\s*(\d+(?:\.\d+)?)\s*(?:d|day|days)\b/.exec(q);
  const hrsMatch = /(?:older than|>|>=)\s*(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/.exec(q);
  if (daysMatch) parsed.minAgeHours = Number(daysMatch[1]) * 24;
  else if (hrsMatch) parsed.minAgeHours = Number(hrsMatch[1]);
  else if (/\boverdue\b/.test(q)) parsed.minAgeHours = 48;

  const isoDay = /\b(\d{4}-\d{2}-\d{2})\b/.exec(q);
  const augDay = /\baug(?:ust)?\s+(\d{1,2})\b/.exec(q);
  if (isoDay) parsed.day = isoDay[1];
  else if (augDay) parsed.day = `2026-08-${augDay[1].padStart(2, "0")}`;

  const exactProb = allProblems.find(p => q.includes(p.toLowerCase()));
  if (exactProb) {
    parsed.problem = exactProb;
    parsed.problemContains = "";
  } else {
    const stopWords = new Set([
      "in", "the", "a", "an", "of", "for", "with", "requests", "request", "complaints", "complaint",
      "open", "closed", "unresolved", "older", "than", "days", "day", "hours", "hour", "overdue",
      "brooklyn", "queens", "manhattan", "bronx", "staten", "island", "aug", "august",
    ]);
    const tokens = q.split(/[^a-z0-9/]+/).filter(t => t.length >= 3 && !stopWords.has(t) && !/^\d+$/.test(t));
    if (tokens.length) {
      const kw = tokens[0];
      const matches = allProblems.filter(p => p.toLowerCase().includes(kw));
      if (matches.length === 1) {
        parsed.problem = matches[0];
        parsed.problemContains = "";
      } else if (matches.length > 1) {
        parsed.problem = "";
        parsed.problemContains = kw;
      }
    }
  }
  return parsed;
}

export function renderFilterBar(container) {
  const { requests, filters } = getState();
  const boroughs = distinctValues(requests, "borough");
  const problems = distinctValues(requests, "problem");

  const openTotal = requests.filter(r => r.isOpen).length;
  const closedTotal = requests.length - openTotal;
  const overdueTotal = requests.filter(r => r.isOpen && r.openAgeHours !== null && r.openAgeHours > 48).length;

  container.innerHTML = `
    <div class="panel-header">
      <div style="display:flex; flex-wrap:wrap; align-items:center; gap:12px;">
        <h2 class="panel-title">Recent reports</h2>
        <div class="report-tabs" role="tablist" aria-label="Quick status filter">
          <button type="button" class="report-tab ${!filters.status && filters.minAgeHours === null ? "is-active" : ""}" data-qstatus="all">
            All <span class="cnt-pill">${formatNumber(requests.length)}</span>
          </button>
          <button type="button" class="report-tab ${filters.status === "open" && filters.minAgeHours === null ? "is-active" : ""}" data-qstatus="open">
            Open <span class="cnt-pill">${formatNumber(openTotal)}</span>
          </button>
          <button type="button" class="report-tab ${filters.status === "open" && filters.minAgeHours === 48 ? "is-active" : ""}" data-qstatus="overdue">
            Overdue &gt;48h <span class="cnt-pill">${formatNumber(overdueTotal)}</span>
          </button>
          <button type="button" class="report-tab ${filters.status === "closed" ? "is-active" : ""}" data-qstatus="closed">
            Resolved <span class="cnt-pill">${formatNumber(closedTotal)}</span>
          </button>
        </div>
      </div>
      <span id="page-label" class="mono" style="font-size:12px; color:var(--text-muted);"></span>
    </div>

    <div class="filter-controls-row">
      <select id="filter-borough" class="select-input" aria-label="Filter by borough">
        <option value="">All boroughs</option>
      </select>
      <select id="filter-problem" class="select-input" aria-label="Filter by problem">
        <option value="">All problems</option>
      </select>
      <input id="nl-query" type="search" class="text-input" placeholder="Ask a question… e.g. 'noise in brooklyn' or 'open older than 2 days'" aria-label="Natural language filter">
      <button id="nl-apply" type="button" class="btn btn-primary">Filter</button>
      <button id="clear-filters" type="button" class="btn">Clear</button>
    </div>

    <div id="active-filters" class="active-filters" aria-live="polite"></div>
  `;

  const boroSel = container.querySelector("#filter-borough");
  const probSel = container.querySelector("#filter-problem");
  const nlInput = container.querySelector("#nl-query");
  const clearBtn = container.querySelector("#clear-filters");
  const pillsHost = container.querySelector("#active-filters");

  for (const b of boroughs) boroSel.add(new Option(titleCase(b), b));
  for (const p of problems) probSel.add(new Option(p, p));

  boroSel.value = filters.borough;
  probSel.value = filters.problem;
  nlInput.value = filters.nlQuery;
  clearBtn.disabled = !hasActiveFilters(filters);

  boroSel.addEventListener("change", () => setFilters({ borough: boroSel.value }));
  probSel.addEventListener("change", () => setFilters({ problem: probSel.value, problemContains: "" }));

  for (const btn of container.querySelectorAll("[data-qstatus]")) {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.qstatus;
      if (mode === "all") setFilters({ status: "", minAgeHours: null });
      else if (mode === "open") setFilters({ status: "open", minAgeHours: null });
      else if (mode === "overdue") setFilters({ status: "open", minAgeHours: 48 });
      else if (mode === "closed") setFilters({ status: "closed", minAgeHours: null });
    });
  }

  const applyNL = () => {
    const val = nlInput.value.trim();
    if (!val) {
      setFilters({ nlQuery: "", problemContains: "" });
      return;
    }
    const parsed = parseNaturalQuery(val, problems);
    setFilters({
      borough: parsed.borough ?? "",
      problem: parsed.problem ?? "",
      problemContains: parsed.problemContains ?? "",
      status: parsed.status ?? "",
      minAgeHours: parsed.minAgeHours ?? null,
      day: parsed.day ?? "",
      nlQuery: parsed.nlQuery ?? val,
    });
  };

  container.querySelector("#nl-apply").addEventListener("click", applyNL);
  nlInput.addEventListener("keydown", ev => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      applyNL();
    }
  });
  clearBtn.addEventListener("click", () => resetFilters());

  const pills = [];
  if (filters.borough) pills.push({ label: `Borough: ${titleCase(filters.borough)}`, clear: () => setFilters({ borough: "" }) });
  if (filters.problem) pills.push({ label: `Problem: ${filters.problem}`, clear: () => setFilters({ problem: "" }) });
  if (filters.problemContains) pills.push({ label: `Problem ~ "${filters.problemContains}"`, clear: () => setFilters({ problemContains: "" }) });
  if (filters.status) pills.push({ label: `Status: ${titleCase(filters.status)}`, clear: () => setFilters({ status: "" }) });
  if (filters.minAgeHours !== null) pills.push({ label: `Age ≥ ${filters.minAgeHours}h`, clear: () => setFilters({ minAgeHours: null }) });
  if (filters.day) pills.push({ label: `Day: ${filters.day}`, clear: () => setFilters({ day: "" }) });
  if (filters.keySet) pills.push({ label: filters.keySetLabel || "Diff Subset", clear: () => setFilters({ keySet: null, keySetLabel: "" }) });

  for (const pill of pills) {
    const span = document.createElement("span");
    span.className = "filter-pill";
    span.textContent = pill.label + " ";
    const rm = document.createElement("button");
    rm.type = "button";
    rm.setAttribute("aria-label", `Remove ${pill.label}`);
    rm.textContent = "×";
    rm.addEventListener("click", pill.clear);
    span.append(rm);
    pillsHost.append(span);
  }
}
