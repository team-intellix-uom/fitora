import { ArrowLeft, CalendarX, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { formatFeatureMeta, PageHeader } from '@/components/common';
import {
  Badge,
  Button,
  buttonVariants,
  Card,
  EmptyState,
  SkeletonCard,
  WarningBanner,
} from '@/components/ui';
import { getErrorMessage, isApiError } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';

import { canUse, CLASS_BOOKING_ROLES, CLASS_SCHEDULE_ROLES } from '../access';
import { useSessionBookingsQuery, useSessionQuery } from '../api';
import { BookMemberDialog } from '../components/BookMemberDialog';
import { ClassColorSwatch } from '../components/ClassColorSwatch';
import { CancelClassDialog } from '../components/session/CancelClassDialog';
import { CapacityBar } from '../components/session/CapacityBar';
import { SessionBookings } from '../components/session/SessionBookings';
import { availabilityOf, isOpenForBooking } from '../lib/availability';
import { formatDay } from '../lib/dates';
import { featureMeta } from '../meta';
import { CLASSES_PATHS, timetablePath } from '../paths';
import { CLASSES_ERROR_CODES, type ClassSession } from '../types';

/** One class: capacity, participants, waitlist and the actions the role may take. */
export default function ClassSessionPage() {
  const { sessionId = '' } = useParams();
  const query = useSessionQuery(sessionId);

  if (query.isPending)
    return (
      <>
        <PageHeader title="Class" eyebrow={formatFeatureMeta(featureMeta)} />
        <SkeletonCard title="Loading class…" />
      </>
    );
  if (query.isError) {
    const missing =
      isApiError(query.error) && query.error.code === CLASSES_ERROR_CODES.sessionNotFound;
    return (
      <>
        <PageHeader title="Class" eyebrow={formatFeatureMeta(featureMeta)} />
        <EmptyState
          icon={CalendarX}
          title={missing ? 'Class not found' : 'Could not load the class'}
          description={
            missing
              ? 'It may have been removed, or the link is wrong.'
              : getErrorMessage(query.error)
          }
          action={
            missing ? (
              <Link to={CLASSES_PATHS.root} className={buttonVariants({ variant: 'secondary' })}>
                Back to timetable
              </Link>
            ) : (
              <Button variant="secondary" onClick={() => void query.refetch()}>
                Try again
              </Button>
            )
          }
        />
      </>
    );
  }
  return <SessionDetail session={query.data} />;
}

function SessionDetail({ session }: { session: ClassSession }) {
  const { user } = useAuth();
  const bookings = useSessionBookingsQuery(session.id);
  const [dialog, setDialog] = useState<'book' | 'cancel' | null>(null);

  const open = isOpenForBooking(session);
  const canBook = open && canUse(user?.role, CLASS_BOOKING_ROLES);
  const canCancel = open && canUse(user?.role, CLASS_SCHEDULE_ROLES);
  const availability = availabilityOf(session);
  const affected = bookings.data?.filter(
    (b) => b.status === 'BOOKED' || b.status === 'WAITLISTED',
  ).length;

  const details = [
    { label: 'Branch', value: session.branchName },
    { label: 'Room', value: session.room.name },
    { label: 'Instructor', value: session.instructor.fullName },
  ];

  return (
    <>
      <Link
        to={timetablePath(session.date)}
        className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-carbon-900"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        Back to timetable
      </Link>
      <PageHeader
        title={session.classType.name}
        eyebrow={formatFeatureMeta(featureMeta)}
        description={`${formatDay(session.date)} · ${session.startTime}–${session.endTime}`}
        actions={
          (canBook || canCancel) && (
            <>
              {canCancel && (
                <Button variant="secondary" onClick={() => setDialog('cancel')}>
                  Cancel class
                </Button>
              )}
              {canBook && (
                <Button
                  leftIcon={<UserPlus aria-hidden="true" className="h-4 w-4" />}
                  onClick={() => setDialog('book')}
                >
                  Book member
                </Button>
              )}
            </>
          )
        }
      />

      {session.status === 'CANCELLED' && (
        <WarningBanner variant="danger" title="This class was cancelled" className="mb-4">
          {session.cancelReason}
        </WarningBanner>
      )}

      <Card className="mb-4 flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <span className="flex items-center gap-2">
            <ClassColorSwatch color={session.classType.color} />
            <Badge variant={availability.variant}>{availability.label}</Badge>
          </span>
          <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
            {details.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-muted">{label}</dt>
                <dd className="font-medium text-carbon-900">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {session.status !== 'CANCELLED' && <CapacityBar session={session} />}
      </Card>

      <SessionBookings session={session} />

      {dialog === 'book' && <BookMemberDialog session={session} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && (
        <CancelClassDialog session={session} affected={affected} onClose={() => setDialog(null)} />
      )}
    </>
  );
}
