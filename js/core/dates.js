export const HOUR_MS = 3600000;

function toUtcMs(year, month, day, hours, minutes, seconds) {
  const ms = Date.UTC(year, month - 1, day, hours, minutes, seconds);
  const d = new Date(ms);
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day ||
    hours > 23 ||
    minutes > 59 ||
    seconds > 59
  ) {
    return null;
  }
  return ms;
}

/**
 * Parse US (MM/DD/YYYY HH:MM:SS AM/PM) or ISO (YYYY-MM-DDTHH:MM:SS) timestamps.
 */
export function parseTimestamp(text) {
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.exec(trimmed);
  if (iso) {
    return toUtcMs(
      Number(iso[1]),
      Number(iso[2]),
      Number(iso[3]),
      Number(iso[4] || 0),
      Number(iso[5] || 0),
      Number(iso[6] || 0)
    );
  }

  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([AP]M))?)?$/i.exec(trimmed);
  if (!us) return null;

  const [, monthStr, dayStr, yearStr, hStr, mStr, sStr, period] = us;
  let hours = Number(hStr || 0);
  if (period) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (period.toUpperCase() === "PM" ? 12 : 0);
  }

  return toUtcMs(
    Number(yearStr),
    Number(monthStr),
    Number(dayStr),
    hours,
    Number(mStr || 0),
    Number(sStr || 0)
  );
}

/**
 * Normalize raw CSV rows, compute elapsed close hours and open request age.
 */
export function prepareRequests(rows) {
  let maxCreatedStamp = 0;

  const parsed = rows.map(row => {
    const createdStamp = parseTimestamp(row.created);
    const closedStamp = parseTimestamp(row.closed);
    if (createdStamp !== null && createdStamp > maxCreatedStamp) {
      maxCreatedStamp = createdStamp;
    }

    const statusNorm = (row.status || "").trim();
    const isOpen = statusNorm.toLowerCase() !== "closed";
    const elapsedHours =
      createdStamp !== null && closedStamp !== null && closedStamp >= createdStamp
        ? (closedStamp - createdStamp) / HOUR_MS
        : null;

    return {
      ...row,
      borough: (row.borough || "UNSPECIFIED").trim().toUpperCase(),
      problem: (row.problem || "Unspecified").trim(),
      agency: (row.agency || "—").trim(),
      status: statusNorm || "Unknown",
      createdStamp,
      closedStamp,
      day: createdStamp === null ? "" : new Date(createdStamp).toISOString().slice(0, 10),
      elapsedHours,
      isOpen,
      openAgeHours: null,
    };
  });

  const snapshotStamp = maxCreatedStamp || Date.now();
  for (const row of parsed) {
    if (row.isOpen && row.createdStamp !== null) {
      row.openAgeHours = Math.max(0, (snapshotStamp - row.createdStamp) / HOUR_MS);
    }
  }

  return {
    requests: parsed,
    snapshotStamp,
  };
}
