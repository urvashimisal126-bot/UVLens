import { getFilteredRequests, getState, setFilters, setUI } from "../core/store.js";
import { countByField, mean, normalizeBoroughValue } from "../utils/stats.js";
import { formatAgeCompact, formatHours, formatNumber, titleCase } from "../utils/format.js";

const messages = [];
let showSettings = false;
let isSending = false;
let localConfigKey = "";

import("../config.local.js")
  .then(mod => {
    if (mod?.LOCAL_GEMINI_KEY) localConfigKey = mod.LOCAL_GEMINI_KEY;
  })
  .catch(() => {});

function getApiKey() {
  try {
    return sessionStorage.getItem("uvlens-gemini-key") || localConfigKey || "";
  } catch {
    return localConfigKey || "";
  }
}

function setApiKey(key) {
  try {
    if (key) sessionStorage.setItem("uvlens-gemini-key", key);
    else sessionStorage.removeItem("uvlens-gemini-key");
  } catch { /* ignore */ }
}

function buildContextSummary(visible) {
  const { filters, requests } = getState();
  const openRows = visible.filter(r => r.isOpen);
  const overdue = openRows.filter(r => r.openAgeHours !== null && r.openAgeHours > 48);
  const closedHrs = visible.map(r => r.elapsedHours).filter(Number.isFinite);
  const avgClose = mean(closedHrs);
  const oldest = openRows.reduce((b, r) => (!b || (r.openAgeHours ?? 0) > (b.openAgeHours ?? 0) ? r : b), null);
  const topBoros = countByField(visible, "borough").sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topProbs = countByField(visible, "problem").sort((a, b) => b[1] - a[1]).slice(0, 5);

  return {
    totalLoaded: requests.length,
    matchingCount: visible.length,
    openCount: openRows.length,
    overdueCount: overdue.length,
    avgCloseHours: avgClose !== null ? Number(avgClose.toFixed(1)) : null,
    oldestOpen: oldest ? { id: oldest.id, problem: oldest.problem, borough: oldest.borough, ageHours: Math.round(oldest.openAgeHours) } : null,
    topBoroughs: topBoros,
    topProblems: topProbs,
    activeFilters: { borough: filters.borough, problem: filters.problem, status: filters.status, day: filters.day },
  };
}

function generateLocalReply(prompt, ctx) {
  const q = prompt.toLowerCase();

  if (q.includes("oldest")) {
    if (!ctx.oldestOpen) return "All matching requests in the current view are closed.";
    return `Oldest open request is #${ctx.oldestOpen.id} (${ctx.oldestOpen.problem} in ${titleCase(ctx.oldestOpen.borough)}), open for ${formatAgeCompact(ctx.oldestOpen.ageHours)}.\n\nRecommendation: Filter to Status = Open and sort Created ascending to triage it first.`;
  }

  if (q.includes("compare") || q.includes("borough")) {
    const lines = ctx.topBoroughs.map(([b, c]) => {
      const per100k = normalizeBoroughValue(b, c, "per100k");
      return `• ${titleCase(b)}: ${formatNumber(c)} reqs` + (per100k ? ` (${per100k.toFixed(1)} per 100k)` : "");
    });
    return `Borough breakdown (${formatNumber(ctx.matchingCount)} matching):\n${lines.join("\n")}\n\nTip: Switch to the Boroughs tab and click '/100k' or 'Compare' to view population-normalized rates.`;
  }

  if (q.includes("handoff") || q.includes("summary") || q.includes("brief")) {
    const topP = ctx.topProblems[0] ? `${ctx.topProblems[0][0]} (${formatNumber(ctx.topProblems[0][1])})` : "N/A";
    return `Shift Handoff Note:\n• Scope: ${formatNumber(ctx.matchingCount)} requests (${formatNumber(ctx.openCount)} open, ${formatNumber(ctx.overdueCount)} overdue >48h)\n• Avg Close Time: ${formatHours(ctx.avgCloseHours)}\n• Top Problem: ${topP}\n• Priority Watch: ${ctx.oldestOpen ? `#${ctx.oldestOpen.id} (${ctx.oldestOpen.problem}, ${titleCase(ctx.oldestOpen.borough)}) at ${formatAgeCompact(ctx.oldestOpen.ageHours)}` : "None"}`;
  }

  return `Current view has ${formatNumber(ctx.matchingCount)} requests (${formatNumber(ctx.openCount)} open, ${formatNumber(ctx.overdueCount)} overdue >48h, avg close ${formatHours(ctx.avgCloseHours)}).\nTop problem: ${ctx.topProblems[0]?.[0] || "—"} (${formatNumber(ctx.topProblems[0]?.[1] || 0)}).\n\nAdd a Gemini API key in Copilot Settings (⚙) for deeper natural-language analysis, or use the quick action chips below.`;
}

async function askGemini(prompt, ctx) {
  const key = getApiKey();
  if (!key) return generateLocalReply(prompt, ctx);

  const model = sessionStorage.getItem("uvlens-gemini-model") || "gemini-3.8-flash";
  const systemPrompt = `You are an NYC 311 Operations Analyst Copilot. Be concise, cite exact numbers from the context, and distinguish observation from hypothesis.\nContext JSON:\n${JSON.stringify(ctx)}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 500 },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 120)}`);
  }

  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || "No response returned.";
}

export function renderCopilotDrawer() {
  const { ui, filters } = getState();
  const drawer = document.getElementById("copilot-drawer");
  if (!drawer) return;

  drawer.classList.toggle("open", Boolean(ui.copilotOpen));
  if (!ui.copilotOpen) return;

  const visible = getFilteredRequests();
  const ctx = buildContextSummary(visible);
  const filterLabel = [
    filters.borough ? titleCase(filters.borough) : "All Boroughs",
    filters.problem || "All Problems",
    filters.status || "All Statuses",
  ].join(" · ");

  drawer.innerHTML = `
    <div class="drawer-header">
      <div>
        <h2 class="panel-title">AI Analyst Copilot</h2>
        <p class="panel-subtitle">Privacy-first · key stays in sessionStorage</p>
      </div>
      <div class="header-actions">
        <button id="copilot-gear" type="button" class="btn btn-sm" aria-label="Copilot settings">⚙</button>
        <button id="copilot-close" type="button" class="btn btn-sm">Close</button>
      </div>
    </div>

    ${showSettings ? `
      <div class="copilot-settings">
        <label>Gemini API Key (optional, sessionStorage only):
          <input id="copilot-key-input" type="password" class="text-input" style="height:30px; margin-top:4px; width:100%;" placeholder="AIza..." value="${getApiKey()}">
        </label>
        <label>Model:
          <select id="copilot-model-sel" class="select-input" style="height:30px; margin-top:4px; width:100%;">
            <option value="gemini-3.8-flash">gemini-3.8-flash</option>
            <option value="gemini-2.5-flash">gemini-2.5-flash</option>
            <option value="gemini-2.5-pro">gemini-2.5-pro</option>
          </select>
        </label>
      </div>
    ` : ""}

    <div class="copilot-context">
      Analyzing: ${filterLabel} · ${formatNumber(visible.length)} reqs
    </div>

    <div class="copilot-messages" id="copilot-msg-list">
      ${messages.length ? messages.map(m => `<div class="copilot-msg ${m.role}">${m.text}</div>`).join("") : `
        <div class="copilot-msg assistant">Ask me about overdue cases, borough comparisons, or draft a morning shift handoff note from the ${formatNumber(visible.length)} active records.</div>
      `}
    </div>

    <div class="copilot-quick">
      <button type="button" class="btn btn-sm" data-qprompt="Explain the oldest open request">Explain oldest open</button>
      <button type="button" class="btn btn-sm" data-qprompt="Compare boroughs per capita">Compare boroughs</button>
      <button type="button" class="btn btn-sm" data-qprompt="Draft a morning shift handoff note">Draft handoff note</button>
    </div>

    <form id="copilot-form" class="copilot-input-row">
      <input id="copilot-input" type="text" class="text-input" style="flex:1;" placeholder="Ask about the data..." ${isSending ? "disabled" : ""}>
      <button type="submit" class="btn btn-primary" ${isSending ? "disabled" : ""}>${isSending ? "…" : "Send"}</button>
    </form>
  `;

  drawer.querySelector("#copilot-close").addEventListener("click", () => setUI({ copilotOpen: false }));
  drawer.querySelector("#copilot-gear").addEventListener("click", () => {
    showSettings = !showSettings;
    renderCopilotDrawer();
  });

  if (showSettings) {
    const keyInput = drawer.querySelector("#copilot-key-input");
    const modelSel = drawer.querySelector("#copilot-model-sel");
    try { modelSel.value = sessionStorage.getItem("uvlens-gemini-model") || "gemini-3.8-flash"; } catch { /* ignore */ }
    keyInput.addEventListener("change", () => setApiKey(keyInput.value.trim()));
    modelSel.addEventListener("change", () => {
      try { sessionStorage.setItem("uvlens-gemini-model", modelSel.value); } catch { /* ignore */ }
    });
  }

  const sendPrompt = async text => {
    if (!text || isSending) return;
    messages.push({ role: "user", text });
    isSending = true;
    renderCopilotDrawer();
    try {
      const reply = await askGemini(text, ctx);
      messages.push({ role: "assistant", text: reply });
    } catch (err) {
      const fallback = generateLocalReply(text, ctx);
      messages.push({
        role: "assistant",
        text: `${fallback}\n\n[Note: Live Gemini API call returned "${err.message}". Using local dataset analysis.]`,
      });
    } finally {
      isSending = false;
      renderCopilotDrawer();
      const list = document.getElementById("copilot-msg-list");
      if (list) list.scrollTop = list.scrollHeight;
    }
  };

  for (const btn of drawer.querySelectorAll("[data-qprompt]")) {
    btn.addEventListener("click", () => sendPrompt(btn.dataset.qprompt));
  }

  drawer.querySelector("#copilot-form").addEventListener("submit", ev => {
    ev.preventDefault();
    const val = drawer.querySelector("#copilot-input").value.trim();
    sendPrompt(val);
  });
}
