/**
 * MSW handlers for notifications (docs/api/notifications.md), picked up by
 * src/mocks/registry.ts via `mockHandlers` in index.ts.
 *
 * Demo data: 4 notifications for the signed-in Atlas Fitness user, 2 unread.
 * Other tenants have none. Times are relative to now; reset after each test.
 */
import { http, HttpResponse, type HttpHandler } from 'msw';

import {
  ATLAS_TENANT_ID,
  apiUrl,
  currentTenantId,
  notFound,
  onMockDbReset,
  paginate,
} from '@/mocks/db';

import type { Notification, UnreadCount } from './types';

interface StoredNotification extends Notification {
  tenantId: string;
}

const HOUR_MS = 3_600_000;
const mockNotificationId = (n: number) => `88888888-0000-0000-0000-${String(n).padStart(12, '0')}`;

function seedNotifications(): StoredNotification[] {
  const ago = (hours: number) => new Date(Date.now() - hours * HOUR_MS).toISOString();
  return [
    {
      id: mockNotificationId(1),
      tenantId: ATLAS_TENANT_ID,
      title: 'Membership renewal due',
      message: 'Your Gold Annual membership ends soon. Renew at reception to keep training.',
      createdAt: ago(2),
      readAt: null,
    },
    {
      id: mockNotificationId(2),
      tenantId: ATLAS_TENANT_ID,
      title: 'Class booking confirmed',
      message: 'You are booked for Morning HIIT tomorrow at 6:30 am.',
      createdAt: ago(20),
      readAt: null,
    },
    {
      id: mockNotificationId(3),
      tenantId: ATLAS_TENANT_ID,
      title: 'Payment received',
      message: 'We received LKR 3,000.00. Thank you!',
      createdAt: ago(72),
      readAt: ago(70),
    },
    {
      id: mockNotificationId(4),
      tenantId: ATLAS_TENANT_ID,
      title: 'Welcome to Atlas Fitness',
      message: 'Your member portal is ready. Show your digital card at the front desk.',
      createdAt: ago(240),
      readAt: ago(239),
    },
  ];
}

function createNotificationMocks() {
  let notifications = seedNotifications();
  onMockDbReset(() => {
    notifications = seedNotifications();
  });

  const mine = () => notifications.filter((n) => n.tenantId === currentTenantId());
  const toNotification = ({ tenantId: _tenantId, ...n }: StoredNotification): Notification => n;

  return [
    http.get(apiUrl('/notifications'), ({ request }) => {
      const unreadOnly = new URL(request.url).searchParams.get('unreadOnly') === 'true';
      const rows = mine()
        .filter((n) => !unreadOnly || n.readAt === null)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(toNotification);
      return HttpResponse.json(paginate(rows, request));
    }),

    http.get(apiUrl('/notifications/unread-count'), () =>
      HttpResponse.json<UnreadCount>({ count: mine().filter((n) => n.readAt === null).length }),
    ),

    http.post(apiUrl('/notifications/read-all'), () => {
      const now = new Date().toISOString();
      const ids = new Set(mine().map((n) => n.id));
      notifications = notifications.map((n) =>
        ids.has(n.id) && n.readAt === null ? { ...n, readAt: now } : n,
      );
      return new HttpResponse(null, { status: 204 });
    }),

    http.post(apiUrl('/notifications/:id/read'), ({ params }) => {
      const found = mine().find((n) => n.id === params.id);
      if (!found) return notFound('NOTIFICATION_NOT_FOUND', 'Notification not found');
      // Marking again keeps the first readAt.
      const updated = { ...found, readAt: found.readAt ?? new Date().toISOString() };
      notifications = notifications.map((n) => (n.id === updated.id ? updated : n));
      return HttpResponse.json(toNotification(updated));
    }),
  ];
}

export const handlers: HttpHandler[] = import.meta.env.DEV ? createNotificationMocks() : [];
