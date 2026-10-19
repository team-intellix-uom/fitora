import { forwardRef, type InputHTMLAttributes } from 'react';

import { cn } from '@/lib/utils/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Renders the error style and sets aria-invalid. FormField sets this automatically. */
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { invalid, className, type = 'text', ...rest },
  ref,
) {
  return (
    <input
      ref={ref}
      type={type}
      aria-invalid={invalid || rest['aria-invalid'] || undefined}
      className={cn(
        'h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-carbon-900',
        'placeholder:text-muted',
        'focus-visible:border-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/30 focus-visible:ring-offset-0',
        'disabled:cursor-not-allowed disabled:bg-carbon-50 disabled:text-muted',
        invalid && 'border-danger focus-visible:border-danger focus-visible:ring-danger/30',
        className,
      )}
      {...rest}
    />
  );
});
