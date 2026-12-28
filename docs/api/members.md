# Member Records API (Module 4)

Change this file first, then the code. The frontend mocks
(`frontend/src/features/members/mocks.ts`) follow the same contract.

**Backend status** (`com.fitora.member`):

| Endpoints | Status |
| --------- | ------ |
| Search, register, profile, update, archive, restore, erase | Built |
| Emergency contacts, health warnings, trainer, QR token, notes | Built |
| [Module API](#module-api-for-other-modules) (`MemberApi`, `MemberCreatedEvent`) | Built |
| Photo, documents ([Files](#files)) | **Not built yet** (mocks only) |
| `/me/profile` | **Not built yet** (mocks only) |

The built endpoints still run without real authentication and without an audit log; see
[Development stand-ins](#development-stand-ins-until-auth).

- Base path: `/api/v1/members`
- Member self-service: `/api/v1/me/profile`
- Content type: `application/json`, except uploads (`multipart/form-data`). Timestamps are ISO-8601
  UTC (`2026-10-19T08:30:00Z`); plain dates (`dateOfBirth`, `joinedOn`) are `YYYY-MM-DD` with no
  time zone. The UI shows times in `Asia/Colombo`.
- IDs are UUID strings.

## Conventions

Authentication, ProblemDetail errors, paging and roles follow [`auth.md`](auth.md#conventions).
In short:

- Tenant scope comes from the access token. A member of another tenant is always
  `404 MEMBER_NOT_FOUND`, never `403`.
- Every error is `application/problem+json` with a stable `code`. The UI picks its message from
  `code`. `fieldErrors[].field` uses the request property path, e.g. `phone`,
  `emergencyContacts[0].phone`, `address.city`.
- Input validation is `400 VALIDATION_FAILED` with `fieldErrors`. A broken business rule is
  `422` with its own `code`. A uniqueness clash is `409`.
- Lists take `page` (zero-based), `size` (default 20, max 100) and `sort` (`field,asc|desc`), and
  return `PageResponse<T>`.

Common codes for every endpoint below:

| Status | code                 | When                                                   |
| ------ | -------------------- | ------------------------------------------------------ |
| 400    | `VALIDATION_FAILED`  | Malformed body or invalid fields (with `fieldErrors`)  |
| 401    | `UNAUTHENTICATED`    | Missing/expired access token                           |
| 400    | `BRANCH_REQUIRED`    | `X-Branch-Id` missing on search or register            |
| 403    | `FORBIDDEN`          | Role not allowed, `X-Branch-Id` not one of the caller's branches, member outside the caller's branches, or (TRAINER) member not assigned to the caller. See [Branch access](#branch-access) and [Roles](#roles). |
| 404    | `MEMBER_NOT_FOUND`   | No such member **in this tenant**                      |
| 422    | `MEMBER_ARCHIVED`    | Any write to an archived member other than `restore` or `erase` |
| 422    | `MEMBER_ERASED`      | Any write to a member whose personal data was [erased](#post-iderase), `restore` and `erase` included |

### Branch access

A member belongs to one **home branch**. The current branch is the `X-Branch-Id` header (project
rule, see [`auth.md`](auth.md#authentication)). The server checks that the caller may act in that
branch; otherwise it returns `403 FORBIDDEN`.

- **Search** (`GET /`) returns members whose `homeBranchId` is `X-Branch-Id`. Only an `OWNER` may
  widen this with the `branchId` query parameter (see [Search](#get---search)).
- **Register** creates the member in `X-Branch-Id` unless the body names another `homeBranchId`
  the caller may act in.
- **By-id endpoints** (`/{id}/…`) work for any member whose home branch is one of the caller's
  branches (owners: all branches), whatever `X-Branch-Id` is. A link to a member keeps working after
  the user switches branch. Any other member returns `403 FORBIDDEN`.
- A missing `X-Branch-Id` on search or register returns `400 BRANCH_REQUIRED`. An `X-Branch-Id`
  that is not a branch of this gym (unknown, or another gym's) is never one of the caller's
  branches, so it returns `403 FORBIDDEN`.

### Roles

| Action                                                       | OWNER | RECEPTIONIST | TRAINER            |
| ------------------------------------------------------------ | :---: | :----------: | :----------------: |
| Search, view profile, health warnings, emergency contacts     |   ✓   |      ✓       | assigned members only, read-only |
| Register, update, photo, emergency contacts, health warnings |   ✓   |      ✓       |                    |
| Assign trainer, regenerate QR                                |   ✓   |      ✓       |                    |
| Documents (list, upload, download, delete)                   |   ✓   |      ✓       |                    |
| Notes (read, add, pin, edit, delete)                         |   ✓   |      ✓       |                    |
| Archive, restore                                             |   ✓   |      ✓       |                    |
| Erase personal data                                          |   ✓   |              |                    |
| `branchId` filter across branches                            |   ✓   |              |                    |

- **OWNER and RECEPTIONIST** manage members.
- **TRAINER** is read-only and sees only members whose `assignedTrainerId` is the trainer's own
  user id. Search returns only those members. A by-id read of any other member, and every write,
  returns `403 FORBIDDEN`. Trainers get no notes and no documents.
- **FINANCE** (and `MEMBER`, outside `/me/profile`) has no access: every endpoint returns
  `403 FORBIDDEN`.

## Types

```ts
type MemberStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED' | 'ERASED';
type Gender = 'MALE' | 'FEMALE' | 'OTHER' | 'PREFER_NOT_TO_SAY';
type IdType = 'NIC' | 'PASSPORT' | 'DRIVING_LICENCE';
type Severity = 'LOW' | 'MEDIUM' | 'HIGH';
type PortalAccess = 'NONE' | 'INVITED' | 'ACTIVE';
type DocumentCategory = 'ID_COPY' | 'MEDICAL_CLEARANCE' | 'WAIVER' | 'OTHER';

interface Address {
  line1: string;
  line2: string | null;
  city: string;
  postalCode: string | null;
}

interface EmergencyContact {
  id: UUID;
  name: string;
  relationship: string;          // free text, e.g. "Mother", "Spouse"
  phone: string;                 // E.164
  alternatePhone: string | null; // E.164
}

interface HealthWarning {
  id: UUID;
  condition: string;             // e.g. "Asthma"
  severity: Severity;
  notes: string | null;
  active: boolean;               // inactive warnings are history, never shown in the banner
  createdAt: string;
  updatedAt: string;
}

/** Row in the members list. */
interface MemberSummary {
  id: UUID;
  memberNumber: string;          // "MEM-000001"
  firstName: string;
  lastName: string;
  preferredName: string | null;
  phone: string | null;          // null only when ERASED
  email: string | null;
  photoUrl: string | null;
  status: MemberStatus;
  homeBranchId: UUID;
  homeBranchName: string;
  assignedTrainerId: UUID | null;
  assignedTrainerName: string | null;
  joinedOn: string;              // YYYY-MM-DD
  activeHealthWarningCount: number;
  highestActiveSeverity: Severity | null;
}

/** Full profile. */
interface Member extends MemberSummary {
  gender: Gender;
  // The next four are null only when ERASED.
  dateOfBirth: string | null;    // YYYY-MM-DD
  address: Address | null;
  idType: IdType | null;
  idNumber: string | null;
  qrToken: string;
  portalAccess: PortalAccess;
  emergencyContacts: EmergencyContact[];   // at least one, none when ERASED
  healthWarnings: HealthWarning[];         // active and inactive: active first, then oldest first
  archivedAt: string | null;
  archiveReason: string | null;
  erasedAt: string | null;       // set when ERASED
  createdAt: string;
  updatedAt: string;
}

interface MemberNote {
  id: UUID;
  body: string;
  pinned: boolean;
  authorId: UUID;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

interface MemberDocument {
  id: UUID;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  category: DocumentCategory;
  description: string | null;
  url: string;                   // pre-signed, see "Files"
  uploadedById: UUID;
  uploadedByName: string;
  uploadedAt: string;
}
```

### Field rules

Applied on register and update. The frontend runs the same checks in its Zod schemas.

Before validating, the server trims leading and trailing whitespace from `firstName`, `lastName`,
`preferredName`, `phone`, `email`, `emergencyContacts[].name`, `emergencyContacts[].phone` and
`emergencyContacts[].alternatePhone`. Length limits apply to the trimmed value. A value that is
only whitespace counts as missing: `REQUIRED` for a required field, and no value for an optional
one.

| Field | Rule | `fieldErrors[].code` |
| ----- | ---- | -------------------- |
| `firstName`, `lastName` | required, trimmed, 1–60 chars | `REQUIRED`, `TOO_LONG` |
| `preferredName` | optional, ≤ 60 chars | `TOO_LONG` |
| `gender` | one of `Gender` | `REQUIRED` |
| `dateOfBirth` | required, not in the future, age 10–120 | `REQUIRED`, `IN_FUTURE`, `OUT_OF_RANGE` |
| `phone`, `emergencyContacts[].phone` | required, E.164. The UI accepts local `07XXXXXXXX` and sends `+947XXXXXXXX`. | `REQUIRED`, `INVALID_PHONE` |
| `alternatePhone` | optional, E.164 | `INVALID_PHONE` |
| `email` | optional (required when `createPortalAccess`), valid, stored lower-case | `INVALID_EMAIL`, `REQUIRED` |
| `address.line1`, `address.city` | required, ≤ 120 chars | `REQUIRED`, `TOO_LONG` |
| `idNumber` with `NIC` | old `^\d{9}[VvXx]$` or new `^\d{12}$`; stored upper-case | `INVALID_NIC` |
| `idNumber` with `PASSPORT` | `^[A-Z0-9]{6,9}$` (case-insensitive, stored upper-case) | `INVALID_PASSPORT` |
| `idNumber` with `DRIVING_LICENCE` | `^[A-Z]\d{7}$` (case-insensitive, stored upper-case) | `INVALID_LICENCE` |
| `homeBranchId` | optional on register (defaults to `X-Branch-Id`); a branch of this tenant that the caller may act in | `BRANCH_NOT_IN_TENANT` |
| `joinedOn` | optional on register (defaults to today in Asia/Colombo), not in the future | `IN_FUTURE` |
| `emergencyContacts` | at least 1, at most 5 | `MIN_ONE`, `TOO_MANY` |
| `emergencyContacts[].name`, `.relationship` | required, ≤ 60 chars | `REQUIRED`, `TOO_LONG` |
| `healthWarnings[].condition` | required, ≤ 120 chars | `REQUIRED`, `TOO_LONG` |
| `healthWarnings[].notes` | optional, ≤ 1000 chars | `TOO_LONG` |

Two more field codes are not tied to a single rule. Both come in a `400 VALIDATION_FAILED`
response, like the codes above.

| `fieldErrors[].code` | Status | When |
| -------------------- | ------ | ---- |
| `INVALID_FORMAT` | 400 | A value cannot be parsed into its type: an unknown enum value (`gender`, `idType`, `severity`, `status`, …), a malformed date or UUID in the body, an unknown `status` on search, or an `X-Branch-Id` header that is not a UUID. `field` is the property path (e.g. `gender`, `healthWarnings[0].severity`), the query parameter or the header name. A body that is not valid JSON at all returns `VALIDATION_FAILED` with an empty `fieldErrors`. |
| `INVALID_SORT` | 400 | Search `sort` names a field that is not sortable (see [Search](#get---search)). `field` is `sort`. |

## Members — `/api/v1/members`

### `GET /` — search

Query parameters (all optional):

| Param | Meaning |
| ----- | ------- |
| `search` | Case-insensitive match on first/last/preferred name, `memberNumber` (with or without `MEM-`), phone (local `07…` or E.164), email and `idNumber`. Ignored when shorter than 2 chars. |
| `status` | Repeatable (`status=ACTIVE&status=INACTIVE`). **Default `ACTIVE` + `INACTIVE`**: archived and erased members only appear when asked for. |
| `branchId` | **OWNER only.** Replaces the `X-Branch-Id` scope: a branch id of this tenant, or `ALL` for every branch. Sent by any other role, it returns `403 FORBIDDEN`. An unknown branch returns `400 BRANCH_NOT_IN_TENANT`. |
| `trainerId` | Assigned trainer. `trainerId=none` means members without a trainer. |
| `gender` | One `Gender`. |
| `hasHealthWarnings` | `true` = at least one active warning. |
| `joinedFrom`, `joinedTo` | `YYYY-MM-DD`, inclusive. |
| `page`, `size`, `sort` | Sortable: `memberNumber`, `lastName`, `joinedOn`, `createdAt`. Default `createdAt,desc`. |

`200 PageResponse<MemberSummary>`.

### `POST /` — register

```json
{
  "firstName": "Nimal",
  "lastName": "Perera",
  "preferredName": null,
  "gender": "MALE",
  "dateOfBirth": "1994-03-12",
  "phone": "+94771234567",
  "email": "nimal@example.com",
  "address": { "line1": "12 Galle Rd", "line2": null, "city": "Colombo 03", "postalCode": "00300" },
  "idType": "NIC",
  "idNumber": "199407201234",
  "homeBranchId": "…",
  "joinedOn": "2026-10-20",
  "emergencyContacts": [
    { "name": "Kamala Perera", "relationship": "Mother", "phone": "+94711234567", "alternatePhone": null }
  ],
  "healthWarnings": [
    { "condition": "Asthma", "severity": "MEDIUM", "notes": "Carries an inhaler", "active": true }
  ],
  "createPortalAccess": true
}
```

- `201 Member` with a `Location` header. `status` is `ACTIVE`.
- `memberNumber` comes from `SequenceService` (`MEM-` + 6 digits, per tenant, never reused).
- `qrToken` is a fresh random opaque token (≥ 128 bits, URL-safe). It is **not** derived from the
  member id.
- `createPortalAccess: true` asks the auth module to create a `MEMBER` user and send an invitation
  email (same flow as staff invitations). `portalAccess` is then `INVITED`. It requires `email`.
- The photo is not part of this request: the UI uploads it afterwards with `PUT /{id}/photo`. If that
  upload fails, the member still exists and the UI offers to retry from the profile.

| Status | code                        | When |
| ------ | --------------------------- | ---- |
| 400    | `VALIDATION_FAILED`         | See [Field rules](#field-rules). |
| 400    | `BRANCH_NOT_IN_TENANT`      | `homeBranchId` is not a branch of this tenant (also as a field error). |
| 409    | `ID_NUMBER_ALREADY_EXISTS`  | Another member that is neither archived nor erased of this tenant has the same `idType` + `idNumber`. Extension `existingMemberId`, `existingMemberNumber`. |
| 409    | `EMAIL_ALREADY_EXISTS`      | `createPortalAccess` and a user with this email already exists in the tenant. |

Phone numbers are **not** unique (families share phones).

### `GET /{id}` — profile

`200 Member`.

### `PUT /{id}` — update

- The body has the same personal and contact fields as register: `firstName`, `lastName`,
  `preferredName`, `gender`, `dateOfBirth`, `phone`, `email`, `address`, `idType`, `idNumber`,
  `homeBranchId`, `joinedOn`, and `status`.
- `status` may only be `ACTIVE` or `INACTIVE`. Archiving goes through `/archive`.
- Emergency contacts, health warnings, photo, trainer and QR have their own endpoints.
- `200 Member`.
- Errors: as register, plus `422 MEMBER_ARCHIVED`, and `400 VALIDATION_FAILED` with field code
  `INVALID_STATUS` when `status` is `ARCHIVED` or `ERASED`.
- Clearing `email` while `portalAccess` is not `NONE` returns `422 EMAIL_REQUIRED_FOR_PORTAL`.

### `PUT /{id}/emergency-contacts`

- The body is a JSON array of `EmergencyContactInput`, i.e. `EmergencyContact` with an optional
  `id`. The list **replaces** the current one, in the order sent.
- A row whose `id` is sent is kept (same `id`) and updated. A contact without `id`, or with an `id`
  this member doesn't have (or one already used earlier in the list), is added as a new row. Rows
  left out are deleted.
- 1 to 5 contacts. The [field rules](#field-rules) apply to each one.
- `200 EmergencyContact[]`.
- Field paths name the list as on register: `emergencyContacts` for the size (`MIN_ONE`,
  `TOO_MANY`) and `emergencyContacts[1].phone` for an item. A body that isn't an array is
  `400 VALIDATION_FAILED` with an empty `fieldErrors`.
- Errors: `400 VALIDATION_FAILED`, `422 MEMBER_ARCHIVED`.

### `PUT /{id}/health-warnings`

- The body is a JSON array of `HealthWarningInput`, i.e. `{ id?, condition, severity, notes, active }`.
  `active` defaults to `true`. The list **replaces** the current one; it may be empty.
- `id` works as for emergency contacts: a kept row keeps its `id` and `createdAt`, and its
  `updatedAt` changes only if a field changed. Rows left out are deleted.
- To keep history, the UI deactivates a warning (`active: false`) rather than dropping it.
- `200 HealthWarning[]`, active first, then oldest first.
- Field paths: `healthWarnings[0].condition`, `healthWarnings[0].severity` (`REQUIRED`, or
  `INVALID_FORMAT` for an unknown value), …
- Errors: `400 VALIDATION_FAILED`, `422 MEMBER_ARCHIVED`.

### `POST /{id}/archive`

- Body: `{ "reason": "Moved abroad" }` (optional, ≤ 500 chars).
- `200 Member` with `status: ARCHIVED`, `archivedAt` and `archiveReason` set.
- Archiving also disables the member's portal user and revokes their sessions.
- Errors: `422 MEMBER_ALREADY_ARCHIVED`. Reserved for the membership module:
  `422 MEMBER_HAS_ACTIVE_MEMBERSHIP`.

### `POST /{id}/restore`

- No body.
- `200 Member` with `status: ACTIVE`, and `archivedAt` / `archiveReason` cleared.
- The portal user is re-enabled, but not automatically signed in.
- Errors:
  - `422 MEMBER_NOT_ARCHIVED`.
  - `409 ID_NUMBER_ALREADY_EXISTS`, when another member registered with the same ID while this one
    was archived.
- UI: before registering, the wizard searches `status=ARCHIVED` by the entered ID (confirming
  `idType` + `idNumber` on the profile) and, on a match, offers Restore / Register as new / Cancel.

### `POST /{id}/erase`

Erases the personal data of an **archived** member. **OWNER only**, and it can't be undone.

- No body. `200 Member` with `status: ERASED` and `erasedAt` set. Who erased it is stored as well.
- Kept, so that payments, attendance and other history still point at a member: the row, `id`,
  `memberNumber`, `gender`, `homeBranchId`, `joinedOn`, `createdAt` and `archivedAt`.
- The name becomes "Erased member" (`firstName: "Erased"`, `lastName: "member"`).
- Cleared: `preferredName`, `phone`, `email`, `address`, `dateOfBirth`, `idType`, `idNumber`,
  `photoUrl`, `archiveReason` and the assigned trainer.
- Deleted: emergency contacts, health warnings, notes and the photo file.
- The portal user is unlinked (`portalAccess: NONE`), and `qrToken` is replaced, so an old card stops
  working.
- The same person can register again: an erased member never counts as a duplicate ID.
- Errors:
  - `403 FORBIDDEN` for every role but `OWNER`.
  - `422 MEMBER_NOT_ARCHIVED`: archive the member first.
  - `422 MEMBER_ERASED`: already erased.
- UI: the owner types the member number to confirm.

Known follow-ups:

- **Portal user (auth module)**: erasing only unlinks the portal user. Its `users` row keeps the name,
  email, phone and login. Auth must offer a way to delete or anonymise that user and revoke its
  sessions **before** portal accounts are created through members.
- **Photo upload and documents** aren't built yet. When they are, erasing must delete the member's
  documents and their files too (the mocks already do).

### `PUT /{id}/photo` — upload or replace

**Not built yet** (mocks only).

- `multipart/form-data` with a single part `file`: JPEG, PNG or WebP, at most 5 MB.
- The server strips EXIF data and stores a square crop of at most 512 × 512 pixels.
- `200 { "photoUrl": "…" }`.
- Errors:
  - `400 UNSUPPORTED_FILE_TYPE`
  - `413 FILE_TOO_LARGE`

### `DELETE /{id}/photo`

**Not built yet** (mocks only). `204`. `photoUrl` becomes `null`.

### `PUT /{id}/trainer` — assign trainer

- Body: `{ "trainerId": "…" }`. Send `null` to unassign.
- `200 Member`.
- `trainerId` must be an `ACTIVE` staff user with role `TRAINER` whose branches include the
  member's home branch.
- Errors:
  - `422 TRAINER_NOT_ELIGIBLE`, also with `fieldErrors: [{ field: "trainerId", code: "TRAINER_NOT_ELIGIBLE" }]`.
  - `400 VALIDATION_FAILED` with `trainerId:INVALID_FORMAT` when `trainerId` is not a UUID.
  - `422 MEMBER_ARCHIVED`.

### `POST /{id}/qr-token` — regenerate QR

- No body.
- `200 { "qrToken": "…" }`: a fresh random URL-safe token (256 bits, 43 characters), unique
  across all members. The old token stops working immediately, so a printed card is invalidated.
- The attendance module resolves tokens with `MemberApi.findByQrToken` (see
  [Module API](#module-api-for-other-modules)). There is no public lookup endpoint here.
- Errors: `422 MEMBER_ARCHIVED`.

### Notes — `/{id}/notes`

| Method & path                 | Body                         | Success                    | Errors |
| ----------------------------- | ---------------------------- | -------------------------- | ------ |
| `GET /{id}/notes`             | `page`, `size`               | `200 PageResponse<MemberNote>`. Pinned first, then newest first. | — |
| `POST /{id}/notes`            | `{ body, pinned? }`. `body` is 1–2000 chars. | `201 MemberNote`         | `400 VALIDATION_FAILED` |
| `PATCH /{id}/notes/{noteId}`  | `{ body?, pinned? }`         | `200 MemberNote`           | `404 NOTE_NOT_FOUND` |
| `DELETE /{id}/notes/{noteId}` | —                            | `204`                      | `404 NOTE_NOT_FOUND` |

- Notes are for OWNER and RECEPTIONIST only. Either role can edit, pin or delete any note.
- At most **5** notes can be pinned. A sixth returns `422 PIN_LIMIT_REACHED`, on `POST` with
  `pinned: true` and on `PATCH`. Sending `pinned: true` for a note that is already pinned is fine.
- `body` is trimmed, then must be 1–2000 chars: `fieldErrors` `body:REQUIRED` or `body:TOO_LONG`.
- `PATCH` changes only the fields sent (a missing or `null` field is left as it is). `updatedAt`
  changes only if something changed.
- `GET` ignores `sort` (the order is fixed) and caps `size` at 100. It works for archived members;
  `POST`, `PATCH` and `DELETE` on an archived member return `422 MEMBER_ARCHIVED`. An erased member
  has no notes, and writes return `422 MEMBER_ERASED`.
- A `noteId` that is not a note of this member (or not a UUID) is `404 NOTE_NOT_FOUND`.
- `authorId` / `authorName` are the signed-in staff user; the name is stored with the note.

### Documents — `/{id}/documents`

**Not built yet** (mocks only).

| Method & path                       | Body                                                      | Success                     | Errors |
| ----------------------------------- | --------------------------------------------------------- | --------------------------- | ------ |
| `GET /{id}/documents`               | —                                                         | `200 MemberDocument[]`, newest first | — |
| `POST /{id}/documents`              | multipart: `file`, `category`, `description?` (≤ 200 chars) | `201 MemberDocument`        | `400 UNSUPPORTED_FILE_TYPE`, `413 FILE_TOO_LARGE`, `422 DOCUMENT_LIMIT_REACHED` |
| `DELETE /{id}/documents/{docId}`    | —                                                         | `204`                       | `404 DOCUMENT_NOT_FOUND` |

- Allowed files: PDF, JPEG and PNG, at most 10 MB each.
- A member can have at most 20 documents.

### Files

`photoUrl` and `MemberDocument.url` are **pre-signed** GET URLs. The client keeps the access token in
memory, so an `<img>` or a download link cannot send it. Each URL is valid for at least 15 minutes
from the response that returned it. A refetch of the member or the document list returns fresh URLs.

## Member self-service — `/api/v1/me/profile` (role `MEMBER`)

**Not built yet** (mocks only).

`memberId` comes from `CurrentUser`, never from the URL.

| Method & path       | Body | Success |
| ------------------- | ---- | ------- |
| `GET /me/profile`   | —    | `200 Member`, without `idNumber` (masked as `••••1234`) and without notes or documents. |
| `PUT /me/profile`   | `{ preferredName, phone, address, emergencyContacts }` | `200 Member`. Name, ID, branch and email are changed only by staff. |

Not used by the staff UI. It is listed here so that the portal (Member 5) and the backend share one
shape.

## Module API for other modules

Other modules use the member module only through `com.fitora.member.api` and
`com.fitora.member.events` (docs/contracts.md). Everything is scoped to the current tenant, and
no entity is exposed.

### `MemberApi` (`com.fitora.member.api`)

| Method | Returns |
| ------ | ------- |
| `getSummary(memberId)` | `Optional<MemberSummary>`, any status. An `ERASED` member is named "Erased member"; treat it like an archived one. |
| `findByQrToken(qrToken)` | `Optional<MemberSummary>`, any status (the caller decides what an archived or inactive member may do). A regenerated (old) token finds nobody. |
| `findPortalUserId(memberId)` | `Optional<UUID>`: the member's portal (`MEMBER`) user id; empty without a portal account (always, until auth creates them) or for an unknown member |
| `findByTrainer(trainerId)` | `List<MemberSummary>`: ACTIVE and INACTIVE members assigned to the trainer, by member number |
| `assignTrainer(memberId, trainerId)` | `MemberSummary`. Same rules as `PUT /{id}/trainer`; `null` unassigns. |
| `searchForPicker(query, limit)` | `List<MemberPickerItem>`: ACTIVE and INACTIVE members matching `query` as [search](#get---search) does, by last name. A query under 2 characters returns nothing; `limit` is clamped to 1–50. |
| `createFromLead(CreateMemberFromLead)` | `MemberSummary`. Registers an ACTIVE member exactly as `POST /` does (same [field rules](#field-rules) and field paths); `homeBranchId` is required, and `gender` / `idType` are the enum names as strings. |

- `MemberSummary`: `id`, `memberNumber`, `firstName`, `lastName`, `preferredName`, `photoUrl`,
  `status` (`MemberApiStatus`), `homeBranchId`, `homeBranchName`, `assignedTrainerId`,
  `hasActiveHealthWarnings`, and `fullName()`.
- `MemberPickerItem`: `id`, `memberNumber`, `firstName`, `lastName`, `preferredName`, `phone`,
  `photoUrl`, `status`.
- Errors are exceptions in the same package, carrying the codes of this document:
  `MemberNotFoundException` (`MEMBER_NOT_FOUND`), `MemberRuleException` (`getStatus()`,
  `getCode()`, e.g. `MEMBER_ARCHIVED`, `TRAINER_NOT_ELIGIBLE`, `ID_NUMBER_ALREADY_EXISTS`) and
  `MemberValidationException` (`VALIDATION_FAILED` / `BRANCH_NOT_IN_TENANT` with field problems).
  They extend `NotFoundException` / `ApiException` from `common`, so the shared handler renders them
  on any endpoint, `fieldErrors` included.

### `MemberCreatedEvent` (`com.fitora.member.events`)

`MemberCreatedEvent(memberId, tenantId, memberNumber, homeBranchId, leadId, occurredAt)` is
published as a Spring application event whenever a member is registered: at the desk (`leadId`
null) or with `createFromLead`. It is published inside the registering transaction, so listen
with `@TransactionalEventListener` (after commit) to ignore registrations that are rolled back.

## Audit

The members module records these actions with `entityType: "MEMBER"` (see
[`auth.md`](auth.md#audit-log--apiv1audit-logs-role-owner-super_admin-on-the-platform)):

- `MEMBER_REGISTERED`
- `MEMBER_UPDATED` (`{ before, after }` of the changed fields)
- `MEMBER_ARCHIVED`, `MEMBER_RESTORED`
- `MEMBER_ERASED` (never with the erased values)
- `MEMBER_PHOTO_CHANGED`
- `MEMBER_TRAINER_ASSIGNED`
- `MEMBER_QR_REGENERATED`
- `MEMBER_EMERGENCY_CONTACTS_UPDATED`, `MEMBER_HEALTH_WARNINGS_UPDATED`
- `MEMBER_DOCUMENT_UPLOADED`, `MEMBER_DOCUMENT_DELETED`

Note text is never copied into the audit log.

## Error code index

| code                             | Status | Endpoint(s) |
| -------------------------------- | ------ | ----------- |
| `MEMBER_NOT_FOUND`               | 404    | every `/{id}` endpoint |
| `MEMBER_ARCHIVED`                | 422    | every write except restore and erase |
| `MEMBER_ERASED`                  | 422    | every write |
| `BRANCH_REQUIRED`                | 400    | search, register (no `X-Branch-Id`) |
| `BRANCH_NOT_IN_TENANT`           | 400    | register, update, search (`branchId`) |
| `ID_NUMBER_ALREADY_EXISTS`       | 409    | register, update, restore (`existingMemberId`, `existingMemberNumber`) |
| `EMAIL_ALREADY_EXISTS`           | 409    | register (`createPortalAccess`), update |
| `EMAIL_REQUIRED_FOR_PORTAL`      | 422    | update |
| `MEMBER_ALREADY_ARCHIVED`        | 422    | archive |
| `MEMBER_NOT_ARCHIVED`            | 422    | restore, erase |
| `MEMBER_HAS_ACTIVE_MEMBERSHIP`   | 422    | archive (reserved for Module 5) |
| `TRAINER_NOT_ELIGIBLE`           | 422    | assign trainer |
| `UNSUPPORTED_FILE_TYPE`          | 400    | photo, documents |
| `FILE_TOO_LARGE`                 | 413    | photo, documents |
| `DOCUMENT_LIMIT_REACHED`         | 422    | documents |
| `DOCUMENT_NOT_FOUND`             | 404    | documents |
| `NOTE_NOT_FOUND`                 | 404    | notes |
| `PIN_LIMIT_REACHED`              | 422    | notes |

## Not enforced yet

Authentication is in place ([`auth.md`](auth.md)): every endpoint needs an `OWNER` or `RECEPTIONIST`,
`X-Branch-Id` must be one of the caller's branches, and notes carry the signed-in user as their author.
Run the backend with the `dev` profile for the demo gyms and [dev accounts](auth.md#dev-accounts).

Still to do in this module:

- `TRAINER` gets `403 FORBIDDEN` everywhere, instead of read-only access to assigned members.
- A receptionist can open or change, by id, a member of another branch of the same gym, and can set a
  `homeBranchId` outside their own branches.
- Every trainer id counts as eligible and has no name (M2-3).
