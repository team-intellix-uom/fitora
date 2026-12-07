import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button, ConfirmDialog, FormField, Modal, toast, WarningBanner } from '@/components/ui';
import { applyFieldErrors, getErrorMessage } from '@/lib/api/errors';

import { useCancelMembershipMutation } from '../../api';
import type { Membership } from '../../types';
import { Textarea } from '../Textarea';

import { REASON_MAX_LENGTH } from './FreezeDialog';

const cancelSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Enter a reason')
    .max(REASON_MAX_LENGTH, `Use ${REASON_MAX_LENGTH} characters or fewer`),
});

type CancelFormValues = z.input<typeof cancelSchema>;

export interface CancelDialogProps {
  membership:
    (Pick<Membership, 'id'> & { plan: { name: string }; member: { fullName: string } }) | null;
  onClose: () => void;
}

/**
 * POST /memberships/{id}/cancel (OWNER). The reason is asked first; the cancel
 * itself then goes through a destructive ConfirmDialog.
 */
export function CancelDialog({ membership, onClose }: CancelDialogProps) {
  return (
    <Modal
      open={!!membership}
      onClose={onClose}
      title="Cancel membership"
      description={
        membership ? `${membership.member.fullName} · ${membership.plan.name}` : undefined
      }
      closeOnOverlayClick={false}
    >
      {membership && <CancelForm membership={membership} onClose={onClose} />}
    </Modal>
  );
}

function CancelForm({
  membership,
  onClose,
}: {
  membership: NonNullable<CancelDialogProps['membership']>;
  onClose: () => void;
}) {
  const formId = useId();
  const cancel = useCancelMembershipMutation();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CancelFormValues>({
    resolver: zodResolver(cancelSchema),
    defaultValues: { reason: '' },
  });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form;

  const onSubmit = handleSubmit(({ reason }) => setConfirming(reason.trim()));

  function confirm() {
    if (!confirming) return;
    setFormError(null);
    cancel.mutate(
      { id: membership.id, body: { reason: confirming } },
      {
        onSuccess: () => {
          toast.success(`${membership.plan.name} cancelled`);
          setConfirming(null);
          onClose();
        },
        onError: (error) => {
          setConfirming(null);
          if (!applyFieldErrors(form, error)) setFormError(getErrorMessage(error));
        },
      },
    );
  }

  return (
    <>
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && (
          <WarningBanner variant="danger" title="Not cancelled">
            {formError}
          </WarningBanner>
        )}
        <FormField label="Reason" required error={errors.reason?.message}>
          <Textarea {...register('reason')} maxLength={REASON_MAX_LENGTH} />
        </FormField>
        <p className="text-sm text-muted">
          Refunds are not made here; record them in Billing if needed.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Keep membership
          </Button>
          <Button type="submit" variant="destructive">
            Cancel membership
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={!!confirming}
        title={`Cancel ${membership.member.fullName}'s ${membership.plan.name}?`}
        description="The membership ends now and cannot be restored."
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
