const COLUMNS = {
  id: ["unique key", "unique_key"],
  created: ["created date", "created_date"],
  closed: ["closed date", "closed_date"],
  agency: ["agency"],
  problem: ["problem", "complaint type", "complaint_type"],
  borough: ["borough"],
  status: ["status"],
};

/**
 * Parse RFC-4180 style CSV text into an array of string arrays.
 * Handles UTF-8 BOM, quoted fields, escaped quotes, and embedded newlines.
 */
export function parseCSVRecords(text) {
  const records = [];
  let record = [];
  let value = "";
  let inQuotes = false;
  let closedQuote = false;
  const input = text.replace(/^\uFEFF/, "");

  function finishValue() {
    record.push(value);
    value = "";
    closedQuote = false;
  }

  function finishRecord() {
    finishValue();
    if (record.some(field => field.trim() !== "")) {
      records.push(record);
    }
    record = [];
  }

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch !== '"') {
        value += ch;
      } else if (input[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        inQuotes = false;
        closedQuote = true;
      }
      continue;
    }

    if (ch === ",") {
      finishValue();
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      finishRecord();
    } else if (ch === '"' && !value && !closedQuote) {
      inQuotes = true;
    } else if (closedQuote || ch === '"') {
      throw new Error("Malformed CSV: unexpected quote in row " + (records.length + 1) + ".");
    } else {
      value += ch;
    }
  }

  if (inQuotes) {
    throw new Error("Malformed CSV: unclosed quoted field.");
  }
  finishRecord();
  return records;
}

/**
 * Parse CSV text into normalized request objects.
 */
export function readRequests(text) {
  const [header, ...records] = parseCSVRecords(text);
  if (!header || !header.length) {
    throw new Error("The CSV file is empty or missing a header row.");
  }

  const names = header.map(name => name.trim().toLowerCase());
  const index = Object.fromEntries(
    Object.entries(COLUMNS).map(([field, aliases]) => {
      const pos = names.findIndex(name => aliases.includes(name));
      if (pos === -1) {
        throw new Error(`Missing required column: "${aliases[0]}".`);
      }
      return [field, pos];
    })
  );

  return records.map((fields, rowIdx) => {
    if (fields.length !== header.length) {
      throw new Error(`Unexpected column count at CSV row ${rowIdx + 2} (expected ${header.length}, got ${fields.length}).`);
    }
    const row = {};
    for (const [field, pos] of Object.entries(index)) {
      row[field] = fields[pos].trim();
    }
    return row;
  });
}
