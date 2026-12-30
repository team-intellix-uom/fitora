import { Badge } from '@/components/ui';
import { formatDate } from '@/lib/utils/date';

import { todayBusinessDate } from '../lib/time';
import type { TrainerLeave } from '../types';

const range = (l: TrainerLeave) =>
  l.fromDate === l.toDate
    ? formatDate(l.fromDate)
    : `${formatDate(l.fromDate)} – ${formatDate(l.toDate)}`;

/** Current and upcoming leave, earliest first. */
export function LeaveList({ leave }: { leave: TrainerLeave[] }) {
  if (!leave.length) return <p className="text-sm text-muted">No leave coming up.</p>;
  const today = todayBusinessDate();
  return (
    <ul className="flex flex-col divide-y divide-border">
      {leave.map((l) => (
        <li key={l.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
          <div>
            <p className="font-medium text-carbon-900">{range(l)}</p>
            <p className="text-muted">{l.reason}</p>
          </div>
          {l.fromDate <= today && today <= l.toDate && (
            <Badge variant="pending">On leave now</Badge>
          )}
        </li>
      ))}
    </ul>
  );
}
