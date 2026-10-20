# Fitora module contracts

The single source of truth for how modules talk to each other. A module may use
another module **only** through that module's `api` package (public interfaces
and DTO records) or the events it publishes. Never inject another module's
repository or service.

Backend packages are `com.fitora.<module>`. Each module has `api/`, `domain/`,
`repository/`, `service/`, `web/` and `events/`.

## Modules

| #  | Module             | Package(s)             | Owner    | Public API (`api/`)                                   | Events published |
| -- | ------------------ | ---------------------- | -------- | ----------------------------------------------------- | ---------------- |
| —  | Shared utilities   | `common`               | Member 5 | `TenantScopedEntity`, `TenantContext`, `PageResponse<T>`, `BusinessRuleException`, `SequenceService`, `AuditService`, `Clock` | — |
| 1  | Tenant & Branch    | `tenant`               | Member 1 | TBD                                                   | TBD              |
| 2  | CRM                | `crm`                  | Member 1 | TBD                                                   | TBD              |
| 3  | Auth & Access      | `auth`                 | Member 2 | `Roles`, `CurrentUser`                                | TBD              |
| 4  | Member Records     | `member`               | Member 2 | TBD                                                   | TBD              |
| 5  | Membership         | `membership`           | Member 3 | TBD                                                   | TBD              |
| 6  | Trainer & PT       | `training`             | Member 3 | TBD                                                   | TBD              |
| 7  | Billing            | `billing`              | Member 4 | TBD                                                   | TBD              |
| 8  | Classes            | `classes`              | Member 4 | TBD                                                   | TBD              |
| 9  | Attendance         | `attendance`           | Member 5 | TBD                                                   | TBD              |
| 10 | Portal & Notifications | `portal`, `notification` | Member 5 | `NotificationApi`                                 | TBD              |
| —  | Reporting          | `reporting`            | Member 1 (backend), Member 5 (UI framework) | `DashboardMetricsProvider`, `DashboardService` | — |

## Cross-module extension points

| Contract                   | Owned by       | Implemented by           | Purpose |
| -------------------------- | -------------- | ------------------------ | ------- |
| `DashboardMetricsProvider` | reporting      | every module             | Each module supplies its own dashboard numbers. Keys listed under [Metrics keys](#metrics-keys). |
| `ReminderRule`             | notification   | every module             | Each module defines its own reminders; `NotificationApi` delivers them. Rules listed under [Reminder rules](#reminder-rules). |
| `NotificationApi`          | notification   | —                        | Delivers notifications and reminders. |
| `SequenceService`          | common         | —                        | Readable numbers (`MEM-`, `INV-`, `RCPT-`). |
| `AuditService.record(...)` | common         | —                        | Audit trail for important actions. |

## Member self-service endpoints (`/api/v1/me/...`)

`memberId` always comes from `CurrentUser`, never from the URL.

| Endpoint            | Owner    |
| ------------------- | -------- |
| `/me/profile`       | Member 2 |
| `/me/membership`    | Member 3 |
| `/me/pt`            | Member 3 |
| `/me/invoices`      | Member 4 |
| `/me/classes`       | Member 4 |
| `/me/attendance`    | Member 5 |
| `/me/dashboard`     | Member 5 |

## Dashboards

Live in `frontend/src/features/reporting/dashboards/<role>/`, one owner per folder.

| Dashboard  | Owner    |
| ---------- | -------- |
| Platform   | Member 1 |
| Owner      | Member 2 |
| Trainer    | Member 3 |
| Finance    | Member 4 |
| Reception  | Member 5 |

## Metrics keys

_To be filled by F9a._

## Reminder rules

_To be filled by F9b._

## Requests

Missing something from another module? Add a row here and stub it inside your
own module until the owner delivers it.

| Date | Requested by | From module | What is needed | Status |
| ---- | ------------ | ----------- | -------------- | ------ |
| 2026-10-20 | Member 5 | Membership (Member 3) | `MembershipValidationApi.validate(memberId, branchId, at)` returning `reasonCode` (OK, NO_MEMBERSHIP, NOT_STARTED, EXPIRED, FROZEN, CANCELLED, BRANCH_NOT_ALLOWED, OUTSIDE_ALLOWED_TIME, MEMBER_ARCHIVED) plus `planName`, `startDate`, `endDate`, `daysLeft`, `frozenUntil`, `allowedBranchNames`, `allowedHours` (see docs/api/attendance.md). Stubbed in attendance mocks. | Open |
| 2026-10-20 | Member 5 | Design system (Member 3, F8) | `WarningBanner`, `KpiCard`, `DataTable` in `src/components/ui`. Local copies in `features/attendance/components` marked `TODO(Member 3: F8)`. | Open |
| 2026-10-20 | Member 5 | Membership (Member 3) | Sell/renew page at `/app/memberships/sell?memberId=…`. The reception "Renew" button links there. | Open |
| 2026-10-20 | Member 5 | Membership (Member 3) | "Memberships expiring today" data for the reception widget (dashboard metric or list endpoint). Placeholder widget for now. | Open |
| 2026-10-20 | Member 5 | Billing (Member 4) | `RecordPaymentDialog` exported from `@/features/billing` (props: `memberId`, `open`, `onClose`). Placeholder dialog marked `TODO(Member 4: RecordPaymentDialog)`. | Open |
| 2026-10-20 | Member 5 | Member Records (Member 2) | Public `MemberApi` for lookup by QR token / id / search (name, MEM- number, phone) returning id, memberNumber, fullName, phone, photoUrl, archived and `hasHealthWarnings`. Stubbed as `GET /attendance/member-lookup`. | Open |
| 2026-10-20 | Member 5 | Member Records (Member 2) | Member profile page that renders `getMemberProfileTabs(role)`. Attendance will register an `attendance` tab after Member 2's `profileTabs.test.ts` fix (see the request below). | Open |
| 2026-10-20 | Member 5 | Tenant & Branch (Member 1) | Real branch list (`GET /branches`) and branch capacity for occupancy. `PLACEHOLDER_BRANCHES` used for now. | Open |
| 2026-10-20 | Member 5 | CRM (Member 1) | "Follow-ups due today" data for the reception widget. Placeholder widget for now. | Open |
| 2026-10-20 | Member 5 | Frontend architecture (Member 4) | Shared `Select` and `useFilterParams` (today private copies in auth and attendance). | Open |
| 2026-10-20 | Member 5 | Member Records (Member 2) | Member 5 -> Member 2: `profileTabs.test.ts` expects an empty registry, but the test setup imports every feature's `index.ts`, so any tab registered the documented way breaks it. Please make the test check only its own tabs (or reset the registry in `beforeEach`). Member 5 will then add the Attendance tab. | Open |
| 2026-10-20 | Member 2 | Member 3 (training) | A trainer list readable by RECEPTIONIST, for assigning a trainer on the member profile | Open |
| 2026-10-20 | Member 2 | Member 4 (lib/api) | src/lib/api/errors.ts: keep ProblemDetail extension fields on ApiError, so the duplicate-ID error can name the existing member | Open |
