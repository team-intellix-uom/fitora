import { ChevronDown } from 'lucide-react';
import { forwardRef, type SelectHTMLAttributes } from 'react';

import { cn } from '@/lib/utils/cn';

import { fieldClasses } from './fieldStyles';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** Renders the error style and sets aria-invalid. FormField sets this automatically. */
  invalid?: boolean;
  /** Adds a disabled, empty first option ("Choose a plan…") shown until a value is picked. */
  placeholder?: string;
}

/**
 * Native <select> styled like Input (Figma select.png). The browser provides keyboard
 * and mobile picker behaviour; use it with `register()` like any input.
 *
 *   <FormField label="Membership plan">
 *     <Select {...register('plan')} placeholder="Choose a plan">
 *       <option value="monthly">Premium monthly</option>
 *     </Select>
 *   </FormField>
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { invalid, placeholder, className, children, defaultValue, ...rest },
  ref,
) {
  // Browsers skip a disabled first option when choosing the initial selection,
  // so an uncontrolled select with a placeholder starts on '' explicitly.
  const initialValue =
    defaultValue ?? (placeholder !== undefined && rest.value === undefined ? '' : undefined);

  return (
    <div className="relative w-full">
      <select
        ref={ref}
        aria-invalid={invalid || rest['aria-invalid'] || undefined}
        className={fieldClasses(invalid, cn('cursor-pointer appearance-none pr-9', className))}
        defaultValue={initialValue}
        {...rest}
      >
        {placeholder !== undefined && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-carbon-900"
      />
    </div>
  );
});
