import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray, type UseFormReturn } from 'react-hook-form';

import { Button, Checkbox, FormField, Input, Switch } from '@/components/ui';
import type { Branch } from '@/lib/branch';

import { Textarea } from './Textarea';
import {
  BIO_MAX_LENGTH,
  emptyQualification,
  MAX_QUALIFICATIONS,
  MAX_SPECIALISATIONS,
  type TrainerFormValues,
} from './trainerSchema';

export interface TrainerFormFieldsProps {
  form: UseFormReturn<TrainerFormValues>;
  /** Branches and Active (OWNER only). */
  showAdminFields: boolean;
  /** The tenant's branches, for the branch checkboxes. */
  branches: Branch[];
}

/** The editable trainer profile, shared by Add trainer and Edit profile. */
export function TrainerFormFields({ form, showAdminFields, branches }: TrainerFormFieldsProps) {
  const {
    control,
    register,
    watch,
    setValue,
    formState: { errors },
  } = form;
  const specialisations = useFieldArray({ control, name: 'specialisations' });
  const qualifications = useFieldArray({ control, name: 'qualifications' });
  const branchIds = watch('branchIds');
  const active = watch('active');

  const toggleBranch = (id: string, checked: boolean) =>
    setValue('branchIds', checked ? [...branchIds, id] : branchIds.filter((b) => b !== id), {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });

  return (
    <>
      <FormField
        label="Bio"
        error={errors.bio?.message}
        hint={`Shown to staff when they choose a trainer. Up to ${BIO_MAX_LENGTH} characters.`}
      >
        <Textarea rows={4} {...register('bio')} />
      </FormField>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium text-carbon-900">Specialisations</legend>
        {specialisations.fields.length === 0 && <p className="text-sm text-muted">None listed.</p>}
        {specialisations.fields.map((field, index) => (
          <div key={field.id} className="flex items-start gap-2">
            <FormField
              label={`Specialisation ${index + 1}`}
              error={errors.specialisations?.[index]?.value?.message}
              className="flex-1"
            >
              <Input {...register(`specialisations.${index}.value`)} autoComplete="off" />
            </FormField>
            <Button
              variant="tertiary"
              size="icon"
              aria-label={`Remove specialisation ${index + 1}`}
              onClick={() => specialisations.remove(index)}
              className="mt-6"
            >
              <Trash2 aria-hidden="true" className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <Button
          variant="secondary"
          leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
          disabled={specialisations.fields.length >= MAX_SPECIALISATIONS}
          onClick={() => specialisations.append({ value: '' })}
          className="self-start"
        >
          Add specialisation
        </Button>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium text-carbon-900">Qualifications</legend>
        {qualifications.fields.length === 0 && (
          <p className="text-sm text-muted">No qualifications recorded.</p>
        )}
        {qualifications.fields.map((field, index) => {
          const e = errors.qualifications?.[index];
          return (
            <div
              key={field.id}
              role="group"
              aria-label={`Qualification ${index + 1}`}
              className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2"
            >
              <FormField label="Name" required error={e?.name?.message} className="sm:col-span-2">
                <Input {...register(`qualifications.${index}.name`)} autoComplete="off" />
              </FormField>
              <FormField label="Issuer" error={e?.issuer?.message}>
                <Input {...register(`qualifications.${index}.issuer`)} autoComplete="off" />
              </FormField>
              <FormField label="Year" error={e?.year?.message}>
                <Input
                  inputMode="numeric"
                  maxLength={4}
                  {...register(`qualifications.${index}.year`)}
                />
              </FormField>
              <FormField
                label="Expiry date"
                error={e?.expiryDate?.message}
                hint="Leave empty if it does not expire"
              >
                <Input type="date" {...register(`qualifications.${index}.expiryDate`)} />
              </FormField>
              <Button
                variant="tertiary"
                leftIcon={<Trash2 aria-hidden="true" className="h-4 w-4" />}
                aria-label={`Remove qualification ${index + 1}`}
                onClick={() => qualifications.remove(index)}
                className="self-end justify-self-start sm:justify-self-end"
              >
                Remove
              </Button>
            </div>
          );
        })}
        <Button
          variant="secondary"
          leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
          disabled={qualifications.fields.length >= MAX_QUALIFICATIONS}
          onClick={() => qualifications.append(emptyQualification())}
          className="self-start"
        >
          Add qualification
        </Button>
      </fieldset>

      {showAdminFields && (
        <>
          <fieldset
            className="flex flex-col gap-2"
            aria-describedby={errors.branchIds ? 'trainer-branches-error' : undefined}
          >
            <legend className="mb-1 text-sm font-medium text-carbon-900">Branches</legend>
            {branches.map((b) => (
              <Checkbox
                key={b.id}
                label={b.name}
                checked={branchIds.includes(b.id)}
                onChange={(e) => toggleBranch(b.id, e.target.checked)}
              />
            ))}
            {errors.branchIds?.message && (
              <p
                id="trainer-branches-error"
                role="alert"
                className="text-xs font-medium text-danger"
              >
                {errors.branchIds.message}
              </p>
            )}
            <p className="text-xs text-muted">
              Removing a branch also removes the trainer&apos;s availability there.
            </p>
          </fieldset>
          <Switch
            label="Active"
            description="Inactive trainers can't be booked."
            checked={active}
            onCheckedChange={(checked) => setValue('active', checked, { shouldDirty: true })}
          />
        </>
      )}
    </>
  );
}
