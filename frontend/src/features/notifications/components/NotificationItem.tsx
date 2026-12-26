import { Button } from '@/components/ui';
import { cn } from '@/lib/utils/cn';
import { formatDateTime } from '@/lib/utils/date';

import type { Notification } from '../types';

interface NotificationItemProps {
  notification: Notification;
  onMarkRead: (id: Notification['id']) => void;
  marking?: boolean;
}

/** One notification row, shared by the bell dropdown and the full page. */
export function NotificationItem({ notification: n, onMarkRead, marking }: NotificationItemProps) {
  const unread = n.readAt === null;
  return (
    <li className={cn('flex gap-3 px-4 py-3', unread && 'bg-brand-subtle')}>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-carbon-900">
          {unread && <span className="sr-only">Unread: </span>}
          {n.title}
        </p>
        <p className="mt-0.5 text-sm text-carbon-700">{n.message}</p>
        <p className="mt-1 text-xs text-muted">{formatDateTime(n.createdAt)}</p>
      </div>
      {unread && (
        <Button
          variant="tertiary"
          size="sm"
          aria-label={`Mark "${n.title}" as read`}
          disabled={marking}
          onClick={() => onMarkRead(n.id)}
        >
          Mark as read
        </Button>
      )}
    </li>
  );
}
