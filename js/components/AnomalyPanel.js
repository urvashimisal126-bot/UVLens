import { mean, stdDev } from "../utils/stats.js";
import { titleCase } from "../utils/format.js";
import { setFilters } from "../core/store.js";

const HINTS = [
  [/noise/i, "Check for permitted events, nightlife, or construction"],
  [/parking|driveway/i, "Street cleaning schedule or commuter overflow?"],
  [/encampment|homeless/i, "Weather-driven / outreach & shelter capacity"],
  [/rodent|unsanitary|garbage|sanitation/i, "Collection delay or commercial waste cluster"],
  [/water|heat|hot water|boiler/i, "Building utility outage or weather shift"],
  [/traffic|signal|street light/i, "Corridor signal fault or power event"],
];

function getHint(problem) {
  for (const [pattern, hint] of HINTS) {
    if (pattern.test(problem)) return hint;
  }
  return "Review recent dispatches for localized cause";
}

function detectAnomalies(allRequests) {
  const days = [...new Set(allRequests.map(r => r.day).filter(Boolean))].sort();
  if (days.length < 3) return { latestDay: null, anomalies: [] };

  const latestDay = days[days.length - 1];
  const pairDayCounts = new Map();

  for (const r of allRequests) {
    if (!r.day) continue;
    const key = `${r.borough}||${r.problem}`;
    if (!pairDayCounts.has(key)) pairDayCounts.set(key, new Map());
    const dMap = pairDayCounts.get(key);
    dMap.set(r.day, (dMap.get(r.day) || 0) + 1);
  }

  const anomalies = [];
  for (const [key, dMap] of pairDayCounts.entries()) {
    const latestCount = dMap.get(latestDay) || 0;
    if (latestCount < 8) continue;

    const series = days.map(d => dMap.get(d) || 0);
    const priorSeries = series.slice(0, -1);
    const avg = mean(priorSeries);
    const sd = stdDev(priorSeries);

    // Flag if latest day exceeds prior mean + 2*stdDev (or > 1.75x avg when sd is 0)
    const threshold = sd > 0 ? avg + 2 * sd : avg * 1.75;
    if (avg > 0 && latestCount > threshold) {
      const [borough, problem] = key.split("||");
      const pct = ((latestCount - avg) / avg) * 100;
      anomalies.push({
        borough,
        problem,
        latestDay,
        latestCount,
        avg,
        pct,
        hint: getHint(problem),
      });
    }
  }

  anomalies.sort((a, b) => b.pct - a.pct);
  return { latestDay, anomalies: anomalies.slice(0, 6) };
}

let expanded = false;

export function renderAnomalyPanel(container, allRequests) {
  const { latestDay, anomalies } = detectAnomalies(allRequests);
  if (!anomalies.length) {
    container.hidden = true;
    return;
  }

  container.hidden = false;
  container.innerHTML = `
    <div class="panel-header" style="margin-bottom: 0;">
      <div>
        <h2 class="panel-title">Statistical Anomalies Detected (${latestDay})</h2>
        <p class="panel-subtitle">${anomalies.length} borough-problem spike${anomalies.length === 1 ? "" : "s"} &gt; 2σ above prior-day baseline (full dataset)</p>
      </div>
      <button id="toggle-anomalies" type="button" class="btn btn-sm" aria-expanded="${expanded}">
        ${expanded ? "Hide details" : "Inspect anomalies"}
      </button>
    </div>
    <div id="anomaly-list" class="anomaly-list" ${expanded ? "" : "hidden"}></div>
  `;

  const toggleBtn = container.querySelector("#toggle-anomalies");
  const listEl = container.querySelector("#anomaly-list");

  toggleBtn.addEventListener("click", () => {
    expanded = !expanded;
    listEl.hidden = !expanded;
    toggleBtn.setAttribute("aria-expanded", String(expanded));
    toggleBtn.textContent = expanded ? "Hide details" : "Inspect anomalies";
  });

  for (const item of anomalies) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "anomaly-item";
    btn.innerHTML = `
      <span class="anomaly-title">${titleCase(item.borough)} · ${item.problem}</span>
      <span class="anomaly-stat">${item.latestCount} vs avg ${item.avg.toFixed(1)} (+${Math.round(item.pct)}%)</span>
      <span class="anomaly-hint">${item.hint}</span>
    `;
    btn.addEventListener("click", () => {
      setFilters({ borough: item.borough, problem: item.problem, day: item.latestDay, status: "" });
      document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    listEl.append(btn);
  }
}
