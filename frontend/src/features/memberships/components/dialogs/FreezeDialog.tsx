import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, FormField, Input, Modal, toast, WarningBanner } from '@/components/ui';
import { applyFieldErrors, getErrorMessage, isApiError } from '@/lib/api/errors';
import { formatDate } from '@/lib/utils/date';

import { useFreezeMembershipMutation } from '../../api';
import { addDays, todayBusinessDate } from '../../lib/dates';
import { checkFreeze, type FreezeTarget } from '../../lib/freeze';
import { MEMBERSHIP_ERROR_CODES, type Membership } from '../../types';
import { Textarea } from '../Textarea';

export const REASON_MAX_LENGTH = 200;

export interface FreezeDialogProps {
  membership: (FreezeTarget & Pick<Membership, 'id'> & { plan: { name: string } }) | null;
  onClose: () => void;
}

function createFreezeSchema(membership: FreezeTarget, today: string) {
  return z
    .object({
      startDate: z.string(),
      endDate: z.string(),
      reason: z
        .string()
        .trim()
        .min(1, 'Enter a reason')
        .max(REASON_MAX_LENGTH, `Use ${REASON_MAX_LENGTH} characters or fewer`),
    })
    .superRefine((v, ctx) => {
      const result = checkFreeze({ membership, startDate: v.startDate, endDate: v.endDate, today });
      if (!result.ok && result.field)
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [result.field],
          message: result.message,
        });
    });
}

type FreezeFormValues = z.input<ReturnType<typeof createFreezeSchema>>;

/** POST /memberships/{id}/freeze. Blocks client-side whatever lib/freeze.ts rejects. */
export function FreezeDialog({ membership, onClose }: FreezeDialogProps) {
  return (
    <Modal
      open={!!membership}
      onClose={onClose}
      title="Freeze membership"
      description={
        membership
          ? `${membership.plan.name}: the end date moves back by every frozen day.`
          : undefined
      }
      closeOnOverlayClick={false}
    >
      {membership && <FreezeForm membership={membership} onClose={onClose} />}
    </Modal>
  );
}

function FreezeForm({
  membership,
  onClose,
}: {
  membership: NonNullable<FreezeDialogProps['membership']>;
  onClose: () => void;
}) {
  const formId = useId();
  const today = todayBusinessDate();
  const freeze = useFreezeMembershipMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const firstDay = membership.startDate > today ? membership.startDate : today;

  const form = useForm<FreezeFormValues>({
    resolver: zodResolver(createFreezeSchema(membership, today)),
    mode: 'onChange',
    defaultValues: {
      startDate: firstDay,
      endDate: addDays(firstDay, Math.min(6, Math.max(0, membership.remainingFreezeDays - 1))),
      reason: '',
    },
  });
  const {
    register,
    watch,
    setError,
    handleSubmit,
    formState: { errors },
  } = form;

  const check = checkFreeze({
    membership,
    startDate: watch('startDate'),
    endDate: watch('endDate'),
    today,
  });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    freeze.mutate(
      { id: membership.id, body: { ...values, reason: values.reason.trim() } },
      {
        onSuccess: (m) => {
          toast.success(`Frozen until ${formatDate(m.currentFreeze?.endDate ?? values.endDate)}`);
          onClose();
        },
        onError: (error) => {
          if (
            isApiError(error) &&
            (error.code === MEMBERSHIP_ERROR_CODES.freezeLimitExceeded ||
              error.code === MEMBERSHIP_ERROR_CODES.freezeDatesInvalid)
          ) {
            const field =
              error.code === MEMBERSHIP_ERROR_CODES.freezeLimitExceeded ? 'endDate' : 'startDate';
            setError(field, { message: error.detail ?? 'Check the dates' }, { shouldFocus: true });
            return;
          }
          if (!applyFieldErrors(form, error)) setFormError(getErrorMessage(error));
        },
      },
    );
  });

  return (
    <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      {formError && (
        <WarningBanner variant="danger" title="Not frozen">
          {formError}
        </WarningBanner>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="From" required error={errors.startDate?.message}>
          <Input type="date" min={firstDay} max={membership.endDate} {...register('startDate')} />
        </FormField>
        <FormField label="To" required error={errors.endDate?.message}>
          <Input type="date" min={watch('startDate')} {...register('endDate')} />
        </FormField>
      </div>

      <p aria-live="polite" className="rounded-lg bg-page px-4 py-3 text-sm text-carbon-900">
        {check.ok
          ? `Uses ${check.days} day${check.days === 1 ? '' : 's'} · ${check.remainingAfter} of ${membership.plan.maxFreezeDaysPerTerm} left after this`
          : `${membership.remainingFreezeDays} of ${membership.plan.maxFreezeDaysPerTerm} freeze days left`}
      </p>

      <FormField label="Reason" required error={errors.reason?.message}>
        <Textarea {...register('reason')} maxLength={REASON_MAX_LENGTH} />
      </FormField>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={freeze.isPending} disabled={!check.ok}>
          Freeze
        </Button>
      </div>
    </form>
  );
}
