import { useState } from 'react';
import { Link } from 'react-router-dom';

import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  toast,
  type DataTableColumn,
} from '@/components/ui';
import { memberProfilePath } from '@/features/members';
import { getErrorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils/cn';
import { formatDateTime } from '@/lib/utils/date';

import { canUse, CLASS_ATTENDANCE_ROLES, CLASS_BOOKING_ROLES } from '../../access';
import {
  useCancelBookingMutation,
  useMarkAttendanceMutation,
  useSessionBookingsQuery,
} from '../../api';
import { BOOKING_STATUS_LABEL, BOOKING_STATUS_VARIANT } from '../../labels';
import { isOpenForBooking } from '../../lib/availability';
import { todayBusinessDate } from '../../lib/dates';
import {
  ATTENDANCE_STATUSES,
  type AttendanceStatus,
  type ClassBooking,
  type ClassSession,
} from '../../types';

type Column = DataTableColumn<ClassBooking>;

/** Participants, waitlist and cancelled bookings of one class. */
export function SessionBookings({ session }: { session: ClassSession }) {
  const { user } = useAuth();
  const query = useSessionBookingsQuery(session.id);
  const cancel = useCancelBookingMutation();
  const attendance = useMarkAttendanceMutation();
  const [cancelling, setCancelling] = useState<ClassBooking | null>(null);

  const managesBookings = canUse(user?.role, CLASS_BOOKING_ROLES);
  const canCancel = managesBookings && isOpenForBooking(session);
  // The API takes marks from the day of the class on, also to correct one later.
  const canMark =
    canUse(user?.role, CLASS_ATTENDANCE_ROLES) &&
    session.status !== 'CANCELLED' &&
    session.date <= todayBusinessDate();

  const bookings = query.data ?? [];
  const waitlist = bookings.filter((b) => b.status === 'WAITLISTED');
  const cancelled = bookings.filter((b) => b.status === 'CANCELLED');
  const participants = bookings.filter(
    (b) => b.status !== 'WAITLISTED' && b.status !== 'CANCELLED',
  );

  function mark(booking: ClassBooking, status: AttendanceStatus) {
    if (booking.status === status) return;
    attendance.mutate(
      { id: booking.id, body: { status } },
      {
        onSuccess: () =>
          toast.success(
            `${booking.member.fullName} marked ${BOOKING_STATUS_LABEL[status].toLowerCase()}`,
          ),
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    );
  }

  function confirmCancel() {
    if (!cancelling) return;
    cancel.mutate(cancelling.id, {
      onSuccess: ({ promoted }) => {
        const done = `${cancelling.member.fullName}’s booking was cancelled`;
        toast.success(
          promoted ? `${done}. ${promoted.member.fullName} moved up from the waitlist.` : done,
        );
      },
      onError: (error) => toast.error(getErrorMessage(error)),
      onSettled: () => setCancelling(null),
    });
  }

  function cancelDescription(booking: ClassBooking): string {
    if (booking.status === 'WAITLISTED')
      return 'They lose their place on the waitlist and everyone behind them moves up.';
    const next = waitlist[0];
    return next
      ? `${next.member.fullName} is first on the waitlist and gets the spot.`
      : 'The spot becomes free for another member.';
  }

  const member: Column = {
    id: 'member',
    header: 'Member',
    cell: (b) => (
      <>
        {managesBookings ? (
          <Link
            to={memberProfilePath(b.member.id)}
            className="font-medium text-carbon-900 underline-offset-2 hover:underline"
          >
            {b.member.fullName}
          </Link>
        ) : (
          <span className="font-medium">{b.member.fullName}</span>
        )}
        <span className="block text-caption text-muted">{b.member.memberNumber}</span>
      </>
    ),
  };
  const bookedAt: Column = {
    id: 'bookedAt',
    header: 'Booked',
    hideBelow: 'lg',
    cell: (b) => formatDateTime(b.bookedAt),
  };
  const cancelColumn: Column = {
    id: 'cancel',
    header: <span className="sr-only">Cancel</span>,
    align: 'right',
    cell: (b) =>
      (b.status === 'BOOKED' || b.status === 'WAITLISTED') && (
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Cancel booking of ${b.member.fullName}`}
          onClick={() => setCancelling(b)}
        >
          Cancel booking
        </Button>
      ),
  };
  const attendanceColumn: Column = {
    id: 'attendance',
    header: 'Attendance',
    cell: (b) => (
      <div className="flex gap-2">
        {ATTENDANCE_STATUSES.map((status) => {
          const pressed = b.status === status;
          return (
            <Button
              key={status}
              size="sm"
              variant="secondary"
              aria-pressed={pressed}
              aria-label={`Mark ${b.member.fullName} ${BOOKING_STATUS_LABEL[status].toLowerCase()}`}
              disabled={attendance.isPending}
              onClick={() => mark(b, status)}
              className={cn(pressed && 'border-carbon-900 bg-carbon-50 font-semibold')}
            >
              {BOOKING_STATUS_LABEL[status]}
            </Button>
          );
        })}
      </div>
    ),
  };
  const status: Column = {
    id: 'status',
    header: 'Status',
    cell: (b) => (
      <Badge variant={BOOKING_STATUS_VARIANT[b.status]}>{BOOKING_STATUS_LABEL[b.status]}</Badge>
    ),
  };
  const position: Column = {
    id: 'position',
    header: 'Position',
    cell: (b) => <span className="font-semibold">#{b.waitlistPosition}</span>,
  };
  const cancelledAt: Column = {
    id: 'cancelledAt',
    header: 'Cancelled',
    cell: (b) => formatDateTime(b.cancelledAt),
  };

  const common = {
    showCaption: true,
    getRowId: (b: ClassBooking) => b.id,
  };

  return (
    <div className="flex flex-col gap-4">
      <DataTable
        {...common}
        caption="Participants"
        columns={[
          member,
          status,
          bookedAt,
          ...(canMark ? [attendanceColumn] : []),
          ...(canCancel ? [cancelColumn] : []),
        ]}
        rows={participants}
        loading={query.isPending}
        error={query.isError ? getErrorMessage(query.error) : undefined}
        onRetry={() => void query.refetch()}
        emptyState={<p className="text-body text-muted">Nobody is booked.</p>}
      />
      {query.isSuccess && (
        <DataTable
          {...common}
          caption="Waitlist"
          columns={[position, member, bookedAt, ...(canCancel ? [cancelColumn] : [])]}
          rows={waitlist}
          emptyState={<p className="text-body text-muted">The waitlist is empty.</p>}
        />
      )}
      {cancelled.length > 0 && (
        <DataTable
          {...common}
          caption="Cancelled bookings"
          columns={[member, bookedAt, cancelledAt]}
          rows={cancelled}
        />
      )}

      <ConfirmDialog
        open={!!cancelling}
        destructive
        title={`Cancel ${cancelling?.member.fullName ?? 'member'}’s booking?`}
        description={cancelling && cancelDescription(cancelling)}
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        loading={cancel.isPending}
        onConfirm={confirmCancel}
        onCancel={() => setCancelling(null)}
      />
    </div>
  );
}
