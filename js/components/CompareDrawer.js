import { readRequests } from "../core/csv.js";
import { prepareRequests } from "../core/dates.js";
import { getState, setFilters, setUI } from "../core/store.js";
import { formatAgeCompact, formatNumber, titleCase } from "../utils/format.js";

let baseline = null; // { name, requests }
let current = null;  // { name, requests }
let activeDiffTab = "new";
let diffError = "";

function computeDiff(baseRows, currRows) {
  const baseMap = new Map(baseRows.map(r => [r.id, r]));
  const currMap = new Map(currRows.map(r => [r.id, r]));

  const added = [];
  const closed = [];
  const aged = [];
  const reopened = [];

  for (const c of currRows) {
    const b = baseMap.get(c.id);
    if (!b) {
      added.push(c);
      continue;
    }
    if (b.isOpen && !c.isOpen) {
      closed.push(c);
    } else if (!b.isOpen && c.isOpen) {
      reopened.push(c);
    } else if (b.isOpen && c.isOpen) {
      const bAge = b.openAgeHours ?? 0;
      const cAge = c.openAgeHours ?? 0;
      if (cAge - bAge >= 24) {
        aged.push(c);
      }
    }
  }

  return { new: added, closed, aged, reopened, baseCount: baseMap.size, currCount: currMap.size };
}

export function renderCompareDrawer() {
  const { ui, requests, sourceName } = getState();
  const drawer = document.getElementById("compare-drawer");
  const backdrop = document.getElementById("drawer-backdrop");
  if (!drawer || !backdrop) return;

  drawer.classList.toggle("open", ui.compareDrawerOpen);
  backdrop.classList.toggle("open", ui.compareDrawerOpen);
  if (!ui.compareDrawerOpen) return;

  const diff = baseline && current ? computeDiff(baseline.requests, current.requests) : null;
  const tabRows = diff ? diff[activeDiffTab] || [] : [];

  drawer.innerHTML = `
    <div class="drawer-header">
      <div>
        <h2 class="panel-title">Compare Extracts ("Try Another Extract")</h2>
        <p class="panel-subtitle">Compare a Baseline CSV against a Current CSV by Unique Key</p>
      </div>
      <div class="header-actions">
        <button id="drawer-use-loaded" type="button" class="btn btn-sm">Use Active View as Baseline</button>
        <button id="drawer-swap" type="button" class="btn btn-sm" ${baseline && current ? "" : "disabled"}>Swap</button>
        <button id="drawer-close" type="button" class="btn btn-sm">Close</button>
      </div>
    </div>
    <div class="drawer-body">
      <div class="drawer-pickers">
        <label class="btn btn-sm file-button">
          1. Load Baseline ${baseline ? `(${baseline.name}: ${formatNumber(baseline.requests.length)})` : ""}
          <input id="diff-baseline-file" type="file" accept=".csv,text/csv">
        </label>
        <label class="btn btn-sm btn-primary file-button">
          2. Load Current ${current ? `(${current.name}: ${formatNumber(current.requests.length)})` : ""}
          <input id="diff-current-file" type="file" accept=".csv,text/csv">
        </label>
        ${diffError ? `<span style="color: var(--color-danger); font-size: 12px;">${diffError}</span>` : ""}
      </div>

      ${diff ? `
        <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px;">
          <div class="segmented" role="tablist" aria-label="Diff categories">
            <button type="button" data-dtab="new" aria-selected="${activeDiffTab === "new"}">New <span class="tab-badge">${diff.new.length}</span></button>
            <button type="button" data-dtab="closed" aria-selected="${activeDiffTab === "closed"}">Closed <span class="tab-badge">${diff.closed.length}</span></button>
            <button type="button" data-dtab="aged" aria-selected="${activeDiffTab === "aged"}">Aged &gt;24h <span class="tab-badge">${diff.aged.length}</span></button>
            <button type="button" data-dtab="reopened" aria-selected="${activeDiffTab === "reopened"}">Reopened <span class="tab-badge">${diff.reopened.length}</span></button>
          </div>
          <button id="diff-apply-filter" type="button" class="btn btn-sm btn-primary" ${tabRows.length ? "" : "disabled"}>
            Apply as filter in main view
          </button>
        </div>

        <div class="table-scroll" style="max-height: 36vh;">
          <table class="data-table">
            <thead>
              <tr>
                <th>ID</th><th>Created</th><th>Problem</th><th>Borough</th><th>Agency</th><th>Status</th><th>Close / Age</th>
              </tr>
            </thead>
            <tbody>
              ${tabRows.length ? tabRows.slice(0, 100).map(r => `
                <tr>
                  <td class="mono">${r.id}</td>
                  <td class="mono">${r.created}</td>
                  <td>${r.problem}</td>
                  <td>${titleCase(r.borough)}</td>
                  <td>${r.agency}</td>
                  <td>${r.status}</td>
                  <td class="mono">${r.isOpen ? formatAgeCompact(r.openAgeHours) : (r.elapsedHours !== null ? r.elapsedHours.toFixed(1) + " h" : "—")}</td>
                </tr>
              `).join("") : `<tr><td colspan="7" class="no-data">No requests in this diff category.</td></tr>`}
            </tbody>
          </table>
        </div>
      ` : `<p class="no-data">Load both a Baseline CSV and a Current CSV to inspect New, Closed, Aged, and Reopened requests.</p>`}
    </div>
  `;

  drawer.querySelector("#drawer-close").addEventListener("click", () => setUI({ compareDrawerOpen: false }));
  backdrop.onclick = () => setUI({ compareDrawerOpen: false });

  drawer.querySelector("#drawer-use-loaded").addEventListener("click", () => {
    baseline = { name: sourceName, requests };
    diffError = "";
    renderCompareDrawer();
  });

  drawer.querySelector("#drawer-swap").addEventListener("click", () => {
    if (!baseline || !current) return;
    [baseline, current] = [current, baseline];
    renderCompareDrawer();
  });

  drawer.querySelector("#diff-baseline-file").addEventListener("change", async ev => {
    const file = ev.target.files[0];
    if (!file) return;
    try {
      const prepared = prepareRequests(readRequests(await file.text()));
      baseline = { name: file.name, requests: prepared.requests };
      diffError = "";
    } catch (err) {
      diffError = err.message;
    }
    renderCompareDrawer();
  });

  drawer.querySelector("#diff-current-file").addEventListener("change", async ev => {
    const file = ev.target.files[0];
    if (!file) return;
    try {
      const prepared = prepareRequests(readRequests(await file.text()));
      current = { name: file.name, requests: prepared.requests };
      diffError = "";
    } catch (err) {
      diffError = err.message;
    }
    renderCompareDrawer();
  });

  for (const btn of drawer.querySelectorAll("[data-dtab]")) {
    btn.addEventListener("click", () => {
      activeDiffTab = btn.dataset.dtab;
      renderCompareDrawer();
    });
  }

  const applyBtn = drawer.querySelector("#diff-apply-filter");
  if (applyBtn && diff) {
    applyBtn.addEventListener("click", () => {
      const ids = new Set(tabRows.map(r => r.id));
      setFilters({ keySet: ids, keySetLabel: `Diff: ${activeDiffTab} (${ids.size})` });
      setUI({ compareDrawerOpen: false });
      document.getElementById("request-table-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
}
