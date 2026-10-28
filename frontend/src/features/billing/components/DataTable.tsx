import type { ReactNode } from 'react';

import { Button, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils/cn';
import { formatNumber } from '@/lib/utils/format';

/**
 * Billing-local data table. Generic on purpose so it can move to components/ui
 * (design system, Member 3) without changes.
 */
export interface DataTableColumn<T> {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  className?: string;
}

export interface DataTablePagination {
  /** zero-based */
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export interface DataTableProps<T> {
  /** Accessible name of the table. */
  caption: string;
  columns: DataTableColumn<T>[];
  rows: T[] | undefined;
  getRowId: (row: T) => string;
  /**
   * Makes the whole row clickable. Keep a real link in one cell as well so the
   * row stays reachable by keyboard and screen readers.
   */
  onRowClick?: (row: T) => void;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  /** Shown when there are no rows. */
  empty: ReactNode;
  pagination?: DataTablePagination;
  skeletonRows?: number;
}

export function DataTable<T>({
  caption,
  columns,
  rows,
  getRowId,
  onRowClick,
  isLoading,
  isError,
  errorMessage = 'Could not load the data.',
  onRetry,
  empty,
  pagination,
  skeletonRows = 5,
}: DataTableProps<T>) {
  if (isError)
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-xl border border-border bg-surface p-5"
      >
        <p className="text-sm text-danger">{errorMessage}</p>
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    );

  if (!isLoading && rows?.length === 0) return <>{empty}</>;

  return (
    <div className="rounded-xl border border-border bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full text-sm" aria-busy={isLoading || undefined}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase text-muted">
              {columns.map((c) => (
                <th
                  key={c.id}
                  scope="col"
                  className={cn(
                    'whitespace-nowrap px-4 py-3 font-medium',
                    c.align === 'right' && 'text-right',
                  )}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading || !rows
              ? Array.from({ length: skeletonRows }, (_, i) => (
                  <tr key={i} className="border-b border-border last:border-0">
                    {columns.map((c) => (
                      <td key={c.id} className="px-4 py-3">
                        <Skeleton className="h-4" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows.map((row) => (
                  <tr
                    key={getRowId(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(
                      'border-b border-border last:border-0',
                      onRowClick && 'cursor-pointer hover:bg-carbon-50',
                    )}
                  >
                    {columns.map((c) => (
                      <td
                        key={c.id}
                        className={cn(
                          'px-4 py-3 align-top',
                          c.align === 'right' && 'text-right tabular-nums',
                          c.className,
                        )}
                      >
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {pagination && pagination.totalElements > 0 && <Pager {...pagination} />}
    </div>
  );
}

function Pager({ page, size, totalElements, totalPages, onPageChange }: DataTablePagination) {
  const first = page * size + 1;
  const last = Math.min(totalElements, (page + 1) * size);
  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row"
    >
      <p className="text-muted">
        Showing {formatNumber(first)}–{formatNumber(last)} of {formatNumber(totalElements)}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <span className="text-muted">
          Page {page + 1} of {Math.max(totalPages, 1)}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page + 1 >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
