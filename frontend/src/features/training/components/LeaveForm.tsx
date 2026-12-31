import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormField, Input, Modal, toast, WarningBanner } from '@/components/ui';
import { applyFieldErrors, getErrorMessage, isApiError } from '@/lib/api/errors';

import { useCreateLeaveMutation } from '../api';
import { todayBusinessDate } from '../lib/time';
import { TRAINING_ERROR_CODES, type Trainer } from '../types';

import {
  emptyLeaveValues,
  leaveSchema,
  leaveValuesToRequest,
  MAX_LEAVE_DAYS,
  REASON_MAX_LENGTH,
  type LeaveFormValues,
} from './leaveSchema';

export interface LeaveFormProps {
  open: boolean;
  onClose: () => void;
  trainer: Trainer;
}

/** Add leave (POST /trainers/{userId}/leave). Days with booked sessions are refused. */
export function LeaveForm({ open, onClose, trainer }: LeaveFormProps) {
  const formId = useId();
  const create = useCreateLeaveMutation();
  const [formError, setFormError] = useState<{ title: string; message: string } | null>(null);
  const form = useForm<LeaveFormValues>({
    resolver: zodResolver(leaveSchema),
    defaultValues: emptyLeaveValues(),
  });
  const {
    register,
    reset,
    handleSubmit,
    formState: { errors },
  } = form;
  const today = todayBusinessDate();

  useEffect(() => {
    if (!open) return;
    reset(emptyLeaveValues());
    setFormError(null);
  }, [open, reset]);

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    create.mutate(
      { id: trainer.userId, body: leaveValuesToRequest(values) },
      {
        onSuccess: () => {
          toast.success('Leave added');
          onClose();
        },
        onError: (error) => {
          const code = isApiError(error) ? error.code : null;
          if (code === TRAINING_ERROR_CODES.leaveHasBookings) {
            setFormError({ title: 'Sessions are booked then', message: getErrorMessage(error) });
          } else if (code === TRAINING_ERROR_CODES.leaveOverlap) {
            setFormError({
              title: 'Overlaps other leave',
              message: 'Choose dates outside the leave already recorded.',
            });
          } else if (!applyFieldErrors(form, error)) {
            setFormError({ title: 'Could not add the leave', message: getErrorMessage(error) });
          }
        },
      },
    );
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add leave"
      description={`${trainer.name} can't be booked on these days (up to ${MAX_LEAVE_DAYS} days).`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={create.isPending}>
            Add leave
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && (
          <WarningBanner variant="danger" title={formError.title}>
            {formError.message}
          </WarningBanner>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="From" required error={errors.fromDate?.message}>
            <Input type="date" min={today} {...register('fromDate')} />
          </FormField>
          <FormField label="To" required error={errors.toDate?.message} hint="Inclusive">
            <Input type="date" min={today} {...register('toDate')} />
          </FormField>
        </div>
        <FormField
          label="Reason"
          required
          error={errors.reason?.message}
          hint={`Up to ${REASON_MAX_LENGTH} characters`}
        >
          <Input {...register('reason')} autoComplete="off" />
        </FormField>
      </form>
    </Modal>
  );
}
