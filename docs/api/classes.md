# Group Classes & Waitlist API (Module 8)

Owner: Member 4. Package `com.fitora.classes`. Frontend: `frontend/src/features/classes`
(mocks in `mocks.ts` follow this document; change both in the same PR).

All paths are under `/api/v1`. Tenant comes from the JWT (`tid`); the current branch
from `X-Branch-Id`. A record of another tenant is always **404**.

## Conventions

| Topic    | Rule                                                                                                                       |
| -------- | -------------------------------------------------------------------------------------------------------------------------- |
| IDs      | UUID                                                                                                                       |
| Dates    | Business dates `YYYY-MM-DD` and times `HH:mm` are Asia/Colombo wall-clock; instants ISO-8601 UTC (`startsAt`, `bookedAt`). |
| Weekdays | ISO numbers, `1` = Monday … `7` = Sunday.                                                                                  |
| Paging   | `page` (zero-based), `size` (default 20, max 500), `sort`; response `PageResponse<T>`.                                     |
| Errors   | RFC 7807 ProblemDetail with `code` and `fieldErrors[]`. 400 validation, 404 not found, 409 conflict, 422 business rule.    |
| Branch   | Rooms, schedules and sessions belong to a branch. Missing or foreign `X-Branch-Id` → `400 BRANCH_REQUIRED`.                |
| Colours  | A class type's `color` is a palette key, not a hex value; the UI maps it to design tokens.                                 |

### Capacity and waitlist

- `capacity` of a session ≤ its room's `capacity`.
- `bookedCount` counts `BOOKED` + `ATTENDED` + `NO_SHOW`; `spotsLeft = max(capacity − bookedCount, 0)`;
  `waitlistCount` counts `WAITLISTED`.
- Booking a session with `spotsLeft > 0` → `BOOKED`. Otherwise → `WAITLISTED` with
  `waitlistPosition = waitlistCount + 1`.
- Cancelling a `BOOKED` booking promotes waitlist **#1** to `BOOKED` (`waitlistPosition: null`)
  and moves everyone else up one place. Cancelling a `WAITLISTED` booking moves the people
  behind it up one place. All in one transaction.
- Cancelling a class cancels every `BOOKED` and `WAITLISTED` booking of that session.

### Session status

`SCHEDULED` → `CANCELLED` (by staff, with a reason) or `COMPLETED` (automatically once the
session has ended). Bookings are only taken while the session is `SCHEDULED` and has not started.

### Eligibility

Booking runs two checks, in this order. A failure is a `422` whose `code` is the reason.

**1. Membership access (Module 5, Member 3).** Classes calls
`MembershipValidationApi.checkAccess(memberId, branchId, at)` with the session's branch and
`at = startsAt`, and returns Member 3's reason code unchanged:

| Code                   | Meaning                                                  |
| ---------------------- | -------------------------------------------------------- |
| `NO_MEMBERSHIP`        | The member has no membership                             |
| `NOT_STARTED`          | The membership starts after the session date             |
| `EXPIRED`              | The membership ended before the session date             |
| `FROZEN`               | The membership is frozen on the session date             |
| `CANCELLED`            | The membership has been cancelled                        |
| `BRANCH_NOT_ALLOWED`   | The plan does not cover the session's branch             |
| `OUTSIDE_ALLOWED_TIME` | The plan's access hours do not include the session start |
| `MEMBER_ARCHIVED`      | The member is archived                                   |

**2. Classes in the plan (Module 8).** Only when access is OK: classes reads the active
plan's `includesClasses` flag. This code is owned by the classes module, not Module 5:

| Code                   | Meaning                                          |
| ---------------------- | ------------------------------------------------ |
| `CLASSES_NOT_INCLUDED` | The member's plan does not include group classes |

### Roles

| Endpoint group                                                      | Roles                        |
| ------------------------------------------------------------------- | ---------------------------- |
| Read rooms, class types, instructors, schedules, sessions, bookings | OWNER, RECEPTIONIST, TRAINER |
| Create/edit rooms and class types                                   | OWNER                        |
| Create schedules, cancel a class                                    | OWNER                        |
| Book a member, cancel a booking                                     | OWNER, RECEPTIONIST          |
| Mark attended / no-show                                             | OWNER, RECEPTIONIST, TRAINER |
| `GET /members/{memberId}/class-bookings`                            | OWNER, RECEPTIONIST          |

Other roles get **403**. `TODO(contracts)`: confirm with Module 3 when backend auth exists.
`/me/classes` (MEMBER self-service) is out of scope here and will be specified separately.

### Dependencies

| Needed from         | What                                                                                                       | Until then                      |
| ------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Module 5 (Member 3) | `MembershipValidationApi.checkAccess(memberId, branchId, at)` and the active plan's `includesClasses` flag | Mocked per member in `mocks.ts` |
| Module 6 (Member 3) | `TrainerApi.listActive()` (instructors) and `isAvailable(trainerId, date, start, end)`                     | `GET /classes/instructors` stub |
| Module 4 (Member 2) | `GET /members?search` for the member picker                                                                | Served by the members feature   |

## Types

```ts
type ClassColor =
  "BRAND" | "INFO" | "SUCCESS" | "WARNING" | "DANGER" | "NEUTRAL";
type Recurrence = "WEEKLY" | "ONCE";
type SessionStatus = "SCHEDULED" | "CANCELLED" | "COMPLETED";
type BookingStatus =
  "BOOKED" | "WAITLISTED" | "CANCELLED" | "ATTENDED" | "NO_SHOW";

interface MemberRef {
  id: UUID;
  memberNumber: string;
  fullName: string;
}

interface Room {
  id: UUID;
  branchId: UUID;
  branchName: string;
  name: string;
  capacity: number; // 1–500
  active: boolean;
}

interface ClassType {
  id: UUID;
  name: string;
  description: string | null;
  color: ClassColor;
  defaultDurationMinutes: number; // 15–240
  defaultCapacity: number; // 1–500
  active: boolean;
}

interface Instructor {
  id: UUID;
  fullName: string;
}

interface ClassTypeRef {
  id: UUID;
  name: string;
  color: ClassColor;
}
interface RoomRef {
  id: UUID;
  name: string;
}

interface ClassSchedule {
  id: UUID;
  branchId: UUID;
  classType: ClassTypeRef;
  room: RoomRef;
  instructor: Instructor;
  recurrence: Recurrence;
  daysOfWeek: number[]; // WEEKLY only, e.g. [1, 3, 5]; [] for ONCE
  startDate: string; // ONCE: the class date
  endDate: string | null; // WEEKLY only; null for ONCE
  startTime: string; // "18:00"
  durationMinutes: number;
  capacity: number;
  sessionCount: number;
}

interface ClassSession {
  id: UUID;
  scheduleId: UUID;
  branchId: UUID;
  branchName: string;
  classType: ClassTypeRef;
  room: RoomRef;
  instructor: Instructor;
  date: string; // "2026-10-29"
  startTime: string; // "18:00"
  endTime: string; // "18:45"; "00:00" when it ends at midnight
  startsAt: string; // UTC instant
  capacity: number;
  bookedCount: number;
  spotsLeft: number;
  waitlistCount: number;
  status: SessionStatus;
  cancelReason: string | null;
}

interface SessionRef {
  id: UUID;
  classTypeName: string;
  date: string;
  startTime: string;
  branchName: string;
  status: SessionStatus;
}

interface ClassBooking {
  id: UUID;
  session: SessionRef;
  member: MemberRef;
  status: BookingStatus;
  waitlistPosition: number | null; // 1-based, WAITLISTED only
  bookedAt: string;
  cancelledAt: string | null;
}

interface CancelBookingResult {
  cancelled: ClassBooking;
  promoted: ClassBooking | null; // waitlist #1 that got the spot
}
```

## Rooms (current branch)

### `GET /classes/rooms`

Query: `search` (name), `active` (`true`/`false`), `page`, `size`. Sorted by `name`.
`200` → `PageResponse<Room>`.

### `POST /classes/rooms` · `PUT /classes/rooms/{id}`

```json
{ "name": "Studio A", "capacity": 20, "active": true }
```

| Field      | Rule                                    |
| ---------- | --------------------------------------- |
| `name`     | required, ≤ 60 chars, unique per branch |
| `capacity` | integer 1–500                           |
| `active`   | boolean (POST defaults to `true`)       |

`201`/`200` → `Room`. `400 VALIDATION_FAILED`; duplicate name → `409 ROOM_NAME_TAKEN`;
`404 ROOM_NOT_FOUND`. Existing sessions keep their capacity when the room changes.
Audited: `CLASS_ROOM_CREATED`, `CLASS_ROOM_UPDATED`.

## Class types (tenant-wide)

### `GET /classes/types`

Query: `search` (name), `active`, `page`, `size`. Sorted by `name`. `200` → `PageResponse<ClassType>`.

### `POST /classes/types` · `PUT /classes/types/{id}`

```json
{
  "name": "Yoga",
  "description": "Mobility and breathing",
  "color": "SUCCESS",
  "defaultDurationMinutes": 60,
  "defaultCapacity": 20,
  "active": true
}
```

| Field                    | Rule                                    |
| ------------------------ | --------------------------------------- |
| `name`                   | required, ≤ 60 chars, unique per tenant |
| `description`            | ≤ 500 chars                             |
| `color`                  | one of `ClassColor`                     |
| `defaultDurationMinutes` | integer 15–240                          |
| `defaultCapacity`        | integer 1–500                           |

`201`/`200` → `ClassType`. `400 VALIDATION_FAILED`; `409 CLASS_TYPE_NAME_TAKEN`; `404 CLASS_TYPE_NOT_FOUND`.
An inactive type keeps its existing sessions but cannot be scheduled again.
Audited: `CLASS_TYPE_CREATED`, `CLASS_TYPE_UPDATED`.

## Instructors

### `GET /classes/instructors`

`200` → `Instructor[]` (active trainers of the tenant, sorted by name).
`TODO(contracts)`: served from Module 6 `TrainerApi` once it exists.

## Schedules (current branch)

### `GET /classes/schedules`

Query: `page`, `size`. `200` → `PageResponse<ClassSchedule>`.

### `POST /classes/schedules`

Weekly recurrence:

```json
{
  "classTypeId": "…",
  "roomId": "…",
  "instructorId": "…",
  "recurrence": "WEEKLY",
  "daysOfWeek": [1, 3, 5],
  "startDate": "2026-11-02",
  "endDate": "2026-12-20",
  "startTime": "06:30",
  "durationMinutes": 60,
  "capacity": 20
}
```

One-time: `"recurrence": "ONCE"`, `"daysOfWeek": []`, `"startDate"` = the class date, `"endDate": null`.

| Field             | Rule                                                                |
| ----------------- | ------------------------------------------------------------------- |
| `classTypeId`     | required; inactive → `422 TYPE_INACTIVE`                            |
| `roomId`          | required, in the current branch; inactive → `422 ROOM_INACTIVE`     |
| `instructorId`    | required                                                            |
| `daysOfWeek`      | WEEKLY: 1–7 distinct values in 1..7                                 |
| `startDate`       | required, not before today                                          |
| `endDate`         | WEEKLY: required, ≥ `startDate`, at most 12 weeks after `startDate` |
| `startTime`       | required `HH:mm`                                                    |
| `durationMinutes` | integer 15–240; `startTime` + duration must not run past midnight   |
| `capacity`        | integer ≥ 1; > room capacity → `422 CAPACITY_EXCEEDS_ROOM`          |

A class must not run past midnight; ending exactly at 24:00 is allowed (`endTime` is then `"00:00"`).
Otherwise `400 VALIDATION_FAILED` with a field error on `durationMinutes`.

Sessions are generated for every matching date from `startDate` to `endDate` (WEEKLY) or
the single date (ONCE). A schedule that produces no session → `422 NO_SESSIONS`.
`201` → `ClassSchedule`. Audited: `CLASS_SCHEDULE_CREATED`.

## Sessions (current branch)

### `GET /classes/sessions`

Query: `from`, `to` (dates, inclusive; required), `classTypeId`, `instructorId`, `roomId`,
`status`, `search` (class type or instructor name), `page`, `size`.
Sorted by `date,startTime`. `200` → `PageResponse<ClassSession>`.

### `GET /classes/sessions/{id}`

`200` → `ClassSession`. `404 SESSION_NOT_FOUND`.

### `POST /classes/sessions/{id}/cancel` — cancel class

```json
{ "reason": "Instructor unwell" }
```

`reason` required, ≤ 200 chars. Only a `SCHEDULED` session that has not started
(otherwise `422 SESSION_NOT_OPEN`). `200` → `ClassSession` (`status: "CANCELLED"`).
All active bookings become `CANCELLED`. Audited: `CLASS_SESSION_CANCELLED`.

## Bookings

### `GET /classes/sessions/{id}/bookings`

`200` → `ClassBooking[]`: every booking of the session, `BOOKED`/`ATTENDED`/`NO_SHOW` first
(by `bookedAt`), then `WAITLISTED` (by `waitlistPosition`), then `CANCELLED`.

### `POST /classes/sessions/{id}/bookings` — book a member

```json
{ "memberId": "…" }
```

`201` → `ClassBooking` with `status` `BOOKED`, or `WAITLISTED` and a `waitlistPosition`.

| Rule                                                    | Error                   |
| ------------------------------------------------------- | ----------------------- |
| `memberId` required                                     | `400 VALIDATION_FAILED` |
| Unknown member (or another tenant's)                    | `404 MEMBER_NOT_FOUND`  |
| Session cancelled                                       | `422 SESSION_CANCELLED` |
| Session started or completed                            | `422 SESSION_NOT_OPEN`  |
| Member already has a BOOKED/WAITLISTED/ATTENDED booking | `409 ALREADY_BOOKED`    |
| Eligibility (see above)                                 | `422 <reason code>`     |

Audited: `CLASS_BOOKED`.

### `POST /classes/bookings/{id}/cancel`

No body. Only `BOOKED` or `WAITLISTED` bookings of a session that has not started
(`422 BOOKING_NOT_CANCELLABLE` / `422 SESSION_NOT_OPEN`). `200` → `CancelBookingResult`.
`404 BOOKING_NOT_FOUND`. Audited: `CLASS_BOOKING_CANCELLED` (and `CLASS_WAITLIST_PROMOTED`).

### `POST /classes/bookings/{id}/attendance`

```json
{ "status": "ATTENDED" }
```

`status` is `ATTENDED` or `NO_SHOW`. Allowed for `BOOKED`, `ATTENDED` and `NO_SHOW` bookings
(to correct a mark) → otherwise `422 BOOKING_NOT_ACTIVE`; session cancelled →
`422 SESSION_CANCELLED`; session date after today → `422 ATTENDANCE_TOO_EARLY`.
`200` → `ClassBooking`. Audited: `CLASS_ATTENDANCE_MARKED`.

### `GET /members/{memberId}/class-bookings`

Query: `page`, `size`. Sorted by session `date,startTime` descending; all branches.
`200` → `PageResponse<ClassBooking>`. `404 MEMBER_NOT_FOUND`.
