// eslint-disable-next-line no-control-regex
const FORMULA_TRIGGER_RE = /^[\s\u0000-\u001f\u007f]*[=+\-@\t\r]/;
// eslint-disable-next-line no-control-regex
const UNSAFE_CSV_CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

/**
 * Escapes a single CSV value following RFC 4180 quoting rules and guards string values
 * against spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR prefixes).
 */
export function sanitizeCsvCell(value: string | number): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '0';
  }
  const stripped = value.replace(UNSAFE_CSV_CONTROL_RE, '');
  const safe = FORMULA_TRIGGER_RE.test(stripped) ? `'${stripped}` : stripped;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Serializes a row of CSV cells using {@link sanitizeCsvCell}.
 */
export function formatCsvRow(cells: Array<string | number>): string {
  return cells.map(sanitizeCsvCell).join(',');
}
