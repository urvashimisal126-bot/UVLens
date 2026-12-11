const DEFAULT_FILTERS = {
  borough: "",
  problem: "",
  problemContains: "",
  status: "", // "" | "open" | "closed"
  minAgeHours: null,
  day: "",
  nlQuery: "",
  keySet: null,
  keySetLabel: "",
};

const state = {
  requests: [],
  snapshotStamp: Date.now(),
  sourceName: "NYC Open Data · August 2026 sample",
  statusMessage: "Loading the request sample…",
  statusError: false,
  filters: { ...DEFAULT_FILTERS },
  ui: {
    activeTab: "overview",
    normMode: "absolute",
    compareMode: false,
    sortField: "createdStamp",
    sortDirection: "desc", // "desc" | "asc" | "none"
    page: 0,
    pageSize: 12,
    highlightedId: null,
    theme: "light",
    compareDrawerOpen: false,
  },
};

const listeners = new Set();

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(reason = "update") {
  for (const listener of listeners) {
    listener(state, reason);
  }
}

export function getState() {
  return state;
}

export function setData({ requests, snapshotStamp, sourceName, statusMessage }) {
  state.requests = requests;
  state.snapshotStamp = snapshotStamp;
  state.sourceName = sourceName;
  state.statusMessage = statusMessage;
  state.statusError = false;
  state.ui.page = 0;
  state.ui.highlightedId = null;
  notify("data");
}

export function setStatus(message, isError = false) {
  state.statusMessage = message;
  state.statusError = isError;
  notify("status");
}

export function setFilters(partial, { resetPage = true } = {}) {
  state.filters = { ...state.filters, ...partial };
  if (resetPage) state.ui.page = 0;
  notify("filters");
}

export function resetFilters() {
  state.filters = { ...DEFAULT_FILTERS };
  state.ui.page = 0;
  state.ui.highlightedId = null;
  notify("filters");
}

export function setUI(partial) {
  state.ui = { ...state.ui, ...partial };
  notify("ui");
}

export function hasActiveFilters(filters = state.filters) {
  return Boolean(
    filters.borough ||
    filters.problem ||
    filters.problemContains ||
    filters.status ||
    filters.minAgeHours !== null ||
    filters.day ||
    filters.nlQuery ||
    filters.keySet
  );
}

export function getFilteredRequests(customFilters = state.filters) {
  const f = customFilters;
  if (!hasActiveFilters(f)) return state.requests;

  const probSub = f.problemContains ? f.problemContains.toLowerCase() : "";

  return state.requests.filter(row => {
    if (f.borough && row.borough !== f.borough) return false;
    if (f.problem && row.problem !== f.problem) return false;
    if (probSub && !row.problem.toLowerCase().includes(probSub)) return false;
    if (f.status === "open" && !row.isOpen) return false;
    else if (f.status === "closed" && row.isOpen) return false;
    else if (f.status && f.status !== "open" && f.status !== "closed" && row.status.toLowerCase() !== f.status.toLowerCase()) return false;
    if (f.minAgeHours !== null) {
      const age = row.isOpen ? row.openAgeHours : row.elapsedHours;
      if (age === null || age < f.minAgeHours) return false;
    }
    if (f.day && row.day !== f.day) return false;
    if (f.keySet && !f.keySet.has(row.id)) return false;
    return true;
  });
}
