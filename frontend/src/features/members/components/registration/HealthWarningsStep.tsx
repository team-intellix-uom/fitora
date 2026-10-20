import { HeartPulse, Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useFormContext } from 'react-hook-form';

import { Button, EmptyState, FormField, Input } from '@/components/ui';

import { SEVERITY_LABEL } from '../../display';
import type { HealthWarningsInput } from '../../memberEdit';
import { emptyHealthWarning } from '../../registration';
import { SEVERITIES } from '../../types';
import { Select } from '../Select';
import { Textarea } from '../Textarea';

/**
 * `editing`: saved warnings get a "Still active" checkbox instead of Remove, so
 * they are kept as history (docs/api/members.md); new rows can still be removed.
 */
export function HealthWarningsStep({ editing = false }: { editing?: boolean }) {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<HealthWarningsInput>();
  const { fields, append, remove } = useFieldArray({ control, name: 'healthWarnings' });

  const addButton = (
    <Button
      type="button"
      variant="secondary"
      leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
      onClick={() => append(emptyHealthWarning())}
    >
      Add health warning
    </Button>
  );

  if (fields.length === 0) {
    return (
      <EmptyState
        icon={HeartPulse}
        title="No health warnings"
        description="Add one if the member has a condition, injury or allergy that staff should know about."
        action={addButton}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {fields.map((field, i) => {
        const fieldErrors = errors.healthWarnings?.[i];
        return (
          <fieldset key={field.id} className="relative rounded-lg border border-border p-4">
            <legend className="sr-only">Warning {i + 1}</legend>
            <div className="mb-3 flex items-center justify-between gap-2">
              <p aria-hidden="true" className="text-sm font-semibold text-carbon-900">
                Warning {i + 1}
              </p>
              {editing && field.existingId ? (
                <label className="flex items-center gap-2 text-sm text-carbon-900">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-border text-brand-primary"
                    {...register(`healthWarnings.${i}.active`)}
                  />
                  Still active
                  <span className="sr-only">(warning {i + 1})</span>
                </label>
              ) : (
                <Button
                  type="button"
                  variant="tertiary"
                  size="sm"
                  leftIcon={<Trash2 aria-hidden="true" className="h-4 w-4" />}
                  aria-label={`Remove warning ${i + 1}`}
                  onClick={() => remove(i)}
                >
                  Remove
                </Button>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <FormField
                label="Condition"
                hint="e.g. Asthma, knee injury"
                error={fieldErrors?.condition?.message}
                required
              >
                <Input autoComplete="off" {...register(`healthWarnings.${i}.condition`)} />
              </FormField>
              <FormField label="Severity" error={fieldErrors?.severity?.message} required>
                <Select {...register(`healthWarnings.${i}.severity`)}>
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {SEVERITY_LABEL[s]}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField
                label="Notes"
                hint="What staff should do or avoid."
                error={fieldErrors?.notes?.message}
                className="sm:col-span-2"
              >
                <Textarea {...register(`healthWarnings.${i}.notes`)} />
              </FormField>
            </div>
          </fieldset>
        );
      })}
      <div>{addButton}</div>
    </div>
  );
}
