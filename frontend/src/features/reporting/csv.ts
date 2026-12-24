/**
 * Client-side CSV export for report pages: RFC 4180 quoting, CRLF line ends, and a
 * UTF-8 byte order mark so Excel opens names like "Kumāri" correctly.
 */

export type CsvValue = string | number | null | undefined;

export const UTF8_BOM = '﻿';

/** Text cells starting with these would run as a formula in a spreadsheet. */
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** A header row and data rows as CSV text (no BOM; downloadCsv adds it). */
export function toCsv(header: string[], rows: CsvValue[][]): string {
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}

/** Starts a download of `csv` as `filename`, with the UTF-8 BOM in front. */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([UTF8_BOM + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
