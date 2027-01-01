import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useRef, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';

import { Button, FormField, Input, Modal, Select, toast, WarningBanner } from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { formatDate } from '@/lib/utils/date';

import {
  useFreeSlotsQuery,
  useMemberPtPackageQuery,
  useRescheduleSessionMutation,
  useTrainersQuery,
} from '../api';
import { sessionWhen } from '../labels';
import { insideLateCancelWindow, lateCancelHoursOfSession } from '../lib/rules';
import { localPartsOf, todayBusinessDate } from '../lib/time';
import type { PtSession } from '../types';

import { BOOKING_TRAINERS_SIZE } from './BookSessionModal';
import { FreeSlotPicker } from './FreeSlotPicker';
import { isSlotTaken, sessionErrorMessage } from './sessionErrors';
import {
  createRescheduleSchema,
  type DateRange,
  type RescheduleFormValues,
} from './sessionSchemas';

export interface RescheduleSessionDialogProps {
  /** The BOOKED session to move; null closes the dialog. */
  session: PtSession | null;
  onClose: () => void;
}

/**
 * Move a booked session to another time (and optionally trainer) at the same branch.
 * Free times leave the session itself out (`excludeSessionId`), so it can shift a little.
 * docs/api/training.md#other-session-endpoints.
 */
export function RescheduleSessionDialog({ session, onClose }: RescheduleSessionDialogProps) {
  return (
    <Modal
      open={!!session}
      onClose={onClose}
      size="lg"
      title="Reschedule session"
      description={session ? `${session.member.fullName} · ${session.packageName}` : undefined}
      closeOnOverlayClick={false}
    >
      {session && <RescheduleForm key={session.id} session={session} onClose={onClose} />}
    </Modal>
  );
}

const minutesBetween = (from: string, to: string) =>
  Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000);

function RescheduleForm({ session, onClose }: { session: PtSession; onClose: () => void }) {
  const today = todayBusinessDate();
  const reschedule = useRescheduleSessionMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const memberPackage = useMemberPtPackageQuery(session.memberPtPackageId);
  // Until the package loads, only "not in the past" is known.
  const range: DateRange | null = memberPackage.data
    ? { min: today, max: memberPackage.data.validUntil }
    : null;
  const rangeRef = useRef(range);
  rangeRef.current = range;

  const resolver = useMemo<Resolver<RescheduleFormValues>>(
    () => (values, context, options) =>
      zodResolver(createRescheduleSchema(rangeRef.current))(values, context, options),
    [],
  );
  const form = useForm<RescheduleFormValues>({
    resolver,
    defaultValues: {
      trainerId: session.trainerId,
      date: localPartsOf(session.startAt).date,
      startAt: '',
    },
  });
  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = form;
  const trainerId = watch('trainerId');
  const date = watch('date');
  const startAt = watch('startAt');

  const trainersQuery = useTrainersQuery({
    branchId: session.branchId,
    active: true,
    size: BOOKING_TRAINERS_SIZE,
  });
  const trainers = trainersQuery.data?.content ?? [];
  const trainerName =
    trainers.find((t) => t.userId === trainerId)?.name ??
    (trainerId === session.trainerId ? session.trainerName : 'The trainer');

  const validDate = !!date && date >= today && (!range || date <= range.max);
  const slotsQuery = useFreeSlotsQuery(
    trainerId || null,
    validDate
      ? {
          date,
          duration: minutesBetween(session.startAt, session.endAt),
          branchId: session.branchId,
          memberId: session.member.id,
          excludeSessionId: session.id,
        }
      : null,
  );

  const late = insideLateCancelWindow(session);
  const unchanged = startAt === session.startAt && trainerId === session.trainerId;
  const clearSlot = () => setValue('startAt', '');

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    reschedule.mutate(
      {
        id: session.id,
        body: {
          startAt: values.startAt,
          ...(values.trainerId !== session.trainerId && { trainerId: values.trainerId }),
        },
      },
      {
        onSuccess: (moved) => {
          toast.success(`${moved.trainerName}, ${sessionWhen(moved.startAt, moved.endAt)}`, {
            title: 'Session moved',
          });
          onClose();
        },
        onError: (error) => {
          setFormError(sessionErrorMessage(error));
          if (isSlotTaken(error)) {
            clearSlot();
            void slotsQuery.refetch();
          }
        },
      },
    );
  });

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5" aria-label="Reschedule">
      {formError && (
        <WarningBanner variant="danger" title="The session was not moved">
          {formError}
        </WarningBanner>
      )}
      <p className="text-sm text-muted">
        Now: <span className="text-carbon-900">{sessionWhen(session.startAt, session.endAt)}</span>{' '}
        with {session.trainerName} at {session.branchName}
      </p>
      {late && (
        <WarningBanner variant="warning" title="Inside the late-cancel window">
          This session starts in less than {lateCancelHoursOfSession(session)} hours. Rescheduling
          is allowed and nothing is charged, but let the member and trainer know.
        </WarningBanner>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Trainer" required error={errors.trainerId?.message}>
          <Select
            disabled={!trainersQuery.isSuccess}
            {...register('trainerId', { onChange: clearSlot })}
          >
            {!trainers.some((t) => t.userId === session.trainerId) && (
              <option value={session.trainerId}>{session.trainerName}</option>
            )}
            {trainers.map((t) => (
              <option key={t.userId} value={t.userId}>
                {t.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          label="Date"
          required
          error={errors.date?.message}
          hint={range ? `Package valid until ${formatDate(range.max)}` : undefined}
        >
          <Input
            type="date"
            min={today}
            max={range?.max}
            {...register('date', { onChange: clearSlot })}
          />
        </FormField>
      </div>
      {trainersQuery.isError && (
        <p role="alert" className="text-sm text-danger">
          Could not load the trainers. {getErrorMessage(trainersQuery.error)}
        </p>
      )}

      <FreeSlotPicker
        query={slotsQuery}
        trainerName={trainerName}
        branchName={session.branchName}
        date={date}
        value={startAt}
        currentStartAt={trainerId === session.trainerId ? session.startAt : undefined}
        onChange={(value) => setValue('startAt', value, { shouldValidate: true })}
        error={errors.startAt?.message}
      />

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button variant="secondary" onClick={onClose} disabled={reschedule.isPending}>
          Keep as is
        </Button>
        <Button type="submit" loading={reschedule.isPending} disabled={unchanged}>
          Move session
        </Button>
      </div>
    </form>
  );
}
