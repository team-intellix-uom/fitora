import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

import { Label } from './Label';

interface ControlProps {
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'aria-required'?: boolean;
  invalid?: boolean;
}

export interface FormFieldProps {
  label: ReactNode;
  /** Error message (e.g. formState.errors.email?.message). */
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  /** A single form control (Input, select, textarea...). It receives id + aria wiring. */
  children: ReactElement<ControlProps>;
}

/**
 *   <FormField label="Email" error={errors.email?.message} required>
 *     <Input type="email" {...register('email')} />
 *   </FormField>
 */
export function FormField({ label, error, hint, required, className, children }: FormFieldProps) {
  const generatedId = useId();
  const controlId = (isValidElement(children) && children.props.id) || `field-${generatedId}`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={controlId} required={required}>
        {label}
      </Label>
      {cloneElement(children, {
        id: controlId,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
        'aria-required': required || undefined,
        invalid: Boolean(error) || undefined,
      })}
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
