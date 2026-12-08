import { forwardRef, type InputHTMLAttributes } from 'react';

import { fieldClasses } from './fieldStyles';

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
      className={fieldClasses(invalid, className)}
      {...rest}
    />
  );
});
