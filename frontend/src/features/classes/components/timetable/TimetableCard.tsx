import { Badge } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

import { CLASS_COLOR_CLASSES } from '../../labels';
import { availabilityOf } from '../../lib/availability';
import type { ClassSession } from '../../types';

/** One class in a day column: type colour, time, room, instructor and availability. */
export function TimetableCard({ session }: { session: ClassSession }) {
  const color = CLASS_COLOR_CLASSES[session.classType.color];
  const availability = availabilityOf(session);

  return (
    <article
      aria-label={`${session.classType.name}, ${session.startTime}`}
      className={cn(
        'flex flex-col gap-1 rounded-lg border-l-4 p-3 text-sm',
        color.stripe,
        color.subtle,
      )}
    >
      <p className="text-caption text-muted">
        <time dateTime={session.startsAt}>{session.startTime}</time>–{session.endTime}
      </p>
      <h3
        className={cn(
          'break-words font-semibold text-carbon-900',
          session.status === 'CANCELLED' && 'line-through',
        )}
      >
        {session.classType.name}
      </h3>
      <p className="break-words text-muted">{session.room.name}</p>
      <p className="break-words text-muted">{session.instructor.fullName}</p>
      <Badge variant={availability.variant} className="mt-1 self-start bg-surface">
        {availability.label}
      </Badge>
    </article>
  );
}
