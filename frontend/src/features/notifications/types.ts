/**
 * Notifications domain types. Mirror docs/api/notifications.md.
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 */
import type { PageParams, UUID } from '@/lib/api/types';

export interface Notification {
  id: UUID;
  title: string;
  message: string;
  createdAt: string;
  /** null = unread. */
  readAt: string | null;
}

export interface UnreadCount {
  count: number;
}

export interface NotificationListParams extends PageParams {
  /** true = only unread ones (default false). */
  unreadOnly?: boolean;
}
