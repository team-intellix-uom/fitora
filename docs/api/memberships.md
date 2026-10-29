# Membership Lifecycle API (Module 5)

> **Draft — M3-1/M3-3 backend must match.** The backend does not exist yet; the frontend
> (`frontend/src/features/memberships`) and its MSW mocks (`mocks.ts`) are built on this
> document. Change the document, the mocks and the backend in the same PR.

Owner: Member 3. Package `com.fitora.membership`.

All paths are under `/api/v1`. Tenant comes from the JWT (`tid`); the current branch
from `X-Branch-Id`. A record of another tenant is always **404**.

## Conventions

| Topic   | Rule                                                                                                                                        |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| IDs     | UUID                                                                                                                                        |
| Money   | JSON number with 2 decimals, LKR (same as `billing.md`). Backend `BigDecimal NUMERIC(12,2)`, `HALF_UP`. `15000.0` in examples = `15000.00`. |
| Percent | JSON number, 0–100, up to 2 decimals (`15` = 15 %).                                                                                         |
| Dates   | Business dates `YYYY-MM-DD` (`LocalDate`, Asia/Colombo); instants ISO-8601 UTC (`createdAt`, `occurredAt`). "Today" is today in Colombo.    |
| Times   | Time-window bounds `HH:mm` (24 h, Asia/Colombo).                                                                                            |
| Paging  | `page` (zero-based), `size` (default 20), `sort`; response `PageResponse<T>`.                                                               |
| Errors  | RFC 7807 ProblemDetail with `code` and `fieldErrors[]`. 400 validation, 404 not found, 409 conflict, 422 business rule.                     |

### Price maths

The plan price is a single line. Rounded to 2 decimals `HALF_UP` at each step:

```
subtotal       = plan.price
discountAmount = subtotal × discountPercent / 100      (0 ≤ discountPercent ≤ plan.maxDiscountPercent)
taxableAmount  = subtotal − discountAmount
taxAmount      = taxableAmount × plan.taxRatePercent / 100   (tax is on the discounted amount)
total          = taxableAmount + taxAmount
```

The same numbers go on the invoice line (`discountType: "PERCENT"`, `discountValue = discountPercent`,
`taxRate = taxRatePercent`), so the invoice total always equals `total`.

### Term dates

```
endDate = startDate + durationValue × durationUnit − 1 day
```

`MONTHS`/`YEARS` are calendar arithmetic (Java `plusMonths`/`plusYears`, which clamps to the
last day of the month): `2026-01-31` + 1 month − 1 day = `2026-02-27`. Both dates are inclusive.
Every freeze day pushes `endDate` back by one day.

### Status

`status` is always the status **as of today** (a daily job at 00:00 Colombo moves the stored
status; reads never return a stale one).

| Status      | Meaning                                               |
| ----------- | ----------------------------------------------------- |
| `PENDING`   | Sold, `startDate` is in the future                    |
| `ACTIVE`    | `startDate ≤ today ≤ endDate`, no freeze covers today |
| `FROZEN`    | A freeze covers today                                 |
| `EXPIRED`   | `endDate < today`                                     |
| `CANCELLED` | Cancelled by staff (final)                            |

Transitions (anything else → `409 INVALID_STATUS_TRANSITION`):

| Action   | Allowed from                           | Result                                                                     |
| -------- | -------------------------------------- | -------------------------------------------------------------------------- |
| Sell     | —                                      | `ACTIVE` if `startDate = today`, else `PENDING`                            |
| (daily)  | `PENDING`                              | `ACTIVE` on `startDate`                                                    |
| Freeze   | `ACTIVE`, `PENDING`                    | `FROZEN` when the freeze starts today, otherwise unchanged until it starts |
| (daily)  | `FROZEN`                               | `ACTIVE` the day after the freeze ends                                     |
| Unfreeze | `FROZEN`, or a scheduled freeze exists | `ACTIVE`; unused freeze days are given back                                |
| Renew    | `ACTIVE`, `FROZEN`, `EXPIRED`          | New membership (`PENDING` or `ACTIVE`); the old one is unchanged           |
| Cancel   | `PENDING`, `ACTIVE`, `FROZEN`          | `CANCELLED`                                                                |
| (daily)  | `ACTIVE`                               | `EXPIRED` the day after `endDate`                                          |

**Overlap.** A member may not hold two memberships whose `[startDate, endDate]` overlap,
ignoring `CANCELLED` and `EXPIRED` ones → `409 OVERLAPPING_MEMBERSHIP`.

### Roles

| Endpoint group                                    | Roles                        |
| ------------------------------------------------- | ---------------------------- |
| Plan categories and plans: read                   | OWNER, RECEPTIONIST, FINANCE |
| Plan categories and plans: create, edit, archive  | OWNER                        |
| Plans for sale, price preview                     | OWNER, RECEPTIONIST          |
| Sell, renew, freeze, unfreeze                     | OWNER, RECEPTIONIST          |
| Cancel                                            | OWNER                        |
| Member memberships, history, transactions, status | OWNER, RECEPTIONIST, FINANCE |
| Expiring list and CSV                             | OWNER, RECEPTIONIST, FINANCE |

Other roles get **403**. A RECEPTIONIST is limited to their own branches (as in `members.md`).
`TODO(contracts)`: confirm with Module 3 when backend auth exists.

## Types

```ts
type DurationUnit = "DAYS" | "WEEKS" | "MONTHS" | "YEARS";
type PlanStatus = "ACTIVE" | "ARCHIVED";
type AccessScope = "ALL_BRANCHES" | "SELECTED_BRANCHES";
type DayOfWeek =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";
type MembershipStatus =
  "PENDING" | "ACTIVE" | "FROZEN" | "EXPIRED" | "CANCELLED";
type MembershipEventType =
  | "SOLD"
  | "RENEWED"
  | "ACTIVATED"
  | "FROZEN"
  | "UNFROZEN"
  | "CANCELLED"
  | "EXPIRED";
type MembershipTransactionType = "SALE" | "RENEWAL";

interface MemberRef {
  id: UUID;
  memberNumber: string;
  fullName: string;
}

interface PlanCategory {
  id: UUID;
  name: string;
  description: string | null;
  sortOrder: number;
  planCount: number; // ACTIVE plans in the category
}

interface TimeWindow {
  dayOfWeek: DayOfWeek;
  start: string; // "06:00"
  end: string; // "16:00", after start
}

interface AccessRules {
  scope: AccessScope;
  branchIds: UUID[]; // [] when ALL_BRANCHES
  timeWindows: TimeWindow[]; // [] = any time the branch is open
}

interface MembershipPlan {
  id: UUID;
  name: string;
  categoryId: UUID;
  categoryName: string;
  description: string | null;
  durationValue: number;
  durationUnit: DurationUnit;
  price: number;
  taxRatePercent: number;
  maxDiscountPercent: number;
  freezeAllowed: boolean;
  maxFreezeDaysPerTerm: number; // 0 when freezeAllowed is false
  includesClasses: boolean;
  access: AccessRules;
  status: PlanStatus;
  createdAt: string;
  updatedAt: string;
}

/** Copy of the plan taken at sale time; later plan edits do not change it. */
interface PlanSnapshot {
  planId: UUID;
  name: string;
  categoryName: string;
  durationValue: number;
  durationUnit: DurationUnit;
  price: number;
  taxRatePercent: number;
  maxDiscountPercent: number;
  freezeAllowed: boolean;
  maxFreezeDaysPerTerm: number;
  includesClasses: boolean;
  access: AccessRules;
}

interface PricePreview {
  planId: UUID;
  discountPercent: number;
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxRatePercent: number;
  taxAmount: number;
  total: number;
}

interface FreezePeriod {
  id: UUID;
  startDate: string;
  endDate: string; // inclusive
  days: number; // endDate − startDate + 1
  reason: string;
  createdAt: string;
  unfrozenAt: string | null; // set when ended early by unfreeze
}

interface Membership {
  id: UUID;
  member: MemberRef;
  plan: PlanSnapshot;
  branchId: UUID; // branch where it was sold
  branchName: string;
  startDate: string;
  endDate: string; // includes freeze extensions
  status: MembershipStatus;
  daysLeft: number | null; // endDate − today (0 = last day); null unless ACTIVE or FROZEN
  totalFrozenDays: number;
  remainingFreezeDays: number; // plan.maxFreezeDaysPerTerm − totalFrozenDays
  currentFreeze: FreezePeriod | null; // the running or scheduled freeze
  freezes: FreezePeriod[];
  pricing: PricePreview;
  invoiceId: UUID | null; // null only for memberships imported without an invoice
  invoiceNumber: string | null;
  balanceDue: number; // the invoice's balanceDue (from billing)
  renewedFromId: UUID | null;
  renewalId: UUID | null; // the membership that renews this one, if any
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
}

interface MemberMemberships {
  current: Membership | null; // the ACTIVE or FROZEN one
  memberships: Membership[]; // every membership, newest startDate first
}

interface MembershipStatusSummary {
  memberId: UUID;
  status: MembershipStatus | "NONE"; // of current, else of the newest membership
  membershipId: UUID | null;
  planName: string | null;
  startDate: string | null;
  endDate: string | null;
  daysLeft: number | null;
  expiringSoon: boolean; // ACTIVE/FROZEN and daysLeft ≤ 7
}

interface MembershipEvent {
  id: UUID;
  membershipId: UUID;
  planName: string;
  type: MembershipEventType;
  occurredAt: string;
  actorName: string | null; // null for the daily job
  details: string | null; // e.g. "2026-11-01 to 2026-11-14 · Travelling"
}

interface MembershipTransaction {
  id: UUID;
  membershipId: UUID;
  type: MembershipTransactionType;
  date: string; // business date of the sale
  planName: string;
  invoiceId: UUID | null;
  invoiceNumber: string | null;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
}

interface ExpiringMembership {
  membershipId: UUID;
  member: MemberRef & { phone: string | null };
  planId: UUID;
  planName: string;
  branchId: UUID;
  branchName: string;
  status: "ACTIVE" | "FROZEN";
  endDate: string;
  daysLeft: number;
  balanceDue: number;
}
```

## Plan categories — `/membership-plan-categories`

| Endpoint       | Body / query                         | Response                                                                 |
| -------------- | ------------------------------------ | ------------------------------------------------------------------------ |
| `GET /`        | —                                    | `PlanCategory[]` sorted by `sortOrder`, then `name`                      |
| `POST /`       | `{ name, description?, sortOrder? }` | `201 PlanCategory`. `409 CATEGORY_NAME_TAKEN`                            |
| `PUT /{id}`    | `{ name, description?, sortOrder? }` | `200 PlanCategory`. `404 CATEGORY_NOT_FOUND`, `409 CATEGORY_NAME_TAKEN`  |
| `DELETE /{id}` | —                                    | `204`. `409 CATEGORY_IN_USE` while any plan (active or archived) uses it |

`name` required, ≤ 60 chars, unique per tenant (case-insensitive); `description` ≤ 200.

## Plans — `/membership-plans`

### `GET /membership-plans`

Query: `search` (name), `categoryId`, `status` (`ACTIVE` default, `ARCHIVED`, or `ALL`),
`branchId` (plans usable at that branch), `page`, `size`, `sort` (default `categoryName,asc;name,asc`).
`200` → `PageResponse<MembershipPlan>`.

### `GET /membership-plans/{id}`

`200` → `MembershipPlan`. `404 PLAN_NOT_FOUND`.

### `POST /membership-plans` · `PUT /membership-plans/{id}`

```json
{
  "name": "Monthly Gold",
  "categoryId": "…",
  "description": "Full gym access at every branch, classes included.",
  "durationValue": 1,
  "durationUnit": "MONTHS",
  "price": 15000.0,
  "taxRatePercent": 0,
  "maxDiscountPercent": 10,
  "freezeAllowed": true,
  "maxFreezeDaysPerTerm": 14,
  "includesClasses": true,
  "access": {
    "scope": "SELECTED_BRANCHES",
    "branchIds": ["…"],
    "timeWindows": [{ "dayOfWeek": "MONDAY", "start": "06:00", "end": "16:00" }]
  }
}
```

Validation (`400 VALIDATION_FAILED`, `fieldErrors` paths such as `access.timeWindows[0].end`):

| Field                   | Rule                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------- |
| `name`                  | required, ≤ 100 chars, unique per tenant (→ `409 PLAN_NAME_TAKEN`)                        |
| `categoryId`            | required, a category of the tenant (→ `404 CATEGORY_NOT_FOUND`)                           |
| `description`           | ≤ 500 chars                                                                               |
| `durationValue`         | integer; DAYS 1–365, WEEKS 1–52, MONTHS 1–36, YEARS 1–5                                   |
| `durationUnit`          | required                                                                                  |
| `price`                 | ≥ 0, 2 decimals                                                                           |
| `taxRatePercent`        | 0–100, 2 decimals                                                                         |
| `maxDiscountPercent`    | 0–100, 2 decimals                                                                         |
| `maxFreezeDaysPerTerm`  | integer; 1–365 when `freezeAllowed`, must be 0 otherwise                                  |
| `access.scope`          | required                                                                                  |
| `access.branchIds`      | `SELECTED_BRANCHES`: 1+ distinct branches of the tenant; `ALL_BRANCHES`: empty            |
| `access.timeWindows`    | ≤ 21 windows                                                                              |
| `access.timeWindows[i]` | `start`, `end` are `HH:mm`; `end` after `start`; windows on the same day must not overlap |

`POST` → `201 MembershipPlan` (`status: "ACTIVE"`). `PUT` → `200 MembershipPlan`; `404 PLAN_NOT_FOUND`;
an `ARCHIVED` plan → `422 PLAN_ARCHIVED` (restore it first). Edits never change memberships
already sold (they keep their `PlanSnapshot`). Audited: `PLAN_CREATED`, `PLAN_UPDATED`.

### `POST /membership-plans/{id}/archive` · `POST /membership-plans/{id}/restore`

No body. `200` → `MembershipPlan`. An archived plan is no longer for sale or renewal;
existing memberships are unaffected. Archiving an archived plan (or restoring an active one) is a no-op `200`.
Audited: `PLAN_ARCHIVED`, `PLAN_RESTORED`.

### `GET /membership-plans/for-sale?branchId=`

`branchId` defaults to `X-Branch-Id`. `ACTIVE` plans whose access includes that branch,
sorted by category then name. `200` → `MembershipPlan[]`. Foreign branch → `404 BRANCH_NOT_FOUND`.

### `GET /membership-plans/{id}/price-preview?discountPercent=`

`discountPercent` defaults to 0. `200` → `PricePreview`.

| Rule                                   | Error                                       |
| -------------------------------------- | ------------------------------------------- |
| `discountPercent` 0–100, 2 decimals    | `400 VALIDATION_FAILED` (`discountPercent`) |
| `discountPercent > maxDiscountPercent` | `422 DISCOUNT_ABOVE_MAX`                    |
| Unknown plan                           | `404 PLAN_NOT_FOUND`                        |

```json
{
  "planId": "…",
  "discountPercent": 10,
  "subtotal": 15000.0,
  "discountAmount": 1500.0,
  "taxableAmount": 13500.0,
  "taxRatePercent": 0,
  "taxAmount": 0.0,
  "total": 13500.0
}
```

## Memberships — `/memberships`

### `POST /memberships` — sell

Branch = `X-Branch-Id` (missing or foreign → `400 BRANCH_REQUIRED`).

```json
{
  "memberId": "…",
  "planId": "…",
  "startDate": "2026-10-28",
  "discountPercent": 5
}
```

Checks, in this order:

| Rule                                                                            | Error                                 |
| ------------------------------------------------------------------------------- | ------------------------------------- |
| `memberId`, `planId`, `startDate` required; `discountPercent` 0–100 (default 0) | `400 VALIDATION_FAILED`               |
| Member exists                                                                   | `404 MEMBER_NOT_FOUND`                |
| Member not `ARCHIVED`                                                           | `422 MEMBER_ARCHIVED`                 |
| Plan exists                                                                     | `404 PLAN_NOT_FOUND`                  |
| Plan `ACTIVE`                                                                   | `422 PLAN_ARCHIVED`                   |
| Plan access includes the branch                                                 | `422 PLAN_NOT_AVAILABLE_AT_BRANCH`    |
| `startDate ≥ today`                                                             | `422 START_DATE_IN_PAST`              |
| `startDate ≤ today + 90 days`                                                   | `400 VALIDATION_FAILED` (`startDate`) |
| `discountPercent ≤ plan.maxDiscountPercent`                                     | `422 DISCOUNT_ABOVE_MAX`              |
| No overlap with the member's other memberships                                  | `409 OVERLAPPING_MEMBERSHIP`          |

`201` → `Membership`. In the same transaction Module 5 creates a `MEMBERSHIP` invoice through
billing's `InvoiceApi` (one line `"Membership - {plan name}"`, `quantity 1`, `unitPrice = price`,
`PERCENT` discount, `taxRate = taxRatePercent`, `issueDate = today`, `dueDate = startDate`) and
stores its id. Payment is recorded separately with `POST /payments` (`billing.md`).
Audited: `MEMBERSHIP_SOLD`.

### `GET /memberships/{id}`

`200` → `Membership`. `404 MEMBERSHIP_NOT_FOUND`.

### `POST /memberships/{id}/renew`

```json
{ "planId": "…", "startDate": "2026-11-28", "discountPercent": 0 }
```

`planId` defaults to the current plan; `startDate` defaults to the day after `endDate`
(or today if the membership has `EXPIRED`). Same checks as selling (the member and branch
are taken from the request's `X-Branch-Id` and the renewed membership), plus:
status must be `ACTIVE`, `FROZEN` or `EXPIRED` and `renewalId` must be null →
otherwise `409 INVALID_STATUS_TRANSITION`.

`201` → the **new** `Membership` (`renewedFromId` set); the old one gets `renewalId`.
A new invoice is created as for a sale. Audited: `MEMBERSHIP_RENEWED`.

### `POST /memberships/{id}/freeze`

```json
{ "startDate": "2026-11-01", "endDate": "2026-11-14", "reason": "Travelling" }
```

| Rule                                                                                            | Error                           |
| ----------------------------------------------------------------------------------------------- | ------------------------------- |
| `startDate`, `endDate` required, `endDate ≥ startDate`; `reason` 1–200 chars                    | `400 VALIDATION_FAILED`         |
| Status `ACTIVE` or `PENDING`, no running or scheduled freeze                                    | `409 INVALID_STATUS_TRANSITION` |
| `plan.freezeAllowed`                                                                            | `422 FREEZE_NOT_ALLOWED`        |
| `startDate ≥ today` and `startDate ≥ membership.startDate` and `startDate ≤ membership.endDate` | `422 FREEZE_DATES_INVALID`      |
| `totalFrozenDays + days ≤ plan.maxFreezeDaysPerTerm`                                            | `422 FREEZE_LIMIT_EXCEEDED`     |
| Extended `endDate` must not overlap a later membership                                          | `409 OVERLAPPING_MEMBERSHIP`    |

`200` → `Membership` with `endDate += days`, `totalFrozenDays += days`, `currentFreeze` set and
`status: "FROZEN"` if the freeze starts today. Audited: `MEMBERSHIP_FROZEN`.

### `POST /memberships/{id}/unfreeze`

No body. Ends the running freeze yesterday (or removes a scheduled one). Unused days are given
back: `endDate` and `totalFrozenDays` drop by the unused days. Without a running or scheduled
freeze → `409 INVALID_STATUS_TRANSITION`. `200` → `Membership` (`ACTIVE`). Audited: `MEMBERSHIP_UNFROZEN`.

### `POST /memberships/{id}/cancel`

```json
{ "reason": "Moving abroad" }
```

`reason` required, 1–200 chars (`400 VALIDATION_FAILED`). Status must be `PENDING`, `ACTIVE` or
`FROZEN` → otherwise `409 INVALID_STATUS_TRANSITION`. `200` → `Membership` (`CANCELLED`,
`cancelledAt`, `cancelReason`). Refunds are a billing matter and are not made here.
Audited: `MEMBERSHIP_CANCELLED`.

## Member views — `/members/{memberId}/…`

All return `404 MEMBER_NOT_FOUND` for an unknown member (or another tenant's).

| Endpoint                                                            | Response                                                           |
| ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `GET /members/{memberId}/memberships`                               | `MemberMemberships`                                                |
| `GET /members/{memberId}/membership-status`                         | `MembershipStatusSummary` (light; used by member lists and badges) |
| `GET /members/{memberId}/membership-history?membershipId&page&size` | `PageResponse<MembershipEvent>`, newest `occurredAt` first         |
| `GET /members/{memberId}/membership-transactions?page&size`         | `PageResponse<MembershipTransaction>`, newest `date` first         |

```json
{
  "memberId": "…",
  "status": "ACTIVE",
  "membershipId": "…",
  "planName": "Monthly Gold",
  "startDate": "2026-10-20",
  "endDate": "2026-11-19",
  "daysLeft": 22,
  "expiringSoon": false
}
```

## Expiring memberships

### `GET /memberships/expiring?days&branchId&search&page&size`

`ACTIVE` or `FROZEN` memberships with `today ≤ endDate ≤ today + days` that have **not** been
renewed (`renewalId` null). `days` 1–90 (default 30; the UI uses 7, 14 and 30). `branchId`
optional (omitted = every branch the caller may see; foreign → `404 BRANCH_NOT_FOUND`).
`search` matches member name, number or phone. Sorted by `endDate,asc`, then member name.
`200` → `PageResponse<ExpiringMembership>`.

```json
{
  "content": [
    {
      "membershipId": "…",
      "member": {
        "id": "…",
        "memberNumber": "MEM-000035",
        "fullName": "Piumi Herath",
        "phone": "+94771104729"
      },
      "planId": "…",
      "planName": "Monthly Gold",
      "branchId": "…",
      "branchName": "Colombo",
      "status": "ACTIVE",
      "endDate": "2026-10-31",
      "daysLeft": 3,
      "balanceDue": 0.0
    }
  ],
  "page": 0,
  "size": 20,
  "totalElements": 1,
  "totalPages": 1
}
```

### `GET /memberships/expiring.csv?days&branchId&search`

Same filters, no paging. `200 text/csv; charset=utf-8`,
`Content-Disposition: attachment; filename="expiring-memberships-2026-10-28.csv"`. Header row:

```
Member number,Member name,Phone,Plan,Branch,Status,End date,Days left,Balance due
```

Money as `15000.00`; fields with `,` or `"` are quoted.

## Error code index

| Code                           | Status | When                                                     |
| ------------------------------ | ------ | -------------------------------------------------------- |
| `VALIDATION_FAILED`            | 400    | Field rules above (`fieldErrors[]`)                      |
| `BRANCH_REQUIRED`              | 400    | Missing or foreign `X-Branch-Id` on sell / renew         |
| `MEMBER_NOT_FOUND`             | 404    | Unknown member or another tenant's                       |
| `PLAN_NOT_FOUND`               | 404    | Unknown plan                                             |
| `CATEGORY_NOT_FOUND`           | 404    | Unknown category                                         |
| `MEMBERSHIP_NOT_FOUND`         | 404    | Unknown membership                                       |
| `BRANCH_NOT_FOUND`             | 404    | `branchId` query param not a branch of the tenant        |
| `OVERLAPPING_MEMBERSHIP`       | 409    | The new or extended term overlaps another membership     |
| `INVALID_STATUS_TRANSITION`    | 409    | Action not allowed from the current status               |
| `PLAN_NAME_TAKEN`              | 409    | Duplicate plan name                                      |
| `CATEGORY_NAME_TAKEN`          | 409    | Duplicate category name                                  |
| `CATEGORY_IN_USE`              | 409    | Deleting a category that has plans                       |
| `DISCOUNT_ABOVE_MAX`           | 422    | `discountPercent > plan.maxDiscountPercent`              |
| `START_DATE_IN_PAST`           | 422    | Sell / renew with `startDate < today`                    |
| `MEMBER_ARCHIVED`              | 422    | Selling to or renewing for an archived member            |
| `PLAN_ARCHIVED`                | 422    | Selling, renewing or editing an archived plan            |
| `PLAN_NOT_AVAILABLE_AT_BRANCH` | 422    | Plan access does not include the selling branch          |
| `FREEZE_NOT_ALLOWED`           | 422    | Plan has `freezeAllowed: false`                          |
| `FREEZE_LIMIT_EXCEEDED`        | 422    | Freeze days would exceed `maxFreezeDaysPerTerm`          |
| `FREEZE_DATES_INVALID`         | 422    | Freeze starts in the past or outside the membership term |

## Provided to other modules

| What                                                                                                     | For                                                                 |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `MembershipValidationApi` (backend) — decision for a member at a branch and time                         | Module 9 attendance check-in (`attendance/types.ts` decision codes) |
| `useMemberMembershipStatus(memberId)` and `MembershipStatusBadge` from `@/features/memberships`          | Members list, other features' badges                                |
| "Memberships" member profile tab — built; registration pending (`docs/contracts.md` request to Member 2) | Member profile                                                      |
| `GET /memberships/expiring` counts                                                                       | Owner dashboard `expiring_7d` / `expiring_30d`                      |

### `useMemberMembershipStatus`

```ts
import { MembershipStatusBadge, useMemberMembershipStatus } from '@/features/memberships';

useMemberMembershipStatus(memberId: UUID | null | undefined): UseQueryResult<MembershipStatusSummary>
```

`GET /members/{memberId}/membership-status`. No request while `memberId` is empty. Cached for
a minute (lists render one per row) and refreshed after every sale, renewal, freeze, unfreeze
or cancel. Silent: show "—" on error. `status` is `"NONE"` when the member never had one.

```tsx
const { data } = useMemberMembershipStatus(member.id);
if (!data) return "—";
return data.status === "NONE" ? (
  "No membership"
) : (
  <MembershipStatusBadge status={data.status} />
);
```

## Consumed from other modules

| What                                                                    | From                | Status                                                                                               |
| ----------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------- |
| Billing `InvoiceApi` — create a `MEMBERSHIP` invoice, read `balanceDue` | Module 7 (Member 4) | Backend TBD. Mocks: see the limitation below.                                                        |
| `GET /members/{id}`, `GET /members?search` (member status, picker)      | Module 4 (Member 2) | Available in mocks                                                                                   |
| A shared `MemberPicker` from `@/features/members`                       | Module 4 (Member 2) | Requested in `docs/contracts.md`; local copy in `memberships/components/MemberPicker.tsx` until then |

### Known mock-only limitations

- The memberships mock creates the invoice with a nested `POST /api/v1/invoices`, which billing's
  mock handles, so `RecordPaymentDialog` has a real invoice to pay. Billing's mock records it as
  `source: "SERVICE"` until it accepts `sourceType: MEMBERSHIP` (and `sourceId`) — requested in
  `docs/contracts.md`. Billing's mock only knows its own seeded members; for any other member the
  invoice is not created and the membership has `invoiceId: null` (the UI then offers "Pay later" only).
- `balanceDue` is read back from billing's mock (`GET /invoices/{id}`) on the member views;
  the expiring list uses the amount stored at sale time.
