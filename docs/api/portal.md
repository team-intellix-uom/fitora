# Member Portal API (Module 10)

Status: **draft contract**. The backend is not built yet, and the frontend builds against mocks
(`frontend/src/features/portal/mocks.ts`, and `frontend/src/features/attendance/mocks.ts` for
`/me/attendance`). Change this file first, then the code.

- Base path: `/api/v1/me`
- Content type: `application/json`. Timestamps are ISO-8601 UTC (`2026-10-19T08:30:00Z`); plain
  dates (`endDate`) are `YYYY-MM-DD` with no time zone. The UI shows times in `Asia/Colombo`.
- IDs are UUID strings. Money is a JSON number with 2 decimals, in LKR.

## Conventions

Authentication, ProblemDetail errors, paging and roles follow [`auth.md`](auth.md#conventions).
In short:

- Every endpoint here is for role `MEMBER` only. Any other role gets `403 FORBIDDEN`.
- The member is always the signed-in user (`CurrentUser`). There is no member id in the URL, the
  query or the body. The tenant comes from the access token.
- Lists take `page` (zero-based) and `size` (default 20, max 100), and return `PageResponse<T>`.

Common codes for every endpoint below:

| Status | code              | When                                   |
| ------ | ----------------- | -------------------------------------- |
| 400    | `VALIDATION_FAILED` | Invalid `page` or `size`             |
| 401    | `UNAUTHENTICATED` | Missing/expired access token           |
| 403    | `FORBIDDEN`       | Caller is not a `MEMBER`               |

## Types

```ts
type MembershipStatus = 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'FROZEN';

interface MyMembership {
  status: MembershipStatus;
  planName: string;      // "Gold Annual"
  endDate: string;       // YYYY-MM-DD
  daysLeft: number;      // whole days from today (Asia/Colombo) to endDate; 0 once expired
}

interface MyDashboard {
  membership: MyMembership | null; // null = the member has no membership
  outstandingBalance: number;      // LKR, 2 decimals; 0 = nothing owed
  unreadCount: number;             // unread notifications
}

interface MyVisit {
  id: string;
  checkInAt: string;          // ISO-8601 UTC
  checkOutAt: string | null;  // null = still in the gym
  branchName: string;
}
```

### Membership status

| Status     | Meaning                                                   |
| ---------- | --------------------------------------------------------- |
| `ACTIVE`   | Current membership with more than 14 days left            |
| `EXPIRING` | Current membership with 14 days or fewer left             |
| `EXPIRED`  | The latest membership ended before today                  |
| `FROZEN`   | The membership is frozen; `endDate` already includes the freeze |

The status comes from Membership (Module 5). If the member has several memberships, it is the
current one, or the latest one if none is current.

## Endpoints

### `GET /dashboard`

The portal home page in one call.

```json
{
  "membership": {
    "status": "ACTIVE",
    "planName": "Gold Annual",
    "endDate": "2027-02-23",
    "daysLeft": 120
  },
  "outstandingBalance": 4500.0,
  "unreadCount": 2
}
```

- `outstandingBalance` is the total of the member's unpaid invoices (Billing, Module 7).
- `unreadCount` is the same number as `GET /api/v1/notifications/unread-count`
  (see [`notifications.md`](notifications.md)).

### `GET /attendance?page&size`

The signed-in member's own visits, newest first, at every branch. Attendance (Module 9) serves it.

```json
{
  "content": [
    {
      "id": "77777777-2222-0000-0000-000000000001",
      "checkInAt": "2026-10-25T01:15:00Z",
      "checkOutAt": "2026-10-25T02:30:00Z",
      "branchName": "Colombo"
    }
  ],
  "page": 0,
  "size": 20,
  "totalElements": 5,
  "totalPages": 1
}
```

## Error code index

| code                | Status | Endpoints |
| ------------------- | ------ | --------- |
| `VALIDATION_FAILED` | 400    | `GET /attendance` |
| `UNAUTHENTICATED`   | 401    | all       |
| `FORBIDDEN`         | 403    | all       |
