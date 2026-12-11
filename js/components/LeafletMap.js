import { BOROUGH_META, countByField, mean, normalizeBoroughValue } from "../utils/stats.js";
import { formatAgeCompact, formatDecimal, formatHours, formatNumber, titleCase } from "../utils/format.js";
import { getState, setFilters } from "../core/store.js";

const BOROUGH_COORDS = {
  MANHATTAN: [40.7831, -73.9712, 0.032],
  BROOKLYN: [40.6782, -73.9442, 0.045],
  QUEENS: [40.7282, -73.7949, 0.055],
  BRONX: [40.8448, -73.8648, 0.038],
  "STATEN ISLAND": [40.5795, -74.1502, 0.042],
};

let mainMap = null;
let mainLayerGroup = null;
let mainHeatLayer = null;
let miniMap = null;
let miniLayerGroup = null;
let selectedBorough = "BROOKLYN";

function hashCoord(idStr, boro) {
  const base = BOROUGH_COORDS[boro];
  if (!base) return null;
  let h = 2166136261;
  for (let i = 0; i < idStr.length; i++) {
    h ^= idStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const angle = ((h >>> 0) % 360) * (Math.PI / 180);
  const r = (((h >>> 8) & 0xff) / 255) * base[2];
  return [base[0] + Math.sin(angle) * r * 0.78, base[1] + Math.cos(angle) * r];
}

function getTileUrl() {
  const isDark = getState().ui.theme === "dark";
  return isDark
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
}

function renderInspector(container, rows, boro, onFilterToReports) {
  if (!container) return;
  const bRows = rows.filter(r => r.borough === boro);
  const openRows = bRows.filter(r => r.isOpen);
  const overdue = openRows.filter(r => r.openAgeHours !== null && r.openAgeHours > 48);
  const closedHrs = bRows.map(r => r.elapsedHours).filter(Number.isFinite);
  const avgClose = mean(closedHrs);
  const per100k = normalizeBoroughValue(boro, bRows.length, "per100k");
  const perSqMi = normalizeBoroughValue(boro, bRows.length, "perSqMi");
  const topProb = countByField(bRows, "problem").sort((a, b) => b[1] - a[1])[0];

  container.innerHTML = `
    <div class="panel-header">
      <h2 class="panel-title">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-primary)" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
        ${titleCase(boro)}
      </h2>
      <span class="pill ${overdue.length > 20 ? "pill-red" : "pill-green"}">● ${overdue.length > 20 ? "Elevated" : "Active"}</span>
    </div>
    <p class="panel-subtitle" style="margin-bottom:12px;">Live Borough Readings</p>

    <div class="tile-grid-6">
      <div class="ice-tile">
        <div class="ice-tile-lbl">Total</div>
        <div class="ice-tile-val">${formatNumber(bRows.length)}</div>
        <div class="ice-tile-sub">requests</div>
      </div>
      <div class="ice-tile">
        <div class="ice-tile-lbl">Open</div>
        <div class="ice-tile-val">${formatNumber(openRows.length)}</div>
        <div class="ice-tile-sub">active</div>
      </div>
      <div class="ice-tile">
        <div class="ice-tile-lbl">Overdue</div>
        <div class="ice-tile-val" style="color:var(--color-danger);">${formatNumber(overdue.length)}</div>
        <div class="ice-tile-sub">&gt;48h SLA</div>
      </div>
      <div class="ice-tile">
        <div class="ice-tile-lbl">Avg Close</div>
        <div class="ice-tile-val">${avgClose !== null ? avgClose.toFixed(1) : "—"}</div>
        <div class="ice-tile-sub">hours</div>
      </div>
      <div class="ice-tile">
        <div class="ice-tile-lbl">Per 100k</div>
        <div class="ice-tile-val">${formatDecimal(per100k)}</div>
        <div class="ice-tile-sub">residents</div>
      </div>
      <div class="ice-tile">
        <div class="ice-tile-lbl">Per Sq Mi</div>
        <div class="ice-tile-val">${formatDecimal(perSqMi)}</div>
        <div class="ice-tile-sub">density</div>
      </div>
    </div>

    <div style="margin-top:16px; padding-top:12px; border-top:1px solid var(--border-light);">
      <div style="font-size:12px; font-weight:700; margin-bottom:6px;">Top Problem</div>
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span style="font-size:12px;">${topProb ? topProb[0] : "—"}</span>
        <span class="pill pill-amber">${topProb ? formatNumber(topProb[1]) : 0}</span>
      </div>
    </div>

    <div style="margin-top:14px;">
      <button id="inspector-filter-btn" type="button" class="btn btn-navy" style="width:100%;">
        Inspect ${titleCase(boro)} in Request Log →
      </button>
    </div>
  `;

  container.querySelector("#inspector-filter-btn").addEventListener("click", () => {
    setFilters({ borough: boro });
    if (onFilterToReports) onFilterToReports();
  });
}

export function renderMainLeafletMap({ mapHostId, inspectorId, rows, layerMode, onFilterToReports }) {
  const host = document.getElementById(mapHostId);
  const inspector = document.getElementById(inspectorId);
  if (!host || !window.L) return;

  if (!mainMap) {
    mainMap = window.L.map(host, { zoomControl: true }).setView([40.7128, -73.9352], 11);
    window.L.tileLayer(getTileUrl(), {
      attribution: "&copy; OpenStreetMap &copy; CARTO",
      maxZoom: 18,
    }).addTo(mainMap);
    mainLayerGroup = window.L.layerGroup().addTo(mainMap);
  } else {
    setTimeout(() => mainMap.invalidateSize(), 60);
  }

  mainLayerGroup.clearLayers();
  if (mainHeatLayer) {
    mainMap.removeLayer(mainHeatLayer);
    mainHeatLayer = null;
  }

  if (layerMode === "heat" && window.L.heatLayer) {
    const heatPoints = [];
    const sample = rows.slice(0, 2500);
    for (const r of sample) {
      const pt = hashCoord(r.id, r.borough);
      if (pt) heatPoints.push([pt[0], pt[1], r.isOpen ? 1.0 : 0.45]);
    }
    mainHeatLayer = window.L.heatLayer(heatPoints, {
      radius: 22,
      blur: 18,
      maxZoom: 15,
      gradient: { 0.2: "#0891B2", 0.5: "#10B981", 0.75: "#F59E0B", 1.0: "#EF4444" },
    }).addTo(mainMap);
  } else if (layerMode === "overdue") {
    const overdue = rows.filter(r => r.isOpen && r.openAgeHours !== null && r.openAgeHours > 48).slice(0, 300);
    for (const r of overdue) {
      const pt = hashCoord(r.id, r.borough);
      if (!pt) continue;
      const m = window.L.circleMarker(pt, {
        radius: 6,
        color: "#FFFFFF",
        weight: 1.5,
        fillColor: "#EF4444",
        fillOpacity: 0.9,
      });
      m.bindPopup(`<strong>#${r.id}</strong><br>${r.problem}<br>${titleCase(r.borough)} · Open ${formatAgeCompact(r.openAgeHours)}`);
      m.on("click", () => {
        selectedBorough = r.borough;
        renderInspector(inspector, rows, selectedBorough, onFilterToReports);
      });
      m.addTo(mainLayerGroup);
    }
  } else {
    // Borough Clusters + connecting lines (HydroSense node-link style)
    const nodes = [];
    for (const [boro, coords] of Object.entries(BOROUGH_COORDS)) {
      const bRows = rows.filter(r => r.borough === boro);
      const overdue = bRows.filter(r => r.isOpen && r.openAgeHours > 48).length;
      const color = overdue > 60 ? "#EF4444" : overdue > 20 ? "#F59E0B" : "#10B981";
      nodes.push([coords[0], coords[1]]);

      const marker = window.L.circleMarker([coords[0], coords[1]], {
        radius: Math.max(11, Math.min(26, Math.sqrt(bRows.length) * 0.48)),
        color: "#FFFFFF",
        weight: 2.5,
        fillColor: color,
        fillOpacity: 0.9,
      });
      marker.bindPopup(`<strong>${titleCase(boro)}</strong><br>${formatNumber(bRows.length)} requests<br>${overdue} overdue &gt;48h`);
      marker.on("click", () => {
        selectedBorough = boro;
        renderInspector(inspector, rows, selectedBorough, onFilterToReports);
      });
      marker.addTo(mainLayerGroup);
    }
    window.L.polyline(nodes, { color: "#0891B2", weight: 2.5, opacity: 0.55, dashArray: "6 6" }).addTo(mainLayerGroup);
  }

  renderInspector(inspector, rows, selectedBorough, onFilterToReports);
}

export function renderOverviewMiniMap(hostId, rows, onOpenFullMap) {
  const host = document.getElementById(hostId);
  if (!host || !window.L) return;

  if (!miniMap) {
    miniMap = window.L.map(host, { zoomControl: false, attributionControl: false }).setView([40.7128, -73.9352], 10);
    window.L.tileLayer(getTileUrl(), { maxZoom: 16 }).addTo(miniMap);
    miniLayerGroup = window.L.layerGroup().addTo(miniMap);
  } else {
    setTimeout(() => miniMap.invalidateSize(), 60);
  }

  miniLayerGroup.clearLayers();
  for (const [boro, coords] of Object.entries(BOROUGH_COORDS)) {
    const bRows = rows.filter(r => r.borough === boro);
    const overdue = bRows.filter(r => r.isOpen && r.openAgeHours > 48).length;
    const color = overdue > 60 ? "#EF4444" : overdue > 20 ? "#F59E0B" : "#10B981";
    const m = window.L.circleMarker([coords[0], coords[1]], {
      radius: Math.max(8, Math.min(18, Math.sqrt(bRows.length) * 0.35)),
      color: "#FFFFFF",
      weight: 2,
      fillColor: color,
      fillOpacity: 0.9,
    });
    m.bindTooltip(`${titleCase(boro)}: ${formatNumber(bRows.length)} (${overdue} overdue)`);
    m.on("click", () => {
      selectedBorough = boro;
      if (onOpenFullMap) onOpenFullMap();
    });
    m.addTo(miniLayerGroup);
  }
}
