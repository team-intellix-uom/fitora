import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useFormContext } from 'react-hook-form';

import { Button, FormField, Input } from '@/components/ui';

import { MAX_EMERGENCY_CONTACTS } from '../../fieldRules';
import type { EmergencyContactsInput } from '../../memberEdit';
import { emptyEmergencyContact } from '../../registration';

export function EmergencyContactsStep() {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<EmergencyContactsInput>();
  const { fields, append, remove } = useFieldArray({ control, name: 'emergencyContacts' });
  const listError = errors.emergencyContacts?.message ?? errors.emergencyContacts?.root?.message;

  return (
    <div className="flex flex-col gap-4">
      {fields.map((field, i) => {
        const fieldErrors = errors.emergencyContacts?.[i];
        return (
          <fieldset key={field.id} className="relative rounded-lg border border-border p-4">
            <legend className="sr-only">Contact {i + 1}</legend>
            <div className="mb-3 flex items-center justify-between gap-2">
              <p aria-hidden="true" className="text-sm font-semibold text-carbon-900">
                Contact {i + 1}
              </p>
              <Button
                type="button"
                variant="tertiary"
                size="sm"
                leftIcon={<Trash2 aria-hidden="true" className="h-4 w-4" />}
                disabled={fields.length <= 1}
                aria-label={`Remove contact ${i + 1}`}
                onClick={() => remove(i)}
              >
                Remove
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Name" error={fieldErrors?.name?.message} required>
                <Input autoComplete="off" {...register(`emergencyContacts.${i}.name`)} />
              </FormField>
              <FormField
                label="Relationship"
                hint="e.g. Mother, Spouse"
                error={fieldErrors?.relationship?.message}
                required
              >
                <Input autoComplete="off" {...register(`emergencyContacts.${i}.relationship`)} />
              </FormField>
              <FormField label="Phone" error={fieldErrors?.phone?.message} required>
                <Input type="tel" inputMode="tel" {...register(`emergencyContacts.${i}.phone`)} />
              </FormField>
              <FormField label="Other phone" error={fieldErrors?.alternatePhone?.message}>
                <Input
                  type="tel"
                  inputMode="tel"
                  {...register(`emergencyContacts.${i}.alternatePhone`)}
                />
              </FormField>
            </div>
          </fieldset>
        );
      })}

      {listError && (
        <p role="alert" className="text-sm font-medium text-danger">
          {listError}
        </p>
      )}

      <div>
        <Button
          type="button"
          variant="secondary"
          leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
          disabled={fields.length >= MAX_EMERGENCY_CONTACTS}
          onClick={() => append(emptyEmergencyContact())}
        >
          Add another contact
        </Button>
      </div>
    </div>
  );
}
