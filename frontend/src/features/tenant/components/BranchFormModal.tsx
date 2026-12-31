import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useMemo } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormField, Input, Modal, Select, toast } from '@/components/ui';
import { applyFieldErrors, getErrorMessage } from '@/lib/api/errors';

import { useCreateBranchMutation, useUpdateBranchMutation } from '../api';
import { timeZoneOptions } from '../fieldRules';
import { branchSchema, branchToForm, toBranchRequest, type BranchForm } from '../schemas';
import type { Branch } from '../types';

import { Textarea } from './Textarea';

interface BranchFormModalProps {
  open: boolean;
  onClose: () => void;
  /** Edit this branch; add a new one when left out. */
  branch?: Branch;
}

/** New branch (POST /branches) or branch settings (PATCH /branches/{id}). */
export function BranchFormModal({ open, ...rest }: BranchFormModalProps) {
  // Remount on open so the form starts from fresh values.
  return open ? <BranchFields {...rest} /> : null;
}

function BranchFields({ onClose, branch }: Omit<BranchFormModalProps, 'open'>) {
  const formId = useId();
  const form = useForm<BranchForm>({
    resolver: zodResolver(branchSchema),
    defaultValues: branchToForm(branch),
  });
  const create = useCreateBranchMutation();
  const update = useUpdateBranchMutation({ silent: true });
  const pending = create.isPending || update.isPending;
  const { errors } = form.formState;
  const timeZones = useMemo(() => timeZoneOptions(branch?.timezone), [branch?.timezone]);

  const onSubmit = form.handleSubmit((values) => {
    const body = toBranchRequest(values);
    const callbacks = {
      onSuccess: (saved: Branch) => {
        toast.success(branch ? 'Branch saved' : `${saved.name} added`);
        onClose();
      },
      onError: (error: unknown) => {
        if (!applyFieldErrors(form, error)) toast.error(getErrorMessage(error));
      },
    };
    if (branch) update.mutate({ id: branch.id, body }, callbacks);
    else create.mutate(body, callbacks);
  });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={branch ? `Edit ${branch.name}` : 'New branch'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={pending}>
            {branch ? 'Save' : 'Add branch'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <FormField label="Branch name" required error={errors.name?.message}>
          <Input autoComplete="off" {...form.register('name')} />
        </FormField>
        <FormField
          label="Code"
          required
          hint="Short and unique in your gym, e.g. CMB"
          error={errors.code?.message}
        >
          <Input autoComplete="off" autoCapitalize="characters" {...form.register('code')} />
        </FormField>
        <FormField label="Phone" required hint="e.g. 011 234 5678" error={errors.phone?.message}>
          <Input type="tel" autoComplete="off" {...form.register('phone')} />
        </FormField>
        <FormField label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="off" {...form.register('email')} />
        </FormField>
        <FormField
          label="Address"
          required
          className="sm:col-span-2"
          error={errors.address?.message}
        >
          <Textarea rows={2} {...form.register('address')} />
        </FormField>
        <FormField
          label="Time zone"
          required
          className="sm:col-span-2"
          error={errors.timezone?.message}
        >
          <Select {...form.register('timezone')}>
            {timeZones.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </Select>
        </FormField>
      </form>
    </Modal>
  );
}
