import { forwardRef, useId, type ButtonHTMLAttributes, type ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

export interface SwitchProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'onChange' | 'value'
> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Visible label. Without it, pass `aria-label`. */
  label?: ReactNode;
  description?: ReactNode;
  /** Submits "on" under this name when checked (like a native checkbox). */
  name?: string;
}

/**
 * On/off toggle for settings that apply immediately (Figma switch.png: brand-orange track,
 * white thumb). Use with RHF via `Controller`. The off state is derived (not drawn).
 */
export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(function Switch(
  { checked, onCheckedChange, label, description, name, id, disabled, className, onClick, ...rest },
  ref,
) {
  const generatedId = useId();
  const switchId = id ?? `switch-${generatedId}`;
  const descriptionId = description ? `${switchId}-description` : undefined;

  return (
    <div className={cn('flex items-start gap-3', disabled && 'opacity-50', className)}>
      <button
        ref={ref}
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={descriptionId}
        disabled={disabled}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) onCheckedChange(!checked);
        }}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2',
          'disabled:cursor-not-allowed',
          checked
            ? 'border-brand-primary bg-brand-primary'
            : // derived: off = surface track, field-border outline and thumb
              'border-border-strong bg-surface',
        )}
        {...rest}
      >
        <span
          aria-hidden="true"
          className={cn(
            'inline-block h-[18px] w-[18px] rounded-full shadow-card transition-transform',
            checked ? 'translate-x-[22px] bg-surface' : 'translate-x-0.5 bg-border-strong',
          )}
        />
      </button>
      {name && checked && <input type="hidden" name={name} value="on" />}
      {(label || description) && (
        <div className="min-w-0 text-sm">
          {label && (
            <label
              htmlFor={switchId}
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
