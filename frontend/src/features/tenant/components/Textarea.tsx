import { forwardRef, type TextareaHTMLAttributes } from 'react';

import { cn } from '@/lib/utils/cn';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Error style; FormField sets this automatically. */
  invalid?: boolean;
}

/**
 * Textarea styled like Input (components/ui/fieldStyles).
 * TODO(ui): replace with the shared Textarea once @/components/ui has one.
 */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { invalid, className, rows = 3, ...rest },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || rest['aria-invalid'] || undefined}
      className={cn(
        'w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-carbon-900',
        'placeholder:text-muted',
        'focus-visible:border-carbon-900 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-carbon-900',
        'disabled:cursor-not-allowed disabled:bg-carbon-50 disabled:text-muted',
        invalid && 'border-danger focus-visible:border-danger focus-visible:ring-danger',
        className,
      )}
      {...rest}
    />
  );
});
