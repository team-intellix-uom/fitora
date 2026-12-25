# Attendance & Gym Access API (Module 9)

Status: **backend built (M5-2)**. Every endpoint below, and `/api/v1/me/attendance`, is served by
`com.fitora.attendance`; the mocks (`frontend/src/features/attendance/mocks.ts`) follow the same
contract. Where this file and the frontend
(`types.ts`, `api.ts`, `mocks.ts`) disagreed, the frontend was taken as correct. Change this file
first, then the code.

- Base path: `/api/v1/attendance`
- Content type: `application/json` (CSV export: `text/csv`).
- Timestamps are ISO-8601 UTC (`2026-10-20T02:45:00Z`). Business dates (`from`, `to`, `date`) are
  `YYYY-MM-DD` in `Asia/Colombo`, and the UI shows every time in `Asia/Colombo`.
- IDs are UUID strings.
- Every endpoint except `GET /member-lookup` (members belong to the whole gym) is
  **branch-scoped**: the branch comes from the `X-Branch-Id` header, and the server checks it
  against the user's branches. Tenant scope comes only from the access token.

## Conventions

Errors are RFC 7807 ProblemDetail with a stable `code`, paging uses
`PageResponse<T>` (`content, page, size, totalElements, totalPages`; `page` zero-based, `size`
default 20, max 100). Both work as described in [auth.md](auth.md#conventions). A `page` below 0
or a `size` outside 1–100 is `400 VALIDATION_FAILED` (`OUT_OF_RANGE`); so is a malformed date,
UUID or enum in the query (`INVALID_FORMAT`). Errors are ProblemDetails even when the request
asked for `text/csv`.

Common codes for every endpoint:

| Status | code                | When                                              |
| ------ | ------------------- | ------------------------------------------------- |
| 400    | `VALIDATION_FAILED` | Malformed body / query (with `fieldErrors`)       |
| 400    | `BRANCH_REQUIRED`   | `X-Branch-Id` missing or not one of the user's branches |
| 401    | `UNAUTHENTICATED`   | Missing/expired access token                      |
| 403    | `FORBIDDEN`         | Role not allowed                                  |
| 404    | `NOT_FOUND`         | Entity not found **in this tenant**               |

### Roles

| Endpoint group                       | Roles                          |
| ------------------------------------ | ------------------------------ |
| Check-in, check-out, member lookup   | `OWNER`, `RECEPTIONIST`        |
| Occupancy, today, history, summary, export | `OWNER`, `RECEPTIONIST`, `TRAINER` |
| `/api/v1/me/attendance`              | `MEMBER`                       |

Members see their own visits through [`/api/v1/me/attendance`](#get-apiv1meattendance).

## Access reason codes

The check-in decision comes from Member 3's `MembershipValidationApi`. Attendance adds no codes of its own.
`MEMBER_ARCHIVED` is decided by attendance from the member's status, before the membership is checked.
`message` is a fixed English text per code (last column).

| `reasonCode`           | `allowed` | Meaning                                                       | Context fields used by the UI | `message` |
| ---------------------- | --------- | ------------------------------------------------------------- | ----------------------------- | --------- |
| `OK`                   | true      | Valid membership, right branch, inside allowed hours           | `planName`, `endDate`, `daysLeft` | Access granted |
| `NO_MEMBERSHIP`        | false     | Member has never had a membership, or none is current          | — | No active membership |
| `NOT_STARTED`          | false     | The next membership starts later                               | `startDate` | Membership has not started |
| `EXPIRED`              | false     | The latest membership ended                                    | `endDate` | Membership expired |
| `FROZEN`               | false     | Membership is frozen                                           | `frozenUntil` | Membership is frozen |
| `CANCELLED`            | false     | Membership was cancelled                                       | — | Membership was cancelled |
| `BRANCH_NOT_ALLOWED`   | false     | The plan is not valid at the current branch                    | `allowedBranchNames` | Membership is not valid at this branch |
| `OUTSIDE_ALLOWED_TIME` | false     | The plan has allowed hours (e.g. off-peak) and now is outside them | `allowedHours` | Outside the allowed hours of the plan |
| `MEMBER_ARCHIVED`      | false     | The member record is archived                                  | — | Member is archived |

## Types

```ts
type AccessReasonCode =
  | 'OK' | 'NO_MEMBERSHIP' | 'NOT_STARTED' | 'EXPIRED' | 'FROZEN'
  | 'CANCELLED' | 'BRANCH_NOT_ALLOWED' | 'OUTSIDE_ALLOWED_TIME' | 'MEMBER_ARCHIVED';

type CheckInMethod = 'QR' | 'MANUAL';

interface MemberSummary {
  id: UUID;
  memberNumber: string;      // "MEM-000123"
  fullName: string;
  phone: string | null;      // set by member lookup; elsewhere null until Member Records' summary carries it (Requests in contracts.md)
  photoUrl: string | null;   // served after a tenant check; null = show initials (always null in visit lists)
}

interface MembershipSnapshot {
  planName: string;
  startDate: string;         // YYYY-MM-DD
  endDate: string;           // YYYY-MM-DD
  daysLeft: number;          // from today (Asia/Colombo) to endDate inclusive; 0 on the last day
  frozenUntil: string | null;          // YYYY-MM-DD, set for FROZEN
  allowedBranchNames: string[];        // [] = every branch
  allowedHours: { from: string; to: string } | null;  // "10:00"–"16:00" local time; null = any time
}

interface CheckInResult {
  allowed: boolean;
  reasonCode: AccessReasonCode;
  message: string;           // English text for logs; the UI builds its own copy from reasonCode
  visitId: UUID | null;      // set only when allowed
  checkedInAt: string | null;
  member: MemberSummary;
  membership: MembershipSnapshot | null;  // null for NO_MEMBERSHIP / MEMBER_ARCHIVED
  hasHealthWarnings: boolean;             // from Member Records; details stay on the profile
}

interface Visit {
  id: UUID;
  member: MemberSummary;
  branchId: UUID;
  branchName: string;
  checkedInAt: string;
  checkedOutAt: string | null;  // null = still in the gym
  method: CheckInMethod;
}

interface Occupancy {
  branchId: UUID;
  current: number;           // open visits (checked in, not out)
  capacity: number | null;   // branch capacity if configured
  asOf: string;
}

interface DailySummary {
  date: string;              // YYYY-MM-DD
  totalVisits: number;
  uniqueMembers: number;
  deniedAttempts: number;
  peakHour: number | null;   // 0–23, local time; null if no visits
  byHour: { hour: number; count: number }[];   // 24 entries
}
```

## Endpoints

### `POST /attendance/check-in`

Request — exactly one of:

```json
{ "qrToken": "QR-MEM-0001" }
{ "memberId": "7a1c…" }
```

`qrToken` comes from the member card (camera or USB scanner, `method = QR`). `memberId` is sent after
a staff member search (`method = MANUAL`). A blank `qrToken` counts as missing.

The checks run in this order, and the first failure answers: role (403) → `X-Branch-Id` (400
`BRANCH_REQUIRED`) → exactly one of `qrToken` / `memberId` (400) → member (404) → open visit at this
branch (409) → decision (200).

`200` returns a `CheckInResult` for **both** granted and denied decisions. A denied attempt is a
normal, recorded outcome, so it is not an error. It counts in `deniedAttempts` and is audited with
`AuditService`. When `allowed` is true, a `Visit` is opened.

```json
{
  "allowed": false,
  "reasonCode": "EXPIRED",
  "message": "Membership expired",
  "visitId": null,
  "checkedInAt": null,
  "member": { "id": "…", "memberNumber": "MEM-000104", "fullName": "Kamal Silva", "phone": "+94771234567", "photoUrl": null },
  "membership": {
    "planName": "Monthly Standard", "startDate": "2026-09-13", "endDate": "2026-10-12",
    "daysLeft": 0, "frozenUntil": null, "allowedBranchNames": [], "allowedHours": null
  },
  "hasHealthWarnings": false
}
```

| Status | code                 | Meaning / UI |
| ------ | -------------------- | ------------ |
| 409    | `ALREADY_CHECKED_IN` | The member has an open visit at this branch (an open visit at another branch doesn't block). Extensions: `visitId`, `checkedInAt`, `member` (`MemberSummary`). UI: "Already checked in at 08:15" with a Check-out action. |
| 404    | `MEMBER_NOT_FOUND`   | Unknown QR token or member id, **including another tenant's member**. |
| 400    | `VALIDATION_FAILED`  | Neither or both of `qrToken` / `memberId` (`fieldErrors`: `qrToken` / `INVALID`), or a malformed `memberId`. |

### `POST /attendance/{visitId}/check-out`

No body. `200` returns the closed `Visit`.

| Status | code                  | Meaning |
| ------ | --------------------- | ------- |
| 409    | `ALREADY_CHECKED_OUT` | The visit is already closed. |
| 404    | `NOT_FOUND`           | Unknown visit, or another branch/tenant's visit (also a non-UUID `visitId`). |

Open visits are closed automatically at midnight `Asia/Colombo` (`checkedOutAt` = 23:59:59 local of
the check-in day). The backend closes a gym's visits from earlier days at the start of its next
attendance request, so a visit is never seen open on a later day.

### `GET /attendance/occupancy`

`200` returns `Occupancy` for the `X-Branch-Id` branch. `capacity` is `null`: branches have no
configured capacity yet.

### `GET /attendance/today`

Today's (`Asia/Colombo`) visits at the current branch, newest check-in first.

| Query    | Type          | Notes |
| -------- | ------------- | ----- |
| `status` | `IN` \| `OUT` | `IN` = still in the gym; omit for all |
| `page`, `size` |         | paging |

`200` returns `PageResponse<Visit>`.

### `GET /attendance/visits`

Attendance history at the current branch, newest first.

| Query      | Type            | Notes |
| ---------- | --------------- | ----- |
| `from`     | date            | inclusive, local date of `checkedInAt` |
| `to`       | date            | inclusive; `from > to` → 400 `VALIDATION_FAILED` |
| `search`   | string          | member name, `MEM-` number or phone (case-insensitive) |
| `memberId` | UUID            | one member (member profile tab) |
| `method`   | `QR` \| `MANUAL` | |
| `status`   | `IN` \| `OUT`   | |
| `page`, `size`, `sort` | | paging; `sort` is `checkedInAt,asc` or `checkedInAt,desc` (default), anything else → 400 |

`200` returns `PageResponse<Visit>`. `fieldErrors` of the `from > to` 400 name `to` (`INVALID`).

`search` matches the member number and name as they were at check-in, and the phone through
Member Records' search.

### `GET /attendance/visits/export`

Same filters as `/visits` (no paging). `200` returns `text/csv; charset=UTF-8` with
`Content-Disposition: attachment; filename="attendance-<from>-<to>.csv"` (`all` for a date not
sent, e.g. `attendance-all-all.csv`), newest check-in first. The export is capped at 10 000 rows,
and a larger request returns 422 `EXPORT_TOO_LARGE`. The file starts with a UTF-8 byte order mark
and uses CRLF line ends, so Excel opens it correctly.

Columns, with times in `Asia/Colombo` and `yyyy-MM-dd HH:mm` (`Checked out` empty while still in):

```
Member number,Member name,Branch,Checked in,Checked out,Method
MEM-000101,Nadeesha Perera,Colombo,2026-10-20 06:05,2026-10-20 07:30,QR
```

### `GET /attendance/summary/daily`

| Query  | Type | Notes |
| ------ | ---- | ----- |
| `date` | date | default today (`Asia/Colombo`) |

`200` returns `DailySummary` for the current branch. On a tie, `peakHour` is the earliest hour.

### `GET /attendance/member-lookup`

Quick member search for the reception check-in panel.

| Query | Type   | Notes |
| ----- | ------ | ----- |
| `q`   | string | at least 2 characters (else 400, `fieldErrors` `q` / `TOO_SHORT`); name, `MEM-` number or phone |

No `X-Branch-Id` needed. `200` returns `MemberSummary[]` (at most 10, by last name, with
`phone`). On the backend this delegates to Member Records' public API, which leaves **archived
members out** for now. They are meant to be included, so staff see why they are denied, and
until Member Records allows that (Requests in `docs/contracts.md`) they can only be checked in,
and refused, by card.

### `GET /api/v1/me/attendance`

The signed-in member's own visits at every branch, newest check-in first. The shape and errors are
in [portal.md](portal.md#get-attendancepagesize). Only `MEMBER` (anyone else: `403 FORBIDDEN`). The
member always comes from the signed-in user, there is no `X-Branch-Id`, and `page` / `size` work
as above. A visit left open from an earlier day shows its automatic check-out (23:59:59 local).

## Dashboard metrics

Attendance supplies these numbers to `GET /api/v1/dashboards/{role}` (`DashboardMetricsProvider`),
for the branches of the dashboard's filter (all branches when there is none). Days are
`Asia/Colombo`.

| key              | Dashboard(s)     | Unit  | Label           | Definition |
| ---------------- | ---------------- | ----- | --------------- | ---------- |
| `checkins_today` | reception        | count | Check-ins today | Visits that started today; `previousValue` is yesterday's. The period is ignored |
| `occupancy_now`  | reception        | count | Inside now      | Open visits that started today; no `previousValue`. The period is ignored |
| `visits_period`  | owner, reception | count | Visits          | Visits that started in the period; `previousValue` is the previous period of equal length |

`checkins_by_hour` (the reception series) is not supplied yet: `DashboardMetric` has no series
(Requests in `docs/contracts.md`). `GET /summary/daily` has the same numbers per hour for one day.

## Development stand-ins (until auth and membership)

- **Caller**: until F5's `CurrentUser`, the role and branches come from `X-Dev-Role` and
  `X-Dev-Branch-Ids` (defaults `fitora.dev.role` / `fitora.dev.branch-ids`), and the gym from
  `X-Dev-Tenant-Id`, as in [tenant.md](tenant.md). A `MEMBER` names their member record with
  `X-Dev-Member-Id` (none: `403`). Never sent in production.
- **Decision**: until Member 3's `MembershipValidationApi`, every member who isn't archived gets
  `OK` with `membership: null`.
