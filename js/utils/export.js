function escapeCsvCell(val) {
  const str = val === null || val === undefined ? "" : String(val);
  if (/[",\n\r]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

export function exportFilteredCSV(rows, filename = "nyc311-filtered.csv") {
  const headers = ["Unique Key", "Created Date", "Closed Date", "Agency", "Problem", "Borough", "Status", "Close Time (hrs)"];
  const lines = [headers.map(escapeCsvCell).join(",")];

  for (const r of rows) {
    lines.push([
      r.id,
      r.created,
      r.closed,
      r.agency,
      r.problem,
      r.borough,
      r.status,
      r.elapsedHours !== null ? r.elapsedHours.toFixed(2) : "",
    ].map(escapeCsvCell).join(","));
  }

  const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
