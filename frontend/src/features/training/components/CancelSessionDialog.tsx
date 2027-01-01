import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button, ConfirmDialog, FormField, Modal, toast, WarningBanner } from '@/components/ui';
import { applyFieldErrors } from '@/lib/api/errors';

import { useCancelSessionMutation } from '../api';
import { sessionWhen } from '../labels';
import { insideLateCancelWindow, lateCancelHoursOfSession } from '../lib/rules';
import type { PtSession } from '../types';

import { sessionErrorMessage } from './sessionErrors';
import {
  CANCEL_REASON_MAX_LENGTH,
  cancelSessionSchema,
  type CancelSessionFormValues,
} from './sessionSchemas';
import { Textarea } from './Textarea';

export interface CancelSessionDialogProps {
  /** The BOOKED session to cancel; null closes the dialog. */
  session: PtSession | null;
  onClose: () => void;
}

/** What a cancel now does to the package (docs/api/training.md#session-status). */
function outcome(session: PtSession) {
  const hours = lateCancelHoursOfSession(session);
  return insideLateCancelWindow(session)
    ? {
        late: true,
        title: 'Late cancel',
        text: `It is less than ${hours} hours before the start, so this session is used up from the package.`,
      }
    : {
        late: false,
        title: 'Cancelled in time',
        text: 'The session goes back to the package.',
      };
}

/**
 * POST /pt-sessions/{id}/cancel. The reason is asked first; the cancel itself then
 * goes through a destructive ConfirmDialog (memberships' CancelDialog pattern).
 */
export function CancelSessionDialog({ session, onClose }: CancelSessionDialogProps) {
  return (
    <Modal
      open={!!session}
      onClose={onClose}
      title="Cancel session"
      description={
        session
          ? `${session.member.fullName} with ${session.trainerName} · ${sessionWhen(session.startAt, session.endAt)}`
          : undefined
      }
      closeOnOverlayClick={false}
    >
      {session && <CancelForm key={session.id} session={session} onClose={onClose} />}
    </Modal>
  );
}

function CancelForm({ session, onClose }: { session: PtSession; onClose: () => void }) {
  const cancel = useCancelSessionMutation();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CancelSessionFormValues>({
    resolver: zodResolver(cancelSessionSchema),
    defaultValues: { reason: '' },
  });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form;

  const now = outcome(session);
  // Time passes while the form is open: work the outcome out again when confirming.
  const [atConfirm, setAtConfirm] = useState(now);

  const onSubmit = handleSubmit(({ reason }) => {
    setAtConfirm(outcome(session));
    setConfirming(reason.trim());
  });

  function confirm() {
    if (!confirming) return;
    setFormError(null);
    cancel.mutate(
      { id: session.id, body: { reason: confirming } },
      {
        onSuccess: (cancelled) => {
          if (cancelled.status === 'LATE_CANCELLED')
            toast.success('The session is used up from the package.', {
              title: 'Late cancel recorded',
            });
          else
            toast.success('The session went back to the package.', { title: 'Session cancelled' });
          setConfirming(null);
          onClose();
        },
        onError: (error) => {
          setConfirming(null);
          if (!applyFieldErrors(form, error)) setFormError(sessionErrorMessage(error));
        },
      },
    );
  }

  return (
    <>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && (
          <WarningBanner variant="danger" title="Not cancelled">
            {formError}
          </WarningBanner>
        )}
        <WarningBanner variant={now.late ? 'warning' : 'info'} title={now.title}>
          {now.text}
        </WarningBanner>
        <FormField label="Reason" required error={errors.reason?.message}>
          <Textarea {...register('reason')} maxLength={CANCEL_REASON_MAX_LENGTH} />
        </FormField>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Keep session
          </Button>
          <Button type="submit" variant="destructive">
            Cancel session
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={!!confirming}
        title={`Cancel ${session.member.fullName}'s session?`}
        description={`${atConfirm.title}: ${atConfirm.text}`}
        confirmLabel="Yes, cancel it"
        cancelLabel="Go back"
        destructive
        loading={cancel.isPending}
        onConfirm={confirm}
        onCancel={() => setConfirming(null)}
      />
    </>
  );
}
