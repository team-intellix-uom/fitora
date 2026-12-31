# Member 1

## Responsibilities
Module 1 Tenant & Branch (backend `com.fitora.tenant`, frontend `features/tenant`),
Module 2 CRM (leads), reporting backend, Platform dashboard. Tenant core (F4):
`TenantScopedEntity` and `TenantContext` in common.

## Work log
- 2026-12-08 — Module 1 backend on `feature/m1-tenant-backend`:
  - `docs/api/tenant.md` brought over from `feature/m1-tenant-ui`, plus field
    rules / `fieldErrors` codes, PATCH semantics, the backend API for other
    modules and the dev stand-ins.
  - F4 core in common: `common.domain.TenantScopedEntity`, `common.api.TenantContext`.
  - `tenant`: entities `Tenant` (platform; owner and subscription embedded) and
    `Branch` (tenant-scoped); migration `V202612081200__tenant_init.sql` (tables
    `tenant`, `branch`); `/api/v1/platform/tenants` (register, list, detail,
    branches, status) and `/api/v1/branches` (list, create, PATCH); public
    `BranchApi` / `TenantApi`; events `TenantRegisteredEvent`,
    `TenantStatusChangedEvent`.
  - Stand-ins until auth: `DevCurrentCaller` (`fitora.dev.*`, `X-Dev-*` headers),
    `DevTenantContextFilter`, local `PageResponse`, `TenantRuleException`,
    `TenantProblemAdvice`. Dev seed `DevTenantSeeder` (profile `dev`) with the
    frontend's fixed demo ids.
  - Tests: unit (TenantContext, status table, branch field rules), web slice
    (both controllers), integration (`PlatformTenantTests`, `BranchTests`,
    `BranchApiTests`, `DevTenantSeederTests`).
  - Requests rows added in `docs/contracts.md` for Member 5 (adopt the F4 classes)
    and Member 2 (owner invitation from the event, login check, swap
    `MemberBranchDirectory` for `BranchApi`).
- 2026-12-08 — Module 2 CRM / Leads on `feature/m2-crm-leads`:
  - `docs/api/crm.md` (contract, decisions, as-built notes); `docs/contracts.md`:
    CRM and reporting rows, CRM metric keys, request rows for Member 2.
  - Member module stand-in: the nine `member.api` / `member.events` files copied
    byte for byte from `origin/feature/m2-members-backend-b`; no bean, so convert
    answers `503 MEMBER_MODULE_UNAVAILABLE` until that branch merges.
  - `reporting.api`: `DashboardMetricsProvider`, `DashboardRole`, `DashboardQuery`,
    `DashboardMetric`, `MetricUnit`.
  - `crm`: migration `V202612081500__crm_init.sql` (tables `lead`,
    `lead_followup`; partial unique index for one open lead per phone); entities
    `Lead`, `LeadFollowUp` (`TenantScopedEntity`); `/api/v1/leads` (list, create,
    read, PATCH, status, delete, convert), follow-ups (list, schedule/log,
    complete with next, reschedule, cancel) and the `/leads/followups` queue;
    `LeadConversionListener` (`BEFORE_COMMIT`) sets `CONVERTED`;
    `CrmDashboardMetrics` (`lead_conversion_rate`, `followups_due`).
  - Frontend `features/crm`: leads list with filters and the due follow-ups
    card, lead page (edit, status, delete, follow-ups), conversion page (member
    form prefilled from the lead), MSW mocks for the whole contract; exports
    `useFollowUpQueueQuery` for the owner dashboard.
  - Tests: backend unit, web slice and integration (`LeadTests`,
    `FollowUpTests`, `LeadConversionTests` with a fake `MemberApi`); frontend
    schema and page tests.
- 2026-12-31 — Module 1 frontend (A2) on `feature/m1-tenant-ui`, rebuilt from `dev`:
  - `features/tenant`: request functions and hooks for all of
    `docs/api/tenant.md`; gyms list (search, status and plan filters, sorting,
    paging, all in the URL), "Register gym" form, gym page (details, owner,
    subscription, branches; activate, suspend and cancel, the last two with a
    reason); Settings page and Branches page (add, edit, activate, deactivate).
  - `features/platform`: overview with the number of gyms per status and the
    newest gyms, counted from the gyms list.
  - MSW mocks for the whole contract: the two seeded gyms plus 22 demo gyms.
  - Routes added: `/platform/tenants/:tenantId`, `/app/settings/branches`.
  - Tests: mocks against the contract, form schemas, every page.
- 2026-12-31 Step B1: tenant status history and mandatory reasons (SRS
  FR-TEN-05, FR-TEN-07, both Must). Branch `feature/m1-tenant-ui` (on top of the
  gym page commit, which B1 needs).
  - Contract `docs/api/tenant.md`: `reason` (1–500) required for every action,
    `ACTIVATE` included; new `GET /platform/tenants/{id}/status-history`
    (`TenantStatusHistoryEntry[]`, newest first, not paged, 404
    `TENANT_NOT_FOUND`).
  - Backend: migration `V202612311200__tenant_status_history.sql` (CHECKs on
    action and statuses, index `(tenant_id, changed_at DESC)`); entity
    `TenantStatusHistory` (extends `TenantScopedEntity`, saved inside
    `TenantContext.enter(tenantId)`); a `REGISTER` row on registration and one row
    per status change, in the same transaction; the dev seeder writes the
    `REGISTER` rows of the two demo gyms. `statusReason` now holds the latest
    reason of any action, and `TenantStatusChangedEvent.reason` is never null.
  - Frontend: the status dialog asks a reason for activate too (server field
    errors inline); "Status history" table on the gym page (date, action, from,
    to, reason); mocks keep a history for every gym and every mocked change.
  - Tests: backend history order, reason required for all three actions, 404,
    403 for every other role (integration) and 403 in the web slice; frontend
    mocks and page tests.
- 2026-12-31 Step B2: gym currency (SRS FR-TEN-02, Must) and changing a gym's
  plan (SRS FR-TEN-08, Should). Branch `feature/m1-tenant-ui` (B1 is not merged
  into `dev` yet and B2 changes its files, so B2 continues on the same branch).
  - Contract `docs/api/tenant.md`: `CurrencyCode` (`LKR`, `USD`, `EUR`, `GBP`,
    `INR`); optional `currency` on register (default `LKR`, unknown =
    `INVALID_FORMAT`); `currency` on `TenantSummary` / `TenantDetail`; new
    `PATCH /platform/tenants/{id}/plan { plan, reason }` (200 `TenantDetail`;
    same plan = no-op; 422 `TENANT_CANCELLED`; reason 1–500); history entries
    get `fromPlan` / `toPlan` and the action `CHANGE_PLAN`.
  - Backend: migration `V202612311300__tenant_currency_plan.sql`
    (`tenant.currency VARCHAR(3) NOT NULL DEFAULT 'LKR'` with a CHECK;
    `tenant_status_history.from_plan` / `to_plan`; action CHECK allows
    `CHANGE_PLAN`; a CHECK that only `CHANGE_PLAN` rows carry plans and keep the
    status). `tenant.api.CurrencyCode`, `TenantInfo.currency`;
    `PlatformTenantService.changePlan` writes the plan and its `CHANGE_PLAN` row
    in one transaction; `ChangeTenantPlanRequest`; controller
    `PATCH /{id}/plan` (role check before the body).
  - `docs/contracts.md`: Module 1 row (`TenantInfo.currency`, `CurrencyCode`);
    FYI request row to Member 4 (billing can use the currency instead of LKR).
  - Frontend `features/tenant`: currency select (default LKR) in "Register gym";
    currency row on the gym page; "Change plan" button and dialog (plan + reason,
    the save button waits until the plan differs; hidden for cancelled gyms);
    history shows "Plan changed" with the from / to plans; MSW mocks for
    currency and the plan endpoint.
  - Tests: backend unit (`Tenant.changePlan`, history row), web slice (currency
    passed and refused, plan body checks, 403 before the body), integration
    (currency default / chosen / refused / DB CHECK; plan change and its row,
    no-op, cancelled 422, validation, 404, 403 for every role, DB CHECK on plan
    rows); frontend mocks, schemas, register form and gym page.

## Decisions
- `TenantScopedEntity` lives at `com.fitora.common.domain`: `ArchitectureTest`
  checks that exact class name, so a copy inside `tenant` would not pass.
- Singular table names (`tenant`, `branch`), as in the member migrations.
- Owner and subscription are `@Embeddable` on `Tenant`: only `Tenant`,
  `SubscriptionPlan` and `PlatformUser` may be non-tenant-scoped entities.
  Plans stay a fixed enum (no plans table).
- `TenantStatus` and `PlanCode` are in `tenant.api`, so events and `TenantInfo`
  don't expose domain types.
- Ids are assigned by the application (`@Version` tells Spring Data an entity is
  new), so the dev seed can use the frontend's fixed ids.
- Demo data only through `DevTenantSeeder` (profile `dev`), never a migration.
- Branch writes lock the gym's row: unique codes and "one active branch" stay
  correct under concurrent requests.
- PATCH /branches reads the body as JSON: `email: null` clears, omitted keeps.
  Create and PATCH validate the same `BranchFields` record.
- Role checks run before body validation, so a forbidden caller gets 403.
- Slug and owner email are lower-cased, branch code upper-cased, before checks
  (as the frontend schema does).
- `OWNER_EMAIL_TAKEN` checks other gyms' owners only, until auth can tell
  whether any account has the email.
- CRM: conversion is atomic through a `BEFORE_COMMIT` listener; the listener
  is the only code that sets `CONVERTED`, and it rolls the registration back
  if the lead already belongs to another member.
- CRM: one open lead per phone, enforced by a partial unique index as well as
  the service check, so concurrent creates cannot slip through.
- CRM: `MemberApi` is looked up through `ObjectProvider`, so the app starts
  without the member module.
- CRM: the conversion form is CRM's own (members exports no form yet); ProblemDetail
  extensions are dropped by `ApiError`, so duplicate-phone / duplicate-ID errors
  link to a search instead of the record.
- Tenant UI: the Gyms pages and menu item are in `features/tenant`, next to their
  API; `features/platform` has only the overview. Each is registered once.
- Tenant UI: Branches opens from the Settings page and has no menu item, because
  `router.test.tsx` (Member 4) fixes the owner's menu at 16 items.
- Tenant mocks answer a request without any token as the allowed role: router
  tests set a user but no token, and a 401 would sign them out mid-test.
- B1: `changedBy` is `null` for now: tenant still uses `DevCurrentCaller`, which
  has no user id. It gets filled when tenant adopts `CurrentUser` (Member 2's
  request of 2026-12-24).
- B1: history ids are generated by JPA (not set by hand) so a new row is a plain
  insert; mock history ids use their own counter so the demo gyms keep their ids.
- B2: currency is a fixed enum in `tenant.api` (`CurrencyCode`), like `PlanCode`,
  so billing gets a type, not a free string. It is set at registration only;
  no endpoint changes it (not asked for).
- B2: a plan change is stored in `tenant_status_history` (action `CHANGE_PLAN`,
  `from_status = to_status`), so the gym page shows one timeline. It does not
  touch `statusReason`, `statusChangedAt` or the subscription dates, and
  publishes no event (nobody needs one yet).
- B2: order of checks for a plan change: role, body, gym exists, cancelled (422,
  even for the same plan), then same plan (no-op, no history row).
- B2: a new migration instead of editing B1's: B1's is not merged yet, but the
  team rule is never to edit an existing migration.

## Problems
- No Docker or local PostgreSQL on this machine, so the Testcontainers
  integration tests are skipped locally (they run in CI). The test base also
  takes `FITORA_TEST_DB_URL` / `_USERNAME` / `_PASSWORD` for an existing
  PostgreSQL 16 (it empties the tenant tables, so use a throwaway database).
- `ArchitectureTest.entitiesAreTenantScoped` fails on Member 2's
  `feature/m2-members-backend-b` (4 entities); it passes once they extend
  `TenantScopedEntity` (request row added).
- CRM integration tests: no Docker, so they ran against PostgreSQL 16 started
  from the zonky embedded binaries on port 55432 (`FITORA_TEST_DB_*`).
- Frontend: `node_modules` lacked `recharts` and `html5-qrcode` (in the
  lockfile, not installed), so typecheck failed in billing/attendance until
  `npm ci`.
- `router.test.tsx` (Member 4) can fail now and then for RECEPTIONIST and OWNER,
  also on `dev` without this branch: the test sets no token, a mock answers 401,
  and the app moves to the login page. Failed once in the runs for A2.
- A registered gym's owner is not created or invited yet: waits for Member 2's
  listener on `TenantRegisteredEvent` (request row of 2026-12-08).
- B1: still no Docker or `FITORA_TEST_DB_*` on this machine, so the 13
  `PlatformTenantTests` (incl. the 4 new history tests) and the other database
  tests were skipped; they need CI or a PostgreSQL 16.
- B2: still no Docker, so the tests ran against a throwaway PostgreSQL 16.16
  started from the cached zonky Windows binaries (port 55432,
  `FITORA_TEST_DB_*`). This also ran B1's history tests for the first time:
  they pass. Auth and common tests that only use Testcontainers stay skipped.
- B2 is on the same branch as B1, so the B1 pull request now holds both steps
  until it is merged.

## Evidence
- 2026-12-08 `./mvnw test`: BUILD SUCCESS, 76 tests, 50 run and pass
  (ArchitectureTest, unit, web slice), 26 skipped for lack of Docker (24 tenant
  integration tests + 2 in FitoraApplicationTests). 0 Checkstyle violations
  (warnings only, as for existing code).
- 2026-12-08 CRM: `./mvnw test` with `FITORA_TEST_DB_*` set: BUILD SUCCESS,
  154 tests, 0 failures, 2 skipped (FitoraApplicationTests, Docker), 0 Checkstyle
  errors. Frontend: `npm run lint` clean, `npm run typecheck` clean,
  `npm test` 105 files / 791 tests pass (CRM: 18), `npm run build` succeeds (only the existing >500 kB chunk warning).
- 2026-12-31 B1: `./mvnw test`: 500 tests, 0 failures, 0 errors, 270 skipped
  (database tests, no Docker). Frontend: `npm run lint` clean, `npm run typecheck`
  clean, `npm test` 128 files / 957 tests pass, `npm run build` succeeds (only
  the existing >500 kB chunk warning).
- 2026-12-31 B2: `./mvnw test` with `FITORA_TEST_DB_*` (PostgreSQL 16.16): exit
  0, 540 tests, 0 failures, 0 errors, 33 skipped (Testcontainers-only: auth
  `SessionTests` 12, `AccessTests` 8, `UserProvisioningTests` 3,
  `JdbcSequenceServiceTests` 8, `FitoraApplicationTests` 2). All 81 tenant
  tests ran (`PlatformTenantTests` 22, `PlatformTenantControllerWebTest` 12,
  `TenantStatusActionTest` 16, …); 0 Checkstyle errors. Frontend: `npm run lint`
  clean, `npm run typecheck` clean, `npm test` 128 files / 972 tests pass
  (tenant + platform: 79), `npm run build` succeeds (only the existing >500 kB
  chunk warning).
