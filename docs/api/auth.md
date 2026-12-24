# Auth & Access API (Module 3)

Status: the **security core is built** (`com.fitora.auth`, F5); the rest is still a draft contract
with frontend mocks (`frontend/src/features/auth/mocks.ts`). Change this file first, then the code.

| Part                                                                   | Backend   |
| ---------------------------------------------------------------------- | --------- |
| `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`             | Built     |
| Access tokens, tenant and branch checks, `CurrentUser`                 | Built     |
| `/auth/logout-all`, `/auth/sessions`, `/auth/login-history`            | Not built (`404`) |
| Password, verification and invitation endpoints                        | Not built (`404`) |
| Staff users (`/users`), audit log (`/audit-logs`) and audit records    | Not built (`404`) |

- Auth base path: `/api/v1/auth`
- Staff users: `/api/v1/users`
- Audit log: `/api/v1/audit-logs`
- Content type: `application/json`. Timestamps are ISO-8601 UTC (`2026-10-19T08:30:00Z`).
  The UI shows them in `Asia/Colombo`.
- IDs are UUID strings.

## Conventions

### Authentication

| Token         | Where                                                                                                                       | Lifetime            |
| ------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Access token  | Response body. The client keeps it **in memory only** and sends `Authorization: Bearer <token>`.                             | 15 minutes (`expiresIn`: 900) |
| Refresh token | `Set-Cookie: fitora_refresh=…; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`. The client never reads it and sends requests with credentials. | 7 days, rotated on each use |

- The access token is a JWT (HS256) with the claims `sub` (user id), `tid` (tenant id; left out for
  `SUPER_ADMIN`), `role`, `branches`, `iat` and `exp`.
- Tenant scope comes from the access token (`tid`), never from the request.
- Staff requests may also carry `X-Branch-Id`, the branch selected in the UI. It must be one of the
  user's branches (`OWNER`: any branch of the gym), otherwise the answer is `403 FORBIDDEN`.
  `/auth/**`, `/health` and `GET /branches` don't check it, so an outdated selection can't block restoring the
  session or choosing another branch. It is ignored for `SUPER_ADMIN` and `MEMBER`.
- Suspending or cancelling a gym, or disabling a user, stops sign-in and refresh at once. An access
  token that was already issued works until it expires (15 minutes at most).
- A `401` on any endpoint other than those under `/auth/*` means "access token missing or expired".
  The client then calls `POST /auth/refresh` **once**, waits for it, and retries the request.
  The `/auth/*` endpoints that check credentials (`/login`, `/change-password`, …) must **not**
  answer `401` for wrong user input, except `/login` with `INVALID_CREDENTIALS`. The client never
  attempts a refresh for `/login`.

### Errors — RFC 7807 ProblemDetail

Every error response is `application/problem+json`:

```json
{
  "type": "https://fitora.lk/problems/account-locked",
  "title": "Account locked",
  "status": 423,
  "code": "ACCOUNT_LOCKED",
  "detail": "Too many failed sign-in attempts.",
  "instance": "/api/v1/auth/login",
  "fieldErrors": [{ "field": "email", "message": "…", "code": "…" }],
  "lockedUntil": "2026-10-19T09:00:00Z"
}
```

- `code` is **required** and stable (UPPER_SNAKE). The UI chooses its message based on `code`, never
  on `title`/`detail`.
- `fieldErrors` is present only for input validation (`VALIDATION_FAILED`, `PASSWORD_POLICY`).
  `field` uses the request property name (`newPassword`, `email`, …).
- Extra members (such as `lockedUntil`) are allowed as RFC 7807 extensions.

Common codes for every endpoint:

| Status | code                 | When                                       |
| ------ | -------------------- | ------------------------------------------ |
| 400    | `VALIDATION_FAILED`  | Malformed body / missing fields (with `fieldErrors`) |
| 401    | `UNAUTHENTICATED`    | Missing/expired access token               |
| 403    | `FORBIDDEN`          | Authenticated but role not allowed         |
| 404    | `NOT_FOUND`          | Entity not found **in this tenant**        |
| 429    | `RATE_LIMITED`       | Too many requests (`Retry-After` header)   |

### Paging

List endpoints take `page` (zero-based), `size` (default 20, max 100), and `sort` (`field,asc|desc`).
They return:

```json
{ "content": [], "page": 0, "size": 20, "totalElements": 0, "totalPages": 0 }
```

### Password policy

Applies to `/reset-password`, `/accept-invitation`, and `/change-password`:

- at least **8** characters
- at least one **letter** and at least one **number**
- must **not equal the account email** (case-insensitive, whitespace trimmed)

A violation returns `400 PASSWORD_POLICY`, with
`fieldErrors: [{ "field": "newPassword", "code": "TOO_SHORT" | "NEEDS_LETTER" | "NEEDS_NUMBER" | "EQUALS_EMAIL", "message": "…" }]`.
The frontend runs the same checks live (`frontend/src/lib/auth/passwordPolicy.ts`).

### Roles

`SUPER_ADMIN` (platform, `tenantId = null`), `OWNER`, `RECEPTIONIST`, `TRAINER`, `FINANCE`, `MEMBER`.

## Types

```ts
type Role = 'SUPER_ADMIN' | 'OWNER' | 'RECEPTIONIST' | 'TRAINER' | 'FINANCE' | 'MEMBER';

interface AuthUser {
  id: UUID;
  fullName: string;
  email: string;
  role: Role;
  tenantId: UUID | null;     // null for SUPER_ADMIN
  tenantName: string | null; // null for SUPER_ADMIN
  branchIds: UUID[];         // branches the user may act in; [] = all (OWNER) or n/a
  memberId: UUID | null;     // set only for role MEMBER
  emailVerified: boolean;
}

interface TokenResponse {
  accessToken: string;
  expiresIn: number;         // seconds
  user: AuthUser;
}
```

## Session endpoints — `/api/v1/auth`

### `POST /login` (public)

Request:

```json
{ "tenantSlug": "powerhouse-colombo", "email": "owner@powerhouse.lk", "password": "…" }
```

- `tenantSlug` is the gym's slug. **Omit it** for platform admins (`SUPER_ADMIN`).
- Emails are matched case-insensitively.

`200` returns a `TokenResponse` and sets the refresh cookie.

| Status | code                     | Meaning / UI                                                                 |
| ------ | ------------------------ | ---------------------------------------------------------------------------- |
| 401    | `INVALID_CREDENTIALS`    | Unknown slug, unknown email, or wrong password. Always the same response (no enumeration). |
| 423    | `ACCOUNT_LOCKED`         | Too many failures. Extension `lockedUntil` (ISO UTC).                        |
| 403    | `ACCOUNT_DISABLED`       | The user was deactivated by an owner or the platform.                        |
| 403    | `TENANT_NOT_OPERATIONAL` | The gym is suspended, cancelled, or not yet active.                          |
| 400    | `VALIDATION_FAILED`      | Missing email/password.                                                      |

Lockout: 5 consecutive failures lock the account for 15 minutes; the fifth already answers `423`. A
successful login resets the counter. `ACCOUNT_DISABLED` and `TENANT_NOT_OPERATIONAL` are only told to
someone who sent the right password.

### `POST /refresh` (cookie)

- No body. The refresh cookie is read, rotated, and set again.
- `200` returns a `TokenResponse`.
- `401 REFRESH_INVALID` when the cookie is missing, expired, revoked, or reused. On reuse, the server
  revokes the whole session family.
- The frontend calls this silently on app start to restore a session after a reload.

### `POST /logout` (cookie)

Revokes the current session and clears the cookie (`Max-Age=0`). Returns `204`. This call is
idempotent: it returns `204` even if the session is already gone. It needs only the cookie, so it also
works after the access token has expired.

### `POST /logout-all` (bearer)

Revokes **every** session of the current user, including this one, and clears the cookie. Returns `204`.

### `GET /me` (bearer)

`200` returns an `AuthUser`.

## Password and verification endpoints — `/api/v1/auth`

### `POST /forgot-password` (public)

```json
{ "tenantSlug": "powerhouse-colombo", "email": "owner@powerhouse.lk" }
```

- **Always returns `200`** with `{}`, whether or not the account exists (no enumeration).
- If the account exists, it emails a single-use reset link: `{APP_URL}/reset-password?token=…`
  (suggested expiry 1 hour).
- Rate limited per email/IP (`429 RATE_LIMITED`).

### `POST /reset-password` (public)

```json
{ "token": "…", "newPassword": "…" }
```

- `204`. The new password is set and **all sessions of the user are revoked**.
- The user then signs in again.

| Status | code              |
| ------ | ----------------- |
| 400    | `TOKEN_INVALID`   |
| 400    | `TOKEN_EXPIRED`   |
| 400    | `PASSWORD_POLICY` |

### `GET /verify-email?token=…` (public)

- `200` returns `{ "email": "…" }`, and `emailVerified` becomes `true`.
- Errors: `400 TOKEN_INVALID`, `400 TOKEN_EXPIRED`.
- The link in the email points to the frontend at `{APP_URL}/verify-email?token=…`. The page then
  calls this endpoint.

### `POST /resend-verification` (bearer)

`204`. Sends a new verification email. Rate limited.

### `POST /accept-invitation` (public)

```json
{ "token": "…", "newPassword": "…" }
```

- `200` returns a `TokenResponse` and sets the refresh cookie. The invited user is signed in
  straight away, and their status changes from `INVITED` to `ACTIVE`. Accepting the invitation
  also verifies the email.
- Errors: `400 TOKEN_INVALID`, `400 TOKEN_EXPIRED`, `409 INVITATION_ALREADY_ACCEPTED`,
  `400 PASSWORD_POLICY`.
- The invitation link is `{APP_URL}/accept-invitation?token=…` (suggested expiry 7 days).

### `POST /change-password` (bearer)

```json
{ "currentPassword": "…", "newPassword": "…" }
```

- `204`. All **other** sessions are revoked, and the current session stays.
- Errors:
  - `400 INVALID_CURRENT_PASSWORD`, with `fieldErrors: [{ "field": "currentPassword", … }]`.
    This is never `401`.
  - `400 PASSWORD_POLICY`
  - `400 PASSWORD_UNCHANGED`, when the new password equals the current one.

## Sessions and history — `/api/v1/auth`

### `GET /sessions` (bearer)

`200` returns `Session[]`, the active sessions of the current user with the newest first:

```ts
interface Session {
  id: UUID;
  device: string;        // parsed user agent, e.g. "Chrome on Windows"
  ip: string;
  location: string | null; // e.g. "Colombo, LK" (best effort)
  createdAt: string;
  lastSeenAt: string;
  current: boolean;      // the session making this request
}
```

### `DELETE /sessions/{id}` (bearer)

- `204`. Revokes one of the user's own sessions.
- Errors:
  - `404 NOT_FOUND` when the session is not the user's.
  - `409 CANNOT_REVOKE_CURRENT_SESSION`. To end the current session, use `/logout`.

### `GET /login-history?page&size` (bearer)

`200` returns `PageResponse<LoginAttempt>` for the current user, newest first:

```ts
interface LoginAttempt {
  id: UUID;
  at: string;
  ip: string;
  device: string;
  success: boolean;
  failureCode: 'INVALID_CREDENTIALS' | 'ACCOUNT_LOCKED' | 'ACCOUNT_DISABLED' | 'TENANT_NOT_OPERATIONAL' | null;
}
```

## Staff users — `/api/v1/users` (role `OWNER`)

The tenant is always the caller's. These endpoints manage staff only. Member accounts belong to the
members module.

```ts
type StaffRole = 'OWNER' | 'RECEPTIONIST' | 'TRAINER' | 'FINANCE';
type StaffStatus = 'ACTIVE' | 'INACTIVE' | 'INVITED';

interface StaffUser {
  id: UUID;
  fullName: string;
  email: string;
  phone: string | null;   // E.164, e.g. "+94771234567"
  role: StaffRole;
  branchIds: UUID[];
  status: StaffStatus;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}
```

| Method & path                       | Body / query                                                    | Success                          | Errors |
| ----------------------------------- | --------------------------------------------------------------- | -------------------------------- | ------ |
| `GET /`                             | `search` (name/email/phone), `role`, `branchId`, `status`, `page`, `size`, `sort` | `200 PageResponse<StaffUser>` | — |
| `POST /invite`                      | `{ fullName, email, phone?, role, branchIds }`                  | `201 StaffUser` (`status: INVITED`). Sends an invitation email. | `409 EMAIL_ALREADY_EXISTS`, `400 VALIDATION_FAILED`, `400 BRANCH_NOT_IN_TENANT` |
| `PUT /{id}`                         | `{ fullName, phone?, role, branchIds }`. Email cannot be changed. | `200 StaffUser`                | `409 CANNOT_CHANGE_OWN_ROLE`, `409 LAST_OWNER` (cannot demote the last active owner) |
| `POST /{id}/activate`               | —                                                               | `200 StaffUser`                  | `409 INVALID_STATUS` (for example `INVITED`) |
| `POST /{id}/deactivate`             | —                                                               | `200 StaffUser`, and all of their sessions are revoked | `409 CANNOT_DEACTIVATE_SELF`, `409 LAST_OWNER` |
| `POST /{id}/resend-invitation`      | —                                                               | `204`                            | `409 INVALID_STATUS` |
| `GET /{id}/login-history`           | `page`, `size`                                                  | `200 PageResponse<LoginAttempt>` | — |

- `branchIds` must belong to the tenant.
- `[]` is allowed only for `OWNER`, and means all branches.

## Audit log — `/api/v1/audit-logs` (role `OWNER`; `SUPER_ADMIN` on the platform)

### `GET /`

- Query: `from`, `to` (ISO dates, inclusive, interpreted in Asia/Colombo), `userId`, `action`,
  `entityType`, `page`, `size`.
- Returns `200 PageResponse<AuditLogEntry>`, newest first.

```ts
interface AuditLogEntry {
  id: UUID;
  at: string;
  userId: UUID | null;      // null for system actions
  userName: string | null;
  action: string;           // e.g. "USER_INVITED", "LOGIN_SUCCEEDED", "MEMBER_UPDATED"
  entityType: string;       // e.g. "USER", "MEMBER", "PAYMENT"
  entityId: UUID | null;
  ip: string | null;
  details: Record<string, unknown>; // action-specific; for updates { before, after }
}
```

The audit log is append-only. It has no write endpoints. The auth module records at least these
actions:

- `LOGIN_SUCCEEDED`, `LOGIN_FAILED`, `LOGOUT`, `LOGOUT_ALL`
- `PASSWORD_CHANGED`, `PASSWORD_RESET`
- `SESSION_REVOKED`
- `USER_INVITED`, `USER_UPDATED`, `USER_ACTIVATED`, `USER_DEACTIVATED`
- `INVITATION_ACCEPTED`, `EMAIL_VERIFIED`

## For other modules (backend)

In `com.fitora.auth.api`:

- `CurrentUser`: inject it for the signed-in user: `id()`, `tenantId()`, `role()`, `branchIds()`,
  `memberId()`, `fullName()`, `hasRole(…)`, `canActIn(branchId)`.
- `Roles`: the role enum. On controllers use `@PreAuthorize("hasAnyRole('OWNER', 'RECEPTIONIST')")`.
- `UserProvisioningApi.createUser(NewUser)`: creates a gym user (`409 EMAIL_ALREADY_EXISTS`,
  `400 BRANCH_NOT_IN_TENANT`, `400 PASSWORD_POLICY`).

`/api/v1/platform/**` needs `SUPER_ADMIN`, `/api/v1/me/**` needs `MEMBER`, and everything else outside
`/auth/**` and `/health` needs a signed-in user; narrower rules belong to each module.

**Temporary:** the tenant and CRM modules still read their caller from `X-Dev-*` headers. The auth filter
drops whatever the client sends there and fills them in from the access token.

## Configuration

| Variable       | Default                 | Purpose |
| -------------- | ----------------------- | ------- |
| `JWT_SECRET`   | none                    | Signs access tokens, at least 32 bytes. **Required**, except with profile `dev`, which makes up a random one at each start |
| `FRONTEND_URL` | `http://localhost:5173` | The browser origin allowed by CORS |

The refresh cookie is `SameSite=Strict`, so in production the frontend and the API must share a site
(e.g. `app.fitora.lk` and `api.fitora.lk`).

## Dev accounts

Profile `dev` only, never in production. Passwords come from
`backend/src/main/resources/application-dev.yml`; all of them are `Password1`, as in the frontend mocks.

| Gym ID           | Email                       | Role           | Branches          |
| ---------------- | --------------------------- | -------------- | ----------------- |
| — (`/platform/login`) | `admin@fitora.lk`     | `SUPER_ADMIN`  | —                 |
| `atlas-fitness`  | `owner@atlasfitness.lk`     | `OWNER`        | all               |
| `atlas-fitness`  | `reception@atlasfitness.lk` | `RECEPTIONIST` | Colombo, Nugegoda |
| `atlas-fitness`  | `trainer@atlasfitness.lk`   | `TRAINER`      | Colombo, Nugegoda |
| `pulse-studio`   | `owner@pulsestudio.lk`      | `OWNER`        | all               |
| `pulse-studio`   | `reception@pulsestudio.lk`  | `RECEPTIONIST` | Kandy             |
| `pulse-studio`   | `trainer@pulsestudio.lk`    | `TRAINER`      | Kandy             |

An account is created only when it is missing, so changing a password in the file does not change an
existing account.

## Calling the API locally

Start the backend with profile `dev` (see the [README](../../README.md#backend)) and use a
[dev account](#dev-accounts).

**bash / Git Bash**

```bash
# 1. Log in. Leave out tenantSlug for the super admin.
curl -s http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"tenantSlug":"atlas-fitness","email":"owner@atlasfitness.lk","password":"Password1"}'

# 2. Copy the value of "accessToken" from the response.
TOKEN="<token>"

# 3. Call another endpoint, here the members of the Colombo branch.
curl -s http://localhost:8080/api/v1/members \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Branch-Id: 00000000-0000-0000-0000-0000000000b1"
```

**PowerShell**

```powershell
$login = Invoke-RestMethod http://localhost:8080/api/v1/auth/login -Method Post -ContentType application/json -Body '{"tenantSlug":"atlas-fitness","email":"owner@atlasfitness.lk","password":"Password1"}'
Invoke-RestMethod http://localhost:8080/api/v1/members -Headers @{ Authorization = "Bearer $($login.accessToken)"; "X-Branch-Id" = "00000000-0000-0000-0000-0000000000b1" }
```

- Branch ids: `GET /api/v1/branches` with the token (no `X-Branch-Id` needed). The demo ones are Colombo
  `…00b1`, Nugegoda `…00b2` (Atlas) and Kandy `…00b3` (Pulse).
- The token lasts 15 minutes; after that you get `401 UNAUTHENTICATED`, so log in again.
- `403 FORBIDDEN` means the role isn't allowed or the branch isn't one of the user's.

## Error code index

| code                            | Status | Endpoint(s)                     |
| ------------------------------- | ------ | ------------------------------- |
| `INVALID_CREDENTIALS`           | 401    | login                           |
| `ACCOUNT_LOCKED`                | 423    | login (`lockedUntil`)           |
| `ACCOUNT_DISABLED`              | 403    | login, refresh                  |
| `TENANT_NOT_OPERATIONAL`        | 403    | login, refresh                  |
| `REFRESH_INVALID`               | 401    | refresh                         |
| `TOKEN_INVALID` / `TOKEN_EXPIRED` | 400  | reset-password, verify-email, accept-invitation |
| `INVITATION_ALREADY_ACCEPTED`   | 409    | accept-invitation               |
| `PASSWORD_POLICY`               | 400    | reset, accept, change           |
| `INVALID_CURRENT_PASSWORD`      | 400    | change-password                 |
| `PASSWORD_UNCHANGED`            | 400    | change-password                 |
| `CANNOT_REVOKE_CURRENT_SESSION` | 409    | DELETE sessions/{id}            |
| `EMAIL_ALREADY_EXISTS`          | 409    | users invite                    |
| `BRANCH_NOT_IN_TENANT`          | 400    | users invite/update             |
| `CANNOT_DEACTIVATE_SELF`        | 409    | users deactivate                |
| `CANNOT_CHANGE_OWN_ROLE`        | 409    | users update                    |
| `LAST_OWNER`                    | 409    | users update/deactivate         |
| `INVALID_STATUS`                | 409    | users activate/resend           |
