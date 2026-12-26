import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk, type ListParams } from '@/lib/query/queryKeys';

import type { Notification, NotificationListParams, UnreadCount } from './types';

// CONTRACT: paths and shapes follow docs/api/notifications.md.

// 1. plain request functions (no React)

export async function listNotifications(
  params: NotificationListParams,
): Promise<PageResponse<Notification>> {
  const { data } = await apiClient.get<PageResponse<Notification>>('/notifications', { params });
  return data;
}

export async function getUnreadCount(): Promise<UnreadCount> {
  const { data } = await apiClient.get<UnreadCount>('/notifications/unread-count');
  return data;
}

export async function markRead(id: UUID): Promise<Notification> {
  const { data } = await apiClient.post<Notification>(`/notifications/${id}/read`);
  return data;
}

export async function markAllRead(): Promise<void> {
  await apiClient.post('/notifications/read-all');
}

// 2. query keys (under qk.notifications so one invalidation refreshes everything)

const keys = {
  all: qk.notifications.all,
  list: (params: ListParams) => qk.notifications.list(params),
  unreadCount: [...qk.notifications.all, 'unread-count'] as const,
};

/** The bell polls the unread count so new notifications show up without a reload. */
const UNREAD_REFRESH_MS = 60_000;

// 3. hooks

export function useNotificationsQuery(
  params: NotificationListParams,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: keys.list({ ...params }),
    queryFn: () => listNotifications(params),
    enabled: options.enabled,
    // Keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
    // The dropdown and the page render their own error.
    meta: { silent: true },
  });
}

export function useUnreadCountQuery() {
  return useQuery({
    queryKey: keys.unreadCount,
    queryFn: getUnreadCount,
    refetchInterval: UNREAD_REFRESH_MS,
    // A failed poll keeps the last count; no toast every minute.
    meta: { silent: true },
  });
}

export function useMarkReadMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: markRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
  });
}

export function useMarkAllReadMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: markAllRead,
    onSuccess: () => {
      qc.setQueryData<UnreadCount>(keys.unreadCount, { count: 0 });
      return qc.invalidateQueries({ queryKey: keys.all });
    },
  });
}
