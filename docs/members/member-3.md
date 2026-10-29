# Member 3

## Responsibilities
Module 5 Membership, Module 6 Trainer & PT, design system
(src/components/ui), CI + ArchUnit rules, /me/membership, /me/pt,
Trainer dashboard.

## Work log
- 2026-10-20 — Setup: repo moved out of OneDrive to C:\dev\fitora (file
  locking), Claude Code + Figma MCP connected. F8 step 1: Figma brand
  tokens, Inter/Poppins fonts, real logo. F8 step 2a: Select,
  SearchField, Checkbox, Switch, Tabs.
- 2026-10-26 — F8 step 2b: Avatar, KpiCard, SessionCard, WarningBanner,
  SkeletonCard; restyled Toast and EmptyState; PageHeader polish.
- 2026-10-27 — F8 step 2c: DataTable, Pagination, FilterDrawer,
  useFocusTrap; restyled ConfirmDialog. F8 step 3: contrast test
  (tokens.test.ts) and focus-ring audit.
- 2026-10-28 — F8 step 4: /dev/components split into sections showing
  every state; icon map (docs/design/icons.md). Merged latest dev into
  the branch (3 conflicts resolved), all checks pass. PR opened into dev.
  - 2026-10-28 — F7 CI: workflow, JaCoCo/Checkstyle, ArchUnit rules, PR
  template, Playwright smoke test; CI moved to Node 24 (jsdom File
  uploads hang on Node 22). M3-5 step 0: memberships API contract and
  mocks.
- 2026-10-29 — M3-5 steps 1-5: plans page, sell flow, Memberships tab,
  expiring list, exported status hook.

## Decisions
- Select is a styled native <select> (forwardRef, works with RHF
  register) so Member 2's two wrappers can switch with one import line.
- Figma call limit: ~6 calls budgeted, 4 used. Raw results saved in
  docs/design/tokens.json; other components matched from screenshots in
  docs/design/frames/.
- Square corners in Figma treated as "radius not set": radius 8 for
  toast/banner, 12 for cards, Avatar is a circle. Derived values are
  marked in code and listed in docs/design/README.md.
- Contrast: brand-primary text fails 4.5:1 on the page background, so
  small brand-coloured text uses brand-primary-hover (#A64018). Fills,
  buttons and the logo keep #C4511F. Enforced by tokens.test.ts.
- No public props changed; visual changes only (Badge, EmptyState,
  Toast, PageHeader, ConfirmDialog).
- Merge with dev: kept dev's BrandLogo (Logo.tsx is now a deprecated
  wrapper) and dev's new favicon files; Toaster combines my styling with
  dev's toast action link, which uses the toast's own colour for
  contrast.

## Problems
- CLAUDE.md was not on dev when F8 started; the rules were pasted into
  the prompt instead.
- OneDrive locked node_modules; fixed with a fresh clone in C:\dev.
- npm ci rewrites frontend/public/mockServiceWorker.js; restored with
  git restore each time.
- Figma export is not available to viewers; used screenshots instead.
- The first two commits ran `git add .` inside frontend/ and missed
  docs/design; fixed by committing from the repo root with git add -A.

## Open items / requests
- info colour is still a TODO (Figma has no info badge).
- Member 2: switch the members/auth Select wrappers to the shared Select
  (one import line each), later MemberAvatar to Avatar; use
  text-brand-primary-hover for small orange links. AuditLogPage
  "is owner-only" test timed out once in a full run (passed on rerun).
- Member 4: Navigation item (Figma 5:5) and the AppShell logo font live
  in app/layouts. CLAUDE.md is still not on dev.
- Member 5: build the dashboard KPI cards on components/ui KpiCard.
- attendance, billing and reporting have temporary copies of DataTable,
  KpiCard, Select, Avatar/MemberAvatar and WarningBanner; owners can
  switch to components/ui.
- Icon 5 in icons.png is drawn as a sun; confirm whether it means
  Settings.

## Evidence
Branch feature/m3-design-system: 28d6a76 (step 1), a347ecf (2a),
69ceb7a (2b), 0d32586 (2c), 6a89ac7 (step 3), 457d1e3 (step 4),
253977f (merge of dev). Gallery: /dev/components.