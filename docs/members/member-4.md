# Member 4

## Responsibilities

## Work log

### 2026-10-28 — M4-1 (e)–(g): payments, reports, member Billing tab

Branch `feature/m4-billing-ui-2`, all in `frontend/src/features/billing` (plus `recharts` in
`frontend/package.json`). Finishes M4-1 on top of (a)–(d).

- **(e) Payments.** Payments list `/app/billing/payments` (search; method, member, date range,
  branch filters in the URL; paging, skeleton, empty and error states) and receipt page
  `/app/billing/payments/:id` (receipt number, date, member, method, reference, amount,
  allocations linking to each invoice, "Download receipt PDF" as a blob through the API client).
  `?download=receipt` (the record-payment toast's link) downloads once after load, then the
  param is removed. Invoice detail now links each receipt. Invoice and payment filters share
  `lib/listFilters.ts`.
- **(f) Reports** under `/app/billing/reports`: outstanding balances (aging 0–30/31–60/61–90/90+
  plus not yet due, paged member rows, CSV export), daily collection (date + branch, totals per
  method, print), revenue (day/month, invoiced vs collected) and payment methods, with Recharts
  bar charts. Daily collection is open to OWNER/RECEPTIONIST/FINANCE; the others to
  OWNER/FINANCE (`access.ts`, per docs/api/billing.md#roles).
- **(g) Member profile Billing tab** (registered from billing's `index.ts`, order 40): balance,
  the member's invoices (paged), Record payment, and New invoice, which opens the service invoice
  form with the member pre-selected (`?memberId=`, looked up via `GET /members/{id}`).
- **Decisions.** Billing's temporary `DataTable`/`NativeSelect` stay until Member 3's shared ones
  merge (`TODO(billing): swap after F8 merges`). Chart colours come from `styles/tokens.ts`:
  brand orange for one series, brand orange + info blue for two (passes the dataviz palette
  validator); every chart has a table of the same numbers. The Billing tab is OWNER-only for now
  because Member 2's profile test pins the receptionist's tab list; Request added in
  `docs/contracts.md`.
- **Tests.** Filters update the `/payments` query; receipt shows allocations; `?download=receipt`
  triggers exactly one download; report totals match the mock responses; the profile tab renders
  balance and invoices. Async queries use the global 10 s timeout in
  `src/test/setup.ts` because lazy routes were timing out under a full parallel `npm test` on
  Windows.

## Decisions

## Problems

## Evidence
