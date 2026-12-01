/**
 * Read-only spreadsheet views of the canonical records (`pnpm content:table`).
 * Each row is a record's flat canonical field map, so every derived missing
 * value (`not_recorded`, `not_applicable`, `unknown`) is visible. The files are
 * generated output for browsing; they are never imported back.
 */
export function serializeContentTable(
  headers: readonly string[],
  rows: readonly Record<string, string>[],
): string {
  const lines = [
    headers.map(tableCell).join(","),
    ...rows.map((row) =>
      headers.map((header) => tableCell(row[header] ?? "")).join(","),
    ),
  ];
  // UTF-8 with BOM and CRLF, like the /compare download, so spreadsheet
  // programs open Danish names and line breaks correctly.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function tableCell(value: string): string {
  const numeric = value.trim() !== "" && Number.isFinite(Number(value));
  // Spreadsheet programs can execute a leading formula; negative numbers stay numbers.
  const safe =
    !numeric && /^[\s\t\r\n]*[=+@-]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
