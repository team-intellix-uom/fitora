import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormField, Input, Modal, toast } from '@/components/ui';
import { applyFieldErrors } from '@/lib/api/errors';

import { useCreateBranchMutation, useUpdateBranchMutation } from '../api';
import { DEFAULT_TIMEZONE, branchFormSchema, type BranchFormValues } from '../schemas';
import type { Branch } from '../types';

import { Select } from './Select';

/** Time zones offered for a branch; the gym's default comes first. */
const TIMEZONES = [DEFAULT_TIMEZONE, 'Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore'];

const EMPTY: BranchFormValues = {
  name: '',
  code: '',
  address: '',
  phone: '',
  email: '',
  timezone: DEFAULT_TIMEZONE,
};

const toValues = (branch: Branch): BranchFormValues => ({
  name: branch.name,
  code: branch.code,
  address: branch.address,
  phone: branch.phone,
  email: branch.email ?? '',
  timezone: branch.timezone,
});

interface BranchFormModalProps {
  open: boolean;
  /** null = add a new branch; otherwise edit this branch's settings. */
  branch: Branch | null;
  onClose: () => void;
}

export function BranchFormModal({ open, branch, onClose }: BranchFormModalProps) {
  const formId = useId();
  const create = useCreateBranchMutation();
  const update = useUpdateBranchMutation();
  const pending = create.isPending || update.isPending;
  const form = useForm<BranchFormValues>({
    resolver: zodResolver(branchFormSchema),
    defaultValues: EMPTY,
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (open) form.reset(branch ? toValues(branch) : EMPTY);
  }, [open, branch, form]);

  const close = () => {
    if (!pending) onClose();
  };

  const onSubmit = form.handleSubmit((values) => {
    const body = { ...values, email: values.email || null };
    const onError = (error: unknown) => applyFieldErrors(form, error);
    if (branch) {
      update.mutate(
        { id: branch.id, body },
        {
          onSuccess: (saved) => {
            toast.success(`${saved.name} updated`);
            onClose();
          },
          onError,
        },
      );
    } else {
      create.mutate(body, {
        onSuccess: (saved) => {
          toast.success(`${saved.name} added`);
          onClose();
        },
        onError,
      });
    }
  });

  return (
    <Modal
      open={open}
      onClose={close}
      title={branch ? `${branch.name} settings` : 'Add branch'}
      description={
        branch
          ? 'Update the branch details.'
          : 'Staff can be assigned to the branch once it exists.'
      }
      closeOnOverlayClick={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={pending}>
            {branch ? 'Save changes' : 'Add branch'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <FormField label="Branch name" error={errors.name?.message} required>
          <Input {...form.register('name')} />
        </FormField>
        <FormField
          label="Code"
          hint="Short unique code, e.g. CMB"
          error={errors.code?.message}
          required
        >
          <Input autoCapitalize="characters" className="uppercase" {...form.register('code')} />
        </FormField>
        <FormField
          label="Address"
          error={errors.address?.message}
          required
          className="sm:col-span-2"
        >
          <Input autoComplete="street-address" {...form.register('address')} />
        </FormField>
        <FormField label="Phone" error={errors.phone?.message} required>
          <Input type="tel" placeholder="+94112345678" {...form.register('phone')} />
        </FormField>
        <FormField label="Email" error={errors.email?.message}>
          <Input type="email" {...form.register('email')} />
        </FormField>
        <FormField label="Time zone" error={errors.timezone?.message} required>
          <Select {...form.register('timezone')}>
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </Select>
        </FormField>
      </form>
    </Modal>
  );
}
