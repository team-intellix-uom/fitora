import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useRef, useState } from 'react';
import { useForm, type Resolver, type UseFormRegisterReturn } from 'react-hook-form';
import { Link } from 'react-router-dom';

import {
  Button,
  buttonVariants,
  FormField,
  Input,
  Modal,
  Select,
  Skeleton,
  toast,
  WarningBanner,
} from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth';
import { useBranch } from '@/lib/branch';
import { formatDate } from '@/lib/utils/date';

import {
  useBookSessionMutation,
  useFreeSlotsQuery,
  useMemberPtPackagesQuery,
  useTrainersQuery,
} from '../api';
import { sessionWhen } from '../labels';
import { todayBusinessDate } from '../lib/time';
import { TRAINING_PATHS } from '../paths';
import { packagePermissions } from '../permissions';
import type { MemberPtPackage, MemberRef, PtSession } from '../types';

import { FreeSlotPicker } from './FreeSlotPicker';
import { MemberPickerField } from './MemberPicker';
import { isSlotTaken, sessionErrorMessage } from './sessionErrors';
import {
  bookableDates,
  createBookSessionSchema,
  type BookSessionFormValues,
  type DateRange,
} from './sessionSchemas';

/** Trainers offered for booking: every active trainer at the branch. */
export const BOOKING_TRAINERS_SIZE = 100;

export interface BookSessionModalProps {
  open: boolean;
  onClose: () => void;
  /** Preselects the member (e.g. from the member profile). */
  member?: MemberRef | null;
  /** Preselects the trainer (e.g. from the trainer profile). */
  trainerId?: string;
  onBooked?: (session: PtSession) => void;
}

/**
 * Book a PT session at the selected branch: member -> package -> trainer -> date ->
 * free time -> confirm. docs/api/training.md#post-pt-sessions--book.
 */
export function BookSessionModal({ open, onClose, ...rest }: BookSessionModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Book PT session"
      closeOnOverlayClick={false}
    >
      {/* Mounted only while open, so every opening starts fresh. */}
      {open && <BookForm {...rest} onClose={onClose} />}
    </Modal>
  );
}

function BookForm({
  member: initialMember = null,
  trainerId: initialTrainerId = '',
  onClose,
  onBooked,
}: Omit<BookSessionModalProps, 'open'>) {
  const today = todayBusinessDate();
  const { user } = useAuth();
  const { selectedBranch } = useBranch();
  const book = useBookSessionMutation();
  const [formError, setFormError] = useState<string | null>(null);

  // The valid days depend on the chosen package, so the resolver reads them on every run.
  const rangeRef = useRef<DateRange | null>(null);
  const resolver = useMemo<Resolver<BookSessionFormValues>>(
    () => (values, context, options) =>
      zodResolver(createBookSessionSchema(rangeRef.current))(values, context, options),
    [],
  );
  const form = useForm<BookSessionFormValues>({
    resolver,
    defaultValues: {
      member: initialMember,
      memberPtPackageId: '',
      trainerId: initialTrainerId,
      date: '',
      startAt: '',
    },
  });
  const {
    control,
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = form;

  const member = watch('member');
  const packageId = watch('memberPtPackageId');
  const trainerId = watch('trainerId');
  const date = watch('date');
  const startAt = watch('startAt');

  const packagesQuery = useMemberPtPackagesQuery(member?.id ?? null, 'ACTIVE');
  const packages = packagesQuery.data ?? [];
  const pkg = packages.find((p) => p.id === packageId) ?? null;
  const range = pkg ? bookableDates(pkg, today) : null;
  rangeRef.current = range;

  const trainersQuery = useTrainersQuery({
    branchId: selectedBranch?.id,
    active: true,
    size: BOOKING_TRAINERS_SIZE,
  });
  const trainers = trainersQuery.data?.content ?? [];
  const trainer = trainers.find((t) => t.userId === trainerId) ?? null;

  const dateInRange = !!range && !!date && date >= range.min && date <= range.max;
  const slotsQuery = useFreeSlotsQuery(
    trainer ? trainer.userId : null,
    pkg && dateInRange && selectedBranch
      ? {
          date,
          duration: pkg.package.sessionDurationMinutes,
          branchId: selectedBranch.id,
          memberId: member?.id,
        }
      : null,
  );

  const clearSlot = () => setValue('startAt', '');

  const onSubmit = handleSubmit((values) => {
    if (!selectedBranch) return;
    setFormError(null);
    book.mutate(
      {
        memberPtPackageId: values.memberPtPackageId,
        trainerId: values.trainerId,
        branchId: selectedBranch.id,
        startAt: values.startAt,
      },
      {
        onSuccess: (session) => {
          toast.success(
            `${session.member.fullName} with ${session.trainerName}, ${sessionWhen(session.startAt, session.endAt)}`,
            { title: 'Session booked' },
          );
          onBooked?.(session);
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

  if (!selectedBranch)
    return <p className="text-sm text-muted">Choose a branch in the top bar to book.</p>;

  const canSell = packagePermissions(user).canSell;

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="flex flex-col gap-5"
      aria-label="Book PT session"
    >
      {formError && (
        <WarningBanner variant="danger" title="The session was not booked">
          {formError}
        </WarningBanner>
      )}

      <FormField label="Member" required error={errors.member?.message}>
        <MemberPickerField
          control={control}
          name="member"
          onPicked={() => {
            setValue('memberPtPackageId', '');
            setValue('date', '');
            clearSlot();
          }}
        />
      </FormField>

      {member && (
        <PackageChoices
          packages={packages}
          loading={packagesQuery.isPending}
          error={packagesQuery.isError ? getErrorMessage(packagesQuery.error) : null}
          onRetry={() => void packagesQuery.refetch()}
          fieldError={errors.memberPtPackageId?.message}
          sellHref={canSell ? TRAINING_PATHS.sellPackageFor({ memberId: member.id }) : null}
          today={today}
          register={register('memberPtPackageId', {
            onChange: (e: { target: { value: string } }) => {
              const chosen = packages.find((p) => p.id === e.target.value);
              setValue('date', chosen ? bookableDates(chosen, today).min : '');
              clearSlot();
            },
          })}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Trainer"
          required
          error={errors.trainerId?.message}
          hint={`Active trainers at ${selectedBranch.name}`}
        >
          <Select
            placeholder={trainersQuery.isPending ? 'Loading trainers…' : 'Select a trainer'}
            disabled={!trainersQuery.isSuccess}
            {...register('trainerId', { onChange: clearSlot })}
          >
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
          hint={range ? `${formatDate(range.min)} to ${formatDate(range.max)}` : undefined}
        >
          <Input
            type="date"
            min={range?.min ?? today}
            max={range?.max}
            disabled={!pkg}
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
        trainerName={trainer?.name ?? 'The trainer'}
        branchName={selectedBranch.name}
        date={date}
        value={startAt}
        onChange={(value) => setValue('startAt', value, { shouldValidate: true })}
        error={errors.startAt?.message}
      />

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button variant="secondary" onClick={onClose} disabled={book.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={book.isPending}>
          Book session
        </Button>
      </div>
    </form>
  );
}

function PackageChoices({
  packages,
  loading,
  error,
  onRetry,
  fieldError,
  sellHref,
  today,
  register,
}: {
  packages: MemberPtPackage[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  fieldError?: string;
  sellHref: string | null;
  today: string;
  register: UseFormRegisterReturn<'memberPtPackageId'>;
}) {
  if (loading)
    return (
      <div role="status" aria-label="Loading packages" className="flex flex-col gap-2">
        <Skeleton className="h-16" />
      </div>
    );
  if (error)
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="text-sm text-danger">Could not load the PT packages. {error}</p>
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  if (!packages.length)
    return (
      <WarningBanner variant="info" title="No active PT package">
        <div className="flex flex-wrap items-center gap-3">
          <span>This member needs a PT package before booking.</span>
          {sellHref && (
            <Link to={sellHref} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              Sell PT package
            </Link>
          )}
        </div>
      </WarningBanner>
    );

  return (
    <fieldset aria-describedby={fieldError ? 'book-package-error' : undefined}>
      <legend className="mb-2 text-sm font-medium text-carbon-900">Package</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {packages.map((p) => {
          const usable = p.balance >= 1;
          return (
            <label
              key={p.id}
              className={
                usable
                  ? 'flex cursor-pointer gap-3 rounded-lg border border-border p-3 hover:bg-carbon-50 has-[:checked]:border-brand-primary has-[:checked]:bg-brand-subtle'
                  : 'flex cursor-not-allowed gap-3 rounded-lg border border-border p-3 opacity-60'
              }
            >
              <input
                type="radio"
                value={p.id}
                disabled={!usable}
                {...register}
                className="mt-1 h-4 w-4 accent-brand-primary"
              />
              <span className="flex flex-col gap-0.5 text-sm">
                <span className="font-semibold text-carbon-900">{p.package.name}</span>
                <span className="text-carbon-900">
                  {usable
                    ? `${p.balance} of ${p.sessionsTotal} sessions left`
                    : `No sessions left (${p.upcomingBooked} booked)`}
                </span>
                <span className="text-muted">
                  {p.validFrom > today
                    ? `Starts ${formatDate(p.validFrom)} · valid until ${formatDate(p.validUntil)}`
                    : `Valid until ${formatDate(p.validUntil)}`}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {fieldError && (
        <p id="book-package-error" role="alert" className="mt-2 text-xs font-medium text-danger">
          {fieldError}
        </p>
      )}
    </fieldset>
  );
}
