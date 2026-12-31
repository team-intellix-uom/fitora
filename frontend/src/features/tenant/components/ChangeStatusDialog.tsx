import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormField, Modal, toast } from '@/components/ui';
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

function copyOf(action: TenantStatusAction, gym: TenantDetail) {
  switch (action) {
    case 'ACTIVATE':
      return {
        verb: 'Activate',
        variant: 'primary',
        description:
          gym.status === 'TRIAL'
            ? 'The trial ends and a paid period of one month starts today.'
            : 'Its people can sign in again, and a paid period of one month starts today.',
      } as const;
    case 'SUSPEND':
      return {
        verb: 'Suspend',
        variant: 'destructive',
        description: 'Nobody from this gym can sign in until you activate it again.',
      } as const;
    case 'CANCEL':
      return {
        verb: 'Cancel',
        variant: 'destructive',
        description: "This is final: a cancelled gym can't be activated again.",
      } as const;
  }
}

/**
 * Confirms PATCH /platform/tenants/{id}/status. Every action needs a reason (FR-TEN-07); it is
 * kept in the gym's status history.
 */
export function ChangeStatusDialog({ gym, action, onClose }: ChangeStatusDialogProps) {
  if (action === null) return null;
  return <ReasonDialog key={action} gym={gym} action={action} onClose={onClose} />;
}

function ReasonDialog({
  gym,
  action,
  onClose,
}: {
  gym: TenantDetail;
  action: TenantStatusAction;
  onClose: () => void;
}) {
  const formId = useId();
  const { verb, variant, description } = copyOf(action, gym);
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
          toast.success(
            `${saved.name} is now ${TENANT_STATUS_BADGE[saved.status].label.toLowerCase()}`,
          );
          onClose();
        },
        onError: (error) => {
          // Field errors (e.g. reason REQUIRED) stay inline; otherwise the global handler
          // has shown a toast already, and the page reloads the gym's real status.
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
          <Button type="submit" form={formId} variant={variant} loading={change.isPending}>
            {`${verb} gym`}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit}>
        <FormField
          label="Reason"
          required
          hint="Kept in the gym's status history."
          error={form.formState.errors.reason?.message}
        >
          <Textarea {...form.register('reason')} />
        </FormField>
      </form>
    </Modal>
  );
}
