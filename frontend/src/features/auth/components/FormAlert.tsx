import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

const TONES = {
  danger: 'border-danger/50 bg-danger/15 text-danger-subtle',
  success: 'border-success/50 bg-success/15 text-success-subtle',
  warning: 'border-warning/50 bg-warning/15 text-warning-subtle',
  info: 'border-info/50 bg-info/15 text-info-subtle',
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
      className={cn('rounded-lg border px-3 py-2 text-sm', TONES[tone], className)}
    >
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={cn(title && 'mt-0.5')}>{children}</div>}
    </div>
  );
}
