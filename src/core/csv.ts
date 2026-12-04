const FORMULA_TRIGGER_RE = /^\s*[=+\-@\t\r]/;

/**
 * Escapes a single CSV value following RFC 4180 quoting rules and guards string values
 * against spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR prefixes).
 */
export function sanitizeCsvCell(value: string | number): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '0';
  }
  const safe = FORMULA_TRIGGER_RE.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Serializes a row of CSV cells using {@link sanitizeCsvCell}.
 */
export function formatCsvRow(cells: Array<string | number>): string {
  return cells.map(sanitizeCsvCell).join(',');
}
