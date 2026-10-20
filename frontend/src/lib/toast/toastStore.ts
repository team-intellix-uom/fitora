/**
 * Framework-agnostic toast store. `toast.*` can be called from anywhere —
 * including non-React code such as the QueryClient's global onError.
 * React reads it through useToast() / <Toaster />.
 */
export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

/** A link shown under the message, e.g. { label: 'Download receipt', href: '/app/…' }. */
export interface ToastAction {
  label: string;
  href: string;
}

export interface ToastItem {
  id: number;
  variant: ToastVariant;
  message: string;
  title?: string;
  /** ms; 0 = stays until dismissed */
  duration: number;
  action?: ToastAction;
}

export interface ToastOptions {
  title?: string;
  duration?: number;
  action?: ToastAction;
}

const DEFAULT_DURATION: Record<ToastVariant, number> = {
  success: 4000,
  info: 4000,
  warning: 6000,
  error: 6000,
};
const MAX_VISIBLE = 5;

let toasts: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function dismiss(id: number): void {
  const timer = timers.get(id);
  if (timer) clearTimeout(timer);
  timers.delete(id);
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

function show(variant: ToastVariant, message: string, options: ToastOptions = {}): number {
  // Avoid toast storms when several requests fail with the same message.
  const duplicate = toasts.find((t) => t.variant === variant && t.message === message);
  if (duplicate) return duplicate.id;

  const id = nextId++;
  const duration = options.duration ?? DEFAULT_DURATION[variant];
  toasts = [
    ...toasts,
    { id, variant, message, title: options.title, duration, action: options.action },
  ].slice(-MAX_VISIBLE);
  if (duration > 0)
    timers.set(
      id,
      setTimeout(() => dismiss(id), duration),
    );
  emit();
  return id;
}

export const toast = {
  success: (message: string, options?: ToastOptions) => show('success', message, options),
  error: (message: string, options?: ToastOptions) => show('error', message, options),
  info: (message: string, options?: ToastOptions) => show('info', message, options),
  warning: (message: string, options?: ToastOptions) => show('warning', message, options),
  dismiss,
  /** Remove every toast (used by tests). */
  clear: () => {
    timers.forEach((timer) => clearTimeout(timer));
    timers.clear();
    toasts = [];
    emit();
  },
};

// Arrow functions: these are passed unbound to useSyncExternalStore.
export const toastStore = {
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: (): ToastItem[] => toasts,
};
