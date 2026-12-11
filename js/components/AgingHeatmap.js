import { renderHeatmapMatrix } from "../charts/heatmap.js";
import { boxSummary } from "../utils/stats.js";
import { setFilters, setUI } from "../core/store.js";

export function renderAgingHeatmap(container, visibleRows) {
  const openRows = visibleRows.filter(r => r.isOpen && r.openAgeHours !== null);
  if (!openRows.length) {
    container.innerHTML = `<p class="no-data">No open requests in the current view.</p>`;
    return;
  }

  const buckets = new Map();
  const boroughCounts = new Map();
  const problemCounts = new Map();

  for (const r of openRows) {
    const key = `${r.borough}||${r.problem}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(r.openAgeHours);
    boroughCounts.set(r.borough, (boroughCounts.get(r.borough) || 0) + 1);
    problemCounts.set(r.problem, (problemCounts.get(r.problem) || 0) + 1);
  }

  // Prefer problems that have >=3 open requests in at least one borough; fallback to top problems if small filtered slice
  let qualifyingProblems = new Set();
  for (const [key, ages] of buckets.entries()) {
    if (ages.length >= 3) {
      qualifyingProblems.add(key.split("||")[1]);
    }
  }
  if (!qualifyingProblems.size) {
    for (const [prob] of [...problemCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
      qualifyingProblems.add(prob);
    }
  }

  const problems = [...qualifyingProblems]
    .sort((a, b) => (problemCounts.get(b) || 0) - (problemCounts.get(a) || 0))
    .slice(0, 10);

  const boroughs = [...boroughCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([b]) => b);

  const matrix = new Map();
  for (const boro of boroughs) {
    for (const prob of problems) {
      const ages = buckets.get(`${boro}||${prob}`);
      if (ages && ages.length) {
        matrix.set(`${boro}||${prob}`, boxSummary(ages));
      }
    }
  }

  renderHeatmapMatrix(container, {
    boroughs,
    problems,
    matrix,
    onSelect: (boro, prob) => {
      setFilters({ borough: boro, problem: prob, status: "open" });
      setUI({ activeTab: "overview" });
      document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
  });
}
