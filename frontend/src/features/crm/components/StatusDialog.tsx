import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm, type Resolver } from 'react-hook-form';

import { Button, FormField, Modal, Select, toast } from '@/components/ui';
import { toApiError } from '@/lib/api/errors';

import { useChangeLeadStatusMutation } from '../api';
import { LEAD_STATUS_BADGE } from '../display';
import { showServerErrors } from '../formErrors';
import { statusSchema, toStatusRequest, type StatusFormInput } from '../schemas';
import { LEAD_STATUSES, type Lead } from '../types';

import { Textarea } from './Textarea';

interface StatusDialogProps {
  lead: Lead;
  open: boolean;
  onClose: () => void;
}

/** PATCH /leads/{id}/status. CONVERTED is reached only by converting, so it is not offered. */
export function StatusDialog({ open, ...rest }: StatusDialogProps) {
  return open ? <StatusForm {...rest} /> : null;
}

function StatusForm({ lead, onClose }: Omit<StatusDialogProps, 'open'>) {
  const formId = useId();
  const targets = LEAD_STATUSES.filter((s) => s !== 'CONVERTED' && s !== lead.status);
  type Values = Parameters<typeof toStatusRequest>[0];
  const form = useForm<StatusFormInput, unknown, Values>({
    resolver: zodResolver(statusSchema) as Resolver<StatusFormInput, unknown, Values>,
    defaultValues: { status: targets[0] ?? '', lostReason: '' },
  });
  const change = useChangeLeadStatusMutation(lead.id);
  const status = form.watch('status');

  const onSubmit = form.handleSubmit((values) =>
    change.mutate(toStatusRequest(values), {
      onSuccess: (saved) => {
        toast.success(`${saved.fullName} is now ${LEAD_STATUS_BADGE[saved.status].label}`);
        onClose();
      },
      onError: (error) => {
        if (toApiError(error).code === 'LEAD_PHONE_EXISTS') {
          toast.error('Another open lead has this phone number, so this one cannot be reopened.');
        } else {
          showServerErrors(form, error);
        }
      },
    }),
  );

  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      title="Change status"
      description={`${lead.fullName} is ${LEAD_STATUS_BADGE[lead.status].label}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={change.isPending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={change.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="space-y-4">
        <FormField label="New status" required error={form.formState.errors.status?.message}>
          <Select {...form.register('status')}>
            {targets.map((s) => (
              <option key={s} value={s}>
                {LEAD_STATUS_BADGE[s].label}
              </option>
            ))}
          </Select>
        </FormField>
        {status === 'LOST' && (
          <FormField
            label="Why was the lead lost?"
            required
            hint="Scheduled follow-ups are cancelled."
            error={form.formState.errors.lostReason?.message}
          >
            <Textarea {...form.register('lostReason')} />
          </FormField>
        )}
      </form>
    </Modal>
  );
}
