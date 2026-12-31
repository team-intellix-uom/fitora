import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm } from 'react-hook-form';

import { Button, ConfirmDialog, FormField, Modal, toast } from '@/components/ui';
import { applyFieldErrors } from '@/lib/api/errors';

import { useChangeTenantStatusMutation } from '../api';
import { TENANT_STATUS_BADGE } from '../display';
import { statusReasonSchema, type StatusReasonForm } from '../schemas';
import type { TenantDetail, TenantStatusAction } from '../types';

import { Textarea } from './Textarea';

interface ChangeStatusDialogProps {
  gym: TenantDetail;
  /** The action to confirm; null = closed. */
  action: TenantStatusAction | null;
  onClose: () => void;
}

const REASON_COPY = {
  SUSPEND: {
    verb: 'Suspend',
    description: 'Nobody from this gym can sign in until you activate it again.',
  },
  CANCEL: {
    verb: 'Cancel',
    description: "This is final: a cancelled gym can't be activated again.",
  },
} as const;

/** Confirms PATCH /platform/tenants/{id}/status; suspend and cancel need a reason. */
export function ChangeStatusDialog({ gym, action, onClose }: ChangeStatusDialogProps) {
  if (action === null) return null;
  return action === 'ACTIVATE' ? (
    <ActivateDialog gym={gym} onClose={onClose} />
  ) : (
    <ReasonDialog key={action} gym={gym} action={action} onClose={onClose} />
  );
}

const showDone = (gym: TenantDetail) =>
  toast.success(`${gym.name} is now ${TENANT_STATUS_BADGE[gym.status].label.toLowerCase()}`);

function ActivateDialog({ gym, onClose }: { gym: TenantDetail; onClose: () => void }) {
  const change = useChangeTenantStatusMutation(gym.id);
  return (
    <ConfirmDialog
      open
      title={`Activate ${gym.name}?`}
      description={
        gym.status === 'TRIAL'
          ? 'The trial ends and a paid period of one month starts today.'
          : 'Its people can sign in again, and a paid period of one month starts today.'
      }
      confirmLabel="Activate gym"
      loading={change.isPending}
      onCancel={onClose}
      onConfirm={() =>
        // A failure is shown as a toast, and the page reloads the gym's real status.
        change.mutate({ action: 'ACTIVATE' }, { onSuccess: showDone, onSettled: onClose })
      }
    />
  );
}

function ReasonDialog({
  gym,
  action,
  onClose,
}: {
  gym: TenantDetail;
  action: keyof typeof REASON_COPY;
  onClose: () => void;
}) {
  const formId = useId();
  const { verb, description } = REASON_COPY[action];
  const change = useChangeTenantStatusMutation(gym.id);
  const form = useForm<StatusReasonForm>({
    resolver: zodResolver(statusReasonSchema),
    defaultValues: { reason: '' },
  });

  const onSubmit = form.handleSubmit(({ reason }) =>
    change.mutate(
      { action, reason },
      {
        onSuccess: (saved) => {
          showDone(saved);
          onClose();
        },
        onError: (error) => {
          // Without field errors the global handler has shown a toast already.
          if (!applyFieldErrors(form, error)) onClose();
        },
      },
    ),
  );

  return (
    <Modal
      open
      role="alertdialog"
      onClose={change.isPending ? () => undefined : onClose}
      title={`${verb} ${gym.name}?`}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={change.isPending}>
            Go back
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="destructive"
            loading={change.isPending}
          >{`${verb} gym`}</Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit}>
        <FormField
          label="Reason"
          required
          hint="Shown on the gym's page."
          error={form.formState.errors.reason?.message}
        >
          <Textarea {...form.register('reason')} />
        </FormField>
      </form>
    </Modal>
  );
}
