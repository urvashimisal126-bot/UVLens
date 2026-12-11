const SVG_NS = "http://www.w3.org/2000/svg";

export function svgEl(tag, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text !== undefined) node.textContent = text;
  return node;
}

export function renderEmptyState(target, message) {
  const p = document.createElement("p");
  p.className = "no-data";
  p.textContent = message;
  target.replaceChildren(p);
}

export function showTooltip(event, html) {
  const tip = document.getElementById("chart-tooltip");
  if (!tip) return;
  tip.innerHTML = html;
  tip.classList.add("visible");
  const pad = 12;
  const x = Math.min(window.innerWidth - tip.offsetWidth - pad, event.clientX + pad);
  const y = Math.max(pad, event.clientY - tip.offsetHeight - pad);
  tip.style.left = x + "px";
  tip.style.top = y + "px";
}

export function hideTooltip() {
  const tip = document.getElementById("chart-tooltip");
  if (tip) tip.classList.remove("visible");
}
