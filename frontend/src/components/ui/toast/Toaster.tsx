import { AlertTriangle, CheckCircle2, Info, X, XCircle, type LucideIcon } from 'lucide-react';

import type { ToastVariant } from '@/lib/toast/toastStore';
import { cn } from '@/lib/utils/cn';

import { useToast } from './useToast';

const ICONS: Record<ToastVariant, LucideIcon> = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const STYLES: Record<ToastVariant, string> = {
  success: 'text-success',
  error: 'text-danger',
  warning: 'text-warning',
  info: 'text-info',
};

/** Mounted once in AppProviders. Errors are announced assertively, others politely. */
export function Toaster() {
  const { toasts, dismiss } = useToast();

  return (
    <div
      aria-label="Notifications"
      role="region"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-4"
    >
      {toasts.map((t) => {
        const Icon = ICONS[t.variant];
        return (
          <div
            key={t.id}
            role={t.variant === 'error' ? 'alert' : 'status'}
            aria-live={t.variant === 'error' ? 'assertive' : 'polite'}
            className="pointer-events-auto flex w-full max-w-sm animate-fade-in items-start gap-3 rounded-lg border border-border bg-surface p-4 shadow-card"
          >
            <Icon aria-hidden="true" className={cn('mt-0.5 h-5 w-5 shrink-0', STYLES[t.variant])} />
            <div className="min-w-0 flex-1 text-sm">
              {t.title && <p className="font-semibold text-carbon-900">{t.title}</p>}
              <p className="text-carbon-700">{t.message}</p>
              {/* Plain <a>: the Toaster is mounted outside the router. */}
              {t.action && (
                <a
                  href={t.action.href}
                  onClick={() => dismiss(t.id)}
                  className="mt-1 inline-block font-medium text-brand-primary hover:underline"
                >
                  {t.action.label}
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="rounded p-0.5 text-muted hover:text-carbon-900"
              aria-label="Dismiss notification"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
