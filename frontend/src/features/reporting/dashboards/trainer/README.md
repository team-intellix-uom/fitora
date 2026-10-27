# Trainer dashboard

Owner: **Member 3**. Only the owner edits this folder.

## Data

`GET /api/v1/dashboards/trainer?from&to&branchId`, mocked in `../../mocks.ts`.
The numbers are the signed-in trainer's own.

| Key                      | Unit    | Notes                                   |
| ------------------------ | ------- | --------------------------------------- |
| `assigned_clients`       | count   | on the last day of the range            |
| `pt_sessions_completed`  | count   | in the range                            |
| `upcoming_sessions`      | count   | from today                              |
| `classes_taught`         | count   | in the range                            |
| `client_attendance_rate` | percent | unavailable in the mocks (with warning) |

Series: `pt_sessions_daily` (one point per day, last 31 days of the range).

## Usage

```tsx
import { useDashboard } from '../../api';
import { BranchFilter } from '../../components/BranchFilter';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { useDashboardFilters } from '../../useDashboardFilters';

export function TrainerDashboard() {
  const { filters } = useDashboardFilters();
  const { data, isPending, isError, refetch } = useDashboard('trainer', filters);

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
- Dates are `YYYY-MM-DD` in Asia/Colombo.
- Routes are added in part 2; keep this dashboard inside this folder.
