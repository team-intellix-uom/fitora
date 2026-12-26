import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, ConfirmDialog, FormField, Modal, toast } from '@/components/ui';
import { applyFieldErrors, getErrorMessage } from '@/lib/api/errors';

import { useCancelSessionMutation } from '../../api';
import { formatDay } from '../../lib/dates';
import type { ClassSession } from '../../types';
import { Textarea } from '../Textarea';

const REASON_MAX_LENGTH = 200;

const reasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Give a reason')
    .max(REASON_MAX_LENGTH, `Use ${REASON_MAX_LENGTH} characters or fewer`),
});
type ReasonFormValues = z.infer<typeof reasonSchema>;

export interface CancelClassDialogProps {
  session: ClassSession;
  /** Booked and waitlisted members who lose their place; undefined while unknown. */
  affected?: number;
  onClose: () => void;
}

/**
 * Cancel a class (OWNER). Two steps, because the shared ConfirmDialog holds no fields:
 * the reason first, then the confirmation. Mount it to open it.
 */
export function CancelClassDialog({ session, affected, onClose }: CancelClassDialogProps) {
  const formId = useId();
  const cancel = useCancelSessionMutation();
  const [confirming, setConfirming] = useState(false);
  const form = useForm<ReasonFormValues>({
    resolver: zodResolver(reasonSchema),
    defaultValues: { reason: '' },
  });
  const what = `${session.classType.name} on ${formatDay(session.date)} at ${session.startTime}`;

  function confirm() {
    cancel.mutate(
      { id: session.id, body: { reason: form.getValues('reason').trim() } },
      {
        onSuccess: () => {
          toast.success(`${session.classType.name} cancelled`);
          onClose();
        },
        onError: (error) => {
          if (applyFieldErrors(form, error)) return setConfirming(false);
          toast.error(getErrorMessage(error));
          onClose();
        },
      },
    );
  }

  const bookings =
    affected === undefined
      ? 'Every booking and waitlist place will be cancelled.'
      : affected === 0
        ? 'Nobody is booked yet.'
        : affected === 1
          ? '1 booking or waitlist place will be cancelled.'
          : `${affected} bookings and waitlist places will be cancelled.`;

  if (confirming)
    return (
      <ConfirmDialog
        open
        destructive
        title={`Cancel ${session.classType.name}?`}
        description={`${what}. ${bookings} This can’t be undone.`}
        confirmLabel="Cancel class"
        cancelLabel="Back"
        loading={cancel.isPending}
        onConfirm={confirm}
        onCancel={() => setConfirming(false)}
      />
    );

  return (
    <Modal
      open
      onClose={onClose}
      title="Cancel class"
      description={what}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Keep class
          </Button>
          <Button type="submit" form={formId}>
            Continue
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={form.handleSubmit(() => setConfirming(true))}>
        <FormField
          label="Reason"
          required
          error={form.formState.errors.reason?.message}
          hint={`Up to ${REASON_MAX_LENGTH} characters`}
        >
          <Textarea {...form.register('reason')} />
        </FormField>
      </form>
    </Modal>
  );
}
