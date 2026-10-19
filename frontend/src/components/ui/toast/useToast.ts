import { useSyncExternalStore } from 'react';

import { toast, toastStore, type ToastItem } from '@/lib/toast/toastStore';

/**
 *   const { toast } = useToast();
 *   toast.success('Member saved');
 */
export function useToast(): {
  toasts: ToastItem[];
  toast: typeof toast;
  dismiss: (id: number) => void;
} {
  const toasts = useSyncExternalStore(
    toastStore.subscribe,
    toastStore.getSnapshot,
    toastStore.getSnapshot,
  );
  return { toasts, toast, dismiss: toast.dismiss };
}
