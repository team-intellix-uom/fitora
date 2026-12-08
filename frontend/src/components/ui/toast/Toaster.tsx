import { AlertTriangle, Check, Info, X, XCircle, type LucideIcon } from 'lucide-react';

import type { ToastVariant } from '@/lib/toast/toastStore';
import { cn } from '@/lib/utils/cn';

import { useToast } from './useToast';

// Figma toast.png shows success: plain tick on success-subtle. Other icons are derived.
const ICONS: Record<ToastVariant, LucideIcon> = {
  success: Check,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const STYLES: Record<ToastVariant, string> = {
  success: 'bg-success-subtle text-success',
  error: 'bg-danger-subtle text-danger',
  warning: 'bg-warning-subtle text-warning',
  info: 'bg-info-subtle text-info',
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
            className={cn(
              // derived: radius 8 + overlay shadow (Figma radius unset, no shadow drawn)
              'pointer-events-auto flex w-full max-w-sm animate-fade-in items-start gap-3 rounded-lg px-4 py-3 shadow-overlay',
              STYLES[t.variant],
            )}
          >
            <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1 text-body">
              {t.title && <p className="font-semibold">{t.title}</p>}
              <p>{t.message}</p>
              {/* Plain <a>: the Toaster is mounted outside the router.
                  derived: in the toast's own colour, underlined so it isn't colour-only. */}
              {t.action && (
                <a
                  href={t.action.href}
                  onClick={() => dismiss(t.id)}
                  className="mt-1 inline-block rounded font-semibold underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
                >
                  {t.action.label}
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="-mr-1 rounded p-0.5 opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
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
