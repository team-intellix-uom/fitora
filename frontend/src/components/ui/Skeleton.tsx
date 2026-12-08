import type { HTMLAttributes } from 'react';

import { cn } from '@/lib/utils/cn';

/**
 * Decorative loading placeholder. Pair with an accessible loading label elsewhere.
 * Stays carbon-100 (derived) so it is visible on both page and surface backgrounds.
 */
export function Skeleton({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-md bg-carbon-100', className)}
      {...rest}
    />
  );
}

export interface SkeletonCardProps {
  /** Visible heading, also the accessible loading label. */
  title?: string;
  /** Number of placeholder rows. */
  rows?: number;
  className?: string;
}

/** Figma skeleton.png (Loading skeleton 32:74): white card, heading, rows in `page` grey. */
export function SkeletonCard({ title = 'Loading…', rows = 3, className }: SkeletonCardProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={cn('rounded-xl border border-border bg-surface p-6 shadow-card', className)}
    >
      <p className="mb-6 text-section font-semibold text-carbon-900">{title}</p>
      <div className="flex flex-col gap-5">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} data-testid="skeleton-row" className="h-9 w-full bg-page" />
        ))}
      </div>
    </div>
  );
}
