import { readRequests } from "./core/csv.js";
import { prepareRequests } from "./core/dates.js";
import { getFilteredRequests, getState, hasActiveFilters, setData, setStatus, setUI, subscribe } from "./core/store.js";
import { initRouter, writeFiltersToHash } from "./core/router.js";
import { renderMorningBrief } from "./components/MorningBrief.js";
import { renderHighPriorityList } from "./components/HighPriorityList.js";
import { renderAnomalyPanel } from "./components/AnomalyPanel.js";
import { renderFilterBar } from "./components/FilterBar.js";
import { renderKPIs } from "./components/KPICard.js";
import { renderBoroughChart } from "./components/BoroughChart.js";
import { renderDayChart } from "./components/DayChart.js";
import { renderAgingHeatmap } from "./components/AgingHeatmap.js";
import { renderRequestTable } from "./components/RequestTable.js";
import { renderCompareDrawer } from "./components/CompareDrawer.js";
import { exportFilteredCSV } from "./utils/export.js";
import { formatNumber } from "./utils/format.js";

const byId = id => document.getElementById(id);
let loadVersion = 0;
let activeView = "landing"; // "landing" | "dashboard"
let vizTab = "borough";     // "borough" | "day" | "heatmap"

function showView(viewName) {
  activeView = viewName;
  const landing = byId("landing-view");
  const dash = byId("dashboard-view");
  if (landing) landing.hidden = viewName !== "landing";
  if (dash) dash.hidden = viewName !== "dashboard";
  window.scrollTo({ top: 0, behavior: "instant" });
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const label = theme === "dark" ? "Light Mode" : "Dark Mode";
  const sLabel = byId("sidebar-theme-label");
  const lBtn = byId("landing-theme-btn");
  if (sLabel) sLabel.textContent = label;
  if (lBtn) lBtn.textContent = label;
  try {
    localStorage.setItem("uvlens-theme", theme);
  } catch {
    // ignore
  }
}

function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem("uvlens-theme"); } catch { saved = null; }
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const initial = saved || (prefersDark ? "dark" : "light");
  setUI({ theme: initial });
  applyTheme(initial);
}

function renderStatusLegend(visibleRows) {
  const legend = byId("viz-legend");
  if (!legend) return;
  let open = 0, inProg = 0, assigned = 0, closed = 0;
  for (const r of visibleRows) {
    const s = r.status.toLowerCase();
    if (s === "closed") closed++;
    else if (s === "in progress") inProg++;
    else if (s === "assigned") assigned++;
    else open++;
  }
  legend.innerHTML = `
    <span class="legend-dot-item"><span class="dot" style="background:var(--color-danger)"></span>${formatNumber(open)} Open/Pending</span>
    <span class="legend-dot-item"><span class="dot" style="background:var(--color-warning)"></span>${formatNumber(inProg)} In Progress</span>
    <span class="legend-dot-item"><span class="dot" style="background:var(--color-primary)"></span>${formatNumber(assigned)} Assigned</span>
    <span class="legend-dot-item"><span class="dot" style="background:var(--color-success)"></span>${formatNumber(closed)} Closed</span>
  `;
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
    statusBar.style.borderColor = "var(--color-danger)";
    statusText.style.color = "var(--color-danger)";
    statusText.textContent = state.statusMessage;
  } else {
    statusBar.style.display = "none";
  }

  const days = [...new Set(state.requests.map(r => r.day).filter(Boolean))].sort();
  const winEl = byId("dataset-window");
  if (winEl && days.length) {
    winEl.textContent = days.length === 1 ? days[0] : `${days[0]} → ${days[days.length - 1]}`;
  }

  // Right-hand Viz Tabs
  byId("vtab-borough").setAttribute("aria-selected", String(vizTab === "borough"));
  byId("vtab-day").setAttribute("aria-selected", String(vizTab === "day"));
  byId("vtab-heatmap").setAttribute("aria-selected", String(vizTab === "heatmap"));

  const normToggle = byId("norm-toggle");
  const compareBtn = byId("compare-mode-btn");
  normToggle.style.display = vizTab === "borough" ? "inline-flex" : "none";
  compareBtn.style.display = vizTab === "borough" ? "inline-flex" : "none";

  for (const btn of document.querySelectorAll("#norm-toggle button")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.norm === state.ui.normMode));
  }
  compareBtn.setAttribute("aria-pressed", String(state.ui.compareMode));

  renderMorningBrief(byId("needs-attention"), visible);
  renderKPIs(byId("kpi-grid"), visible);
  renderHighPriorityList(byId("high-priority-card"), visible);
  renderAnomalyPanel(byId("anomaly-panel"), state.requests);

  const bellBadge = byId("alerts-bell-badge");
  const anomalyVisible = !byId("anomaly-panel").hidden;
  if (bellBadge) {
    bellBadge.hidden = !anomalyVisible;
    bellBadge.textContent = "!";
  }

  const vizHost = byId("viz-host");
  const vizTitle = byId("viz-card-title");
  const vizSub = byId("viz-card-sub");
  if (vizTab === "borough") {
    vizTitle.textContent = "Borough Breakdown";
    renderBoroughChart(vizHost, visible);
  } else if (vizTab === "day") {
    vizTitle.textContent = "Requests by Day";
    vizSub.textContent = "Volume bars + trend line (last 20 days) · click to filter";
    renderDayChart(vizHost, visible);
  } else {
    vizTitle.textContent = "Aging Heatmap";
    vizSub.textContent = "Median open age (hours) by borough and problem";
    renderAgingHeatmap(vizHost, visible);
  }
  renderStatusLegend(visible);

  renderFilterBar(byId("filter-bar"));
  renderRequestTable(byId("request-table-host"), visible);
  renderCompareDrawer();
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
      loadCsvText(text, "NYC Open Data · August 2026 sample");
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
  byId("sidebar-theme-btn")?.addEventListener("click", toggleTheme);
  byId("landing-theme-btn")?.addEventListener("click", toggleTheme);

  // Viz tabs
  byId("vtab-borough").addEventListener("click", () => { vizTab = "borough"; renderAll(getState()); });
  byId("vtab-day").addEventListener("click", () => { vizTab = "day"; renderAll(getState()); });
  byId("vtab-heatmap").addEventListener("click", () => { vizTab = "heatmap"; renderAll(getState()); });

  for (const btn of document.querySelectorAll("#norm-toggle button")) {
    btn.addEventListener("click", () => setUI({ normMode: btn.dataset.norm }));
  }
  byId("compare-mode-btn").addEventListener("click", () => {
    setUI({ compareMode: !getState().ui.compareMode });
  });

  byId("alerts-bell-btn")?.addEventListener("click", () => {
    const panel = byId("anomaly-panel");
    if (!panel.hidden) {
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
      panel.querySelector("#toggle-anomalies")?.click();
    } else {
      byId("needs-attention").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  // Mobile sidebar
  byId("mobile-menu-btn")?.addEventListener("click", () => {
    byId("sidebar").classList.toggle("open");
  });

  // Sidebar navigation
  for (const navBtn of document.querySelectorAll("[data-nav]")) {
    navBtn.addEventListener("click", () => {
      const target = navBtn.dataset.nav;
      byId("sidebar").classList.remove("open");

      if (target === "landing") {
        showView("landing");
        return;
      }
      if (target === "compare") {
        setUI({ compareDrawerOpen: true });
        return;
      }
      if (target === "export") {
        exportFilteredCSV(getFilteredRequests());
        return;
      }

      for (const b of document.querySelectorAll("[data-nav]")) b.classList.remove("is-active");
      navBtn.classList.add("is-active");

      if (target === "overview") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (target === "boroughs") {
        vizTab = "borough";
        renderAll(getState());
        byId("viz-card").scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (target === "analytics") {
        vizTab = "day";
        renderAll(getState());
        byId("viz-card").scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (target === "heatmap") {
        vizTab = "heatmap";
        renderAll(getState());
        byId("viz-card").scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (target === "reports") {
        byId("request-table-panel").scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (target === "alerts") {
        const panel = byId("anomaly-panel");
        (!panel.hidden ? panel : byId("needs-attention")).scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }

  window.addEventListener("keydown", ev => {
    if (ev.key === "Escape" && getState().ui.compareDrawerOpen) {
      setUI({ compareDrawerOpen: false });
    }
  });
}

function bootstrap() {
  initTheme();
  initRouter();
  bindEvents();
  subscribe(state => renderAll(state));
  // If URL hash already has filters, jump straight into Operations Center
  if (hasActiveFilters()) {
    showView("dashboard");
  } else {
    showView("landing");
  }
  renderAll(getState());
  loadBundledSample();
}

bootstrap();
