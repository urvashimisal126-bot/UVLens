import { getState, setFilters } from "./store.js";

export function readFiltersFromHash() {
  const raw = window.location.hash.replace(/^#/, "");
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const next = {};
  if (params.has("borough")) next.borough = params.get("borough");
  if (params.has("problem")) next.problem = params.get("problem");
  if (params.has("status")) next.status = params.get("status");
  if (params.has("day")) next.day = params.get("day");
  if (params.has("q")) next.nlQuery = params.get("q");
  if (params.has("minAge")) {
    const num = Number(params.get("minAge"));
    if (Number.isFinite(num) && num > 0) next.minAgeHours = num;
  }
  return Object.keys(next).length ? next : null;
}

export function writeFiltersToHash() {
  const { filters } = getState();
  const params = new URLSearchParams();
  if (filters.borough) params.set("borough", filters.borough);
  if (filters.problem) params.set("problem", filters.problem);
  if (filters.status) params.set("status", filters.status);
  if (filters.day) params.set("day", filters.day);
  if (filters.minAgeHours !== null) params.set("minAge", String(filters.minAgeHours));
  if (filters.nlQuery) params.set("q", filters.nlQuery);

  const encoded = params.toString();
  const targetHash = encoded ? "#" + encoded : "";
  if (window.location.hash !== targetHash) {
    history.replaceState(null, "", targetHash || window.location.pathname + window.location.search);
  }
}

export function initRouter() {
  const initial = readFiltersFromHash();
  if (initial) {
    setFilters(initial);
  }
  window.addEventListener("hashchange", () => {
    const parsed = readFiltersFromHash();
    if (parsed) {
      setFilters(parsed);
    } else {
      setFilters({
        borough: "",
        problem: "",
        problemContains: "",
        status: "",
        minAgeHours: null,
        day: "",
        nlQuery: "",
      });
    }
  });
}
