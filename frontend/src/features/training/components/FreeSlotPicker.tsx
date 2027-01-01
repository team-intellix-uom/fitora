import { Button, Skeleton } from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';

import type { useFreeSlotsQuery } from '../api';
import { DAY_LABEL, slotLabel } from '../labels';
import { dayOfWeekOf } from '../lib/time';

export interface FreeSlotPickerProps {
  /** The free-slots query; idle until trainer, date and package are chosen. */
  query: ReturnType<typeof useFreeSlotsQuery>;
  trainerName: string;
  branchName: string;
  date: string;
  value: string;
  onChange: (startAt: string) => void;
  /** Rescheduling: the session's current start, marked as such. */
  currentStartAt?: string;
  error?: string;
}

/**
 * Bookable starts as toggle buttons (GET /trainers/{id}/free-slots). Explains a day
 * with nothing to offer: leave, no availability at the branch, inactive, fully booked.
 */
export function FreeSlotPicker({
  query,
  trainerName,
  branchName,
  date,
  value,
  onChange,
  currentStartAt,
  error,
}: FreeSlotPickerProps) {
  const heading = <p className="text-sm font-medium text-carbon-900">Time</p>;
  const errorLine = error && (
    <p role="alert" className="text-xs font-medium text-danger">
      {error}
    </p>
  );

  if (query.isPending && query.fetchStatus === 'idle')
    return (
      <div className="flex flex-col gap-2">
        {heading}
        <p className="text-sm text-muted">
          Choose the package, trainer and date to see free times.
        </p>
        {errorLine}
      </div>
    );

  if (query.isPending)
    return (
      <div role="status" aria-label="Loading free times" className="flex flex-col gap-2">
        {heading}
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-16" />
          ))}
        </div>
      </div>
    );

  if (query.isError)
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        {heading}
        <p className="text-sm text-danger">
          Could not load the free times. {getErrorMessage(query.error)}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );

  const { slots, reason } = query.data;
  const weekday = DAY_LABEL[dayOfWeekOf(date)];
  const empty =
    reason === 'ON_LEAVE'
      ? `${trainerName} is on leave that day.`
      : reason === 'NO_AVAILABILITY'
        ? `${trainerName} doesn't work at ${branchName} on ${weekday}s.`
        : reason === 'TRAINER_INACTIVE'
          ? `${trainerName} is inactive.`
          : 'Fully booked that day. Try another date.';

  return (
    <div className="flex flex-col gap-2">
      {heading}
      {slots.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <div role="group" aria-label="Free times" className="flex flex-wrap gap-2">
          {slots.map((slot) => {
            const selected = slot.startAt === value;
            const current = slot.startAt === currentStartAt;
            return (
              <Button
                key={slot.startAt}
                size="sm"
                variant={selected ? 'primary' : 'secondary'}
                aria-pressed={selected}
                aria-label={current ? `${slotLabel(slot.startAt)}, current time` : undefined}
                onClick={() => onChange(slot.startAt)}
              >
                {slotLabel(slot.startAt)}
                {current && <span className="text-xs font-normal">current</span>}
              </Button>
            );
          })}
        </div>
      )}
      {errorLine}
    </div>
  );
}
