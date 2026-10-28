import { forwardRef, type SelectHTMLAttributes } from 'react';

import { cn } from '@/lib/utils/cn';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** Error style; FormField sets this automatically. */
  invalid?: boolean;
}

/**
 * Native select styled like Input (same as the attendance feature's copy).
 * TODO(ui): replace with the shared Select once @/components/ui has one.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { invalid, className, ...rest },
  ref,
) {
  return (
    <select
      ref={ref}
      aria-invalid={invalid || rest['aria-invalid'] || undefined}
      className={cn(
        'h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-carbon-900',
        'focus-visible:border-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/30',
        'disabled:cursor-not-allowed disabled:bg-carbon-50 disabled:text-muted',
        invalid && 'border-danger focus-visible:border-danger focus-visible:ring-danger/30',
        className,
      )}
      {...rest}
    />
  );
});
