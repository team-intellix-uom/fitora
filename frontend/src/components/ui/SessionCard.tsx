import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';
import { APP_TIME_ZONE } from '@/lib/utils/date';

import { Badge, type BadgeVariant } from './Badge';
import { Card } from './Card';

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function toDate(input: Date | string): Date {
  return input instanceof Date ? input : new Date(input);
}

export interface SessionCardProps {
  title: string;
  start: Date | string;
  end?: Date | string;
  trainer?: string;
  location?: string;
  capacity?: { booked: number; total: number };
  status?: { label: string; variant: BadgeVariant };
  /** Usually one or two small Buttons (Book, Cancel…). */
  actions?: ReactNode;
  className?: string;
}

/**
 * Figma session-card.png: "09:00 • Title" then "Trainer · Room · 18 / 24 booked".
 * Times are shown in the gym's timezone (24-hour). Status and actions are derived (not drawn).
 */
export function SessionCard({
  title,
  start,
  end,
  trainer,
  location,
  capacity,
  status,
  actions,
  className,
}: SessionCardProps) {
  const startDate = toDate(start);
  const endDate = end ? toDate(end) : undefined;
  const details = [
    trainer,
    location,
    capacity && `${capacity.booked} / ${capacity.total} booked`,
  ].filter(Boolean);

  return (
    <Card
      className={cn(
        'flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        <p className="text-body font-semibold text-carbon-900">
          <time dateTime={startDate.toISOString()}>{timeFmt.format(startDate)}</time>
          {endDate && (
            <>
              –<time dateTime={endDate.toISOString()}>{timeFmt.format(endDate)}</time>
            </>
          )}
          <span aria-hidden="true"> • </span>
          <span className="sr-only">, </span>
          {title}
        </p>
        {details.length > 0 && <p className="mt-1 text-body text-muted">{details.join(' · ')}</p>}
      </div>
      {(status || actions) && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {status && <Badge variant={status.variant}>{status.label}</Badge>}
          {actions}
        </div>
      )}
    </Card>
  );
}
