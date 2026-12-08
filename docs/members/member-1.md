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

## Problems
- No Docker or local PostgreSQL on this machine, so the Testcontainers
  integration tests are skipped locally (they run in CI). The test base also
  takes `FITORA_TEST_DB_URL` / `_USERNAME` / `_PASSWORD` for an existing
  PostgreSQL 16 (it empties the tenant tables, so use a throwaway database).
- `ArchitectureTest.entitiesAreTenantScoped` fails on Member 2's
  `feature/m2-members-backend-b` (4 entities); it passes once they extend
  `TenantScopedEntity` (request row added).

## Evidence
- 2026-12-08 `./mvnw test`: BUILD SUCCESS, 76 tests, 50 run and pass
  (ArchitectureTest, unit, web slice), 26 skipped for lack of Docker (24 tenant
  integration tests + 2 in FitoraApplicationTests). 0 Checkstyle violations
  (warnings only, as for existing code).
