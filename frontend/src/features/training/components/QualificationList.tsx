import { Badge } from '@/components/ui';
import { formatDate } from '@/lib/utils/date';

import { addDays, todayBusinessDate } from '../lib/time';
import type { Qualification } from '../types';

/** Expiring this soon (days) is flagged. */
const EXPIRES_SOON_DAYS = 60;

function expiryBadge(expiryDate: string | null, today: string) {
  if (!expiryDate) return null;
  if (expiryDate < today) return <Badge variant="expired">Expired</Badge>;
  if (expiryDate <= addDays(today, EXPIRES_SOON_DAYS)) {
    return <Badge variant="pending">Expires soon</Badge>;
  }
  return null;
}

export function QualificationList({ qualifications }: { qualifications: Qualification[] }) {
  if (!qualifications.length) {
    return <p className="text-sm text-muted">No qualifications recorded.</p>;
  }
  const today = todayBusinessDate();
  return (
    <ul className="flex flex-col divide-y divide-border">
      {qualifications.map((q, i) => (
        <li
          key={`${q.name}-${i}`}
          className="flex flex-wrap items-start justify-between gap-2 py-3"
        >
          <div>
            <p className="font-medium text-carbon-900">{q.name}</p>
            <p className="text-sm text-muted">
              {[q.issuer, q.year].filter((v) => v !== null && v !== '').join(' · ') || '—'}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 text-sm">
            <span className="text-muted">
              {q.expiryDate ? `Valid until ${formatDate(q.expiryDate)}` : 'No expiry'}
            </span>
            {expiryBadge(q.expiryDate, today)}
          </div>
        </li>
      ))}
    </ul>
  );
}
