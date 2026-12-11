export const BOROUGH_META = {
  BROOKLYN: { label: "Brooklyn", population: 2736074, areaSqMi: 70.82 },
  QUEENS: { label: "Queens", population: 2405464, areaSqMi: 108.53 },
  MANHATTAN: { label: "Manhattan", population: 1694251, areaSqMi: 22.83 },
  BRONX: { label: "Bronx", population: 1472654, areaSqMi: 42.47 },
  "STATEN ISLAND": { label: "Staten Island", population: 495747, areaSqMi: 58.37 },
  UNSPECIFIED: { label: "Unspecified", population: null, areaSqMi: null },
};

export function mean(values) {
  if (!values.length) return null;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

export function percentile(sortedValues, p) {
  if (!sortedValues.length) return null;
  if (sortedValues.length === 1) return sortedValues[0];
  const idx = (sortedValues.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedValues[lo];
  return sortedValues[lo] + (sortedValues[hi] - sortedValues[lo]) * (idx - lo);
}

export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return percentile(sorted, 0.5);
}

export function stdDev(values) {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const variance = values.reduce((acc, v) => acc + (v - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

export function boxSummary(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return {
    count: sorted.length,
    min: sorted[0],
    p25: percentile(sorted, 0.25),
    median: percentile(sorted, 0.5),
    p75: percentile(sorted, 0.75),
    max: sorted[sorted.length - 1],
  };
}

export function distinctValues(rows, field) {
  return [...new Set(rows.map(r => r[field]).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  );
}

export function countByField(rows, field) {
  const map = new Map();
  for (const row of rows) {
    const val = row[field];
    if (val) map.set(val, (map.get(val) || 0) + 1);
  }
  return [...map.entries()];
}

export function normalizeBoroughValue(borough, count, mode) {
  const meta = BOROUGH_META[borough];
  if (mode === "per100k") {
    if (!meta || !meta.population) return null;
    return (count / meta.population) * 100000;
  }
  if (mode === "perSqMi") {
    if (!meta || !meta.areaSqMi) return null;
    return count / meta.areaSqMi;
  }
  return count;
}
