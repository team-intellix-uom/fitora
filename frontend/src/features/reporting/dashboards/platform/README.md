# Platform dashboard

Owner: **Member 1**. Only the owner edits this folder.

## Data

`GET /api/v1/dashboards/platform?from&to`, mocked in `../../mocks.ts`.
For SUPER_ADMIN, across all tenants; not tenant-scoped, so there is no branch filter
(`branchId` is ignored).

| Key                 | Unit    | Notes                                   |
| ------------------- | ------- | --------------------------------------- |
| `active_tenants`    | count   | on the last day of the range            |
| `new_tenants`       | count   | signed up in the range                  |
| `total_members`     | count   | across tenants, last day of the range   |
| `platform_revenue`  | LKR     | subscription revenue in the range       |
| `tenant_churn_rate` | percent | unavailable in the mocks (with warning) |

Series: `new_tenants_daily` (one point per day, last 31 days of the range).

## Usage

```tsx
import { useDashboard } from '../../api';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { useDashboardFilters } from '../../useDashboardFilters';

export function PlatformDashboard() {
  const { filters } = useDashboardFilters();
  const { data, isPending, isError, refetch } = useDashboard('platform', filters);

  return (
    <>
      <DateRangeFilter />
      {/* skeleton while isPending, error state with refetch, then the numbers */}
    </>
  );
}
```

- The date filter keeps its value in the URL, so a refresh keeps it. It needs no props.
- `metric.value === null` means the number is unavailable: show "Unavailable" and the matching
  `warnings[]` entry (same `key`), not 0.
- Change vs previous period: compare `value` with `previousValue` (same length, just before the range).
- Money is LKR; dates are `YYYY-MM-DD` in Asia/Colombo.
- Whether this endpoint moves under `/api/v1/platform/**` is an open request in docs/contracts.md.
- Routes are added in part 2; keep this dashboard inside this folder.
