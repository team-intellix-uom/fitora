import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId } from 'react';

import { cn } from '@/lib/utils/cn';
import { formatNumber } from '@/lib/utils/format';

import { Button } from './Button';
import { Select } from './Select';

export interface PaginationProps {
  /** Zero-based page index (PageResponse.page). */
  page: number;
  size: number;
  totalElements: number;
  onPageChange: (page: number) => void;
  /** Shows a "Rows per page" select when given. */
  onSizeChange?: (size: number) => void;
  sizeOptions?: number[];
  /** Accessible name of the nav, e.g. "Members pages". */
  label?: string;
  className?: string;
}

/**
 * Prev/next pager matching PageResponse / PageParams (zero-based `page`).
 * Not drawn in Figma — styled with Button (secondary, sm) and body/muted text.
 *
 *   <Pagination {...data} onPageChange={setPage} />
 */
export function Pagination({
  page,
  size,
  totalElements,
  onPageChange,
  onSizeChange,
  sizeOptions = [10, 20, 50],
  label = 'Pagination',
  className,
}: PaginationProps) {
  const sizeId = useId();
  const totalPages = Math.max(1, Math.ceil(totalElements / size));
  const first = totalElements === 0 ? 0 : page * size + 1;
  const last = Math.min(totalElements, (page + 1) * size);

  return (
    <nav
      aria-label={label}
      className={cn(
        'flex flex-col gap-3 text-body text-muted sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <p aria-live="polite">
        Showing {formatNumber(first)}–{formatNumber(last)} of {formatNumber(totalElements)}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {onSizeChange && (
          <div className="flex items-center gap-2">
            <label htmlFor={sizeId}>Rows per page</label>
            <span className="w-20">
              <Select
                id={sizeId}
                className="h-8"
                value={size}
                onChange={(e) => onSizeChange(Number(e.target.value))}
              >
                {sizeOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </span>
          </div>
        )}
        <span>
          Page {page + 1} of {totalPages}
        </span>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ChevronLeft aria-hidden="true" className="h-4 w-4" />}
            disabled={page <= 0}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            rightIcon={<ChevronRight aria-hidden="true" className="h-4 w-4" />}
            disabled={page + 1 >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            Next
          </Button>
        </div>
      </div>
    </nav>
  );
}
