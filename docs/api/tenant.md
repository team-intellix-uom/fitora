# Tenant & Branch API (Module 1)

Status: **draft contract**. Backend: `com.fitora.tenant` (branch `feature/m1-tenant-backend`), still
without real authentication (see [Development stand-ins](#development-stand-ins-until-auth)).
Frontend: mocks in `frontend/src/features/tenant/mocks.ts`. Change this file first, then the code.

- Platform (Super Admin) base path: `/api/v1/platform/tenants`
- Branches of the signed-in tenant: `/api/v1/branches`
- Content type: `application/json`. Timestamps are ISO-8601 UTC (`2026-10-19T08:30:00Z`); plain
  dates (`startedOn`, `trialEndsOn`, `currentPeriodEndsOn`) are `YYYY-MM-DD`. The UI shows times in
  `Asia/Colombo`.
- IDs are UUID strings.

## Conventions

Authentication, ProblemDetail errors and paging follow [`auth.md`](auth.md#conventions). In short:

- `/platform/**` is for `SUPER_ADMIN` only and is **not** tenant-scoped (platform tables).
- `/branches` is tenant-scoped: the tenant comes from the access token (`tid`), never from the
  request. A branch of another tenant is always `404 BRANCH_NOT_FOUND`, never `403`.
- Every error is `application/problem+json` with a stable `code`. Input validation is
  `400 VALIDATION_FAILED` with `fieldErrors`; a broken business rule is `422`; a uniqueness clash is
  `409` with a `fieldErrors` entry naming the clashing field, so forms can show it inline.
- Lists take `page` (zero-based), `size` (default 20, max 100) and `sort` (`field,asc|desc`), and
  return `PageResponse<T>`.

Common codes for every endpoint below:

| Status | code                | When                                                  |
| ------ | ------------------- | ----------------------------------------------------- |
| 400    | `VALIDATION_FAILED` | Malformed body or invalid fields (with `fieldErrors`) |
| 401    | `UNAUTHENTICATED`   | Missing/expired access token                          |
| 403    | `FORBIDDEN`         | Role not allowed (see [Roles](#roles))                |

### Roles

| Action                                   | SUPER_ADMIN | OWNER | RECEPTIONIST / TRAINER / FINANCE |
| ---------------------------------------- | :---------: | :---: | :------------------------------: |
| `/platform/tenants/**` (all, incl. `/plan`) |   ✓      |       |                                  |
| `GET /branches`                          |             |   ✓   |  ✓ (only their own branches)     |
| `POST /branches`, `PATCH /branches/{id}` |             |   ✓   |                                  |

`MEMBER` gets `403 FORBIDDEN` everywhere in this module.

## Types

```ts
type TenantStatus = 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';
/** Fixed list for CORE; there is no plans endpoint. */
type PlanCode = 'BASIC' | 'STANDARD' | 'PREMIUM';
/** ISO 4217 code of the gym's money (SRS FR-TEN-02). Fixed list for CORE. */
type CurrencyCode = 'LKR' | 'USD' | 'EUR' | 'GBP' | 'INR';
type TenantStatusAction = 'SUSPEND' | 'ACTIVATE' | 'CANCEL';
/** A row of a gym's status history: REGISTER, every status change and every plan change. */
type TenantHistoryAction = 'REGISTER' | TenantStatusAction | 'CHANGE_PLAN';

interface TenantStatusHistoryEntry {
  id: UUID;
  action: TenantHistoryAction;
  fromStatus: TenantStatus | null; // null for REGISTER
  toStatus: TenantStatus;          // CHANGE_PLAN: the same as fromStatus (status unchanged)
  fromPlan: PlanCode | null;       // set only for CHANGE_PLAN
  toPlan: PlanCode | null;         // set only for CHANGE_PLAN
  reason: string | null;           // null for REGISTER
  changedBy: UUID | null;          // user id; null until auth exists
  changedAt: string;               // timestamp
}

interface TenantSummary {
  id: UUID;
  name: string;
  slug: string;              // lowercase a-z, 0-9 and '-', 3–40 chars, unique on the platform
                             // (input is trimmed and lower-cased first)
  ownerEmail: string;
  plan: PlanCode;
  status: TenantStatus;
  currency: CurrencyCode;    // set at registration (default 'LKR'); no endpoint changes it yet
  branchCount: number;       // active and inactive branches
  createdAt: string;         // timestamp
}

interface TenantDetail extends TenantSummary {
  contactPhone: string;      // E.164, e.g. +94771234567
  address: string;
  timezone: string;          // IANA, default 'Asia/Colombo'
  owner: { fullName: string; email: string; phone: string };
  subscription: {
    plan: PlanCode;
    status: TenantStatus;
    startedOn: string;            // date
    trialEndsOn: string | null;   // date, set while TRIAL
    currentPeriodEndsOn: string | null; // date, set while ACTIVE
  };
  statusChangedAt: string;   // timestamp
  statusReason: string | null; // reason of the last status change (all of them: status-history)
}

interface Branch {
  id: UUID;
  name: string;              // 2–80 chars
  code: string;              // 2–10 chars, A-Z 0-9 '-', unique per tenant
                             // (input is trimmed and upper-cased first, as the UI does)
  address: string;
  phone: string;             // E.164
  email: string | null;
  timezone: string;          // IANA, default 'Asia/Colombo'
  active: boolean;
  createdAt: string;         // timestamp
}
```

## Platform tenants (`SUPER_ADMIN`)

### `POST /platform/tenants`: register a gym

Creates the tenant, its first branch (`Main`, code `MAIN`, the gym's address and phone) and an
`OWNER` user, who is sent an invitation email (see `auth.md`, accept invitation).

```json
{
  "gym": { "name": "Iron Temple", "slug": "iron-temple", "contactPhone": "+94771234567", "address": "12 Galle Rd, Colombo 03" },
  "owner": { "fullName": "Sunil Silva", "email": "sunil@irontemple.lk", "phone": "+94771234568" },
  "plan": "STANDARD",
  "startTrial": true,
  "currency": "LKR"
}
```

- `currency` is optional: one `CurrencyCode`, exactly as listed (upper case). Left out or `null`
  means `"LKR"`. Anything else is `400 VALIDATION_FAILED` (field `currency`, `INVALID_FORMAT`).
- `startTrial: true` starts in `TRIAL` (14 days, `trialEndsOn` set); `false` starts `ACTIVE`
  (`currentPeriodEndsOn` one month ahead).
- Returns `201 TenantDetail` with a `Location` header.

| Status | code                | When                                                 |
| ------ | ------------------- | ---------------------------------------------------- |
| 409    | `TENANT_SLUG_TAKEN` | `gym.slug` already used (field `gym.slug`)           |
| 409    | `OWNER_EMAIL_TAKEN` | `owner.email` already has an account (field `owner.email`) |

### `GET /platform/tenants`: list tenants

Query: `status` (one `TenantStatus`), `plan` (one `PlanCode`), `search` (case-insensitive, matches
name, slug or owner email), `page`, `size`, `sort` (default `createdAt,desc`).
Returns `PageResponse<TenantSummary>`.

### `GET /platform/tenants/{id}`: tenant detail

_Addition to the M1-1 list; the detail view needs it._ Returns `TenantDetail`, or
`404 TENANT_NOT_FOUND`.

### `GET /platform/tenants/{id}/branches`: a tenant's branches

_Addition to the M1-1 list; the detail view needs it._ Returns `Branch[]` (not paged; ordered by
name), or `404 TENANT_NOT_FOUND`.

### `PATCH /platform/tenants/{id}/status`: suspend, activate or cancel

```json
{ "action": "SUSPEND", "reason": "Unpaid invoice INV-000123" }
```

`reason` (1–500 chars after trimming) is **required for every action**: `ACTIVATE` (including
re-activating a suspended gym), `SUSPEND` and `CANCEL` (SRS FR-TEN-07). Missing or blank:
`400 VALIDATION_FAILED` with `fieldErrors: [{ "field": "reason", "code": "REQUIRED" }]`.
Returns the updated `TenantDetail`. Each change adds one status-history row in the same database
transaction. Audited.

| From \ action | `ACTIVATE` | `SUSPEND`   | `CANCEL`    |
| ------------- | ---------- | ----------- | ----------- |
| `TRIAL`       | `ACTIVE`   | `SUSPENDED` | `CANCELLED` |
| `ACTIVE`      | 422        | `SUSPENDED` | `CANCELLED` |
| `SUSPENDED`   | `ACTIVE`   | 422         | `CANCELLED` |
| `CANCELLED`   | 422        | 422         | 422         |

`CANCELLED` is final. Users of a `SUSPENDED` or `CANCELLED` tenant can't sign in (`auth.md`).

| Status | code                        | When                                 |
| ------ | --------------------------- | ------------------------------------ |
| 404    | `TENANT_NOT_FOUND`          | No such tenant                       |
| 422    | `INVALID_STATUS_TRANSITION` | Action not allowed from this status  |

### `PATCH /platform/tenants/{id}/plan`: change a gym's plan

SRS FR-TEN-08.

```json
{ "plan": "PREMIUM", "reason": "Owner asked for more branches" }
```

- `plan` is required, one `PlanCode`. `reason` is required, 1–500 chars after trimming.
- Returns the updated `TenantDetail` (`plan` and `subscription.plan` both changed). The status,
  `statusReason`, `statusChangedAt` and the subscription dates stay as they are; the new plan
  applies from now (no proration in CORE).
- Adds one `CHANGE_PLAN` status-history row (`fromPlan`, `toPlan`, `reason`; `fromStatus` and
  `toStatus` both the current status) in the same database transaction. Audited.
- The **same plan again is a no-op**: `200` with the unchanged `TenantDetail` and no history row.
- Checks run in this order: role (403), body (400), gym exists (404), gym cancelled (422), same
  plan (no-op).

| Status | code               | When                                            |
| ------ | ------------------ | ----------------------------------------------- |
| 404    | `TENANT_NOT_FOUND` | No such tenant                                  |
| 422    | `TENANT_CANCELLED` | The gym is `CANCELLED` (even for the same plan) |

### `GET /platform/tenants/{id}/status-history`: status history

SRS FR-TEN-05. Returns `TenantStatusHistoryEntry[]`, newest first, **not paged**: one `REGISTER`
row (`fromStatus: null`, `toStatus` the starting status) written when the gym is registered, then
one row per status change and one `CHANGE_PLAN` row per plan change. Rows are never edited or
deleted.

| Status | code               | When           |
| ------ | ------------------ | -------------- |
| 404    | `TENANT_NOT_FOUND` | No such tenant |

## Branches (signed-in tenant)

### `GET /branches`

Returns `Branch[]` of the caller's tenant, ordered by name, not paged. `OWNER` gets every branch;
other staff get only the branches they are assigned to. This feeds the branch switcher, so it does
**not** need `X-Branch-Id`.

### `POST /branches` (`OWNER`)

Body: `{ name, code, address, phone, email?, timezone? }`. Returns `201 Branch` (`active: true`).

| Status | code                | When                                         |
| ------ | ------------------- | -------------------------------------------- |
| 409    | `BRANCH_CODE_TAKEN` | `code` already used in this tenant (field `code`) |

### `PATCH /branches/{id}` (`OWNER`): branch settings

_Addition to the M1-1 list; the branch settings screen needs it._ Body: any of
`{ name, code, address, phone, email, timezone, active }`. Returns the updated `Branch`. Audited.

| Status | code                 | When                                            |
| ------ | -------------------- | ----------------------------------------------- |
| 404    | `BRANCH_NOT_FOUND`   | No such branch **in this tenant**               |
| 409    | `BRANCH_CODE_TAKEN`  | `code` already used by another branch (field `code`) |
| 422    | `LAST_ACTIVE_BRANCH` | Deactivating the tenant's only active branch    |

PATCH semantics: a field left out is unchanged; `"email": null` clears the email. `null` for any
other field is `400 VALIDATION_FAILED` (`REQUIRED`).

## Field rules and `fieldErrors` codes

Strings are trimmed, and blank counts as missing. Owner and branch emails are stored lower case.

| Field                                   | Rule                                         | `code` when broken                  |
| --------------------------------------- | -------------------------------------------- | ----------------------------------- |
| `gym.name`, `owner.fullName`, `name`    | required, 2–80 chars                         | `REQUIRED`, `TOO_SHORT`, `TOO_LONG` |
| `gym.slug`                              | required, 3–40 chars, slug pattern           | `REQUIRED`, `TOO_SHORT`, `TOO_LONG`, `INVALID_SLUG` |
| `gym.address`, `address`                | required, 5–200 chars                        | `REQUIRED`, `TOO_SHORT`, `TOO_LONG` |
| `gym.contactPhone`, `owner.phone`, `phone` | required, E.164                           | `REQUIRED`, `INVALID_PHONE`         |
| `owner.email`, `email`                  | valid email, ≤ 254 chars (`email` optional)  | `REQUIRED`, `INVALID_EMAIL`, `TOO_LONG` |
| `code`                                  | required, 2–10 of A-Z 0-9 '-'                | `REQUIRED`, `INVALID_BRANCH_CODE`   |
| `timezone`                              | IANA region, e.g. `Asia/Colombo`             | `REQUIRED` (PATCH null), `INVALID_TIMEZONE` |
| `plan`, `startTrial`, `action`          | required, one of the listed values           | `REQUIRED`, `INVALID_FORMAT`        |
| `currency` (register)                   | optional, one `CurrencyCode` (default `LKR`) | `INVALID_FORMAT`                    |
| `reason`                                | required for every status action and plan change, 1–500 chars | `REQUIRED`, `TOO_LONG` |
| `active` (PATCH)                        | boolean                                      | `REQUIRED` (null), `INVALID_FORMAT` |
| query `status`, `plan`, `page`, `size`  | a listed value; `page` ≥ 0; `size` 1–100     | `INVALID_FORMAT`, `OUT_OF_RANGE`    |
| query `sort`                            | `createdAt`, `name` or `slug`, `asc`/`desc`  | `INVALID_SORT`                      |

A 409 carries one `fieldErrors` entry whose `code` is the 409 code (e.g.
`{ "field": "gym.slug", "code": "TENANT_SLUG_TAKEN" }`).

## For other modules (backend)

- `com.fitora.tenant.api.BranchApi`: `isBranchOfTenant(tenantId, branchId)`,
  `isBranchOfCurrentTenant(branchId)`, `findBranch(id)`, `findBranches(ids)`, `listBranches()`.
  Returns active and inactive branches (`BranchSummary.active`); another tenant's branch is never
  found.
- `com.fitora.tenant.api.TenantApi`: `findById(id)`, `findBySlug(slug)` → `TenantInfo`
  (`operational()` = `TRIAL` or `ACTIVE`; `currency()` = the gym's `CurrencyCode`, e.g. for
  invoices instead of a hard-coded `LKR`).
- Events (`com.fitora.tenant.events`): `TenantRegisteredEvent` (auth creates and invites the owner
  from it), `TenantStatusChangedEvent`. Listen with `@TransactionalEventListener`.
- Tenant scope: `com.fitora.common.api.TenantContext`; tenant entities extend
  `com.fitora.common.domain.TenantScopedEntity`.

## Development stand-ins (until auth)

There is no authentication yet (TODO(F5)). Every request acts as the caller from `fitora.dev.*` in
`application.yml`: an `OWNER` of Atlas Fitness (`…00aa`), and branch Colombo (`…00b1`) for
non-owner roles. A request may override this with headers. **Never in production**:

| Header             | Value                                    |
| ------------------ | ---------------------------------------- |
| `X-Dev-Role`       | `SUPER_ADMIN`, `OWNER`, `RECEPTIONIST`, `TRAINER`, `FINANCE`, `MEMBER` |
| `X-Dev-Tenant-Id`  | the gym's id (ignored for `SUPER_ADMIN`) |
| `X-Dev-Branch-Ids` | comma-separated branch ids of a non-owner |

Run the backend with the `dev` profile (`--spring.profiles.active=dev`) to seed the frontend's demo
gyms with their fixed ids: Atlas Fitness (`…00aa`; Colombo `…00b1`, Nugegoda `…00b2`) and Pulse
Studio (`…00bb`; Kandy `…00b3`). Demo data is never put in a migration.
