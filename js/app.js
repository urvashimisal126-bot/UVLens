import { readRequests } from "./core/csv.js";
import { prepareRequests } from "./core/dates.js";
import { getFilteredRequests, getState, hasActiveFilters, resetFilters, setData, setStatus, setUI, subscribe } from "./core/store.js";
import { initRouter, writeFiltersToHash } from "./core/router.js";
import { renderMorningBrief } from "./components/MorningBrief.js";
import { renderAnomalyPanel } from "./components/AnomalyPanel.js";
import { renderFilterBar } from "./components/FilterBar.js";
import { renderKPIs } from "./components/KPICard.js";
import { renderBoroughChart } from "./components/BoroughChart.js";
import { renderDayChart } from "./components/DayChart.js";
import { renderAgingHeatmap } from "./components/AgingHeatmap.js";
import { renderProblemsChart } from "./components/ProblemsChart.js";
import { renderRequestTable } from "./components/RequestTable.js";
import { renderCompareDrawer } from "./components/CompareDrawer.js";
import { renderCopilotDrawer } from "./components/CopilotDrawer.js";
import { exportFilteredCSV } from "./utils/export.js";
import { formatNumber } from "./utils/format.js";

const byId = id => document.getElementById(id);
let loadVersion = 0;
let vizTab = "day"; // Default to Timeline ("Day Chart") as in reference screenshot
let dayMode = "both"; // "both" | "bars" | "line"

function showView(viewName) {
  const landing = byId("landing-view");
  const dash = byId("dashboard-view");
  if (landing) landing.hidden = viewName !== "landing";
  if (dash) dash.hidden = viewName !== "dashboard";
  window.scrollTo({ top: 0, behavior: "instant" });
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const toggleBtn = byId("theme-toggle");
  if (toggleBtn) toggleBtn.setAttribute("aria-pressed", String(theme === "light"));
  try {
    localStorage.setItem("uvlens-theme", theme);
  } catch {
    // ignore
  }
}

function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem("uvlens-theme"); } catch { saved = null; }
  const initial = saved || "dark"; // Dark-teal command center default
  setUI({ theme: initial });
  applyTheme(initial);
}

function updateLandingStats(requests) {
  const totalEl = byId("lstat-total");
  const openEl = byId("lstat-open");
  const overdueEl = byId("lstat-overdue");
  if (!totalEl || !requests.length) return;
  const open = requests.filter(r => r.isOpen).length;
  const overdue = requests.filter(r => r.isOpen && r.openAgeHours !== null && r.openAgeHours > 48).length;
  totalEl.textContent = formatNumber(requests.length);
  openEl.textContent = formatNumber(open);
  overdueEl.textContent = formatNumber(overdue);
}

function renderAll(state) {
  const visible = getFilteredRequests();
  updateLandingStats(state.requests);

  byId("source-name").textContent = state.sourceName;
  const statusBar = byId("status-bar");
  const statusText = byId("status-text");
  if (state.statusError) {
    statusBar.style.display = "block";
    statusText.style.color = "var(--color-danger)";
    statusText.textContent = state.statusMessage;
  } else {
    statusBar.style.display = "none";
  }

  byId("vtab-borough").setAttribute("aria-selected", String(vizTab === "borough"));
  byId("vtab-day").setAttribute("aria-selected", String(vizTab === "day"));
  byId("vtab-heatmap").setAttribute("aria-selected", String(vizTab === "heatmap"));
  byId("vtab-problems")?.setAttribute("aria-selected", String(vizTab === "problems"));

  const boroControls = byId("borough-controls");
  const dayControls = byId("day-controls");
  if (boroControls) boroControls.style.display = vizTab === "borough" ? "flex" : "none";
  if (dayControls) dayControls.style.display = vizTab === "day" ? "flex" : "none";

  for (const btn of document.querySelectorAll("#day-mode-toggle button")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.daymode === dayMode));
  }

  for (const btn of document.querySelectorAll("#day-mode-toggle button")) {
    btn.addEventListener("click", () => {
      dayMode = btn.dataset.daymode;
      renderAll(getState());
    });
  }
  for (const btn of document.querySelectorAll("#norm-toggle button")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.norm === state.ui.normMode));
  }
  byId("compare-mode-btn").setAttribute("aria-pressed", String(state.ui.compareMode));

  renderMorningBrief(byId("morning-brief"), visible);
  renderKPIs(byId("kpi-grid"), visible);
  renderFilterBar(byId("filter-bar"));
  renderAnomalyPanel(byId("anomaly-panel"), state.requests);

  const vizHost = byId("viz-host");
  const vizTitle = byId("viz-card-title");
  const vizSub = byId("viz-card-sub");
  if (vizTab === "borough") {
    vizTitle.textContent = "Requests by Borough";
    renderBoroughChart(vizHost, visible);
  } else if (vizTab === "day") {
    vizTitle.textContent = "Day Chart (Last 20 Days)";
    vizSub.textContent = "Requests & daily trend · click to filter";
    renderDayChart(vizHost, visible, dayMode);
  } else if (vizTab === "problems") {
    vizTitle.textContent = "Top 15 Problems";
    vizSub.textContent = "Click any problem bar to filter";
    renderProblemsChart(vizHost, visible);
  } else {
    vizTitle.textContent = "Aging Heatmap";
    vizSub.textContent = "Median open age (hours) by borough × problem";
    renderAgingHeatmap(vizHost, visible);
  }

  renderRequestTable(byId("request-table-host"), visible);
  renderCompareDrawer();
  renderCopilotDrawer();
  writeFiltersToHash();
}

function loadCsvText(text, title) {
  const raw = readRequests(text);
  const { requests, snapshotStamp } = prepareRequests(raw);
  setData({
    requests,
    snapshotStamp,
    sourceName: `${title} · ${formatNumber(requests.length)} records`,
    statusMessage: `${formatNumber(requests.length)} requests loaded`,
  });
}

async function loadBundledSample() {
  try {
    const res = await fetch("data/requests.csv");
    if (!res.ok) throw new Error("Could not load bundled data/requests.csv.");
    const text = await res.text();
    if (!loadVersion) {
      loadCsvText(text, "Morning Operations Dashboard");
    }
  } catch (err) {
    if (!loadVersion) {
      setStatus(err.message + " Use Open CSV to choose a local file.", true);
    }
  }
}

async function handleFileUpload(file) {
  if (!file) return;
  const version = ++loadVersion;
  try {
    const text = await file.text();
    if (version === loadVersion) {
      loadCsvText(text, file.name);
      showView("dashboard");
    }
  } catch (err) {
    if (version === loadVersion) {
      setStatus(`Upload failed (${err.message}). Previous dataset retained.`, true);
      showView("dashboard");
    }
  }
}

function bindEvents() {
  const launch = () => showView("dashboard");
  byId("landing-launch-btn")?.addEventListener("click", launch);
  byId("landing-launch-top")?.addEventListener("click", launch);
  byId("back-to-landing")?.addEventListener("click", () => showView("landing"));

  byId("landing-upload")?.addEventListener("change", ev => {
    const file = ev.target.files[0];
    ev.target.value = "";
    handleFileUpload(file);
  });

  byId("upload")?.addEventListener("change", ev => {
    const file = ev.target.files[0];
    ev.target.value = "";
    handleFileUpload(file);
  });

  const toggleTheme = () => {
    const next = getState().ui.theme === "dark" ? "light" : "dark";
    setUI({ theme: next });
    applyTheme(next);
  };
  byId("theme-toggle")?.addEventListener("click", toggleTheme);
  byId("landing-theme-btn")?.addEventListener("click", toggleTheme);

  byId("vtab-borough").addEventListener("click", () => { vizTab = "borough"; renderAll(getState()); });
  byId("vtab-day").addEventListener("click", () => { vizTab = "day"; renderAll(getState()); });
  byId("vtab-heatmap").addEventListener("click", () => { vizTab = "heatmap"; renderAll(getState()); });
  byId("vtab-problems")?.addEventListener("click", () => { vizTab = "problems"; renderAll(getState()); });

  // Landing Drag & Drop Zone
  const dropZone = byId("landing-drop-zone");
  const dropErr = byId("landing-drop-error");
  if (dropZone) {
    dropZone.addEventListener("click", () => byId("landing-upload")?.click());
    dropZone.addEventListener("keydown", ev => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        byId("landing-upload")?.click();
      }
    });
    dropZone.addEventListener("dragover", ev => {
      ev.preventDefault();
      dropZone.classList.add("is-dragover");
    });
    dropZone.addEventListener("dragleave", () => dropZone.classList.remove("is-dragover"));
    dropZone.addEventListener("drop", async ev => {
      ev.preventDefault();
      dropZone.classList.remove("is-dragover");
      if (dropErr) dropErr.hidden = true;
      const file = ev.dataTransfer?.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        loadCsvText(text, file.name);
        showView("dashboard");
      } catch (err) {
        if (dropErr) {
          dropErr.textContent = err.message;
          dropErr.hidden = false;
        }
      }
    });
  }

  byId("open-copilot")?.addEventListener("click", () => {
    setUI({ copilotOpen: !getState().ui.copilotOpen });
  });

  for (const btn of document.querySelectorAll("#day-mode-toggle button")) {
    btn.addEventListener("click", () => {
      dayMode = btn.dataset.daymode;
      renderAll(getState());
    });
  }
  for (const btn of document.querySelectorAll("#norm-toggle button")) {
    btn.addEventListener("click", () => setUI({ normMode: btn.dataset.norm }));
  }
  byId("compare-mode-btn").addEventListener("click", () => {
    setUI({ compareMode: !getState().ui.compareMode });
  });

  byId("open-compare-drawer")?.addEventListener("click", () => {
    setUI({ compareDrawerOpen: true });
  });

  byId("export-csv")?.addEventListener("click", () => {
    exportFilteredCSV(getFilteredRequests());
  });

  window.addEventListener("keydown", ev => {
    const mod = ev.ctrlKey || ev.metaKey;
    if (ev.key === "Escape") {
      setUI({ compareDrawerOpen: false, copilotOpen: false });
    } else if (mod && ev.key.toLowerCase() === "k") {
      ev.preventDefault();
      setUI({ copilotOpen: !getState().ui.copilotOpen });
      setTimeout(() => byId("copilot-input")?.focus(), 40);
    } else if (mod && ev.shiftKey && ev.key.toLowerCase() === "f") {
      ev.preventDefault();
      byId("nl-query")?.focus();
    } else if (mod && ev.shiftKey && ev.key.toLowerCase() === "c") {
      ev.preventDefault();
      resetFilters();
    }
  });
}

function bootstrap() {
  initTheme();
  initRouter();
  bindEvents();
  subscribe(state => renderAll(state));
  showView(hasActiveFilters() ? "dashboard" : "landing");
  renderAll(getState());
  loadBundledSample();
}

bootstrap();
