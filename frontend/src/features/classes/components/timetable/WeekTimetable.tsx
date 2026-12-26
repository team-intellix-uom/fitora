import { Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

import { formatDay, todayBusinessDate, weekDates } from '../../lib/dates';
import type { ClassSession } from '../../types';

import { TimetableCard } from './TimetableCard';

const GRID = 'grid gap-3 xl:grid-cols-7';

export interface WeekTimetableProps {
  monday: string;
  /** Sorted by date and start time (the API's order). */
  sessions: ClassSession[];
}

/** Seven day columns on desktop, a stacked day list below that. */
export function WeekTimetable({ monday, sessions }: WeekTimetableProps) {
  const today = todayBusinessDate();

  return (
    <div className={GRID}>
      {weekDates(monday).map((date) => {
        const classes = sessions.filter((s) => s.date === date);
        const isToday = date === today;
        return (
          <section
            key={date}
            aria-label={formatDay(date)}
            className={cn(
              'min-w-0 rounded-xl border bg-surface p-3',
              isToday ? 'border-brand-primary' : 'border-border',
            )}
          >
            <h2 className="mb-3 text-sm font-semibold text-carbon-900">
              {formatDay(date)}
              {isToday && (
                <span className="block text-caption text-brand-primary-hover">Today</span>
              )}
            </h2>
            {classes.length === 0 ? (
              <p className="text-sm text-muted">No classes</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {classes.map((s) => (
                  <li key={s.id}>
                    <TimetableCard session={s} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function WeekTimetableSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading timetable…</span>
      <div className={GRID}>
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-28 xl:h-72" />
        ))}
      </div>
    </div>
  );
}
