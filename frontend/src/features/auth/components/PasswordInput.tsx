import { Eye, EyeOff, type LucideIcon } from 'lucide-react';
import { forwardRef, useId, useState } from 'react';

import { Input, type InputProps } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

import { LeadingIcon } from './IconInput';

export interface PasswordInputProps extends Omit<InputProps, 'type'> {
  /** What the toggle reveals, for its accessible name: "Show <toggleLabel>". */
  toggleLabel?: string;
  /** Optional decorative icon at the left edge. */
  icon?: LucideIcon;
}

/**
 * Password Input with a show/hide button. Drop-in for `<Input type="password">`
 * inside FormField: id, aria-* and `invalid` pass through to the input.
 */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput({ toggleLabel = 'password', icon, className, id, ...rest }, ref) {
    const fallbackId = useId();
    const inputId = id ?? fallbackId;
    const [visible, setVisible] = useState(false);

    return (
      <div className="relative">
        {icon && <LeadingIcon icon={icon} />}
        <Input
          ref={ref}
          id={inputId}
          type={visible ? 'text' : 'password'}
          className={cn('pr-10', icon && 'h-11 pl-10', className)}
          {...rest}
        />
        {/* type="button" so Enter in the field still submits the form. */}
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={`${visible ? 'Hide' : 'Show'} ${toggleLabel}`}
          aria-pressed={visible}
          aria-controls={inputId}
          disabled={rest.disabled}
          className={cn(
            'absolute inset-y-0 right-0 my-1 mr-1 flex w-8 items-center justify-center rounded-md text-muted',
            'transition-colors hover:text-carbon-900',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary',
            'disabled:pointer-events-none disabled:opacity-50',
          )}
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden />
          ) : (
            <Eye className="h-4 w-4" aria-hidden />
          )}
        </button>
      </div>
    );
  },
);
