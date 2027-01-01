# Trainer & PT API (Module 6)

> **Draft — M3-2/M3-4 backend must match.** The backend does not exist yet; the frontend
> (`frontend/src/features/training`) and its MSW mocks (`mocks.ts`) are built on this
> document. Change the document, the mocks and the backend in the same PR.

Owner: Member 3. Package `com.fitora.training`.

All paths are under `/api/v1`. Tenant comes from the JWT (`tid`); the current branch
from `X-Branch-Id`. A record of another tenant is always **404**.

## Conventions

| Topic   | Rule                                                                                                                                      |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| IDs     | UUID. A trainer is identified by their staff user id (`userId`, from auth)                                                                |
| Money   | JSON number with 2 decimals, LKR (same as `billing.md` and `memberships.md`). Backend `BigDecimal NUMERIC(12,2)`, `HALF_UP`               |
| Percent | JSON number, 0–100, up to 2 decimals                                                                                                      |
| Dates   | Business dates `YYYY-MM-DD` (`LocalDate`, Asia/Colombo); instants ISO-8601 UTC (`startAt`, `createdAt`). "Today" and "now" are in Colombo |
| Times   | Weekly times `HH:mm` (24 h, Asia/Colombo), on a 15-minute grid                                                                            |
| Paging  | `page` (zero-based), `size` (default 20, max 100); response `PageResponse<T>`                                                             |
| Errors  | RFC 7807 ProblemDetail with `code` and `fieldErrors[]`. 400 validation, 403 role, 404 not found, 409 conflict, 422 business rule          |

### Branch settings used here

Both come from the branch (Module 1, `BranchApi`; requested in `docs/contracts.md`):

| Setting             | Meaning                                                          | Default until tenant has it          |
| ------------------- | ---------------------------------------------------------------- | ------------------------------------ |
| `openingHours[]`    | `{ dayOfWeek, open, close }` per day; a missing day means closed | Mon–Sat 05:30–22:00, Sun 07:00–19:00 |
| `ptLateCancelHours` | Hours before `startAt` from which a cancel is a **late cancel**  | 12                                   |

### Package maths

```
validUntil     = validFrom + validityDays − 1          (validFrom is day 1)
sessionsUsed   = count(COMPLETED, NO_SHOW, LATE_CANCELLED)
upcomingBooked = count(BOOKED)                         (until completed or marked no-show)
balance        = sessionsTotal − sessionsUsed − upcomingBooked
subtotal       = price
taxAmount      = round(price × taxRatePercent / 100, 2)   HALF_UP
total          = subtotal + taxAmount
```

`CANCELLED` (in time) gives the session back; `LATE_CANCELLED` and `NO_SHOW` use it up.

| Package status | When (checked in this order)                                 |
| -------------- | ------------------------------------------------------------ |
| `EXHAUSTED`    | `sessionsUsed ≥ sessionsTotal`                               |
| `EXPIRED`      | `validUntil < today`                                         |
| `ACTIVE`       | Otherwise (also before `validFrom`; booking checks validity) |

### Session status

| Action     | Allowed from                     | When                           | Result                                        |
| ---------- | -------------------------------- | ------------------------------ | --------------------------------------------- |
| Book       | —                                | `startAt > now`                | `BOOKED`                                      |
| Reschedule | `BOOKED`                         | `now < startAt`                | `BOOKED` (new time / trainer / branch)        |
| Cancel     | `BOOKED`                         | `now < lateCancelAt`           | `CANCELLED` (session returned to the package) |
| Cancel     | `BOOKED`                         | `lateCancelAt ≤ now < startAt` | `LATE_CANCELLED` (session used up)            |
| Complete   | `BOOKED`                         | `now ≥ startAt`                | `COMPLETED`                                   |
| No-show    | `BOOKED`                         | `now ≥ startAt`                | `NO_SHOW`                                     |
| Notes      | `BOOKED`, `COMPLETED`, `NO_SHOW` | any time                       | unchanged                                     |

`lateCancelAt = startAt − ptLateCancelHours` (the boundary instant itself is **late**). Anything
outside this table is `422 INVALID_STATUS_TRANSITION`. Rescheduling is allowed up to `startAt`;
the UI warns when it happens inside the late-cancel window, but nothing is charged.

### Roles

| Endpoint group                                   | Roles                                            |
| ------------------------------------------------ | ------------------------------------------------ |
| Trainers: list, candidates                       | OWNER, RECEPTIONIST                              |
| Trainer: read                                    | OWNER, RECEPTIONIST, TRAINER (own)               |
| Trainer: create, delete                          | OWNER                                            |
| Trainer: edit, photo                             | OWNER; TRAINER own (not `branchIds`, `active`)   |
| Availability, leave: read                        | OWNER, RECEPTIONIST, TRAINER (own)               |
| Availability, leave: change                      | OWNER, TRAINER (own)                             |
| Packages: read                                   | OWNER, RECEPTIONIST, FINANCE                     |
| Packages: create, edit, archive, restore, delete | OWNER                                            |
| Sell a package; member packages                  | OWNER, RECEPTIONIST (FINANCE read)               |
| Free slots, calendar, session list and read      | OWNER, RECEPTIONIST, TRAINER (own)               |
| Book, reschedule, cancel                         | OWNER, RECEPTIONIST                              |
| Complete, no-show, notes                         | OWNER, RECEPTIONIST, TRAINER (own sessions)      |
| Member PT history                                | OWNER, RECEPTIONIST, TRAINER (own sessions only) |

"Own" = the trainer's `userId` is the caller's. A TRAINER asking for another trainer's data gets
`403 FORBIDDEN`. Lists filtered to a TRAINER return only their own rows.

## Types

```ts
type DayOfWeek =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";

interface Qualification {
  name: string; // 1–100
  issuer: string | null; // ≤ 100
  year: number | null; // 1950–this year
  expiryDate: string | null; // business date; null = no expiry
}

interface Trainer {
  userId: UUID; // staff user (role TRAINER); also the path id
  name: string; // from auth, read-only here
  email: string | null; // from auth
  phone: string | null; // from auth
  bio: string | null; // ≤ 1000
  photoUrl: string | null;
  qualifications: Qualification[]; // ≤ 20
  specialisations: string[]; // ≤ 10, each 1–40, distinct (case-insensitive)
  branchIds: UUID[]; // 1+ branches of the tenant
  branchNames: string[]; // same order as branchIds
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

interface TrainerSummary {
  userId: UUID;
  name: string;
  phone: string | null;
  photoUrl: string | null;
  specialisations: string[];
  branchIds: UUID[];
  branchNames: string[];
  active: boolean;
  onLeaveToday: boolean;
}

interface TrainerCandidate {
  userId: UUID;
  name: string;
  email: string | null;
  phone: string | null;
}

interface AvailabilitySlot {
  dayOfWeek: DayOfWeek;
  start: string;
  end: string;
  branchId: UUID;
}
interface OpeningHours {
  branchId: UUID;
  dayOfWeek: DayOfWeek;
  open: string;
  close: string;
}
interface TrainerAvailability {
  trainerId: UUID;
  slots: AvailabilitySlot[]; // sorted by day, start
  openingHours: OpeningHours[]; // of the trainer's branches (for the editor)
}

interface TrainerLeave {
  id: UUID;
  trainerId: UUID;
  fromDate: string;
  toDate: string; // inclusive
  reason: string; // 1–200
  createdAt: string;
}

interface PtPackage {
  id: UUID;
  name: string; // 1–100, unique per tenant (case-insensitive)
  description: string | null; // ≤ 500
  sessionCount: number; // integer 1–200
  validityDays: number; // integer 1–730
  sessionDurationMinutes: number; // 15–180, multiple of 15
  price: number; // ≥ 0, 2 decimals
  taxRatePercent: number; // 0–100, 2 decimals
  active: boolean;
  soldCount: number;
  createdAt: string;
  updatedAt: string;
}

interface PtPackageSnapshot {
  packageId: UUID;
  name: string;
  sessionCount: number;
  validityDays: number;
  sessionDurationMinutes: number;
  price: number;
  taxRatePercent: number;
}

interface MemberRef {
  id: UUID;
  memberNumber: string;
  fullName: string;
}

interface MemberPtPackage {
  id: UUID;
  member: MemberRef;
  package: PtPackageSnapshot; // as sold; later package edits do not change it
  branchId: UUID;
  branchName: string; // selling branch
  sessionsTotal: number; // = package.sessionCount
  sessionsUsed: number;
  upcomingBooked: number;
  balance: number;
  validFrom: string;
  validUntil: string;
  status: "ACTIVE" | "EXHAUSTED" | "EXPIRED";
  subtotal: number;
  taxAmount: number;
  total: number;
  invoiceId: UUID | null;
  invoiceNumber: string | null;
  soldAt: string;
  soldByName: string;
}

interface PtSession {
  id: UUID;
  trainerId: UUID;
  trainerName: string;
  member: MemberRef;
  memberPtPackageId: UUID;
  packageName: string;
  branchId: UUID;
  branchName: string;
  startAt: string;
  endAt: string; // endAt = startAt + package.sessionDurationMinutes
  status: "BOOKED" | "COMPLETED" | "CANCELLED" | "LATE_CANCELLED" | "NO_SHOW";
  lateCancelAt: string; // startAt − branch ptLateCancelHours
  cancelReason: string | null;
  cancelledAt: string | null;
  trainerNotes: string | null; // ≤ 2000
  createdAt: string;
  updatedAt: string;
}

interface FreeSlots {
  trainerId: UUID;
  date: string;
  branchId: UUID;
  durationMinutes: number;
  slots: { startAt: string; endAt: string }[];
  reason: "ON_LEAVE" | "NO_AVAILABILITY" | "TRAINER_INACTIVE" | null; // set when there is nothing to offer that day
}

interface TrainerCalendar {
  trainerId: UUID;
  from: string;
  to: string;
  sessions: PtSession[]; // every status, startAt (Colombo date) in [from, to], by startAt
  availability: AvailabilitySlot[];
  leave: TrainerLeave[]; // overlapping [from, to]
}
```

## Trainers — `/trainers`

| Endpoint                                         | Body / query                                                                   | Response                                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `GET /trainers?search&branchId&active&page&size` | `search`: name, phone or specialisation; `active`: `true`/`false` (omit = all) | `PageResponse<TrainerSummary>` sorted by `name`                                             |
| `GET /trainers/candidates`                       | —                                                                              | `TrainerCandidate[]`: ACTIVE staff users with role TRAINER and no trainer profile, by name  |
| `GET /trainers/{userId}`                         | —                                                                              | `Trainer`. `404 TRAINER_NOT_FOUND`                                                          |
| `POST /trainers`                                 | `{ userId, bio, qualifications, specialisations, branchIds, active? }`         | `201 Trainer`. `422 TRAINER_USER_NOT_ELIGIBLE`, `409 TRAINER_PROFILE_EXISTS`                |
| `PUT /trainers/{userId}`                         | `{ bio, qualifications, specialisations, branchIds, active }`                  | `200 Trainer`. `409 TRAINER_HAS_BOOKINGS`                                                   |
| `PUT /trainers/{userId}/photo`                   | multipart `file` (JPEG/PNG/WebP, ≤ 2 MB)                                       | `200 { photoUrl }`. `400 UNSUPPORTED_FILE_TYPE`, `413 FILE_TOO_LARGE`                       |
| `DELETE /trainers/{userId}/photo`                | —                                                                              | `204`                                                                                       |
| `DELETE /trainers/{userId}`                      | —                                                                              | `204` (profile only; the staff user stays). `409 TRAINER_IN_USE` once they have any session |

- `branchIds` must be 1+ distinct branches of the tenant (`400 VALIDATION_FAILED`, field
  `branchIds`, code `UNKNOWN_BRANCH`).
- `PUT`: deactivating, or removing a branch, while the trainer has future `BOOKED` sessions (at that
  branch) is `409 TRAINER_HAS_BOOKINGS`. Removing a branch drops its availability slots.
- A TRAINER editing their own profile must send `branchIds` and `active` unchanged (else `403`).
- **Assigned members** come from the members API: `GET /members?trainerId={userId}` and
  `PUT /members/{id}/trainer` (`members.md`).

### Availability — `/trainers/{userId}/availability`

| Endpoint | Body                                                            | Response                  |
| -------- | --------------------------------------------------------------- | ------------------------- |
| `GET`    | —                                                               | `TrainerAvailability`     |
| `PUT`    | `{ slots: AvailabilitySlot[] }` (replaces the whole week, ≤ 50) | `200 TrainerAvailability` |

| Rule                                                                                   | Error                                                                     |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `dayOfWeek`, `start`, `end` (`HH:mm`, 15-min grid), `branchId` required; `end > start` | `400 VALIDATION_FAILED` (`slots[i].start` …)                              |
| `branchId` is one of the trainer's branches                                            | `422 TRAINER_NOT_AT_BRANCH` (`fieldErrors`: `slots[i].branchId`)          |
| No two slots on the same day overlap (any branch; touching is fine)                    | `422 AVAILABILITY_OVERLAP` (`fieldErrors`: `slots[i]` for the later slot) |
| Slot inside the branch's opening hours that day                                        | `422 OUTSIDE_OPENING_HOURS` (`fieldErrors`: `slots[i]`)                   |

Existing bookings are not touched by an availability change.

### Leave — `/trainers/{userId}/leave`

| Endpoint            | Body / query                    | Response                       |
| ------------------- | ------------------------------- | ------------------------------ |
| `GET ?from&to`      | optional dates (overlap filter) | `TrainerLeave[]` by `fromDate` |
| `POST`              | `{ fromDate, toDate, reason }`  | `201 TrainerLeave`             |
| `DELETE /{leaveId}` | —                               | `204`. `404 LEAVE_NOT_FOUND`   |

| Rule                                                                                    | Error                    |
| --------------------------------------------------------------------------------------- | ------------------------ |
| Dates required, `toDate ≥ fromDate`, `fromDate ≥ today`, ≤ 90 days long; `reason` 1–200 | `400 VALIDATION_FAILED`  |
| No overlap with the trainer's other leave                                               | `409 LEAVE_OVERLAP`      |
| No `BOOKED` session of the trainer on those days (reschedule them first)                | `409 LEAVE_HAS_BOOKINGS` |

## Packages — `/pt-packages`

| Endpoint                                   | Body / query                                            | Response                                                              |
| ------------------------------------------ | ------------------------------------------------------- | --------------------------------------------------------------------- |
| `GET /pt-packages?search&active&page&size` | `active`: `true` (default), `false` or `ALL`            | `PageResponse<PtPackage>` sorted by `name`                            |
| `GET /pt-packages/{id}`                    | —                                                       | `PtPackage`. `404 PACKAGE_NOT_FOUND`                                  |
| `POST /pt-packages`                        | `PtPackageRequest` (the editable fields of `PtPackage`) | `201 PtPackage`. `409 PACKAGE_NAME_TAKEN`                             |
| `PUT /pt-packages/{id}`                    | `PtPackageRequest`                                      | `200`. `409 PACKAGE_NAME_TAKEN`, `422 PACKAGE_ARCHIVED`               |
| `POST /pt-packages/{id}/archive`           | —                                                       | `200 PtPackage` (`active: false`; already sold packages keep working) |
| `POST /pt-packages/{id}/restore`           | —                                                       | `200 PtPackage` (`active: true`)                                      |
| `DELETE /pt-packages/{id}`                 | —                                                       | `204`. `409 PACKAGE_IN_USE` once sold (archive it instead)            |

Field rules are in [Types](#types) (`400 VALIDATION_FAILED`).

## Member packages

### `POST /member-pt-packages` — sell

Body `{ memberId, packageId, validFrom }`; selling branch from `X-Branch-Id`. Creates a
`PT_PACKAGE` invoice for `total` through billing's `InvoiceApi` (paid with billing's
`RecordPaymentDialog` afterwards; `invoiceId: null` when `total` is 0). `201 MemberPtPackage`.

| Rule                                                                    | Error                    |
| ----------------------------------------------------------------------- | ------------------------ |
| `memberId`, `packageId`, `validFrom` required; `validFrom ≤ today + 90` | `400 VALIDATION_FAILED`  |
| `X-Branch-Id` is a branch of the tenant                                 | `400 BRANCH_REQUIRED`    |
| Member exists                                                           | `404 MEMBER_NOT_FOUND`   |
| Member not `ARCHIVED`                                                   | `422 MEMBER_ARCHIVED`    |
| Package exists                                                          | `404 PACKAGE_NOT_FOUND`  |
| Package active                                                          | `422 PACKAGE_ARCHIVED`   |
| `validFrom ≥ today`                                                     | `422 START_DATE_IN_PAST` |

| Endpoint                                     | Response                                                                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `GET /member-pt-packages/{id}`               | `MemberPtPackage`. `404 MEMBER_PT_PACKAGE_NOT_FOUND`                                                                               |
| `GET /members/{memberId}/pt-packages?status` | `MemberPtPackage[]`: `ACTIVE` first (earliest `validUntil` first), then the rest, newest `validFrom` first. `404 MEMBER_NOT_FOUND` |

## Sessions

### `GET /trainers/{userId}/free-slots?date&duration&branchId&memberId&excludeSessionId`

`date` (business date), `duration` (minutes, 15–180, multiple of 15) and `branchId` required;
`memberId` and `excludeSessionId` optional. `200 FreeSlots`. Slots start on the 15-minute grid
and are:

- inside one of the trainer's availability slots for that weekday **at that branch**, and inside the
  branch's opening hours;
- after now;
- clear of the trainer's `BOOKED` sessions (any branch) and, with `memberId`, of the member's.

`excludeSessionId` (for rescheduling) leaves that session out of both busy lists, so its own time and
overlapping starts can be offered. It applies **only if** the session exists in the caller's tenant,
is `BOOKED` and belongs to this trainer; otherwise the parameter is ignored (no error, no effect).

A day on leave gives `slots: []`, `reason: "ON_LEAVE"`; no availability that day
`"NO_AVAILABILITY"`; an inactive trainer `"TRAINER_INACTIVE"`.

### `POST /pt-sessions` — book

Body `{ memberPtPackageId, trainerId, branchId, startAt }`. `endAt` is `startAt` plus the package's
`sessionDurationMinutes`. `201 PtSession`. Checks run **in this order**, the first failure wins:

| #   | Rule                                                                            | Error                                                                      |
| --- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1   | Fields present; `startAt` an instant on the 15-minute grid                      | `400 VALIDATION_FAILED`                                                    |
| 2   | Package, trainer, branch exist in the tenant                                    | `404 MEMBER_PT_PACKAGE_NOT_FOUND`, `TRAINER_NOT_FOUND`, `BRANCH_NOT_FOUND` |
| 3   | Trainer active and works at `branchId`                                          | `422 TRAINER_INACTIVE`, `TRAINER_NOT_AT_BRANCH`                            |
| 4   | Package status not `EXHAUSTED`, and `balance ≥ 1`                               | `422 PACKAGE_EXHAUSTED`                                                    |
| 5   | Package status not `EXPIRED`                                                    | `422 PACKAGE_EXPIRED`                                                      |
| 6   | Session's Colombo date within `validFrom … validUntil`                          | `422 OUTSIDE_PACKAGE_VALIDITY`                                             |
| 7   | `startAt > now`                                                                 | `422 START_IN_PAST`                                                        |
| 8   | Trainer not on leave that day                                                   | `422 TRAINER_ON_LEAVE`                                                     |
| 9   | Whole session inside one availability slot at that branch and the opening hours | `422 OUTSIDE_AVAILABILITY`                                                 |
| 10  | No other `BOOKED` session of the trainer overlaps                               | `409 TRAINER_SLOT_TAKEN`                                                   |
| 11  | No other `BOOKED` session of the member overlaps (any trainer)                  | `409 MEMBER_SLOT_TAKEN`                                                    |

### Other session endpoints

| Endpoint                                                                | Body                                       | Response / errors                                                                                                                       |
| ----------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /pt-sessions?trainerId&memberId&branchId&status&from&to&page&size` | `from`/`to`: Colombo dates of `startAt`    | `PageResponse<PtSession>` by `startAt`                                                                                                  |
| `GET /pt-sessions/{id}`                                                 | —                                          | `PtSession`. `404 SESSION_NOT_FOUND`                                                                                                    |
| `POST /pt-sessions/{id}/reschedule`                                     | `{ startAt, trainerId?, branchId? }`       | `200 PtSession`. Checks 1–3 and 6–11 of booking (the session itself ignored); not `BOOKED` or started → `422 INVALID_STATUS_TRANSITION` |
| `POST /pt-sessions/{id}/cancel`                                         | `{ reason }` (1–200)                       | `200 PtSession` (`CANCELLED` or `LATE_CANCELLED`, see [Session status](#session-status))                                                |
| `POST /pt-sessions/{id}/complete`                                       | `{ trainerNotes? }`                        | `200 PtSession` (`COMPLETED`)                                                                                                           |
| `POST /pt-sessions/{id}/no-show`                                        | —                                          | `200 PtSession` (`NO_SHOW`)                                                                                                             |
| `PUT /pt-sessions/{id}/notes`                                           | `{ trainerNotes }` (≤ 2000, `null` clears) | `200 PtSession`                                                                                                                         |
| `GET /trainers/{userId}/calendar?from&to`                               | dates, `to ≥ from`, ≤ 42 days              | `200 TrainerCalendar`                                                                                                                   |
| `GET /members/{memberId}/pt-sessions?status&page&size`                  | —                                          | `PageResponse<PtSession>`, newest `startAt` first (member PT history)                                                                   |

## Error code index

| Code                          | Status | When                                                             |
| ----------------------------- | ------ | ---------------------------------------------------------------- |
| `VALIDATION_FAILED`           | 400    | Field rules above (`fieldErrors[]`)                              |
| `BRANCH_REQUIRED`             | 400    | Missing or foreign `X-Branch-Id` on sell                         |
| `UNSUPPORTED_FILE_TYPE`       | 400    | Photo is not JPEG/PNG/WebP                                       |
| `FORBIDDEN`                   | 403    | Role not allowed, or a TRAINER acting on another trainer         |
| `TRAINER_NOT_FOUND`           | 404    | Unknown trainer profile                                          |
| `LEAVE_NOT_FOUND`             | 404    | Unknown leave                                                    |
| `PACKAGE_NOT_FOUND`           | 404    | Unknown package                                                  |
| `MEMBER_PT_PACKAGE_NOT_FOUND` | 404    | Unknown member package                                           |
| `SESSION_NOT_FOUND`           | 404    | Unknown session                                                  |
| `MEMBER_NOT_FOUND`            | 404    | Unknown member                                                   |
| `BRANCH_NOT_FOUND`            | 404    | `branchId` not a branch of the tenant                            |
| `TRAINER_SLOT_TAKEN`          | 409    | The trainer has another booked session then                      |
| `MEMBER_SLOT_TAKEN`           | 409    | The member has another booked session then                       |
| `TRAINER_PROFILE_EXISTS`      | 409    | `POST /trainers` for a user who already has a profile            |
| `TRAINER_HAS_BOOKINGS`        | 409    | Deactivating / removing a branch with future bookings            |
| `TRAINER_IN_USE`              | 409    | Deleting a trainer who has sessions                              |
| `LEAVE_OVERLAP`               | 409    | Leave overlaps other leave                                       |
| `LEAVE_HAS_BOOKINGS`          | 409    | Leave covers booked sessions                                     |
| `PACKAGE_NAME_TAKEN`          | 409    | Duplicate package name                                           |
| `PACKAGE_IN_USE`              | 409    | Deleting a sold package                                          |
| `FILE_TOO_LARGE`              | 413    | Photo over 2 MB                                                  |
| `TRAINER_USER_NOT_ELIGIBLE`   | 422    | User is not an active TRAINER staff user of the tenant           |
| `TRAINER_INACTIVE`            | 422    | Booking with an inactive trainer                                 |
| `TRAINER_NOT_AT_BRANCH`       | 422    | Availability or booking at a branch the trainer does not work at |
| `AVAILABILITY_OVERLAP`        | 422    | Two availability slots overlap on a day                          |
| `OUTSIDE_OPENING_HOURS`       | 422    | Availability slot outside the branch's opening hours             |
| `OUTSIDE_AVAILABILITY`        | 422    | Session not inside the trainer's availability                    |
| `TRAINER_ON_LEAVE`            | 422    | Session on a day the trainer is on leave                         |
| `PACKAGE_EXHAUSTED`           | 422    | No sessions left (used or already booked)                        |
| `PACKAGE_EXPIRED`             | 422    | Package `EXPIRED`                                                |
| `OUTSIDE_PACKAGE_VALIDITY`    | 422    | Session date before `validFrom` or after `validUntil`            |
| `START_IN_PAST`               | 422    | Booking or rescheduling to a time that has passed                |
| `START_DATE_IN_PAST`          | 422    | Selling with `validFrom < today`                                 |
| `MEMBER_ARCHIVED`             | 422    | Selling to an archived member                                    |
| `PACKAGE_ARCHIVED`            | 422    | Selling or editing an archived package                           |
| `INVALID_STATUS_TRANSITION`   | 422    | Action not allowed from the session's status or time             |

## Provided to other modules

| What                                                                                                        | For                                                 |
| ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `GET /trainers` readable by RECEPTIONIST                                                                    | Member 2: assigning a trainer on the member profile |
| `TrainerApi.listActive(): List<TrainerSummary>`                                                             | Member 4: class instructors                         |
| `TrainerApi.isAvailable(trainerId, date, start, end, branchId): boolean` (availability, leave, PT bookings) | Member 4: class instructors                         |
| PT sessions on the member profile "PT & Classes" tab (order 30, shared with classes)                        | Member profile                                      |
| `PT_SESSION_UPCOMING` reminders (`pt-session:{sessionId}`)                                                  | Notifications                                       |

## Consumed from other modules

| What                                                                        | From                | Status                                                      |
| --------------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------- |
| `openingHours`, `ptLateCancelHours` on the branch (`BranchApi`)             | Module 1 (Member 1) | Requested in `docs/contracts.md`; defaults above until then |
| Staff users with role TRAINER: name, email, phone (`UserApi`)               | Module 3 (Member 2) | Backend TBD                                                 |
| `GET /members/{id}`, `GET /members?trainerId`, member picker                | Module 4 (Member 2) | Available in mocks                                          |
| Billing `InvoiceApi` — create a `PT_PACKAGE` invoice, `RecordPaymentDialog` | Module 7 (Member 4) | Backend TBD. Mocks: see below                               |

### Known mock-only limitations

- Every branch uses the default opening hours and the 12-hour late-cancel window above.
- The training mock creates the invoice with a nested `POST /api/v1/invoices`, which billing's mock
  records as `source: "SERVICE"` until it accepts `sourceType: PT_PACKAGE` (requested in
  `docs/contracts.md`). For a member billing's mock does not know, `invoiceId` is `null`.
- Trainer names, emails and phones are seeded in the training mock (no auth user lookup).
- The members mock's assign-trainer endpoint only accepts Kasun (and rejects Chamari as inactive);
  the other seeded trainers are requested in `docs/contracts.md`.
