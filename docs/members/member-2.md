# Member 2

## Responsibilities
- Module 3, Auth & Access: login, tokens, roles, staff users, audit log.
- Module 4, Member Records: register, search, profile, archive, erase.
- Owner dashboard.
- Member's own profile page (`/me/profile`).

## Work log
- 2026-10-19/20: M2-1 auth screens done (contract, auth state + refresh,
  login/reset/invite pages, account, staff users, audit log). PR #3 merged
  into dev. Merged F2 mocks into auth; fixed returnTo race in LoginPage.
- 2026-12-22: M2-2a members CRUD backend done (register, search, profile,
  update, archive, restore) on the F4 tenant core. PR #30 merged into dev.
- 2026-12-22: Archived-member match dialog: registering with an archived
  member's ID offers to restore them. PR #34 merged into dev.
- 2026-12-22: Overdue follow-ups card and CRM metrics on the owner
  dashboard. PR #35 merged into dev.
- 2026-12-23: M2-2b members backend part b (contacts, health warnings,
  trainer, QR token, notes) + MemberApi for CRM convert. PR #37 merged
  into dev.
- 2026-12-23: Profile tab tests now accept other features' tabs. PR #36
  merged into dev.
- 2026-12-25: F5 security core done (JWT login/refresh/logout, roles,
  lockout after 5 failed logins). PR #40 merged into dev.
- 2026-12-25: Erase personal data of archived members (owner only, API and
  profile UI). PR #43 merged into dev.
## Decisions
- Archive members instead of deleting them, so payments and attendance
  history keep working.
- Erase personal data instead of a hard delete. The row and member number
  stay, so linked records still work, but the personal data is cleared.
  It can't be undone, so it is owner only, archived members only, and the
  member number must be typed to confirm.
- Check duplicates on the ID document only, not the phone, because
  families share phones.
- The JWT access token lasts 15 minutes, so a stolen one is useful only
  for a short time. The refresh token lasts 7 days, so users stay signed in.
- The refresh token is in an httpOnly cookie, so scripts can't read it. It
  changes on every use; reusing an old one revokes the session family,
  because it may be stolen.
- Lock the account for 15 minutes after 5 failed logins, to slow down
  password guessing.
- Show a generic login error, so attackers can't tell if an email exists.
- Check roles on the backend (`@PreAuthorize`), because hiding a button
  does not stop a direct API call.
- Other modules use `MemberApi`, never member internals, so member code can
  change without breaking them. ArchUnit tests check the module boundaries.

## Problems
- `ArchitectureTest` failed because member entities weren't tenant scoped.
  Switched them to `TenantScopedEntity` after F4.
- Database tests were skipped when Docker was off. Start Docker before
  running the tests.
- Restoring an archived member gave 409 because of a duplicate ID. Added
  the archived-member match dialog.
- Merge conflicts in `docs/contracts.md`. Resolved by keeping both rows.
- Flyway version clash with Member 5's migration. Used `V202612251300` and
  asked Member 5 to rename theirs.

## Evidence
- PRs:
  - [#30](https://github.com/team-intellix-uom/fitora/pull/30): members CRUD backend
  - [#34](https://github.com/team-intellix-uom/fitora/pull/34): archived-member match dialog
  - [#35](https://github.com/team-intellix-uom/fitora/pull/35): owner dashboard follow-ups and CRM metrics
  - [#36](https://github.com/team-intellix-uom/fitora/pull/36): profile tab tests
  - [#37](https://github.com/team-intellix-uom/fitora/pull/37): members backend part b and `MemberApi`
  - [#40](https://github.com/team-intellix-uom/fitora/pull/40): security core
  - [#43](https://github.com/team-intellix-uom/fitora/pull/43): erase personal data
- Latest tests: backend 424 passed, frontend 878 passed, 0 failed, 0 skipped.
- API docs: [`docs/api/members.md`](../api/members.md),
  [`docs/api/auth.md`](../api/auth.md).
