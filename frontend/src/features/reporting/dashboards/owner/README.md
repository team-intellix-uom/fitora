# Owner dashboard

Owner: **Member 2**. Only the owner edits this folder.

## Data

`GET /api/v1/dashboards/owner?from&to&branchId`, mocked in `../../mocks.ts`.

| Key                    | Unit    | Notes                                   |
| ---------------------- | ------- | --------------------------------------- |
| `active_members`       | count   | on the last day of the range            |
| `new_members`          | count   | joined in the range                     |
| `revenue`              | LKR     | in the range                            |
| `visits_period`        | count   | in the range                            |
| `expiring_30d`         | count   | from today                              |
| `lead_conversion_rate` | percent | unavailable in the mocks (with warning) |

Series: `revenue_daily` (one point per day, last 31 days of the range).

## Usage

```tsx
import { useDashboard } from '../../api';
import { BranchFilter } from '../../components/BranchFilter';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { useDashboardFilters } from '../../useDashboardFilters';

export function OwnerDashboard() {
  const { filters } = useDashboardFilters();
  const { data, isPending, isError, refetch } = useDashboard('owner', filters);

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <DateRangeFilter />
        <BranchFilter />
      </div>
      {/* skeleton while isPending, error state with refetch, then the numbers */}
    </>
  );
}
```

- The filters keep their value in the URL, so a refresh keeps them. They need no props.
- `metric.value === null` means the number is unavailable: show "Unavailable" and the matching
  `warnings[]` entry (same `key`), not 0.
- Change vs previous period: compare `value` with `previousValue` (same length, just before the range).
- Money is LKR; dates are `YYYY-MM-DD` in Asia/Colombo.
- Routes are added in part 2; keep this dashboard inside this folder.
