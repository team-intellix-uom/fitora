import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

const TONES = {
  danger: 'bg-danger-subtle text-danger',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning',
  info: 'bg-info-subtle text-info',
} as const;

interface FormAlertProps {
  tone?: keyof typeof TONES;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** Inline message box for auth forms. Errors are announced (role="alert"), the rest politely. */
export function FormAlert({ tone = 'danger', title, children, className }: FormAlertProps) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('rounded-lg px-3 py-2 text-sm', TONES[tone], className)}
    >
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={cn(title && 'mt-0.5')}>{children}</div>}
    </div>
  );
}
