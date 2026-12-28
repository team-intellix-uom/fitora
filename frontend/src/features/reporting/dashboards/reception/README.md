# Reception dashboard

Owner: **Member 5**. Only the owner edits this folder.

## Data

`GET /api/v1/dashboards/reception?from&to&branchId`, mocked in `../../mocks.ts`.

| Key                    | Unit  | Notes                                   |
| ---------------------- | ----- | --------------------------------------- |
| `checkins_today`       | count | today, ignores the range                |
| `occupancy_now`        | count | right now, ignores the range            |
| `visits_period`        | count | in the range                            |
| `expiring_7d`          | count | from today                              |
| `followups_due`        | count | lead follow-ups due today               |
| `class_bookings_today` | count | unavailable in the mocks (with warning) |

Series: `checkins_by_hour` (x = `06:00` … `21:00`, the range's visits by hour).

## Parts

All exported from `@/features/reporting`.

| Export                    | What it shows                                                                |
| ------------------------- | ---------------------------------------------------------------------------- |
| `useReceptionDashboard()` | `useDashboard('reception', …)` for the URL's date range and own branch       |
| `ReceptionKpis`           | `KpiGrid` of `RECEPTION_KPI_KEYS` (or the `keys` you pass), in that order    |
| `BusyHoursCard`           | "Busy hours": `checkins_by_hour` as a bar chart                              |
| `ExpiringSoonCard`        | "Expiring soon": the `expiring_7d` count, "View all" to expiring memberships |
| `FollowUpsDueCard`        | "Follow-ups due": CRM's `useFollowUpQueueQuery({ due: 'DUE', size: 5 })`     |
| `ReceptionDashboard`      | All of the above in `DashboardLayout`, with a date range filter              |

- **Own branch only.** The branch is the selected (X-Branch-Id) branch when it is one of the user's
  `branchIds`, else their first branch; a `branchId` in the URL is ignored and there is no branch
  filter. The CRM queue uses X-Branch-Id the same way.
- `class_bookings_today` is not shown.
- **Expiring soon** has no rows yet: memberships exports no list hook (docs/contracts.md ›
  Requests, 2026-12-24). It shows the count and links to `/app/memberships/expiring?days=7`.
- On `isError` the dashboard shows a `WarningBanner` with "Try again" (`refetch()`); the
  follow-ups card has its own.

## Where it is used

The reception home page (`features/attendance/pages/ReceptionHomePage.tsx`, `/app/reception`)
composes the parts under its own "Reception" header:

- left: check-in panel, then **Overview** (date range filter, `ReceptionKpis` without
  `occupancy_now` in a 2-column grid, `BusyHoursCard`);
- right: "In the gym now" (attendance's live occupancy, the only occupancy on the page), today's
  check-ins, `ExpiringSoonCard` and `FollowUpsDueCard` (side by side on tablet, stacked on desktop).

`ReceptionDashboard` is the stand-alone page version; it is not routed yet.

- Dates are `YYYY-MM-DD` in Asia/Colombo.
- Keep this dashboard inside this folder.
