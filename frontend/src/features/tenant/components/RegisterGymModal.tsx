import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useRef, type ChangeEvent, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormField, Input, Modal, toast } from '@/components/ui';
import { applyFieldErrors } from '@/lib/api/errors';
import { cn } from '@/lib/utils/cn';

import { useRegisterTenantMutation } from '../api';
import { PLAN_DESCRIPTION, PLAN_LABEL, slugify } from '../display';
import { registerGymSchema, type RegisterGymValues } from '../schemas';
import { PLAN_CODES, type TenantDetail } from '../types';

interface RegisterGymModalProps {
  open: boolean;
  onClose: () => void;
  onRegistered: (tenant: TenantDetail) => void;
}

const DEFAULTS: RegisterGymValues = {
  gym: { name: '', slug: '', contactPhone: '', address: '' },
  owner: { fullName: '', email: '', phone: '' },
  plan: 'STANDARD',
  startTrial: true,
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-3 text-sm font-semibold text-carbon-900">{title}</legend>
      {children}
    </fieldset>
  );
}

/** Super Admin: gym business profile + owner admin + plan (POST /platform/tenants). */
export function RegisterGymModal({ open, onClose, onRegistered }: RegisterGymModalProps) {
  const formId = useId();
  const register = useRegisterTenantMutation();
  const form = useForm<RegisterGymValues>({
    resolver: zodResolver(registerGymSchema),
    defaultValues: DEFAULTS,
  });
  const { errors } = form.formState;
  // The slug follows the name until the user edits it.
  const slugEdited = useRef(false);

  const close = () => {
    if (register.isPending) return;
    form.reset(DEFAULTS);
    slugEdited.current = false;
    register.reset();
    onClose();
  };

  const onSubmit = form.handleSubmit((values) =>
    register.mutate(values, {
      onSuccess: (tenant) => {
        toast.success(
          `${tenant.name} registered. An invitation was sent to ${tenant.owner.email}.`,
        );
        form.reset(DEFAULTS);
        slugEdited.current = false;
        onRegistered(tenant);
      },
      onError: (error) => applyFieldErrors(form, error),
    }),
  );

  const nameField = form.register('gym.name', {
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      if (!slugEdited.current) {
        form.setValue('gym.slug', slugify(e.target.value), { shouldValidate: !!errors.gym?.slug });
      }
    },
  });
  const slugField = form.register('gym.slug', {
    onChange: () => {
      slugEdited.current = true;
    },
  });
  const selectedPlan = form.watch('plan');

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Register gym"
      description="Creates the gym, its first branch and the owner's account. The owner gets an email invitation."
      closeOnOverlayClick={false}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={register.isPending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={register.isPending}>
            Register gym
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
        <Section title="Gym business profile">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Gym name" error={errors.gym?.name?.message} required>
              <Input autoComplete="organization" {...nameField} />
            </FormField>
            <FormField
              label="Slug"
              hint="Used in the gym's sign-in address"
              error={errors.gym?.slug?.message}
              required
            >
              <Input autoCapitalize="none" spellCheck={false} {...slugField} />
            </FormField>
            <FormField label="Contact phone" error={errors.gym?.contactPhone?.message} required>
              <Input type="tel" placeholder="+94771234567" {...form.register('gym.contactPhone')} />
            </FormField>
            <FormField
              label="Address"
              error={errors.gym?.address?.message}
              required
              className="sm:col-span-2"
            >
              <Input autoComplete="street-address" {...form.register('gym.address')} />
            </FormField>
          </div>
        </Section>

        <Section title="Owner">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Full name"
              error={errors.owner?.fullName?.message}
              required
              className="sm:col-span-2"
            >
              <Input autoComplete="name" {...form.register('owner.fullName')} />
            </FormField>
            <FormField label="Email" error={errors.owner?.email?.message} required>
              <Input type="email" autoComplete="email" {...form.register('owner.email')} />
            </FormField>
            <FormField label="Phone" error={errors.owner?.phone?.message} required>
              <Input type="tel" placeholder="+94771234567" {...form.register('owner.phone')} />
            </FormField>
          </div>
        </Section>

        <Section title="Subscription plan">
          <div className="grid gap-3 sm:grid-cols-3">
            {PLAN_CODES.map((plan) => (
              <label
                key={plan}
                className={cn(
                  'flex cursor-pointer flex-col gap-1 rounded-lg border p-3 text-sm',
                  'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-primary/30',
                  selectedPlan === plan
                    ? 'border-brand-primary bg-brand-subtle'
                    : 'border-border bg-surface hover:bg-carbon-50',
                )}
              >
                <span className="flex items-center gap-2 font-medium text-carbon-900">
                  <input
                    type="radio"
                    value={plan}
                    className="h-4 w-4 text-brand-primary"
                    {...form.register('plan')}
                  />
                  {PLAN_LABEL[plan]}
                </span>
                <span className="text-xs text-muted">{PLAN_DESCRIPTION[plan]}</span>
              </label>
            ))}
          </div>
          {errors.plan && (
            <p role="alert" className="text-xs font-medium text-danger">
              {errors.plan.message}
            </p>
          )}
          <label className="flex items-center gap-2 text-sm text-carbon-900">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-border text-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary"
              {...form.register('startTrial')}
            />
            Start with a 14-day free trial
          </label>
        </Section>
      </form>
    </Modal>
  );
}
