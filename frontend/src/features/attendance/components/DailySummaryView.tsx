import { Clock, DoorOpen, ShieldX, Users } from 'lucide-react';

import { Button, EmptyState, FormField, Input, Skeleton } from '@/components/ui';
import { formatDate } from '@/lib/utils/date';

import { useDailySummaryQuery } from '../api';
import { formatHour } from '../dates';

import { KpiCard } from './KpiCard';

/** Gym opening hours shown on the chart; busier hours outside it still count in the totals. */
const FIRST_HOUR = 5;
const LAST_HOUR = 22;

interface DailySummaryViewProps {
  date: string;
  onDateChange: (date: string) => void;
}

export function DailySummaryView({ date, onDateChange }: DailySummaryViewProps) {
  const summary = useDailySummaryQuery(date);
  const data = summary.data;
  const hours = data?.byHour.filter((h) => h.hour >= FIRST_HOUR && h.hour <= LAST_HOUR) ?? [];
  const max = Math.max(1, ...hours.map((h) => h.count));

  return (
    <div className="flex flex-col gap-6">
      <FormField label="Date" className="max-w-xs">
        <Input
          type="date"
          value={date}
          onChange={(e) => e.target.value && onDateChange(e.target.value)}
        />
      </FormField>

      {summary.isError ? (
        <EmptyState
          title="Couldn't load the summary"
          action={
            <Button variant="secondary" onClick={() => void summary.refetch()}>
              Try again
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Visits"
              icon={DoorOpen}
              isLoading={summary.isPending}
              value={data?.totalVisits}
            />
            <KpiCard
              label="Members"
              icon={Users}
              isLoading={summary.isPending}
              value={data?.uniqueMembers}
            />
            <KpiCard
              label="Denied at the desk"
              icon={ShieldX}
              isLoading={summary.isPending}
              value={data?.deniedAttempts}
            />
            <KpiCard
              label="Busiest hour"
              icon={Clock}
              isLoading={summary.isPending}
              value={data?.peakHour == null ? '—' : formatHour(data.peakHour)}
            />
          </div>

          <section
            aria-labelledby="by-hour-heading"
            className="rounded-xl border border-border bg-surface p-5"
          >
            <h2 id="by-hour-heading" className="mb-4 text-base font-semibold text-carbon-900">
              Check-ins by hour · {formatDate(`${date}T12:00:00Z`)}
            </h2>
            {summary.isPending ? (
              <Skeleton className="h-64 w-full" />
            ) : data && data.totalVisits === 0 ? (
              <EmptyState icon={DoorOpen} title="No visits on this day" />
            ) : (
              <ul aria-label="Check-ins by hour" className="flex flex-col gap-1.5">
                {hours.map((h) => (
                  <li
                    key={h.hour}
                    className="grid grid-cols-[3.5rem_1fr_2rem] items-center gap-3 text-sm"
                  >
                    <span className="text-muted">{formatHour(h.hour)}</span>
                    <span className="h-4 rounded bg-carbon-50" aria-hidden="true">
                      <span
                        className="block h-4 rounded bg-brand-primary"
                        style={{ width: `${(h.count / max) * 100}%` }}
                      />
                    </span>
                    <span className="text-right font-medium text-carbon-900">{h.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
