import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Pagination, type PaginationProps } from './Pagination';
import { RowActionsMenu, type RowAction } from './RowActionsMenu';
import { Skeleton } from './Skeleton';
import { WarningBanner } from './WarningBanner';

export type SortDirection = 'asc' | 'desc';

export interface SortState {
  /** Column id. */
  id: string;
  direction: SortDirection;
}

export interface DataTableColumn<T> {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Header becomes a sort button; DataTable reports clicks through onSortChange. */
  sortable?: boolean;
  align?: 'left' | 'right' | 'center';
  /** Hide this column below a breakpoint (secondary columns on mobile/tablet). */
  hideBelow?: 'sm' | 'md' | 'lg';
  className?: string;
}

export interface DataTableProps<T> {
  /** Accessible table name, e.g. "Member records". */
  caption: string;
  /** Show the caption as the Figma section title (default: visually hidden). */
  showCaption?: boolean;
  columns: DataTableColumn<T>[];
  /** Rows of the current page (e.g. `data?.content`). */
  rows: T[] | undefined;
  getRowId: (row: T) => string;
  /** Shows skeleton rows instead of data. */
  loading?: boolean;
  skeletonRows?: number;
  /** Shows an error state instead of the table. Pass a message or `true`. */
  error?: ReactNode;
  onRetry?: () => void;
  /** Shown when there are no rows. Defaults to the Figma "Nothing here yet" EmptyState. */
  emptyState?: ReactNode;
  /** Controlled sort. Map to PageParams.sort with `${sort.id},${sort.direction}`. */
  sort?: SortState;
  onSortChange?: (sort: SortState) => void;
  /** Per-row actions in a "More actions" menu. Destructive ones must confirm via ConfirmDialog. */
  rowActions?: (row: T) => RowAction[];
  /** Accessible name for a row's action menu (default: "Row actions"). */
  getRowLabel?: (row: T) => string;
  /** Paging, e.g. `{ ...data, onPageChange: setPage }` from a PageResponse. */
  pagination?: Omit<PaginationProps, 'label'>;
  /** Search field, filter button… shown above the table. */
  toolbar?: ReactNode;
  className?: string;
}

const HIDE_BELOW = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
} as const;

const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' } as const;

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;

/**
 * Figma Data table (32:43): section title, regular-weight header row, 1px `border` dividers,
 * 14px body text on a white surface. Sorting, paging, row actions, loading, empty and error
 * states are derived (not drawn).
 */
export function DataTable<T>({
  caption,
  showCaption = false,
  columns,
  rows,
  getRowId,
  loading = false,
  skeletonRows = 5,
  error,
  onRetry,
  emptyState,
  sort,
  onSortChange,
  rowActions,
  getRowLabel,
  pagination,
  toolbar,
  className,
}: DataTableProps<T>) {
  const hasError = error !== undefined && error !== false && error !== null;
  const isEmpty = !loading && !hasError && (rows?.length ?? 0) === 0;
  const showTable = !hasError && !isEmpty;

  const cellClass = (column: DataTableColumn<T>) =>
    cn(
      'px-3 py-4 align-middle first:pl-0 last:pr-0',
      ALIGN[column.align ?? 'left'],
      column.hideBelow && HIDE_BELOW[column.hideBelow],
      column.className,
    );

  function toggleSort(id: string) {
    const direction: SortDirection = sort?.id === id && sort.direction === 'asc' ? 'desc' : 'asc';
    onSortChange?.({ id, direction });
  }

  return (
    <div
      className={cn(
        // derived: radius 12 + border like Card (Figma frame radius unset)
        'flex flex-col gap-4 rounded-xl border border-border bg-surface p-6',
        className,
      )}
    >
      {showCaption && (
        <p aria-hidden="true" className="text-section font-semibold text-carbon-900">
          {caption}
        </p>
      )}
      {toolbar && <div className="flex flex-wrap items-center gap-3">{toolbar}</div>}

      {hasError && (
        <WarningBanner
          variant="danger"
          title={`Couldn't load ${caption.toLowerCase()}`}
          action={
            onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Try again
              </Button>
            )
          }
        >
          {error === true ? 'Something went wrong. Please try again.' : error}
        </WarningBanner>
      )}

      {isEmpty &&
        (emptyState ?? (
          <EmptyState
            title="Nothing here yet"
            description="Your records will appear here once you add them."
            className="border-0 p-0"
          />
        ))}

      {showTable && (
        <div className="-mx-6 overflow-x-auto px-6">
          <table
            className="w-full border-collapse text-body text-carbon-900"
            aria-busy={loading || undefined}
          >
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr className="border-b border-border">
                {columns.map((column) => {
                  const sorted = sort?.id === column.id ? sort.direction : undefined;
                  const SortIcon =
                    sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown;
                  return (
                    <th
                      key={column.id}
                      scope="col"
                      aria-sort={
                        column.sortable ? (sorted ? ARIA_SORT[sorted] : 'none') : undefined
                      }
                      className={cn(cellClass(column), 'pt-0 font-normal')}
                    >
                      {column.sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(column.id)}
                          className={cn(
                            '-mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-brand-primary-hover',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-carbon-900',
                            sorted && 'font-semibold',
                          )}
                        >
                          {column.header}
                          <SortIcon
                            aria-hidden="true"
                            className={cn('h-3.5 w-3.5', !sorted && 'text-muted')}
                          />
                        </button>
                      ) : (
                        column.header
                      )}
                    </th>
                  );
                })}
                {rowActions && (
                  <th scope="col" className="w-12 pb-4 pt-0 font-normal">
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: skeletonRows }, (_, i) => (
                    <tr key={i} className="border-b border-border" data-testid="skeleton-row">
                      {columns.map((column) => (
                        <td key={column.id} className={cellClass(column)}>
                          <Skeleton className="h-4 w-3/4" />
                        </td>
                      ))}
                      {rowActions && <td className="py-4" />}
                    </tr>
                  ))
                : rows?.map((row) => (
                    <tr key={getRowId(row)} className="border-b border-border">
                      {columns.map((column) => (
                        <td key={column.id} className={cellClass(column)}>
                          {column.cell(row)}
                        </td>
                      ))}
                      {rowActions && (
                        <td className="py-2 pl-3 text-right">
                          <RowActionsMenu
                            actions={rowActions(row)}
                            label={getRowLabel ? `Actions for ${getRowLabel(row)}` : 'Row actions'}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
            </tbody>
          </table>
          {loading && <span className="sr-only">Loading {caption}</span>}
        </div>
      )}

      {pagination && !hasError && !isEmpty && (
        <Pagination {...pagination} label={`${caption} pages`} />
      )}
    </div>
  );
}
