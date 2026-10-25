import { Check, Minus } from 'lucide-react';
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';

import { cn } from '@/lib/utils/cn';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /** Visible label. Without it, pass `aria-label`. */
  label?: ReactNode;
  description?: ReactNode;
  /** Mixed state, e.g. "select all" when only some rows are selected. */
  indeterminate?: boolean;
  /** Renders the error style and sets aria-invalid. */
  invalid?: boolean;
}

/**
 * Native checkbox drawn as the Figma box (checkbox.png: brand-orange fill, white tick).
 * Works with `register()`. Unchecked, indeterminate, disabled and error states are
 * derived (not drawn in Figma).
 */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, indeterminate = false, invalid, className, id, disabled, ...rest },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? `checkbox-${generatedId}`;
  const descriptionId = description ? `${inputId}-description` : undefined;
  const describedBy =
    [rest['aria-describedby'], descriptionId].filter(Boolean).join(' ') || undefined;

  const innerRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (innerRef.current) innerRef.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <div className={cn('flex items-start gap-3', disabled && 'opacity-50', className)}>
      <span className="relative mt-0.5 flex h-5 w-5 shrink-0">
        <input
          ref={(node) => {
            innerRef.current = node;
            if (typeof ref === 'function') ref(node);
            else if (ref) ref.current = node;
          }}
          id={inputId}
          type="checkbox"
          disabled={disabled}
          aria-invalid={invalid || rest['aria-invalid'] || undefined}
          {...rest}
          aria-describedby={describedBy}
          className={cn(
            'peer h-5 w-5 cursor-pointer appearance-none rounded border bg-surface transition-colors',
            // derived: unchecked = surface + field border
            'border-border-strong',
            'checked:border-brand-primary checked:bg-brand-primary',
            'indeterminate:border-brand-primary indeterminate:bg-brand-primary',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2',
            'disabled:cursor-not-allowed',
            invalid && 'border-danger',
          )}
        />
        <Check
          aria-hidden="true"
          strokeWidth={3}
          className="pointer-events-none absolute inset-0 m-auto h-3.5 w-3.5 text-white opacity-0 peer-checked:opacity-100 peer-indeterminate:opacity-0"
        />
        <Minus
          aria-hidden="true"
          strokeWidth={3}
          className="pointer-events-none absolute inset-0 m-auto h-3.5 w-3.5 text-white opacity-0 peer-indeterminate:opacity-100"
        />
      </span>
      {(label || description) && (
        <div className="min-w-0 text-sm">
          {label && (
            <label
              htmlFor={inputId}
              className={cn('text-carbon-900', disabled ? 'cursor-not-allowed' : 'cursor-pointer')}
            >
              {label}
            </label>
          )}
          {description && (
            <p id={descriptionId} className="text-xs text-muted">
              {description}
            </p>
          )}
        </div>
      )}
    </div>
  );
});
