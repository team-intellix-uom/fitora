<!-- Title: Conventional Commit with a scope, e.g. feat(billing): record payment -->

## Member

<!-- Member 1–5 -->
Member

## Prompt ID

<!-- e.g. F7, M5-3 -->

## What changed

<!-- What and why, in a few bullets. Link related issues/PRs. -->
-

## Tests added

<!-- Unit / integration / e2e tests added or updated. "None" needs a reason. -->
-

## Tenant-isolation test

<!-- Does this PR include a test proving one tenant cannot read or change another tenant's data? -->
- [ ] Yes — test name:
- [ ] No — reason (e.g. no tenant data touched):

## Screenshots

<!-- Required for UI changes (desktop + mobile where relevant). Delete if not applicable. -->

## Checklist

- [ ] Targets `dev` (only `dev` → `main` for releases)
- [ ] CI is green (`backend`, `frontend`)
- [ ] Uses other modules only through their `api` package or events
- [ ] `docs/contracts.md` / `docs/api/*` updated if a contract changed
