# CRM / Leads API (Module 2)

Status: **built** on `feature/m2-crm-leads`. Backend: `com.fitora.crm`. Frontend:
`frontend/src/features/crm` (MSW mocks in `mocks.ts` follow this file). Change this file first,
then the code. The design decisions are listed under [Decisions](#decisions).

- Base path: `/api/v1/leads`
- Content type: `application/json`. Timestamps are ISO-8601 UTC (`2026-10-19T08:30:00Z`); plain
  dates are `YYYY-MM-DD`. "Today" and day boundaries are `Asia/Colombo`, as on the dashboards.
- IDs are UUID strings.

## Conventions

Authentication, ProblemDetail errors and paging follow [`auth.md`](auth.md#conventions); branch
access follows [`members.md`](members.md#branch-access). In short:

- Tenant scope comes from the access token, never from the request. A lead of another tenant is
  always `404 LEAD_NOT_FOUND`, never `403`.
- A lead belongs to one **branch** (the branch the prospect is interested in). The current branch is
  the `X-Branch-Id` header; the lists and create use it. As on `GET /members`, only an `OWNER`
  may send the `branchId` query parameter instead: a branch id, or `ALL` for every branch. Any
  other role sending `branchId` gets `403 FORBIDDEN`. A lead (or a `branchId` / `homeBranchId`)
  outside the caller's branches is `403 FORBIDDEN`.
- Every error is `application/problem+json` with a stable `code`. Input validation is
  `400 VALIDATION_FAILED` with `fieldErrors`; a broken business rule is `422`; a uniqueness clash is
  `409` with a `fieldErrors` entry naming the clashing field.
- Lists take `page` (zero-based), `size` (default 20, max 100) and `sort` (`field,asc|desc`), and
  return `PageResponse<T>`.

Common codes for every endpoint below:

| Status | code                | When                                                  |
| ------ | ------------------- | ----------------------------------------------------- |
| 400    | `VALIDATION_FAILED` | Malformed body or invalid fields (with `fieldErrors`) |
| 400    | `BRANCH_REQUIRED`   | `X-Branch-Id` missing on list or create               |
| 401    | `UNAUTHENTICATED`   | Missing/expired access token                          |
| 403    | `FORBIDDEN`         | Role not allowed, or branch / lead outside the caller's branches |
| 404    | `LEAD_NOT_FOUND`    | No such lead **in this tenant** (every `/{id}` endpoint) |

### Roles

| Action                                            | OWNER | RECEPTIONIST | TRAINER / FINANCE / MEMBER / SUPER_ADMIN |
| ------------------------------------------------- | :---: | :----------: | :--------------------------------------: |
| List, read, create, update, change status         |   ✓   |  ✓ (own branches) |                                     |
| Follow-ups (list, schedule, log, complete, cancel) |  ✓   |  ✓ (own branches) |                                     |
| Convert to member                                 |   ✓   |  ✓ (own branches) |                                     |
| `DELETE /leads/{id}`                              |   ✓   |              |                                          |

Everyone else gets `403 FORBIDDEN` everywhere in this module. Role checks run before body
validation.

## Types

```ts
/** Open: NEW, CONTACTED, TRIAL. Closed: CONVERTED (final), LOST (can be reopened). */
type LeadStatus = 'NEW' | 'CONTACTED' | 'TRIAL' | 'CONVERTED' | 'LOST';
type LeadSource = 'WALK_IN' | 'PHONE' | 'WEBSITE' | 'SOCIAL_MEDIA' | 'REFERRAL' | 'OTHER';

type FollowUpChannel = 'CALL' | 'WHATSAPP' | 'SMS' | 'EMAIL' | 'VISIT' | 'OTHER';
type FollowUpStatus = 'SCHEDULED' | 'DONE' | 'CANCELLED';
type FollowUpOutcome = 'REACHED' | 'NO_ANSWER' | 'LEFT_MESSAGE' | 'WRONG_NUMBER';

interface Lead {
  id: UUID;
  branchId: UUID;
  branchName: string;
  firstName: string;            // 1–60
  lastName: string | null;      // ≤ 60 (required later, on convert)
  fullName: string;             // "first last", for lists
  phone: string;                // E.164
  email: string | null;         // stored lower case
  source: LeadSource;
  sourceDetail: string | null;  // ≤ 120, e.g. referrer's name or campaign
  interest: string | null;      // ≤ 200, e.g. "Weight loss, PT"
  notes: string | null;         // ≤ 1000
  status: LeadStatus;
  lostReason: string | null;    // set while LOST, ≤ 500
  statusChangedAt: string;      // timestamp
  lastContactedAt: string | null; // latest DONE follow-up
  nextFollowUpAt: string | null;  // earliest SCHEDULED follow-up
  overdue: boolean;               // nextFollowUpAt < now
  convertedMember: { id: UUID; memberNumber: string } | null; // set while CONVERTED
  convertedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface FollowUp {
  id: UUID;
  leadId: UUID;
  channel: FollowUpChannel;
  status: FollowUpStatus;
  dueAt: string | null;         // SCHEDULED: when; DONE: null if it was logged without a schedule
  completedAt: string | null;   // DONE only
  outcome: FollowUpOutcome | null; // DONE only
  notes: string | null;         // ≤ 1000
  overdue: boolean;             // SCHEDULED and dueAt < now
  createdAt: string;
}

/** A row of the follow-up work queue (GET /leads/followups). */
interface FollowUpQueueItem extends FollowUp {
  lead: { id: UUID; fullName: string; phone: string; status: LeadStatus; branchId: UUID };
}
```

## Leads

### `GET /leads`: list and filter

Query:

| Param      | Meaning |
| ---------- | ------- |
| `status`   | Repeatable `LeadStatus`. Default: the open ones (`NEW`, `CONTACTED`, `TRIAL`). |
| `source`   | Repeatable `LeadSource`. Default: all. |
| `search`   | Case-insensitive, ≥ 2 chars: matches first/last name, email, or phone (digits only, so `0771234567` finds `+94771234567`). Shorter is ignored. |
| `followUp` | `OVERDUE` (a scheduled follow-up is past due), `DUE` (due before tomorrow, overdue included) or `NONE` (no scheduled follow-up). Default: any. |
| `branchId` | `OWNER` only: a branch id, or `ALL`. Replaces `X-Branch-Id`. Not a branch of this tenant → `400 BRANCH_NOT_IN_TENANT`; not a UUID or `ALL` → `400 VALIDATION_FAILED` (`INVALID_FORMAT`). Other roles → `403`. |
| `page`, `size`, `sort` | `sort`: `createdAt` (default `createdAt,desc`), `nextFollowUpAt` (nulls last), `firstName`, `statusChangedAt`. |

Returns `PageResponse<Lead>`.

### `POST /leads`: create

```json
{
  "firstName": "Nimali", "lastName": "Perera", "phone": "+94771234567",
  "email": "nimali@example.com", "source": "WALK_IN", "sourceDetail": null,
  "interest": "Weight loss", "notes": null,
  "branchId": null,
  "firstFollowUp": { "channel": "CALL", "dueAt": "2026-12-10T04:30:00Z" }
}
```

- `branchId` defaults to `X-Branch-Id`; it must be a branch of this tenant the caller may act in.
- `firstFollowUp` is optional: it schedules the first follow-up in the same request.
- Starts `NEW`. Returns `201 Lead` with a `Location` header. Audited (`LEAD_CREATED`).

| Status | code                  | When |
| ------ | --------------------- | ---- |
| 400    | `BRANCH_NOT_IN_TENANT`| `branchId` is not a branch of this tenant (field `branchId`) |
| 409    | `LEAD_PHONE_EXISTS`   | An **open** lead in this tenant already has this phone (field `phone`; extension `existingLeadId`) |

### `GET /leads/{id}`

Returns `Lead`.

### `PATCH /leads/{id}`: edit details

Body: any of `{ firstName, lastName, phone, email, source, sourceDetail, interest, notes, branchId }`.
A field left out is unchanged; `null` clears an optional field and is `REQUIRED` for a required
one. Status is changed with the endpoints below, not here. Returns the updated `Lead`. Audited
(`LEAD_UPDATED`, `{ before, after }` of the changed fields; `notes` text is not copied).

| Status | code                 | When |
| ------ | -------------------- | ---- |
| 409    | `LEAD_PHONE_EXISTS`  | As on create |
| 422    | `LEAD_CONVERTED`     | The lead is `CONVERTED` (read-only from then on) |

### `PATCH /leads/{id}/status`: move through the pipeline

```json
{ "status": "LOST", "lostReason": "Joined a gym closer to home" }
```

| From \ to       | `NEW` | `CONTACTED` | `TRIAL` | `LOST` | `CONVERTED` |
| --------------- | :---: | :---------: | :-----: | :----: | :---------: |
| `NEW`           |   —   |      ✓      |    ✓    |   ✓    | 422 `CONVERSION_REQUIRED` |
| `CONTACTED`     |   ✓   |      —      |    ✓    |   ✓    | 422 `CONVERSION_REQUIRED` |
| `TRIAL`         |   ✓   |      ✓      |    —    |   ✓    | 422 `CONVERSION_REQUIRED` |
| `LOST` (reopen) |   ✓   |      ✓      |    ✓    |   —    | 422 `CONVERSION_REQUIRED` |
| `CONVERTED`     | 422 `LEAD_CONVERTED` | 422 | 422 | 422 | 422 |

- Setting the current status again is a no-op (`200`, nothing audited).
- `lostReason` (≤ 500) is required for `LOST`, ignored otherwise, and cleared on reopen.
- Moving to `LOST` cancels the lead's scheduled follow-ups.
- Reopening a `LOST` lead (to `NEW`, `CONTACTED` or `TRIAL`) is `409 LEAD_PHONE_EXISTS` when
  another open lead now has the same phone.
- `CONVERTED` is reached only through [`POST /leads/{id}/convert`](#post-leadsidconvert-convert-to-member).
- Returns the updated `Lead`. Audited (`LEAD_STATUS_CHANGED`, `{ from, to, lostReason }`).

### `DELETE /leads/{id}` (`OWNER`)

Deletes the lead and its follow-ups for good (personal data of someone who never joined). `204`.
Audited (`LEAD_DELETED`, name and phone not copied).

| Status | code             | When |
| ------ | ---------------- | ---- |
| 422    | `LEAD_CONVERTED` | A converted lead is kept as the member's history |

## Follow-ups

A follow-up is either **scheduled** (`SCHEDULED`, with `dueAt`) and later completed or cancelled, or
**logged** straight away as `DONE` (a contact that just happened). Follow-up writes need an open
lead (`NEW`, `CONTACTED`, `TRIAL`); otherwise `422 LEAD_CLOSED`.

Side effects on the lead, in the same transaction:

- `nextFollowUpAt` = earliest `dueAt` of its `SCHEDULED` follow-ups (or `null`).
- `lastContactedAt` = latest `completedAt` of its `DONE` follow-ups.
- The first `DONE` follow-up of a `NEW` lead moves it to `CONTACTED` (audited as a status change).

### `GET /leads/{id}/followups`

Returns `FollowUp[]`, not paged: `SCHEDULED` first by `dueAt` ascending, then the rest by
`completedAt` / `updatedAt` descending.

### `POST /leads/{id}/followups`: schedule or log

```json
{ "action": "SCHEDULE", "channel": "CALL", "dueAt": "2026-12-10T04:30:00Z", "notes": "Ask about PT" }
```
```json
{ "action": "LOG", "channel": "WHATSAPP", "outcome": "REACHED", "completedAt": null, "notes": "Coming Saturday" }
```

- `SCHEDULE`: `dueAt` required, at most 1 year ahead (a past `dueAt` is allowed, for back-filling).
- `LOG`: `outcome` required; `completedAt` defaults to now and may not be in the future.
- Returns `201 FollowUp`.

### `POST /leads/{id}/followups/{followUpId}/complete`

```json
{ "outcome": "NO_ANSWER", "notes": null, "completedAt": null,
  "next": { "channel": "CALL", "dueAt": "2026-12-11T04:30:00Z" } }
```

Marks a `SCHEDULED` follow-up `DONE`. `next` (optional) schedules the following one in the same
request, which is the usual desk flow ("no answer, call again tomorrow"). Returns
`{ completed: FollowUp, next: FollowUp | null }`.

### `PATCH /leads/{id}/followups/{followUpId}`: reschedule

Body: any of `{ channel, dueAt, notes }`. Only while `SCHEDULED`. Returns the updated `FollowUp`.

### `POST /leads/{id}/followups/{followUpId}/cancel`

Marks a `SCHEDULED` follow-up `CANCELLED`. Returns the updated `FollowUp`.

| Status | code                         | When (follow-up endpoints) |
| ------ | ---------------------------- | -------------------------- |
| 404    | `FOLLOWUP_NOT_FOUND`         | No such follow-up on this lead |
| 422    | `LEAD_CLOSED`                | The lead is `CONVERTED` or `LOST` |
| 422    | `FOLLOWUP_NOT_SCHEDULED`     | Complete, reschedule or cancel of a follow-up that is not `SCHEDULED` |

### `GET /leads/followups`: the follow-up work queue

The desk's "who to call" list across leads, and the source of the owner dashboard's
**Overdue follow-ups** card. Only `SCHEDULED` follow-ups of open leads.

Query: `due` = `OVERDUE` (`dueAt < now`), `DUE` (`dueAt` before tomorrow 00:00 Asia/Colombo,
overdue included; same set as the `followups_due` metric) or `UPCOMING` (`dueAt ≥ now`), default
`DUE`; `branchId` as on `GET /leads`; `page`, `size`; `sort` `dueAt` (default `dueAt,asc`).

Returns `PageResponse<FollowUpQueueItem>`. (A literal path: it never matches `/leads/{id}`.)

## Conversion to member

### `POST /leads/{id}/convert`: convert to member

Registers the lead as an ACTIVE member through Module 4's `MemberApi.createFromLead(...)` and marks
the lead `CONVERTED`. A lead holds only some of what a member needs, so the UI prefills the member
form from the lead and sends **every** member field; the server does not merge lead values in.

```json
{
  "firstName": "Nimali", "lastName": "Perera", "preferredName": null,
  "gender": "FEMALE", "dateOfBirth": "1996-04-02",
  "phone": "+94771234567", "email": "nimali@example.com",
  "address": { "line1": "5 Lake Rd", "line2": null, "city": "Kandy", "postalCode": null },
  "idType": "NIC", "idNumber": "199612345678",
  "homeBranchId": null, "joinedOn": null,
  "emergencyContacts": [ { "name": "Sunil Perera", "relationship": "Father", "phone": "+94771234568", "alternatePhone": null } ]
}
```

- Field rules, `fieldErrors` codes and field paths are exactly those of member registration
  ([`members.md` › Field rules](members.md#field-rules)): `MemberValidationException` problems are
  passed through unchanged, so the member form shows them inline.
- `homeBranchId` defaults to the lead's `branchId`; `joinedOn` defaults to today.
- Allowed from any status except `CONVERTED` (a `LOST` lead who comes back can be converted).
- Two concurrent converts of one lead: the lead row is locked first, so the second gets
  `422 LEAD_ALREADY_CONVERTED` and no second member is created.
- Returns `200 { lead: Lead, member: { id, memberNumber, fullName } }`. The UI links to the new
  member's profile. Audited (`LEAD_CONVERTED`, `{ memberId, memberNumber }`).

| Status | code                       | When |
| ------ | -------------------------- | ---- |
| 400    | `VALIDATION_FAILED`        | Member fields invalid (paths as in `members.md`) |
| 400    | `BRANCH_NOT_IN_TENANT`     | `homeBranchId` not a branch of this tenant (field `homeBranchId`) |
| 403    | `FORBIDDEN`                | `homeBranchId` outside the caller's branches |
| 409    | `ID_NUMBER_ALREADY_EXISTS` | Already a member with this ID (field `idNumber`; extensions `existingMemberId`, `existingMemberNumber`, as from `MemberRuleException.getExtensions()`) |
| 422    | `LEAD_ALREADY_CONVERTED`   | The lead is already `CONVERTED` |
| 503    | `MEMBER_MODULE_UNAVAILABLE`| No `MemberApi` bean is deployed (the member module is not merged yet; see [Development stand-ins](#development-stand-ins-until-auth)) |

### How it works (backend)

```
POST /leads/{id}/convert
 └─ LeadConversionService.convert(leadId, req)            @Transactional
     ├─ memberApi = ObjectProvider<MemberApi>.getIfAvailable(); none → 503
     ├─ lead = leads.lockByIdAndTenantId(leadId, tenantId)  SELECT … FOR UPDATE
     ├─ status == CONVERTED → 422 LEAD_ALREADY_CONVERTED
     └─ memberApi.createFromLead(new CreateMemberFromLead(
            lead.id, req.homeBranchId ?: lead.branchId, firstName, lastName, preferredName,
            gender, dateOfBirth, phone, email, address, idType, idNumber, joinedOn,
            emergencyContacts))
          └─ (member module, joins this transaction) saves the member and publishes
             MemberCreatedEvent(memberId, tenantId, memberNumber, homeBranchId, leadId, occurredAt)

on commit of that transaction:
 └─ LeadConversionListener.onMemberCreated(event)
        @TransactionalEventListener(phase = BEFORE_COMMIT)
     ├─ event.leadId == null → ignore (desk registration)
     ├─ lead = leads.find(event.tenantId, event.leadId); missing → log and ignore
     ├─ already CONVERTED to event.memberId → no-op (idempotent)
     ├─ already CONVERTED to another member → throw (rolls the registration back)
     └─ lead.markConverted(memberId, memberNumber, occurredAt); cancel its scheduled follow-ups;
        audit LEAD_CONVERTED
```

- **The listener is the only code that sets `CONVERTED`.** It also covers any other caller of
  `createFromLead` with a `leadId`.
- It runs `BEFORE_COMMIT`, i.e. inside the registering transaction: the member and the lead's
  `CONVERTED` commit or roll back together, and a registration that is rolled back changes nothing,
  which is what `members.md` asks of listeners. (`AFTER_COMMIT` would need a second transaction and
  leave a window, or a failure, with a member but an open lead.)
- The controller builds the response by reading the lead again after `convert` returns (the
  listener has run by then).
- Errors from the member module (`MemberValidationException`, `MemberRuleException`) are mapped by
  the CRM problem handler to the same status, `code`, `fieldErrors` and extensions.
- Never touches the member module's repository or service: only `com.fitora.member.api` and
  `com.fitora.member.events` (`ArchitectureTest`).

## Dashboard metrics

CRM implements the reporting module's `DashboardMetricsProvider` (see
[`contracts.md`](../contracts.md#cross-module-extension-points)), class `CrmDashboardMetrics`:

```java
// com.fitora.reporting.api
public interface DashboardMetricsProvider {
    List<DashboardMetric> metrics(DashboardRole role, DashboardQuery query);
}
record DashboardQuery(LocalDate from, LocalDate to, List<UUID> branchIds /* null = all */) { … }
record DashboardMetric(String key, String label, BigDecimal value, MetricUnit unit,
                       BigDecimal previousValue, String warning) { … }
```

`OWNER` gets both metrics below, `RECEPTION` gets `followups_due`, other roles nothing. They serve
`GET /api/v1/dashboards/{role}?from&to&branchId`. No `branchId` = all branches the caller may see.

| key                    | unit      | Dashboard(s)       | Definition |
| ---------------------- | --------- | ------------------ | ---------- |
| `lead_conversion_rate` | `percent` | owner              | Of the leads **created** in `[from, to]` (Asia/Colombo dates), the share that are `CONVERTED` now, × 100, one decimal. `previousValue`: same for the previous period of equal length. No leads created → `value: null` with warning `{ key: "lead_conversion_rate", message: "No leads were created in this period." }`. |
| `followups_due`        | `count`   | reception, owner   | `SCHEDULED` follow-ups of open leads with `dueAt` before tomorrow 00:00 Asia/Colombo (overdue included). A "now" number: `from`/`to` are ignored and `previousValue` is `null`. |

The **Overdue follow-ups** list on the owner dashboard is not part of the metrics response (it has
no lists): the card reads `GET /leads/followups?due=OVERDUE&size=5` through a hook exported from
`@/features/crm` (`useFollowUpQueueQuery`).

## Database (`V202612081500__crm_init.sql`)

Singular table names; every table carries `tenant_id` and every query filters by it. Entities
`Lead` and `LeadFollowUp` extend `com.fitora.common.domain.TenantScopedEntity` (`tenant_id` from
`TenantContext` on first save); ids assigned by the application, `@Version` for optimistic
locking. No foreign keys into other modules' tables (`branch`, `member`), as in the member
migrations: those are checked through `BranchApi` / `MemberApi`.

```sql
CREATE TABLE lead (
    id                    UUID PRIMARY KEY,
    tenant_id             UUID          NOT NULL,
    branch_id             UUID          NOT NULL,
    first_name            VARCHAR(60)   NOT NULL,
    last_name             VARCHAR(60),
    phone                 VARCHAR(16)   NOT NULL,   -- E.164
    email                 VARCHAR(254),             -- lower case
    source                VARCHAR(20)   NOT NULL,
    source_detail         VARCHAR(120),
    interest              VARCHAR(200),
    notes                 VARCHAR(1000),
    status                VARCHAR(20)   NOT NULL,
    lost_reason           VARCHAR(500),
    status_changed_at     TIMESTAMPTZ   NOT NULL,
    last_contacted_at     TIMESTAMPTZ,
    next_followup_at      TIMESTAMPTZ,              -- kept by the service
    converted_member_id   UUID,
    converted_member_number VARCHAR(20),
    converted_at          TIMESTAMPTZ,
    created_by            UUID,                     -- staff user; null until auth (F5)
    created_at            TIMESTAMPTZ   NOT NULL,
    updated_at            TIMESTAMPTZ   NOT NULL,
    version               BIGINT        NOT NULL DEFAULT 0,
    CONSTRAINT ck_lead_status CHECK (status IN ('NEW', 'CONTACTED', 'TRIAL', 'CONVERTED', 'LOST')),
    CONSTRAINT ck_lead_source CHECK (source IN ('WALK_IN', 'PHONE', 'WEBSITE', 'SOCIAL_MEDIA', 'REFERRAL', 'OTHER')),
    CONSTRAINT ck_lead_converted CHECK ((status = 'CONVERTED') = (converted_member_id IS NOT NULL)),
    CONSTRAINT ck_lead_lost_reason CHECK (status <> 'LOST' OR lost_reason IS NOT NULL)
);

-- One open lead per phone in a tenant (409 LEAD_PHONE_EXISTS).
CREATE UNIQUE INDEX ux_lead_tenant_open_phone ON lead (tenant_id, phone)
    WHERE status IN ('NEW', 'CONTACTED', 'TRIAL');
-- A member is converted from at most one lead.
CREATE UNIQUE INDEX ux_lead_tenant_converted_member ON lead (tenant_id, converted_member_id)
    WHERE converted_member_id IS NOT NULL;
CREATE INDEX ix_lead_tenant_branch_status ON lead (tenant_id, branch_id, status);
CREATE INDEX ix_lead_tenant_created_at ON lead (tenant_id, created_at);

CREATE TABLE lead_followup (
    id            UUID PRIMARY KEY,
    tenant_id     UUID          NOT NULL,
    lead_id       UUID          NOT NULL REFERENCES lead (id) ON DELETE CASCADE,
    channel       VARCHAR(20)   NOT NULL,
    status        VARCHAR(20)   NOT NULL,
    due_at        TIMESTAMPTZ,
    completed_at  TIMESTAMPTZ,
    outcome       VARCHAR(20),
    notes         VARCHAR(1000),
    created_by    UUID,
    completed_by  UUID,
    created_at    TIMESTAMPTZ   NOT NULL,
    updated_at    TIMESTAMPTZ   NOT NULL,
    version       BIGINT        NOT NULL DEFAULT 0,
    CONSTRAINT ck_lead_followup_channel CHECK (channel IN ('CALL', 'WHATSAPP', 'SMS', 'EMAIL', 'VISIT', 'OTHER')),
    CONSTRAINT ck_lead_followup_status CHECK (status IN ('SCHEDULED', 'DONE', 'CANCELLED')),
    CONSTRAINT ck_lead_followup_outcome CHECK (outcome IS NULL OR outcome IN ('REACHED', 'NO_ANSWER', 'LEFT_MESSAGE', 'WRONG_NUMBER')),
    CONSTRAINT ck_lead_followup_scheduled CHECK (status <> 'SCHEDULED' OR due_at IS NOT NULL),
    CONSTRAINT ck_lead_followup_done CHECK (status <> 'DONE' OR (completed_at IS NOT NULL AND outcome IS NOT NULL))
);

CREATE INDEX ix_lead_followup_lead ON lead_followup (lead_id);
-- The work queue and followups_due.
CREATE INDEX ix_lead_followup_tenant_due ON lead_followup (tenant_id, due_at)
    WHERE status = 'SCHEDULED';
```

## Field rules and `fieldErrors` codes

Strings are trimmed; blank counts as missing.

| Field | Rule | `code` when broken |
| ----- | ---- | ------------------ |
| `firstName` | required, ≤ 60 | `REQUIRED`, `TOO_LONG` |
| `lastName` | optional, ≤ 60 | `TOO_LONG` |
| `phone` | required, E.164 (UI sends `+947…` for `07…`) | `REQUIRED`, `INVALID_PHONE` |
| `email` | optional, valid, ≤ 254, stored lower case | `INVALID_EMAIL`, `TOO_LONG` |
| `source`, `channel`, `action`, `status`, `outcome` | one of the listed values | `REQUIRED`, `INVALID_FORMAT` |
| `sourceDetail` / `interest` / `notes` | optional, ≤ 120 / 200 / 1000 | `TOO_LONG` |
| `lostReason` | required for `LOST`, ≤ 500 | `REQUIRED`, `TOO_LONG` |
| `branchId` | a branch of this tenant the caller may act in | `BRANCH_NOT_IN_TENANT` |
| `dueAt` | required for `SCHEDULE` and `next`; ≤ 1 year ahead | `REQUIRED`, `OUT_OF_RANGE` |
| `outcome` | required for `LOG` and complete | `REQUIRED` |
| `completedAt` | optional, not in the future | `IN_FUTURE` |
| query `status`, `source`, `followUp`, `due`, `page`, `size` | a listed value; `page` ≥ 0; `size` 1–100 | `INVALID_FORMAT`, `OUT_OF_RANGE` |
| query `sort` | a listed field, `asc`/`desc` | `INVALID_SORT` |

## For other modules (backend)

- No public `crm.api` interface and no events yet: nothing outside CRM needs one. Reporting reads
  CRM numbers through `DashboardMetricsProvider`.
- Uses: `MemberApi.createFromLead` and `MemberCreatedEvent` (Module 4), `BranchApi`
  (`isBranchOfCurrentTenant`, `findBranches`) (Module 1), `TenantContext` / `TenantScopedEntity`
  (common), `AuditService` once F6 lands.

## Audit

`entityType: "LEAD"`: `LEAD_CREATED`, `LEAD_UPDATED`, `LEAD_STATUS_CHANGED`, `LEAD_CONVERTED`,
`LEAD_DELETED`. Follow-ups are not audited (the follow-up history is the record). Note text is
never copied into the audit log. Not emitted yet: the calls are marked `TODO(F6)` in the services
until `AuditService` lands.

## Development stand-ins (until auth)

As in [`tenant.md`](tenant.md#development-stand-ins-until-auth): the caller comes from `fitora.dev.*`
and the `X-Dev-Role` / `X-Dev-Tenant-Id` / `X-Dev-Branch-Ids` headers. `created_by` /
`completed_by` stay `null`.

**Member module stand-in.** `dev` does not have the member module yet. So that CRM compiles, the
nine files of `com.fitora.member.api` and `com.fitora.member.events` are copied **byte for byte**
from `origin/feature/m2-members-backend-b` (`MemberApi`, `CreateMemberFromLead`,
`MemberCreatedEvent`, `MemberSummary`, `MemberPickerItem`, `MemberApiStatus` and the three
exceptions). When that branch merges, git sees identical files. There is no `MemberApi` bean until
then, so `POST /leads/{id}/convert` answers `503 MEMBER_MODULE_UNAVAILABLE`; the integration tests
use a fake `MemberApi` that publishes `MemberCreatedEvent` like the real one.

## Error code index

| code                       | Status | Endpoint(s) |
| -------------------------- | ------ | ----------- |
| `LEAD_NOT_FOUND`           | 404    | every `/{id}` endpoint |
| `FOLLOWUP_NOT_FOUND`       | 404    | follow-up `/{followUpId}` endpoints (also a `followUpId` that is not a UUID) |
| `BRANCH_REQUIRED`          | 400    | list, create, queue |
| `BRANCH_NOT_IN_TENANT`     | 400    | create, update, convert |
| `LEAD_PHONE_EXISTS`        | 409    | create, update, status (reopen) |
| `ID_NUMBER_ALREADY_EXISTS` | 409    | convert |
| `LEAD_CONVERTED`           | 422    | update, status, delete |
| `LEAD_ALREADY_CONVERTED`   | 422    | convert |
| `CONVERSION_REQUIRED`      | 422    | status (to `CONVERTED`) |
| `LEAD_CLOSED`              | 422    | follow-up writes |
| `FOLLOWUP_NOT_SCHEDULED`   | 422    | complete, reschedule, cancel |
| `MEMBER_MODULE_UNAVAILABLE`| 503    | convert (no `MemberApi` bean) |

## Frontend

`@/features/crm`, routes for `OWNER` and `RECEPTIONIST`:

| Route | Page |
| ----- | ---- |
| `/app/leads` | List with search, status, source, follow-up and (owner) branch filters; "New lead" (optionally with the first follow-up); the "Follow-ups due" queue (`due=DUE`) beside it |
| `/app/leads/:leadId` | Details, edit, change status, delete (owner), follow-ups (schedule, log, done with an optional next one, reschedule, cancel) |
| `/app/leads/:leadId/convert` | Member form prefilled from the lead; on success opens the new member's profile |

The members feature exports no registration form, so the conversion form lives in CRM (request row
in `contracts.md`). Public exports: `crmFeature`, `useFollowUpQueueQuery`, `leadPath` and the
queue types.

## Decisions

1. The conversion listener is `@TransactionalEventListener(phase = BEFORE_COMMIT)`: the member and
   the lead's `CONVERTED` commit or roll back together.
2. `followups_due` counts overdue follow-ups and those due today.
3. One **open** lead per phone (`409 LEAD_PHONE_EXISTS`); `LOST` and `CONVERTED` leads do not
   block a new one.
4. No "link to an existing member": `ID_NUMBER_ALREADY_EXISTS` is passed through with the existing
   member's id, and the form links to the member search.
5. `lead_conversion_rate` is a cohort rate (of the leads created in the range, the share converted
   now), `null` when none were created.
6. Lead assignment (`assignedStaffId`) and reminder rules are out of scope until the auth staff
   directory exists.
7. The conversion form is CRM's own until Member 2 exports a reusable member form.
