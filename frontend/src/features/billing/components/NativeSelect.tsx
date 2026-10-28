import { forwardRef, type SelectHTMLAttributes } from 'react';

import { cn } from '@/lib/utils/cn';

export interface NativeSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** Error style; FormField sets this automatically. */
  invalid?: boolean;
}

/** Native <select> styled like Input (no shared Select exists in components/ui yet). */
export const NativeSelect = forwardRef<HTMLSelectElement, NativeSelectProps>(function NativeSelect(
  { invalid, className, ...rest },
  ref,
) {
  return (
    <select
      ref={ref}
      className={cn(
        'h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-carbon-900',
        'focus-visible:border-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/30',
        invalid && 'border-danger focus-visible:border-danger focus-visible:ring-danger/30',
        className,
      )}
      {...rest}
    />
  );
});
