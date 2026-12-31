import { forwardRef, type TextareaHTMLAttributes } from 'react';

import { fieldClasses } from '@/components/ui/fieldStyles';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Set by FormField. */
  invalid?: boolean;
}

/**
 * Multi-line field styled like Input; works with register() and FormField.
 * TODO(ui): replace with a shared Textarea once @/components/ui has one (memberships has a copy too).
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
      className={fieldClasses(invalid, `h-auto py-2 ${className ?? ''}`)}
      {...rest}
    />
  );
});
