import { cn } from '@/lib/utils/cn';

import type { ClassSession } from '../../types';

/** Booked places out of the capacity, as a bar and in words. */
export function CapacityBar({
  session,
}: {
  session: Pick<ClassSession, 'bookedCount' | 'capacity' | 'spotsLeft' | 'waitlistCount'>;
}) {
  const { bookedCount, capacity, spotsLeft, waitlistCount } = session;
  const text = `${bookedCount} of ${capacity} booked`;
  const percent = capacity > 0 ? Math.min((bookedCount / capacity) * 100, 100) : 0;

  return (
    <div>
      <div className="mb-2 flex flex-wrap justify-between gap-x-4 text-sm">
        <span className="font-semibold text-carbon-900">{text}</span>
        <span className="text-muted">
          {spotsLeft === 0 ? 'Full' : `${spotsLeft} left`}
          {waitlistCount > 0 && ` · ${waitlistCount} on the waitlist`}
        </span>
      </div>
      <div
        role="meter"
        aria-label="Capacity"
        aria-valuemin={0}
        aria-valuemax={capacity}
        aria-valuenow={Math.min(bookedCount, capacity)}
        aria-valuetext={text}
        className="h-3 overflow-hidden rounded-full bg-carbon-100"
      >
        <div
          className={cn('h-full rounded-full', spotsLeft === 0 ? 'bg-warning' : 'bg-brand-primary')}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
