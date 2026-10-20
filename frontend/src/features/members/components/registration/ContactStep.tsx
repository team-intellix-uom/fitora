import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';

import { FormField, Input } from '@/components/ui';

import type { MemberDetailsFields, RegistrationInput } from '../../registration';

/** Phone, email and address; shared by the wizard and the "Edit details" drawer. */
export function ContactFields({
  emailRequired,
  emailHint,
}: {
  emailRequired: boolean;
  emailHint: string;
}) {
  const {
    register,
    formState: { errors },
  } = useFormContext<MemberDetailsFields>();

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Mobile phone"
          hint="e.g. 077 123 4567"
          error={errors.phone?.message}
          required
        >
          <Input type="tel" autoComplete="off" inputMode="tel" {...register('phone')} />
        </FormField>
        <FormField
          label="Email"
          hint={emailHint}
          error={errors.email?.message}
          required={emailRequired}
        >
          <Input type="email" autoComplete="off" {...register('email')} />
        </FormField>
      </div>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-carbon-900">Address</legend>
        <FormField
          label="Address line 1"
          error={errors.address?.line1?.message}
          required
          className="sm:col-span-2"
        >
          <Input autoComplete="off" {...register('address.line1')} />
        </FormField>
        <FormField
          label="Address line 2"
          error={errors.address?.line2?.message}
          className="sm:col-span-2"
        >
          <Input autoComplete="off" {...register('address.line2')} />
        </FormField>
        <FormField label="City" error={errors.address?.city?.message} required>
          <Input autoComplete="off" {...register('address.city')} />
        </FormField>
        <FormField label="Postal code" error={errors.address?.postalCode?.message}>
          <Input autoComplete="off" inputMode="numeric" {...register('address.postalCode')} />
        </FormField>
      </fieldset>
    </>
  );
}

export function ContactStep() {
  const { register, control } = useFormContext<RegistrationInput>();
  const portal = useWatch({ control, name: 'createPortalAccess' });
  const portalId = useId();

  return (
    <div className="flex flex-col gap-6">
      <ContactFields
        emailRequired={portal}
        emailHint={portal ? 'The portal invitation is sent here.' : 'Optional.'}
      />

      <div className="flex items-start gap-3 rounded-lg border border-border bg-carbon-50 p-4">
        <input
          id={portalId}
          type="checkbox"
          aria-describedby={`${portalId}-hint`}
          className="mt-0.5 h-4 w-4 rounded border-border text-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary"
          {...register('createPortalAccess')}
        />
        <div>
          <label htmlFor={portalId} className="text-sm font-medium text-carbon-900">
            Create portal access
          </label>
          <p id={`${portalId}-hint`} className="text-xs text-muted">
            Emails the member an invitation to the member portal, where they can see their
            membership, classes and digital card. Needs an email address.
          </p>
        </div>
      </div>
    </div>
  );
}
