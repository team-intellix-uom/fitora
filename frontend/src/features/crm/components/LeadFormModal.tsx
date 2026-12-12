import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { Link } from 'react-router-dom';

import { Button, Checkbox, FormField, Input, Modal, Select, toast } from '@/components/ui';
import { useBranch } from '@/lib/branch';

import { useCreateLeadMutation, useUpdateLeadMutation } from '../api';
import { CHANNEL_LABEL, LEAD_SOURCE_LABEL } from '../display';
import { showServerErrors } from '../formErrors';
import { leadSearchPath } from '../paths';
import {
  emptyLead,
  leadSchema,
  leadToForm,
  toLeadRequest,
  type LeadFormInput,
  type LeadFormValues,
} from '../schemas';
import { FOLLOW_UP_CHANNELS, LEAD_SOURCES, type Lead } from '../types';

import { Textarea } from './Textarea';

interface LeadFormModalProps {
  open: boolean;
  onClose: () => void;
  /** Edit this lead; create a new one when left out. */
  lead?: Lead;
  onSaved?: (lead: Lead) => void;
}

/** New lead (POST /leads, optionally with a first follow-up) or edit (PATCH /leads/{id}). */
export function LeadFormModal({ open, ...rest }: LeadFormModalProps) {
  // Remount on open so the form starts from fresh values.
  return open ? <LeadForm {...rest} /> : null;
}

function LeadForm({ onClose, lead, onSaved }: Omit<LeadFormModalProps, 'open'>) {
  const formId = useId();
  const { branches, selectedBranchId } = useBranch();
  const isEdit = !!lead;
  const form = useForm<LeadFormInput, unknown, LeadFormValues>({
    // @hookform/resolvers 3.x types the resolver by the schema's input only.
    resolver: zodResolver(leadSchema) as Resolver<LeadFormInput, unknown, LeadFormValues>,
    defaultValues: lead ? leadToForm(lead) : emptyLead(selectedBranchId ?? branches[0]?.id ?? ''),
  });
  const create = useCreateLeadMutation();
  const update = useUpdateLeadMutation(lead?.id ?? '');
  const pending = create.isPending || update.isPending;
  const { errors } = form.formState;
  const scheduleFirst = form.watch('scheduleFirst');
  const duplicatePhone = errors.phone?.type === 'server' && form.getValues('phone');

  function onError(error: unknown) {
    showServerErrors(form, error, {
      'firstFollowUp.channel': 'firstChannel',
      'firstFollowUp.dueAt': 'firstDueAt',
    });
  }

  const onSubmit = form.handleSubmit((values) => {
    const { firstFollowUp, ...details } = toLeadRequest(values);
    const onSuccess = (saved: Lead) => {
      toast.success(isEdit ? 'Lead saved' : `${saved.fullName} added`);
      onSaved?.(saved);
      onClose();
    };
    if (lead) update.mutate(details, { onSuccess, onError });
    else create.mutate({ ...details, firstFollowUp }, { onSuccess, onError });
  });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={isEdit ? `Edit ${lead.fullName}` : 'New lead'}
      description={isEdit ? undefined : 'Someone interested in joining: who, how to reach them, what they want.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={pending}>
            {isEdit ? 'Save' : 'Add lead'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <FormField label="First name" required error={errors.firstName?.message}>
          <Input autoComplete="off" {...form.register('firstName')} />
        </FormField>
        <FormField label="Last name" error={errors.lastName?.message}>
          <Input autoComplete="off" {...form.register('lastName')} />
        </FormField>
        <div className="space-y-1">
          <FormField
            label="Phone"
            required
            error={errors.phone?.message}
            hint="e.g. 077 123 4567"
          >
            <Input type="tel" autoComplete="off" {...form.register('phone')} />
          </FormField>
          {duplicatePhone && (
            <Link className="text-xs underline" to={leadSearchPath(String(duplicatePhone))}>
              Find the other lead
            </Link>
          )}
        </div>
        <FormField label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="off" {...form.register('email')} />
        </FormField>
        <FormField label="Source" required error={errors.source?.message}>
          <Select {...form.register('source')}>
            {LEAD_SOURCES.map((s) => (
              <option key={s} value={s}>
                {LEAD_SOURCE_LABEL[s]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          label="Source detail"
          hint="e.g. who referred them"
          error={errors.sourceDetail?.message}
        >
          <Input {...form.register('sourceDetail')} />
        </FormField>
        <FormField label="Branch" required error={errors.branchId?.message}>
          <Select {...form.register('branchId')}>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Interested in" hint="e.g. weight loss, PT" error={errors.interest?.message}>
          <Input {...form.register('interest')} />
        </FormField>
        <FormField label="Notes" className="sm:col-span-2" error={errors.notes?.message}>
          <Textarea {...form.register('notes')} />
        </FormField>

        {!isEdit && (
          <fieldset className="grid gap-4 rounded-lg border border-border p-4 sm:col-span-2 sm:grid-cols-2">
            <legend className="px-1 text-sm font-medium text-carbon-900">First follow-up</legend>
            <Checkbox
              className="sm:col-span-2"
              label="Schedule a follow-up"
              {...form.register('scheduleFirst')}
            />
            {scheduleFirst && (
              <>
                <FormField label="How" required error={errors.firstChannel?.message}>
                  <Select {...form.register('firstChannel')}>
                    {FOLLOW_UP_CHANNELS.map((c) => (
                      <option key={c} value={c}>
                        {CHANNEL_LABEL[c]}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField
                  label="When"
                  required
                  error={errors.firstDueAt?.message}
                >
                  <Input type="datetime-local" {...form.register('firstDueAt')} />
                </FormField>
              </>
            )}
          </fieldset>
        )}
      </form>
    </Modal>
  );
}
