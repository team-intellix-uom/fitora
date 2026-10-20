# Tenant & Branch API (Module 1)

Status: **draft contract**. The backend is not built yet, and the frontend builds against mocks
(`frontend/src/features/tenant/mocks.ts`). Change this file first, then the code.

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
| `/platform/tenants/**` (all)             |      ✓      |       |                                  |
| `GET /branches`                          |             |   ✓   |  ✓ (only their own branches)     |
| `POST /branches`, `PATCH /branches/{id}` |             |   ✓   |                                  |

`MEMBER` gets `403 FORBIDDEN` everywhere in this module.

## Types

```ts
type TenantStatus = 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';
/** Fixed list for CORE; there is no plans endpoint. */
type PlanCode = 'BASIC' | 'STANDARD' | 'PREMIUM';
type TenantStatusAction = 'SUSPEND' | 'ACTIVATE' | 'CANCEL';

interface TenantSummary {
  id: UUID;
  name: string;
  slug: string;              // lowercase a-z, 0-9 and '-', 3–40 chars, unique on the platform
  ownerEmail: string;
  plan: PlanCode;
  status: TenantStatus;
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
  statusReason: string | null; // last SUSPEND / CANCEL reason
}

interface Branch {
  id: UUID;
  name: string;              // 2–80 chars
  code: string;              // 2–10 chars, A-Z 0-9 '-', unique per tenant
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
  "startTrial": true
}
```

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

`reason` (max 500 chars) is required for `SUSPEND` and `CANCEL` and ignored for `ACTIVATE`.
Returns the updated `TenantDetail`. Audited.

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
