/**
 * A small RFC 4180 reader and writer. A dependency would be reasonable here, but
 * product import is the only consumer and the rules it needs are narrow:
 * quoted fields, escaped quotes, CRLF, and a UTF-8 BOM so Excel on Windows
 * opens Arabic exports correctly.
 */

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else quoted = false;
      } else field += char;
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (char === "\r") continue;
    if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }
    field += char;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((entry) => entry.some((value) => value.trim() !== ""));
}

export function parseCsvObjects(input: string): Record<string, string>[] {
  const rows = parseCsv(input);
  const [header, ...body] = rows;
  if (!header) return [];
  const keys = header.map((key) => key.trim());
  return body.map((values) =>
    Object.fromEntries(
      keys.map((key, index) => [key, (values[index] ?? "").trim()]),
    ),
  );
}

const escapeField = (value: unknown) => {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function toCsv(
  columns: readonly string[],
  rows: readonly Record<string, unknown>[],
) {
  const lines = [columns.join(",")];
  for (const row of rows)
    lines.push(columns.map((column) => escapeField(row[column])).join(","));
  // The BOM keeps Arabic readable when the file is double-clicked in Excel.
  return `﻿${lines.join("\r\n")}\r\n`;
}
