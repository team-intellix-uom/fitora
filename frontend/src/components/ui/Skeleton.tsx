import type { HTMLAttributes } from 'react';

import { cn } from '@/lib/utils/cn';

/** Decorative loading placeholder. Pair with an accessible loading label elsewhere. */
export function Skeleton({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-md bg-carbon-100', className)}
      {...rest}
    />
  );
}
