import { X } from 'lucide-react';
import type { ReactNode } from 'react';

import { variants } from './variants';

/** Figma warning-banner.png: tinted background, title + body in the status colour, no icon. */
const banner = variants({
  base: 'flex items-start gap-4 rounded-lg px-5 py-4', // derived: radius 8 (Figma radius unset)
  variants: {
    variant: {
      warning: 'bg-warning-subtle text-warning',
      danger: 'bg-danger-subtle text-danger',
      info: 'bg-info-subtle text-info',
      success: 'bg-success-subtle text-success',
    },
  },
  defaultVariants: { variant: 'warning' },
});

export interface WarningBannerProps {
  variant?: 'warning' | 'danger' | 'info' | 'success';
  title: string;
  /** Body text. */
  children?: ReactNode;
  /** Usually a small secondary Button. */
  action?: ReactNode;
  /** Shows a dismiss (×) button. */
  onDismiss?: () => void;
  className?: string;
}

/** Page-level notice. Danger is announced immediately (role="alert"), the rest politely. */
export function WarningBanner({
  variant = 'warning',
  title,
  children,
  action,
  onDismiss,
  className,
}: WarningBannerProps) {
  return (
    <div
      role={variant === 'danger' ? 'alert' : 'status'}
      className={banner({ variant, className })}
    >
      <div className="min-w-0 flex-1 text-body">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1">{children}</div>}
        {action && <div className="mt-3">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="-mr-1 shrink-0 rounded p-1 hover:bg-carbon-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
