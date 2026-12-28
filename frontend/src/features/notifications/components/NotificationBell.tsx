import { Bell } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { Button, Skeleton } from '@/components/ui';
import { useAuth, type Role } from '@/lib/auth';
import { cn } from '@/lib/utils/cn';

import {
  useMarkAllReadMutation,
  useMarkReadMutation,
  useNotificationsQuery,
  useUnreadCountQuery,
} from '../api';
import { NOTIFICATIONS_PATHS } from '../paths';

import { NotificationItem } from './NotificationItem';

const LIST_SIZE = 20;

/** The full page for the user's shell; platform admins have none. */
function allNotificationsPath(role: Role | undefined): string | null {
  if (role === 'MEMBER') return NOTIFICATIONS_PATHS.portal;
  if (role === undefined || role === 'SUPER_ADMIN') return null;
  return NOTIFICATIONS_PATHS.staff;
}

/**
 * Top-bar bell: unread count (polled every 60 s) and a dropdown list.
 * TODO(Member 3: F8): uses a local popover; switch to a shared Popover/Menu
 * from @/components/ui once one exists.
 */
export function NotificationBell({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const unread = useUnreadCountQuery();
  const list = useNotificationsQuery({ page: 0, size: LIST_SIZE }, { enabled: open });
  const markRead = useMarkReadMutation();
  const markAllRead = useMarkAllReadMutation();

  const count = unread.data?.count ?? 0;
  const { user } = useAuth();
  const allPath = allNotificationsPath(user?.role);

  // Close on outside click and on Escape (focus goes back to the bell).
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={count > 0 ? `Notifications, ${count} unread` : 'Notifications, no unread'}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-carbon-700 hover:bg-carbon-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary"
      >
        <Bell aria-hidden="true" className="h-5 w-5" />
        {count > 0 && (
          <span
            aria-hidden="true"
            data-testid="unread-badge"
            className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white"
          >
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          // Not just "Notifications": the global Toaster region already uses that name.
          aria-label="Your notifications"
          className="fixed inset-x-4 top-16 z-30 rounded-xl border border-border bg-surface shadow-card sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[360px]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-carbon-900">Notifications</h2>
            <Button
              variant="tertiary"
              size="sm"
              disabled={count === 0}
              loading={markAllRead.isPending}
              onClick={() => markAllRead.mutate()}
            >
              Mark all read
            </Button>
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {list.isPending ? (
              <div className="flex flex-col gap-2 p-4">
                <span className="sr-only">Loading notifications</span>
                <Skeleton className="h-12" />
                <Skeleton className="h-12" />
              </div>
            ) : list.isError ? (
              <div className="flex flex-col items-start gap-2 p-4">
                <p role="alert" className="text-sm text-danger">
                  We couldn&apos;t load your notifications.
                </p>
                <Button variant="secondary" size="sm" onClick={() => void list.refetch()}>
                  Retry
                </Button>
              </div>
            ) : list.data.content.length === 0 ? (
              <p className="p-4 text-sm text-muted">You have no notifications.</p>
            ) : (
              <ul aria-label="Notification list" className="divide-y divide-border">
                {list.data.content.map((n) => (
                  <NotificationItem
                    key={n.id}
                    notification={n}
                    marking={markRead.isPending && markRead.variables === n.id}
                    onMarkRead={(id) => markRead.mutate(id)}
                  />
                ))}
              </ul>
            )}
          </div>

          {allPath && (
            <div className="border-t border-border px-4 py-3">
              <Link
                to={allPath}
                onClick={() => setOpen(false)}
                className="text-sm font-medium text-brand-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary"
              >
                View all notifications
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
