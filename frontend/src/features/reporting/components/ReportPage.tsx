import { Download, Printer } from 'lucide-react';
import type { ReactNode } from 'react';

import { BrandLogo, PageHeader } from '@/components/common';
import { Button, DataTable, type DataTableColumn, type DataTableProps } from '@/components/ui';

import { type CsvValue, downloadCsv, toCsv } from '../csv';
import { colomboToday, formatDateLine } from '../dates';

/** A DataTable column plus how it goes into the CSV. Columns without `csv` are not exported. */
export interface ReportColumn<T> extends DataTableColumn<T> {
  /** The raw value for the CSV (numbers unformatted, e.g. 12500.5 not "LKR 12,500.50"). */
  csv?: (row: T) => CsvValue;
  /** CSV header; defaults to `header` when that is a string, else `id`. */
  csvHeader?: string;
}

export interface ReportPageProps<T> extends Pick<
  DataTableProps<T>,
  | 'getRowId'
  | 'loading'
  | 'error'
  | 'onRetry'
  | 'emptyState'
  | 'sort'
  | 'onSortChange'
  | 'pagination'
> {
  title: string;
  description?: ReactNode;
  /** Filter controls; hidden when printing. */
  filters?: ReactNode;
  /** Totals, a chart… shown between the filters and the table. */
  children?: ReactNode;
  columns: ReportColumn<T>[];
  rows: T[] | undefined;
  /** Accessible table name; defaults to `title`. */
  caption?: string;
  /** Rows for the CSV when the table shows one page only; defaults to `rows`. */
  exportRows?: T[];
  /** e.g. `revenue-2026-12-23.csv`. */
  csvFileName: string;
  /** Second line of the printed header, e.g. the date range and branch. */
  printSubtitle?: ReactNode;
}

/**
 * Printing shows only the report: everything else on the screen (sidebar, top bar) is
 * hidden and the report moves to the top of the page.
 */
const PRINT_CSS = `@media print {
  body * { visibility: hidden; }
  [data-report-print], [data-report-print] * { visibility: visible; }
  [data-report-print] { position: absolute; top: 0; left: 0; width: 100%; }
}`;

/** Generic report page: header with CSV export and print, filters, optional summary, table. */
export function ReportPage<T>({
  title,
  description,
  filters,
  children,
  columns,
  rows,
  caption = title,
  exportRows = rows,
  csvFileName,
  printSubtitle,
  loading = false,
  ...table
}: ReportPageProps<T>) {
  const exported = columns.filter((c) => c.csv);
  const canExport = !loading && !!exportRows?.length && exported.length > 0;

  function exportCsv() {
    if (!exportRows) return;
    const header = exported.map(
      (c) => c.csvHeader ?? (typeof c.header === 'string' ? c.header : c.id),
    );
    const data = exportRows.map((row) => exported.map((c) => c.csv?.(row)));
    downloadCsv(csvFileName, toCsv(header, data));
  }

  const today = colomboToday();

  return (
    <div data-report-print className="flex min-w-0 flex-col gap-4">
      <style>{PRINT_CSS}</style>

      <div
        data-testid="print-header"
        className="hidden items-center justify-between gap-4 border-b border-border pb-3 print:flex"
      >
        <BrandLogo />
        <div className="text-right">
          <p className="text-section font-semibold text-carbon-900">{title}</p>
          {printSubtitle && <p className="text-body text-carbon-700">{printSubtitle}</p>}
          <p className="text-caption text-muted">Printed {formatDateLine(today, today)}</p>
        </div>
      </div>

      <PageHeader
        className="mb-0 print:hidden"
        title={title}
        description={description}
        actions={
          <>
            <Button
              variant="secondary"
              leftIcon={<Download aria-hidden="true" className="h-4 w-4" />}
              disabled={!canExport}
              onClick={exportCsv}
            >
              Export CSV
            </Button>
            <Button
              variant="secondary"
              leftIcon={<Printer aria-hidden="true" className="h-4 w-4" />}
              onClick={() => window.print()}
            >
              Print
            </Button>
          </>
        }
      />

      {filters && (
        <section
          aria-label="Filters"
          className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-4 print:hidden"
        >
          {filters}
        </section>
      )}

      {children}

      <DataTable caption={caption} columns={columns} rows={rows} loading={loading} {...table} />
    </div>
  );
}
