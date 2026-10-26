import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button, Skeleton } from '@/components/ui';
import type { PageResponse } from '@/lib/api/types';
import { cn } from '@/lib/utils/cn';

export interface Column<T> {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
}

interface DataTableProps<T> {
  /** Accessible table name (visually hidden). */
  caption: string;
  columns: Column<T>[];
  /** Current page; undefined while the first load is in flight. */
  page: PageResponse<T> | undefined;
  getRowId: (row: T) => string;
  isLoading: boolean;
  /** Shown instead of the table when loading failed. */
  error?: ReactNode;
  /** Shown when the page has no rows. */
  empty: ReactNode;
  onPageChange: (page: number) => void;
}

/**
 * Minimal paged table for this feature (copy of the auth feature's, plus an error slot).
 * TODO(Member 3: F8): replace with the shared DataTable from @/components/ui.
 */
export function DataTable<T>({
  caption,
  columns,
  page,
  getRowId,
  isLoading,
  empty,
  error,
  onPageChange,
}: DataTableProps<T>) {
  if (isLoading && !page) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label={`Loading ${caption}`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (error && !page) return <>{error}</>;

  if (!page || page.content.length === 0) return <>{empty}</>;

  const first = page.page * page.size + 1;
  const last = first + page.content.length - 1;

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="border-b border-border bg-carbon-50 text-xs uppercase tracking-wide text-muted">
            <tr>
              {columns.map((col) => (
                <th key={col.id} scope="col" className={cn('px-4 py-3 font-medium', col.className)}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {page.content.map((row) => (
              <tr key={getRowId(row)}>
                {columns.map((col) => (
                  <td key={col.id} className={cn('px-4 py-3 align-middle', col.className)}>
                    {col.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <nav
        aria-label={`${caption} pages`}
        className="flex items-center justify-between gap-4 text-sm text-muted"
      >
        <p aria-live="polite">
          {first}–{last} of {page.totalElements}
        </p>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ChevronLeft aria-hidden="true" className="h-4 w-4" />}
            disabled={page.page === 0}
            onClick={() => onPageChange(page.page - 1)}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            rightIcon={<ChevronRight aria-hidden="true" className="h-4 w-4" />}
            disabled={page.page + 1 >= page.totalPages}
            onClick={() => onPageChange(page.page + 1)}
          >
            Next
          </Button>
        </div>
      </nav>
    </div>
  );
}
