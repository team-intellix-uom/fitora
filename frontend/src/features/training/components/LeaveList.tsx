import { Trash2 } from 'lucide-react';

import { Badge, Button } from '@/components/ui';
import { formatDate } from '@/lib/utils/date';

import { todayBusinessDate } from '../lib/time';
import type { TrainerLeave } from '../types';

export const leaveRange = (l: TrainerLeave) =>
  l.fromDate === l.toDate
    ? formatDate(l.fromDate)
    : `${formatDate(l.fromDate)} – ${formatDate(l.toDate)}`;

export interface LeaveListProps {
  leave: TrainerLeave[];
  /** Shows a Delete button per row (OWNER, or the trainer themselves). */
  onDelete?: (leave: TrainerLeave) => void;
}

/** Current and upcoming leave, earliest first. */
export function LeaveList({ leave, onDelete }: LeaveListProps) {
  if (!leave.length) return <p className="text-sm text-muted">No leave coming up.</p>;
  const today = todayBusinessDate();
  return (
    <ul className="flex flex-col divide-y divide-border">
      {leave.map((l) => (
        <li key={l.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
          <div>
            <p className="font-medium text-carbon-900">{leaveRange(l)}</p>
            <p className="text-muted">{l.reason}</p>
          </div>
          <div className="flex items-center gap-2">
            {l.fromDate <= today && today <= l.toDate && (
              <Badge variant="pending">On leave now</Badge>
            )}
            {onDelete && (
              <Button
                variant="tertiary"
                size="icon"
                aria-label={`Delete leave ${leaveRange(l)}`}
                onClick={() => onDelete(l)}
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
              </Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
