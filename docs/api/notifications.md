# Notifications API (Module 10)

Status: **draft contract**. The backend is not built yet, and the frontend builds against mocks
(`frontend/src/features/notifications/mocks.ts`). Change this file first, then the code.

- Base path: `/api/v1/notifications`
- Content type: `application/json`. Timestamps are ISO-8601 UTC (`2026-10-19T08:30:00Z`). The UI
  shows times in `Asia/Colombo`.
- IDs are UUID strings.

## Conventions

Authentication, ProblemDetail errors, paging and roles follow [`auth.md`](auth.md#conventions).
In short:

- Every signed-in user (any role) reads only their **own** in-app notifications. The recipient is
  always `CurrentUser`; there is no user id in the URL, the query or the body.
- A notification of another user, or of another tenant, is always `404 NOTIFICATION_NOT_FOUND`,
  never `403`.
- Lists take `page` (zero-based) and `size` (default 20, max 100), and return `PageResponse<T>`.

Common codes for every endpoint below:

| Status | code                     | When                                   |
| ------ | ------------------------ | -------------------------------------- |
| 400    | `VALIDATION_FAILED`      | Invalid `page`, `size` or `unreadOnly` |
| 401    | `UNAUTHENTICATED`        | Missing/expired access token           |
| 404    | `NOTIFICATION_NOT_FOUND` | No such notification **for this user** |

## Types

```ts
interface Notification {
  id: string;
  title: string; // "Membership renewal due"
  message: string; // one or two sentences
  createdAt: string; // ISO-8601 UTC
  readAt: string | null; // null = unread
}

interface UnreadCount {
  count: number;
}
```

## Endpoints

### `GET /?page&size&unreadOnly`

The caller's notifications, newest first. `unreadOnly=true` returns only unread ones
(default `false`). Returns `PageResponse<Notification>`.

### `GET /unread-count`

Returns `UnreadCount`, e.g. `{ "count": 2 }`. The bell polls this every 60 seconds.

### `POST /{id}/read`

Marks one notification read and returns it (`Notification`, with `readAt` set). Marking an
already read notification again is allowed and keeps the first `readAt`.

| Status | code                     | When                     |
| ------ | ------------------------ | ------------------------ |
| 404    | `NOTIFICATION_NOT_FOUND` | Unknown id, or not yours |

### `POST /read-all`

Marks every unread notification of the caller read. Returns `204 No Content`. After it,
`GET /unread-count` returns `{ "count": 0 }`.

## Frontend

- `NotificationBell` (exported from `@/features/notifications`) shows the unread count, polls
  `GET /unread-count` every 60 seconds, and opens a dropdown with the 20 newest notifications,
  **Mark as read**, **Mark all read** and a **View all notifications** link.
- Full page (All / Unread tabs, 20 per page): `/app/notifications` for staff and
  `/portal/notifications` for members (`NOTIFICATIONS_PATHS`). Platform admins have no page, and
  the bell shows them no link.

## Error code index

| code                     | Status | Endpoints         |
| ------------------------ | ------ | ----------------- |
| `VALIDATION_FAILED`      | 400    | `GET /`           |
| `UNAUTHENTICATED`        | 401    | all               |
| `NOTIFICATION_NOT_FOUND` | 404    | `POST /{id}/read` |
