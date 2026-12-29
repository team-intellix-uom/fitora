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
| —  | Shared utilities   | `common`               | Member 5 | `TenantScopedEntity`, `TenantContext`, `PageResponse<T>`, `ApiException` (`NotFoundException` 404, `ConflictException` 409, `BusinessRuleException` 422), `Money`, `DateRange`, `StorageService`/`StoredFile`, `SequenceService`, `AuditService`, `Clock`; `common.web.CsvExportUtil`. Errors are rendered by `common.web.GlobalExceptionHandler` | — |
| 1  | Tenant & Branch    | `tenant`               | Member 1 | `BranchApi`, `BranchSummary`, `TenantApi`, `TenantInfo`, `TenantStatus`, `PlanCode` (REST contract: [`api/tenant.md`](api/tenant.md)) | `TenantRegisteredEvent`, `TenantStatusChangedEvent` |
| 2  | CRM                | `crm`                  | Member 1 | None (nothing outside CRM needs one). Implements `DashboardMetricsProvider`. REST contract: [`api/crm.md`](api/crm.md) | None |
| 3  | Auth & Access      | `auth`                 | Member 2 | `Roles`, `CurrentUser`, `UserProvisioningApi`, `NewUser` (REST contract: [`api/auth.md`](api/auth.md)) | TBD              |
| 4  | Member Records     | `member`               | Member 2 | `MemberApi`, `MemberSummary`, `MemberPickerItem`, `MemberApiStatus`, `CreateMemberFromLead`; errors `MemberNotFoundException`, `MemberRuleException`, `MemberValidationException` (contract: [`api/members.md`](api/members.md#module-api-for-other-modules)) | `MemberCreatedEvent` |
| 5  | Membership         | `membership`           | Member 3 | TBD                                                   | TBD              |
| 6  | Trainer & PT       | `training`             | Member 3 | TBD                                                   | TBD              |
| 7  | Billing            | `billing`              | Member 4 | `BillingApi` (`createInvoice(NewInvoice)` in the caller's transaction, `balance(memberId)`, `findInvoice(id)` → `InvoiceInfo`; see [`api/billing.md`](api/billing.md#module-api-billingapi)), `NewInvoice`, `NewInvoiceLine`, `CreatedInvoice`, `MemberBalance`, `InvoiceSource`, `InvoiceStatus`, `PaymentMethod`, `DiscountType`, and `PricingCalculator` (`PriceLine` → `LineAmounts` / `InvoiceTotals`; the maths of [`api/billing.md`](api/billing.md#invoice-maths)) | TBD              |
| 8  | Classes            | `classes`              | Member 4 | TBD                                                   | TBD              |
| 9  | Attendance         | `attendance`           | Member 5 | TBD                                                   | TBD              |
| 10 | Portal & Notifications | `portal`, `notification` | Member 5 | `NotificationApi`, `NotifyCommand`, `NotificationType`, `ReminderRule`, `ReminderMessage` (log-only `LoggingNotificationApi` until M5-3; see [Reminder rules](#reminder-rules)) | TBD              |
| —  | Reporting          | `reporting`            | Member 1 (backend), Member 5 (UI framework) | `reporting.api`: `DashboardMetricsProvider`, `DashboardRole`, `DashboardQuery`, `DashboardMetric`, `MetricUnit`; `DashboardService` | — |

## Cross-module extension points

| Contract                   | Owned by       | Implemented by           | Purpose |
| -------------------------- | -------------- | ------------------------ | ------- |
| `DashboardMetricsProvider` | reporting      | every module             | Each module supplies its own dashboard numbers: `List<DashboardMetric> metrics(DashboardRole role, DashboardQuery query)`. Keys listed under [Metrics keys](#metrics-keys). |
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

_To be completed by F9a._ Keys delivered so far:

| key                    | Module | Unit    | Dashboard(s)     | Definition |
| ---------------------- | ------ | ------- | ---------------- | ---------- |
| `lead_conversion_rate` | CRM    | percent | owner            | Of the leads created in the range, the share converted now; `null` with a warning when none were created ([`api/crm.md`](api/crm.md#dashboard-metrics)) |
| `followups_due`        | CRM    | count   | owner, reception | Scheduled follow-ups of open leads due before tomorrow (Asia/Colombo), overdue included |

Lists (no metric key): the owner dashboard's **Overdue follow-ups** card reads
`useFollowUpQueueQuery({ due: 'OVERDUE', size: 5 })` from `@/features/crm`.

## Reminder rules

All types are in `com.fitora.notification.api`. Until M5-3 the only `NotificationApi` bean
(`LoggingNotificationApi`) just logs, so you can inject it and call it now.

- **Scheduled reminders** (daily rule): implement `ReminderRule` as a Spring bean in your own
  module. Notification calls `due(today, zone)` once a day per tenant with the tenant bound, and
  delivers the returned `ReminderMessage`s. `due` only reads, and it returns an empty list when
  nothing is due. Use `ReminderMessage.toMember(...)` for members (skipped when the member has no
  portal user) and `ReminderMessage.toUser(...)` for staff. `dedupeKey` is required.
- **Event-driven notifications**: call `NotificationApi.notifyMember(...)` (or `notify(NotifyCommand)`
  for a user) after the change has committed, e.g. from a `@TransactionalEventListener`.
- **`dedupeKey`**: a notification with the same key for the same recipient in the same tenant is
  delivered only once, so a rerun or a repeated event is harmless. Use the patterns below, with
  `{…}` replaced by the UUID or value.

| Rule / trigger                         | Owner    | Module     | `NotificationType`    | Recipient           | Suggested `dedupeKey`                    |
| -------------------------------------- | -------- | ---------- | --------------------- | ------------------- | ---------------------------------------- |
| Lead follow-up due (daily rule)        | Member 1 | crm        | `LEAD_FOLLOW_UP_DUE`  | assigned staff user | `lead-follow-up:{followUpId}`            |
| Membership expires in 7/3/1 days (daily rule) | Member 3 | membership | `MEMBERSHIP_EXPIRING` | member       | `membership-expiry:{membershipId}:{7\|3\|1}` |
| PT session in the next 24 h (daily rule) | Member 3 | training | `PT_SESSION_UPCOMING` | member              | `pt-session:{sessionId}`                 |
| Payment due (daily rule)               | Member 4 | billing    | `PAYMENT_DUE`         | member              | `payment-due:{invoiceId}:{dueDate}`      |
| Class in the next 24 h (daily rule)    | Member 4 | classes    | `CLASS_UPCOMING`      | member              | `class-upcoming:{bookingId}`             |
| Waitlist promotion (event)             | Member 4 | classes    | `WAITLIST_PROMOTED`   | member              | `waitlist-promoted:{bookingId}`          |
| Class cancelled (event)                | Member 4 | classes    | `CLASS_CANCELLED`     | member              | `class-cancelled:{sessionId}:{memberId}` |
| Request approved / rejected (event)    | Member 5 | portal     | `REQUEST_OUTCOME`     | member              | `request-outcome:{requestId}:{status}`   |

Anything else uses `GENERAL`. Need a new type? Add a row under [Requests](#requests).

## Requests

Missing something from another module? Add a row here and stub it inside your
own module until the owner delivers it.

| Date | Requested by | From module | What is needed | Status |
| ---- | ------------ | ----------- | -------------- | ------ |
| 2026-12-24 | Member 2 | Member 4 (lib/branch) | `BranchContext` should load `GET /api/v1/branches` after sign-in and reset on sign-out, instead of `PLACEHOLDER_BRANCHES`. The backend now checks `X-Branch-Id`: users of other gyms (e.g. Pulse Studio) get `403 FORBIDDEN` on branch-scoped requests while the hard-coded Atlas branches are sent | Open |
| 2026-12-24 | Member 2 | Member 1 (backend skeleton, tenant, crm) | FYI: `backend/pom.xml` now has Spring Security, and every endpoint except `/auth/**` and `/health` needs a token. Please adopt `com.fitora.auth.api.CurrentUser` / `Roles` in tenant and CRM and delete `DevCurrentCaller`, `DevTenantContextFilter`, `DevCrmCaller` and `fitora.dev.*`. Until then auth's filter fills the `X-Dev-*` headers from the token (`auth/security/CallerRequest`), and tests without a token use `DevCallerSecurityChain` (test sources); I remove both afterwards. This also completes the `TenantContext` part of your 2026-12-08 request | Open |
| 2026-12-24 | Member 2 | Member 5 (common) | FYI: with Spring Security on the classpath, two tests in `GlobalExceptionHandlerTest` (`accessDeniedIs403AndAuthenticationFailureIs401`, `subclassesOfAccessDeniedAreMatchedToo`) could no longer generate stand-in classes, so they now use the real Spring Security exceptions. The handler is unchanged; it may now match the types directly instead of by name | Open |
| 2026-10-20 | Member 2 | Member 3 (training) | A trainer list readable by RECEPTIONIST, for assigning a trainer on the member profile | Open |
| 2026-10-20 | Member 2 | Member 4 (lib/api) | src/lib/api/errors.ts: keep ProblemDetail extension fields on ApiError, so the duplicate-ID error can name the existing member. 2026-12-08 Member 1: CRM needs it too (`existingLeadId` on `LEAD_PHONE_EXISTS`, `existingMemberId` on convert); its forms link to a search until then | Open |
| 2026-10-26 | Member 5 | Member 4 (frontend architecture / app layouts) | Place `<NotificationBell />` from `@/features/notifications` in the StaffLayout and MemberPortalLayout top bars: replace the placeholder bell in `app/layouts/components/AppShell.tsx` (it is shown in the portal pages' own headers until then). 2026-12-26: the bell is complete (60 s unread poll, dropdown, mark read, mark all read) and links to the full pages `/app/notifications` and `/portal/notifications`, which notifications registers itself, so only the placement is needed | Open |
| 2026-10-27 | Member 5 | Member 1 (reporting backend) | Confirm `GET /api/v1/dashboards/{role}?from&to&branchId` (role: platform, owner, reception, finance, trainer; dates YYYY-MM-DD in Asia/Colombo; no branchId = all branches), the response `{ metrics[{key, label, value, unit, previousValue}], series[{key, label, points[{x, y}]}], warnings[{key, message}] }` (value null = unavailable; unit count, LKR or percent), whether platform should live under `/api/v1/platform/**`, and the snake_case metric keys used by the reporting mocks. Build-order keys: `checkins_today`, `occupancy_now`, `visits_period`, `checkins_by_hour`, `expiring_7d`, `expiring_30d`, `followups_due`. Proposed: `active_tenants`, `new_tenants`, `total_members`, `platform_revenue`, `tenant_churn_rate`, `new_tenants_daily`, `active_members`, `new_members`, `revenue`, `lead_conversion_rate`, `revenue_daily`, `class_bookings_today`, `payments_count`, `outstanding_amount`, `overdue_invoices`, `refunds_total`, `assigned_clients`, `pt_sessions_completed`, `upcoming_sessions`, `classes_taught`, `client_attendance_rate`, `pt_sessions_daily` | Open |
| 2026-10-27 | Member 5 | Member 1 (tenant) | `GET /branches` for the signed-in tenant, to replace `PLACEHOLDER_BRANCHES` used by the dashboard BranchFilter | In progress: backend on `feature/m1-tenant-backend` (docs/api/tenant.md); frontend hook `useBranchesQuery()` on `feature/m1-tenant-ui` |
| 2026-10-27 | Member 5 | Member 3 (design system) | A shared `Select` in src/components/ui (the reporting filters use a local copy until then) | Done (2026-12-21: attendance and reporting use the shared `Select`) |
| 2026-10-27 | Member 4 | Member 2 (members) | GET /members search readable by FINANCE (read-only; id, member number and name are enough), for the billing member picker and invoice filter | Open |
| 2026-10-27 | Member 4 | Member 2 (members) | Export a reusable MemberPicker (search by name, number or phone; returns id, member number and name) from '@/features/members', so billing, memberships and attendance stop building their own. 2026-10-28 Member 3: memberships needs it too (sell flow); temporary local copy in `memberships/components/MemberPicker.tsx` until then | Open |
| 2026-10-29 | Member 3 | Member 2 (members) | Three asserts in `features/members/pages/MemberProfilePage.test.tsx` ("shows staff the built-in tabs…", "renders tabs registered by other features…", "keeps the tab in the URL…") assume the only tabs are Overview/Documents/Notes, so they fail as soon as another feature registers a profile tab. Please make them tolerant of other features' tabs (or include 'Memberships', order 20 as reserved in `builtInTabs.ts`), or approve me making that 3-line change. Until then the Memberships tab is built but not registered (`registerMembershipsTab()` in `@/features/memberships`, call commented out in its index.ts) | Done (2026-12-23: the test checks only the built-in tabs; other features' tabs are allowed) |
| 2026-10-28 | Member 3 | Member 4 (billing) | Let the billing mock accept `sourceType` MEMBERSHIP / PT_PACKAGE (and `sourceId`) on `POST /api/v1/invoices`, so invoices created by membership and PT sales are labelled correctly in mock mode. Memberships will switch its nested POST to send `sourceType: MEMBERSHIP` when that lands (see docs/api/memberships.md, "Known mock-only limitations") | Open (2026-12-29: the backend's `BillingApi.createInvoice` takes `source` `MEMBERSHIP` / `PT` / `CLASS` and `sourceId`; `POST /invoices` stays for `SERVICE` invoices. The mock is not changed yet) |
| 2026-10-27 | Member 4 | Member 2 (members) | Export a reusable MemberPicker (search by name, number or phone; returns id, member number and name) from '@/features/members', so billing, memberships and attendance stop building their own | Open |
| 2026-10-28 | Member 4 | Member 2 (members) | `MemberProfilePage.test.tsx` ('shows staff the built-in tabs…') pins RECEPTIONIST's tab list to Overview/Documents/Notes; let it allow tabs registered by other features (e.g. assert the built-in ones are present, in order), so billing can show its 'Billing' tab to RECEPTIONIST as well as OWNER | Done (2026-12-23: the test checks only the built-in tabs; other features' tabs are allowed) |
| 2026-10-29 | Member 4 | Member 3 (membership) | `MembershipValidationApi.checkAccess(memberId, branchId, at)` usable by classes at the session start time, and the active plan's `includesClasses` flag, for class booking eligibility | Open |
| 2026-10-29 | Member 4 | Member 3 (training) | `TrainerApi.listActive()` and `isAvailable(trainerId, date, start, end)` for choosing class instructors | Open |
| 2026-12-08 | Member 1 | Member 5 (common) | FYI + adopt: the tenant core (F4) added `com.fitora.common.domain.TenantScopedEntity` (`@MappedSuperclass`, `tenant_id`, taken from `TenantContext` on first save; the exact class `ArchitectureTest` requires) and `com.fitora.common.api.TenantContext` (per-thread tenant, `enter(tenantId)` scope). Please keep the names or extend them; the JWT filter should bind `TenantContext`, replacing the tenant module's `DevTenantContextFilter` | Open |
| 2026-12-08 | Member 1 | Member 2 (auth) | Create the `OWNER` user and send the invitation from `TenantRegisteredEvent` (`@TransactionalEventListener`); use `TenantApi.findBySlug` / `TenantInfo.operational()` for login and `TENANT_NOT_OPERATIONAL`; add an "email already has an account" check that the tenant module can call for `OWNER_EMAIL_TAKEN` (it checks only gym owners until then) | Open (2026-12-24: login and refresh use `TenantApi` and `TENANT_NOT_OPERATIONAL`; creating and inviting the `OWNER`, and the email check, come with invitations) |
| 2026-12-08 | Member 1 | Member 2 (members) | Swap `MemberBranchDirectory` for `BranchApi.isBranchOfTenant(tenantId, branchId)` / `findBranches(ids)`, and extend `TenantScopedEntity` in the member entities (`ArchitectureTest.entitiesAreTenantScoped` fails on `feature/m2-members-backend-b` until then). Run with profile `dev` to seed the demo gyms with the frontend's fixed ids | Done |
| 2026-12-08 | Member 1 | Member 2 (members backend) | FYI + keep identical: `dev` has no member module, so CRM's conversion compiles against **byte-for-byte copies** of the nine files in `com.fitora.member.api` and `com.fitora.member.events` from `origin/feature/m2-members-backend-b` (`MemberApi`, `CreateMemberFromLead`, `MemberCreatedEvent`, …). Your merge adds identical files; if you change a signature, tell me or update `crm/service/LeadConversionService`. Needed from the member module: a `MemberApi` bean whose `createFromLead` joins the caller's transaction and publishes `MemberCreatedEvent` with the `leadId` (CRM's `BEFORE_COMMIT` listener marks the lead `CONVERTED`). Until the bean exists, convert answers `503 MEMBER_MODULE_UNAVAILABLE` | Done |
| 2026-12-08 | Member 1 | Member 2 (members frontend) | Export a reusable member registration form (fields + schema, with initial values and an `onSubmit`) from `@/features/members`, so the lead conversion page (`features/crm/pages/ConvertLeadPage.tsx`, a CRM-local form posting to `POST /api/v1/leads/{id}/convert`) can use the same form | Open |
| 2026-12-21 | Member 5 | Member 3 (design system) | A shared `Popover` in src/components/ui (panel anchored to a trigger button, closes on outside click and Escape, returns focus to the trigger), for the `NotificationBell` dropdown; it keeps its local popover until then | Open |
| 2026-12-21 | Member 5 | Member 4 (billing) | An optional `memberName` (or `description`) prop on `RecordPaymentDialog`, so reception can see whose payment it is (the reception check-in result card opens it for the scanned member) | Open |
| 2026-12-21 | Member 5 | Member 2 (members) | `features/members/pages/MemberProfilePage.test.tsx` pins exact tab lists per role (RECEPTIONIST, TRAINER and OWNER), which blocks other features' profile tabs (an 'Attendance' tab from Member 5; same blocker as Member 4's 2026-10-28 row). Please make it check only the members feature's own tabs. The Attendance tab is not registered until then | Done (2026-12-23: the test checks only the built-in tabs; other features' tabs are allowed) |
| 2026-12-08 | Member 1 | Member 2 (owner dashboard) | Show the **Overdue follow-ups** card with `useFollowUpQueueQuery({ due: 'OVERDUE', size: 5 })` from `@/features/crm` (rows: `lead.fullName`, `lead.phone`, `channel`, `dueAt`; link with `leadPath(lead.id)`), and the `lead_conversion_rate` / `followups_due` metrics from the dashboard response | Done |
| 2026-12-22 | Member 2 | Member 5 (reporting mock) | In `frontend/src/features/reporting/mocks.ts` owner builder: return a real value for `lead_conversion_rate` instead of `unavailable(...)`, and add the `followups_due` metric (snapshot, count), so the owner dashboard shows them in mock mode | Open |
| 2026-12-21 | Member 5 | Member 1 (crm, tenant) | FYI + adopt when convenient: F6 is in `common`. You may replace `CrmProblemAdvice` / `TenantProblemAdvice` with `common.web.GlobalExceptionHandler` (same ProblemDetail shape: `type`, `title`, `code`, `detail`, `instance`, `fieldErrors[{field, message, code}]`), both local `PageResponse` copies with `common.api.PageResponse` (`of(page, mapper)` becomes `from(page, mapper)`), and `CrmRuleException` / `TenantRuleException` with `ApiException` and its subclasses (`NotFoundException`, `ConflictException`, `BusinessRuleException`; `extensions` become extra ProblemDetail members). Keep your codes. Until then your advices keep precedence (`HIGHEST_PRECEDENCE`, package-scoped); `common/web/CrmAdvicePrecedenceTest` and `TenantAdvicePrecedenceTest` check it | Open |
| 2026-12-21 | Member 5 | Member 2 (members, auth) | FYI + adopt when convenient: `MemberRuleException` / `MemberNotFoundException` may extend `BusinessRuleException` / `NotFoundException` (or `ApiException` for other statuses) so the global handler renders them everywhere. Once Spring Security is added, `AccessDeniedException` already maps to `403 FORBIDDEN` and `AuthenticationException` to `401 UNAUTHENTICATED` (matched by class name, no dependency needed in common). When springdoc lands, permit `/v3/api-docs/**` and `/swagger-ui/**` | Done |
| 2026-12-21 | Member 5 | Member 1 (backend skeleton) | Add `springdoc-openapi-starter-webmvc-ui` to `backend/pom.xml`, as listed in F3. Member 5 then adds the OpenAPI config in `common` (title Fitora API, bearer auth, grouped by module) | Open |
| 2026-12-21 | Member 5 | Member 1 (backend skeleton) | In `application.yml` set `spring.servlet.multipart.max-file-size: 5MB` and `max-request-size: 6MB`; Spring's 1 MB default rejects uploads that `StorageService` allows (shown as `422 FILE_TOO_LARGE` until then) | Open |
| 2026-12-21 | Member 5 | Member 1 (backend skeleton) | Add `backend/data/` (the local upload folder, `LocalStorageService`'s default `fitora.storage.root` of `data/uploads`) to `.gitignore`, and set `fitora.storage.root` per environment (dev, test, prod) | Open |
| 2026-12-21 | Member 5 | Member 2 (members) | A `MemberApi` lookup of a member's portal user id (memberId → userId, empty when the member has no portal account), for `NotificationApi.notifyMember` in M5-3 | Done |
| 2026-12-23 | Member 5 | Member 4 (billing) | Export `BILLING_PATHS` (or just the four report paths) from `@/features/billing`, so the `/app/reports` index can link to the billing reports without copying their URLs. Until then `features/reporting/reportLinks.ts` builds them from `ROUTES.app.billing` and its test checks they open the real pages | Open |
| 2026-12-23 | Member 5 | Member 4 (frontend architecture / app layouts) | Print styles in the app layouts: hide the sidebar and top bar when printing (e.g. `print:hidden` on them, and no fixed sidebar offset on the main area in print), so report pages print without a blank trailing sheet. Until then `ReportPage` (`features/reporting/components/ReportPage.tsx`) keeps its own small print stylesheet, which hides the rest of the page but leaves its space | Open |
| 2026-12-23 | Member 2 | Member 1 (crm docs) | Once `feature/m2-members-backend-b` is merged, update `docs/api/crm.md` and `docs/members/member-1.md`: the real `MemberApi` bean exists, so `POST /leads/{id}/convert` no longer answers `503 MEMBER_MODULE_UNAVAILABLE` | Open |
| 2026-12-24 | Member 5 | Member 2 (auth) | F5 `CurrentUser` (role, branch ids, user id, and the member id of a `MEMBER` user) for the attendance endpoints. Until then attendance reads the caller from its own `attendance/support/DevAttendanceCaller` (`X-Dev-Role`, `X-Dev-Branch-Ids`, like CRM's), to be deleted when `CurrentUser` lands | Open |
| 2026-12-24 | Member 5 | Member 3 (membership) | `MembershipValidationApi.checkAccess(memberId, branchId, at)` for attendance check-in (same call as Member 4's 2026-10-29 row), returning one of `OK`, `NO_MEMBERSHIP`, `NOT_STARTED`, `EXPIRED`, `FROZEN`, `CANCELLED`, `BRANCH_NOT_ALLOWED`, `OUTSIDE_ALLOWED_TIME` and the membership it is based on: `planName`, `startDate`, `endDate`, `daysLeft` (0 on the last day), `frozenUntil`, `allowedBranchNames` (empty = every branch), `allowedHours` (local from/to, null = any time). See docs/api/attendance.md#access-reason-codes. Until then attendance uses its own `attendance/support/MembershipAccessCheck`, whose default lets every non-archived member in with no membership shown | Open |
| 2026-12-24 | Member 5 | Member 2 (members) | For attendance (docs/api/attendance.md): (1) `phone` on `MemberApi`'s `MemberSummary`, so check-in results and visits can show it (sent as `null` until then); (2) a way for `searchForPicker` to include archived members (e.g. an `includeArchived` flag), so the reception lookup can show why an archived member is refused | Open |
| 2026-12-25 | Member 5 | Member 1 (reporting backend) | (1) Add attendance's keys to [Metrics keys](#metrics-keys): `checkins_today` (reception, count, visits started today; previous = yesterday), `occupancy_now` (reception, count, open visits started today; no previous) and `visits_period` (owner and reception, count, visits started in the period; previous = previous period), as defined in docs/api/attendance.md#dashboard-metrics and served by `attendance/service/AttendanceDashboardMetrics`. (2) A way for a module to supply a series (`DashboardMetricsProvider` returns only `DashboardMetric`), so attendance can serve `checkins_by_hour` for the reception and owner dashboards; until then it is not supplied | Open |
| 2026-12-24 | Member 5 | Member 3 (memberships) | Export `useExpiringQuery` (with `days`, `size`; `ExpiringMembership` type) and `MEMBERSHIPS_PATHS.expiring` from `@/features/memberships`, for the reception dashboard's **Expiring soon** list (`useExpiringQuery({ days: 7, size: 5 })`). Until then the card (`features/reporting/dashboards/reception/ExpiringSoonCard.tsx`) shows the `expiring_7d` count and links to `/app/memberships/expiring?days=7` | Open |
| 2026-12-25 | Member 2 | Member 1 (crm) | A lead converted into a member keeps its own copy of the name, phone and email after the member's personal data is erased (`POST /members/{id}/erase`, [`api/members.md`](api/members.md#post-iderase)). Please decide how to clear them on the converted lead, and tell me what you need from the member module (e.g. an event) | Open |
| 2026-12-29 | Member 4 | Member 5 (common) | `AuditService` is listed under Shared utilities, but `com.fitora.common` has no such class. Billing leaves `TODO(F6): AuditService.record(...)` at `INVOICE_CREATED` and `PAYMENT_RECORDED`, as member, crm, tenant and attendance do | Open |
| 2026-12-29 | Member 4 | Member 2 (members) | For billing's invoice lists (docs/api/billing.md#backend-notes-and-known-differences): (1) a batch `MemberApi.findSummaries(Collection<UUID>)` → `Map<UUID, MemberSummary>`, any status, so a page of invoices needs one call instead of one per member; (2) archived and erased members in `searchForPicker` (e.g. an `includeArchived` flag, as Member 5 asked on 2026-12-24), so their invoices can be found by name or number | Open |
| 2026-12-29 | Member 4 | Member 3 (membership, training) | FYI: the backend's billing API is `com.fitora.billing.api.BillingApi`, the "`InvoiceApi`" of docs/api/memberships.md. `createInvoice(NewInvoice)` joins the sale's transaction, and `findInvoice(invoiceId)` returns `balanceDue`. See [`api/billing.md`](api/billing.md#module-api-billingapi). The invoice source for PT is `PT` (billing's `InvoiceSource`), not `PT_PACKAGE` | Open |
| 2026-12-25 | Member 2 | All modules | FYI + adopt: `MemberApiStatus.ERASED` now exists (personal data erased; the id and member number stay, the name reads "Erased member"). Please treat it like `ARCHIVED` wherever you check the status, and make member names or free text you copied into your own tables respect erasing | Open |
