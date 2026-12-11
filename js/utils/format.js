const INT_FMT = new Intl.NumberFormat("en-US");
const DEC_FMT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export function formatNumber(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return INT_FMT.format(Math.round(value));
}

export function formatDecimal(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return DEC_FMT.format(value);
}

export function formatHours(hours) {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return "—";
  return hours.toFixed(1) + " h";
}

export function formatAgeCompact(hours) {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return "—";
  if (hours >= 48) return (hours / 24).toFixed(1) + "d";
  return Math.round(hours) + "h";
}

export function formatPct(ratio) {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return "—";
  return (ratio * 100).toFixed(1) + "%";
}

export function formatShortDay(isoDay) {
  if (!isoDay || isoDay.length < 10) return isoDay || "";
  return isoDay.slice(5, 7) + "/" + isoDay.slice(8, 10);
}

export function titleCase(text) {
  if (!text) return "";
  return text.toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase());
}
