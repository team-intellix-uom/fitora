import { Clock, MapPin } from 'lucide-react';

import { Badge, Card } from '@/components/ui';
import { APP_TIME_ZONE, formatDate } from '@/lib/utils/date';

import type { MyVisit } from '../types';

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const formatTime = (instant: string) => timeFmt.format(new Date(instant));

/** "1 h 15 min", "45 min" */
export function formatDuration(fromIso: string, toIso: string): string {
  const minutes = Math.max(0, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Mobile-first list of visit cards, newest first. */
export function VisitList({ visits }: { visits: MyVisit[] }) {
  return (
    <ul aria-label="My visits" className="flex flex-col gap-3">
      {visits.map((visit) => (
        <li key={visit.id}>
          <Card className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-medium text-carbon-900">{formatDate(visit.checkInAt)}</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                <Clock aria-hidden="true" className="h-4 w-4 shrink-0" />
                {formatTime(visit.checkInAt)}
                {visit.checkOutAt && ` – ${formatTime(visit.checkOutAt)}`}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />
                {visit.branchName}
              </p>
            </div>
            <div className="sm:text-right">
              {visit.checkOutAt ? (
                <span className="text-sm font-medium text-carbon-700">
                  {formatDuration(visit.checkInAt, visit.checkOutAt)}
                </span>
              ) : (
                <Badge variant="active">Still in the gym</Badge>
              )}
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
