import { readRequests } from "./core/csv.js";
import { prepareRequests } from "./core/dates.js";
import { getFilteredRequests, getState, hasActiveFilters, resetFilters, setData, setStatus, setUI, subscribe } from "./core/store.js";
import { initRouter, writeFiltersToHash } from "./core/router.js";
import { renderMorningBrief } from "./components/MorningBrief.js";
import { renderAnomalyPanel } from "./components/AnomalyPanel.js";
import { renderAlertsDetail } from "./components/AlertsDetail.js";
import { renderFilterBar } from "./components/FilterBar.js";
import { renderKPIs } from "./components/KPICard.js";
import { renderBoroughChart } from "./components/BoroughChart.js";
import { renderDayChart } from "./components/DayChart.js";
import { renderAgingHeatmap } from "./components/AgingHeatmap.js";
import { renderProblemsChart } from "./components/ProblemsChart.js";
import { renderRequestTable } from "./components/RequestTable.js";
import { renderCompareDrawer } from "./components/CompareDrawer.js";
import { renderCopilotDrawer } from "./components/CopilotDrawer.js";
import { renderMainLeafletMap, renderOverviewMiniMap } from "./components/LeafletMap.js";
import { exportFilteredCSV } from "./utils/export.js";
import { formatNumber } from "./utils/format.js";

const byId = id => document.getElementById(id);
let loadVersion = 0;
let activeSection = "overview"; // "overview" | "alerts" | "map" | "reports"
let ovVizTab = "day";           // "day" | "borough" | "heatmap"
let reportVizTab = "borough";   // "borough" | "day" | "heatmap" | "problems"
let dayMode = "both";
let mapLayerMode = "clusters";  // "clusters" | "heat" | "overdue"

const SECTION_LABELS = {
  overview: "Overview",
  alerts: "Alerts & Anomalies",
  map: "Map & Heatmap",
  reports: "Reports & Request Log",
};

function showView(viewName) {
  const landing = byId("landing-view");
  const dash = byId("dashboard-view");
  if (landing) landing.hidden = viewName !== "landing";
  if (dash) dash.hidden = viewName !== "dashboard";
  window.scrollTo({ top: 0, behavior: "instant" });
}

function setSection(sec) {
  activeSection = sec;
  for (const key of ["overview", "alerts", "map", "reports"]) {
    const el = byId(`sec-${key}`);
    if (el) el.style.display = key === sec ? "flex" : "none";
  }
  const bc = byId("breadcrumb-page");
  if (bc) bc.textContent = SECTION_LABELS[sec] || "Overview";
  for (const btn of document.querySelectorAll("[data-section]")) {
    btn.classList.toggle("is-active", btn.dataset.section === sec);
  }
  renderAll(getState());
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  for (const el of document.querySelectorAll(".theme-label")) {
    el.textContent = theme === "dark" ? "Day" : "Night";
  }
  try { localStorage.setItem("uvlens-theme", theme); } catch { /* ignore */ }
}

function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem("uvlens-theme"); } catch { saved = null; }
  const initial = saved || "light"; // HydroSense crisp light-first default
  setUI({ theme: initial });
  applyTheme(initial);
}

function updateLandingStats(requests) {
  const totalEl = byId("lstat-total");
  const openEl = byId("lstat-open");
  const overdueEl = byId("lstat-overdue");
  const pillEl = byId("lstat-pill");
  if (!totalEl || !requests.length) return;
  const open = requests.filter(r => r.isOpen).length;
  const overdue = requests.filter(r => r.isOpen && r.openAgeHours !== null && r.openAgeHours > 48).length;
  totalEl.textContent = formatNumber(requests.length);
  openEl.textContent = formatNumber(open);
  overdueEl.textContent = formatNumber(overdue);
  if (pillEl) pillEl.textContent = `● ${formatNumber(requests.length)} ROWS`;
}

function renderAll(state) {
  const visible = getFilteredRequests();
  updateLandingStats(state.requests);

  const statusBar = byId("status-bar");
  const statusText = byId("status-text");
  if (state.statusError) {
    statusBar.style.display = "block";
    statusText.style.color = "var(--color-danger)";
    statusText.textContent = state.statusMessage;
  } else {
    statusBar.style.display = "none";
  }

  // Overview Section
  if (activeSection === "overview") {
    renderMorningBrief(byId("morning-brief"), visible);
    renderKPIs(byId("kpi-grid"), visible);
    renderOverviewMiniMap("overview-mini-map", visible, () => setSection("map"));

    byId("ov-tab-day").setAttribute("aria-selected", String(ovVizTab === "day"));
    byId("ov-tab-boro").setAttribute("aria-selected", String(ovVizTab === "borough"));
    byId("ov-tab-heat").setAttribute("aria-selected", String(ovVizTab === "heatmap"));

    const ovHost = byId("ov-viz-host");
    if (ovVizTab === "day") {
      byId("ov-viz-title").textContent = "Requests by Day";
      byId("ov-viz-sub").textContent = "Volume + trend · click to filter";
      renderDayChart(ovHost, visible, "both");
    } else if (ovVizTab === "borough") {
      byId("ov-viz-title").textContent = "Requests by Borough";
      byId("ov-viz-sub").textContent = "Click a bar to filter";
      renderBoroughChart(ovHost, visible);
    } else {
      byId("ov-viz-title").textContent = "Aging Heatmap";
      byId("ov-viz-sub").textContent = "Median open age (hours)";
      renderAgingHeatmap(ovHost, visible);
    }
  }

  // Alerts Section
  if (activeSection === "alerts") {
    renderAlertsDetail(byId("alerts-detail-host"), visible, () => setSection("reports"));
    renderAnomalyPanel(byId("anomaly-panel"), state.requests);
  }

  // Map & Heatmap Section
  if (activeSection === "map") {
    for (const btn of document.querySelectorAll(".map-layer-btn")) {
      btn.setAttribute("aria-pressed", String(btn.dataset.mlayer === mapLayerMode));
    }
    renderMainLeafletMap({
      mapHostId: "main-leaflet-map",
      inspectorId: "map-inspector",
      rows: visible,
      layerMode: mapLayerMode,
      onFilterToReports: () => setSection("reports"),
    });
  }

  // Reports & Request Log Section
  if (activeSection === "reports") {
    renderFilterBar(byId("filter-bar"));
    byId("vtab-borough").setAttribute("aria-selected", String(reportVizTab === "borough"));
    byId("vtab-day").setAttribute("aria-selected", String(reportVizTab === "day"));
    byId("vtab-heatmap").setAttribute("aria-selected", String(reportVizTab === "heatmap"));
    byId("vtab-problems").setAttribute("aria-selected", String(reportVizTab === "problems"));

    byId("borough-controls").style.display = reportVizTab === "borough" ? "flex" : "none";
    byId("day-controls").style.display = reportVizTab === "day" ? "flex" : "none";

    for (const btn of document.querySelectorAll("#norm-toggle button")) {
      btn.setAttribute("aria-pressed", String(btn.dataset.norm === state.ui.normMode));
    }
    byId("compare-mode-btn").setAttribute("aria-pressed", String(state.ui.compareMode));
    for (const btn of document.querySelectorAll("#day-mode-toggle button")) {
      btn.setAttribute("aria-pressed", String(btn.dataset.daymode === dayMode));
    }

    const rHost = byId("viz-host");
    if (reportVizTab === "borough") renderBoroughChart(rHost, visible);
    else if (reportVizTab === "day") renderDayChart(rHost, visible, dayMode);
    else if (reportVizTab === "problems") renderProblemsChart(rHost, visible);
    else renderAgingHeatmap(rHost, visible);

    renderRequestTable(byId("request-table-host"), visible);
  }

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
      loadCsvText(text, "NYC Open Data · Aug 2026 Sample");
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
      setSection("overview");
    }
  } catch (err) {
    if (version === loadVersion) {
      setStatus(`Upload failed (${err.message}). Previous dataset retained.`, true);
      showView("dashboard");
    }
  }
}

function bindEvents() {
  const launch = () => {
    showView("dashboard");
    setSection(activeSection);
  };
  byId("landing-launch-btn")?.addEventListener("click", launch);
  byId("landing-launch-top")?.addEventListener("click", launch);
  byId("sidebar-home-logo")?.addEventListener("click", () => showView("landing"));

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
    dropZone.addEventListener("dragover", ev => { ev.preventDefault(); dropZone.classList.add("is-dragover"); });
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
        setSection("overview");
      } catch (err) {
        if (dropErr) {
          dropErr.textContent = err.message;
          dropErr.hidden = false;
        }
      }
    });
  }

  // Sidebar Navigation
  for (const btn of document.querySelectorAll("[data-section]")) {
    btn.addEventListener("click", () => {
      byId("sidebar").classList.remove("open");
      setSection(btn.dataset.section);
    });
  }
  for (const btn of document.querySelectorAll("[data-action]")) {
    btn.addEventListener("click", () => {
      byId("sidebar").classList.remove("open");
      const act = btn.dataset.action;
      if (act === "landing") showView("landing");
      else if (act === "compare") setUI({ compareDrawerOpen: true });
      else if (act === "copilot") setUI({ copilotOpen: !getState().ui.copilotOpen });
    });
  }

  const toggleTheme = () => {
    const next = getState().ui.theme === "dark" ? "light" : "dark";
    setUI({ theme: next });
    applyTheme(next);
  };
  byId("landing-theme-btn")?.addEventListener("click", toggleTheme);
  byId("dash-theme-btn")?.addEventListener("click", toggleTheme);

  byId("mobile-menu-btn")?.addEventListener("click", () => {
    byId("sidebar").classList.toggle("open");
  });

  byId("ov-open-map")?.addEventListener("click", () => setSection("map"));
  byId("ov-tab-day")?.addEventListener("click", () => { ovVizTab = "day"; renderAll(getState()); });
  byId("ov-tab-boro")?.addEventListener("click", () => { ovVizTab = "borough"; renderAll(getState()); });
  byId("ov-tab-heat")?.addEventListener("click", () => { ovVizTab = "heatmap"; renderAll(getState()); });

  for (const btn of document.querySelectorAll(".map-layer-btn")) {
    btn.addEventListener("click", () => {
      mapLayerMode = btn.dataset.mlayer;
      renderAll(getState());
    });
  }

  byId("vtab-borough")?.addEventListener("click", () => { reportVizTab = "borough"; renderAll(getState()); });
  byId("vtab-day")?.addEventListener("click", () => { reportVizTab = "day"; renderAll(getState()); });
  byId("vtab-heatmap")?.addEventListener("click", () => { reportVizTab = "heatmap"; renderAll(getState()); });
  byId("vtab-problems")?.addEventListener("click", () => { reportVizTab = "problems"; renderAll(getState()); });

  for (const btn of document.querySelectorAll("#norm-toggle button")) {
    btn.addEventListener("click", () => setUI({ normMode: btn.dataset.norm }));
  }
  byId("compare-mode-btn")?.addEventListener("click", () => {
    setUI({ compareMode: !getState().ui.compareMode });
  });
  for (const btn of document.querySelectorAll("#day-mode-toggle button")) {
    btn.addEventListener("click", () => { dayMode = btn.dataset.daymode; renderAll(getState()); });
  }

  byId("export-csv")?.addEventListener("click", () => exportFilteredCSV(getFilteredRequests()));

  window.addEventListener("uvlens:navigate", ev => {
    if (ev.detail) setSection(ev.detail);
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
      setSection("reports");
      setTimeout(() => byId("nl-query")?.focus(), 40);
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
  if (hasActiveFilters()) {
    showView("dashboard");
    setSection("reports");
  } else {
    showView("landing");
    renderAll(getState());
  }
  loadBundledSample();
}

bootstrap();
