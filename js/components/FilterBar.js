import { BOROUGH_META, distinctValues } from "../utils/stats.js";
import { titleCase } from "../utils/format.js";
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
      "brooklyn", "queens", "manhattan", "bronx", "staten", "island", "aug", "august", "ask",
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

  container.innerHTML = `
    <div class="filter-bar">
      <select id="filter-borough" class="select-input" aria-label="Filter by borough">
        <option value="">Borough</option>
      </select>
      <select id="filter-problem" class="select-input" aria-label="Filter by problem">
        <option value="">Problem</option>
      </select>
      <select id="filter-status" class="select-input" aria-label="Filter by status">
        <option value="">Status</option>
        <option value="open">All Open / Active</option>
        <option value="Open">Open</option>
        <option value="In Progress">In Progress</option>
        <option value="Assigned">Assigned</option>
        <option value="Pending">Pending</option>
        <option value="closed">Closed</option>
      </select>
      <div class="nl-wrap">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input id="nl-query" type="search" class="text-input" placeholder="Ask: open noise in Brooklyn >2 days" aria-label="Natural language filter">
      </div>
      <button id="clear-filters" type="button" class="btn btn-outline-teal">Clear filters</button>
    </div>
    <div id="active-filters" class="active-filters" aria-live="polite"></div>
  `;

  const boroSel = container.querySelector("#filter-borough");
  const probSel = container.querySelector("#filter-problem");
  const statSel = container.querySelector("#filter-status");
  const nlInput = container.querySelector("#nl-query");
  const clearBtn = container.querySelector("#clear-filters");
  const pillsHost = container.querySelector("#active-filters");

  for (const b of boroughs) boroSel.add(new Option(titleCase(b), b));
  for (const p of problems) probSel.add(new Option(p, p));

  boroSel.value = filters.borough;
  probSel.value = filters.problem;
  statSel.value = filters.status;
  nlInput.value = filters.nlQuery;
  clearBtn.disabled = !hasActiveFilters(filters);

  boroSel.addEventListener("change", () => setFilters({ borough: boroSel.value }));
  probSel.addEventListener("change", () => setFilters({ problem: probSel.value, problemContains: "" }));
  statSel.addEventListener("change", () => setFilters({ status: statSel.value }));

  nlInput.addEventListener("keydown", ev => {
    if (ev.key === "Enter") {
      ev.preventDefault();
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
