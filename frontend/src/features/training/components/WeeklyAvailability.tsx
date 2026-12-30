import { DAY_LABEL, timeRange } from '../labels';
import { DAYS_OF_WEEK, type AvailabilitySlot } from '../types';

export interface WeeklyAvailabilityProps {
  slots: AvailabilitySlot[];
  /** Branch id -> name. */
  branchNames: Record<string, string>;
}

/** Read-only week: every day, its slots and branch, or "Not available". */
export function WeeklyAvailability({ slots, branchNames }: WeeklyAvailabilityProps) {
  return (
    <dl className="flex flex-col divide-y divide-border">
      {DAYS_OF_WEEK.map((day) => {
        const daySlots = slots
          .filter((s) => s.dayOfWeek === day)
          .sort((a, b) => a.start.localeCompare(b.start));
        return (
          <div key={day} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
            <dt className="font-medium text-carbon-900">{DAY_LABEL[day]}</dt>
            <dd className="text-right">
              {daySlots.length ? (
                <ul>
                  {daySlots.map((s) => (
                    <li key={`${s.start}-${s.branchId}`}>
                      {timeRange(s.start, s.end)}{' '}
                      <span className="text-muted">
                        · {branchNames[s.branchId] ?? 'Unknown branch'}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-muted">Not available</span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
