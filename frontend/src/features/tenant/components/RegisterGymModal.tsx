import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm } from 'react-hook-form';

import { Button, Checkbox, FormField, Input, Modal, Select, toast } from '@/components/ui';
import { applyFieldErrors, getErrorMessage } from '@/lib/api/errors';

import { useRegisterTenantMutation } from '../api';
import { CURRENCY_LABEL, PLAN_LABEL } from '../display';
import { TRIAL_DAYS, slugify } from '../fieldRules';
import {
  emptyRegistration,
  registerTenantSchema,
  toRegisterRequest,
  type RegisterTenantForm,
} from '../schemas';
import { CURRENCY_CODES, PLAN_CODES, type TenantDetail } from '../types';

import { Textarea } from './Textarea';

interface RegisterGymModalProps {
  open: boolean;
  onClose: () => void;
  onRegistered: (gym: TenantDetail) => void;
}

/** POST /platform/tenants: the gym, its first branch and its owner. */
export function RegisterGymModal({ open, ...rest }: RegisterGymModalProps) {
  // Remount on open so the form starts empty.
  return open ? <RegisterGymForm {...rest} /> : null;
}

function RegisterGymForm({ onClose, onRegistered }: Omit<RegisterGymModalProps, 'open'>) {
  const formId = useId();
  const form = useForm<RegisterTenantForm>({
    resolver: zodResolver(registerTenantSchema),
    defaultValues: emptyRegistration,
  });
  const register = useRegisterTenantMutation();
  const { errors, dirtyFields, isSubmitted } = form.formState;

  /** Suggest the gym ID from the name until someone types their own. */
  function suggestSlug(name: string) {
    if (dirtyFields.gym?.slug) return;
    form.setValue('gym.slug', slugify(name), { shouldValidate: isSubmitted });
  }

  const onSubmit = form.handleSubmit((values) =>
    register.mutate(toRegisterRequest(values), {
      onSuccess: (gym) => {
        toast.success(`${gym.name} registered`);
        onClose();
        onRegistered(gym);
      },
      onError: (error) => {
        if (!applyFieldErrors(form, error)) toast.error(getErrorMessage(error));
      },
    }),
  );

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Register gym"
      description="Creates the gym, its first branch (Main) and the owner's account."
      closeOnOverlayClick={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={register.isPending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={register.isPending}>
            Register gym
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="space-y-6">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold text-carbon-900">Gym</legend>
          <FormField label="Gym name" required error={errors.gym?.name?.message}>
            <Input
              autoComplete="off"
              {...form.register('gym.name', {
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => suggestSlug(e.target.value),
              })}
            />
          </FormField>
          <FormField
            label="Gym ID"
            required
            hint="Staff type this to sign in, e.g. iron-temple"
            error={errors.gym?.slug?.message}
          >
            <Input autoComplete="off" autoCapitalize="none" {...form.register('gym.slug')} />
          </FormField>
          <FormField
            label="Gym phone"
            required
            hint="e.g. 077 123 4567"
            error={errors.gym?.contactPhone?.message}
          >
            <Input type="tel" autoComplete="off" {...form.register('gym.contactPhone')} />
          </FormField>
          <FormField
            label="Address"
            required
            className="sm:col-span-2"
            error={errors.gym?.address?.message}
          >
            <Textarea rows={2} {...form.register('gym.address')} />
          </FormField>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold text-carbon-900">Owner</legend>
          <FormField label="Full name" required error={errors.owner?.fullName?.message}>
            <Input autoComplete="off" {...form.register('owner.fullName')} />
          </FormField>
          <FormField
            label="Owner phone"
            required
            hint="e.g. 077 123 4567"
            error={errors.owner?.phone?.message}
          >
            <Input type="tel" autoComplete="off" {...form.register('owner.phone')} />
          </FormField>
          <FormField
            label="Email"
            required
            className="sm:col-span-2"
            hint="The invitation to sign in is sent here."
            error={errors.owner?.email?.message}
          >
            <Input type="email" autoComplete="off" {...form.register('owner.email')} />
          </FormField>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold text-carbon-900">Subscription</legend>
          <FormField label="Plan" required error={errors.plan?.message}>
            <Select {...form.register('plan')}>
              {PLAN_CODES.map((plan) => (
                <option key={plan} value={plan}>
                  {PLAN_LABEL[plan]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            label="Currency"
            required
            hint="Invoices and prices of this gym use it."
            error={errors.currency?.message}
          >
            <Select {...form.register('currency')}>
              {CURRENCY_CODES.map((currency) => (
                <option key={currency} value={currency}>
                  {CURRENCY_LABEL[currency]}
                </option>
              ))}
            </Select>
          </FormField>
          <Checkbox
            className="sm:col-span-2"
            label="Start with a free trial"
            description={`${TRIAL_DAYS} days. Without it the gym is active straight away.`}
            {...form.register('startTrial')}
          />
        </fieldset>
      </form>
    </Modal>
  );
}
