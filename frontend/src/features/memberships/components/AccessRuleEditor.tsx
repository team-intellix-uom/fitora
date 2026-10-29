import { Plus, Trash2 } from 'lucide-react';
import { Controller, useFieldArray, type UseFormReturn } from 'react-hook-form';

import { Button, Checkbox, FormField, Input, Select } from '@/components/ui';
import { useBranch } from '@/lib/branch';

import { ACCESS_SCOPE_LABEL, DAY_LABEL } from '../labels';
import { ACCESS_SCOPES, DAYS_OF_WEEK } from '../types';

import { MAX_TIME_WINDOWS, type PlanFormValues } from './planSchema';

export interface AccessRuleEditorProps {
  form: UseFormReturn<PlanFormValues>;
}

/**
 * Where (all branches or a chosen set) and when (optional weekly time windows)
 * a plan is valid. docs/api/memberships.md: AccessRules.
 */
export function AccessRuleEditor({ form }: AccessRuleEditorProps) {
  const { branches } = useBranch();
  const {
    control,
    register,
    watch,
    formState: { errors },
  } = form;
  const windows = useFieldArray({ control, name: 'access.timeWindows' });
  const scope = watch('access.scope');
  const accessErrors = errors.access;

  return (
    <fieldset className="flex flex-col gap-4 rounded-xl border border-border p-4">
      <legend className="px-1 text-sm font-semibold text-carbon-900">Access</legend>

      <FormField label="Valid at" required error={accessErrors?.scope?.message}>
        <Select {...register('access.scope')}>
          {ACCESS_SCOPES.map((s) => (
            <option key={s} value={s}>
              {ACCESS_SCOPE_LABEL[s]}
            </option>
          ))}
        </Select>
      </FormField>

      {scope === 'SELECTED_BRANCHES' && (
        <Controller
          control={control}
          name="access.branchIds"
          render={({ field }) => (
            <fieldset aria-describedby="plan-branches-error">
              <legend className="mb-2 text-sm font-medium text-carbon-900">Branches</legend>
              <div className="flex flex-col gap-2">
                {branches.map((b) => (
                  <Checkbox
                    key={b.id}
                    label={b.name}
                    checked={field.value.includes(b.id)}
                    invalid={!!accessErrors?.branchIds}
                    onChange={(e) =>
                      field.onChange(
                        e.target.checked
                          ? [...field.value, b.id]
                          : field.value.filter((id) => id !== b.id),
                      )
                    }
                  />
                ))}
              </div>
              {accessErrors?.branchIds?.message && (
                <p id="plan-branches-error" role="alert" className="mt-1 text-sm text-danger">
                  {accessErrors.branchIds.message}
                </p>
              )}
            </fieldset>
          )}
        />
      )}

      <div>
        <p className="text-sm font-medium text-carbon-900">Time windows</p>
        <p className="text-sm text-muted">
          {windows.fields.length
            ? 'Members can check in only during these hours.'
            : 'None: valid any time the branch is open.'}
        </p>
      </div>

      {windows.fields.map((field, index) => {
        const e = accessErrors?.timeWindows?.[index];
        return (
          <div
            key={field.id}
            role="group"
            aria-label={`Time window ${index + 1}`}
            className="grid grid-cols-[1fr_auto] items-end gap-2 sm:grid-cols-[1.4fr_1fr_1fr_auto]"
          >
            <FormField
              label="Day"
              error={e?.dayOfWeek?.message}
              className="col-span-2 sm:col-span-1"
            >
              <Select {...register(`access.timeWindows.${index}.dayOfWeek`)}>
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>
                    {DAY_LABEL[d]}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="From" error={e?.start?.message}>
              <Input type="time" {...register(`access.timeWindows.${index}.start`)} />
            </FormField>
            <FormField label="To" error={e?.end?.message}>
              <Input type="time" {...register(`access.timeWindows.${index}.end`)} />
            </FormField>
            <Button
              variant="tertiary"
              size="icon"
              aria-label={`Remove time window ${index + 1}`}
              onClick={() => windows.remove(index)}
            >
              <Trash2 aria-hidden="true" className="h-4 w-4" />
            </Button>
          </div>
        );
      })}

      {accessErrors?.timeWindows?.message && (
        <p role="alert" className="text-sm text-danger">
          {accessErrors.timeWindows.message}
        </p>
      )}

      <Button
        variant="secondary"
        leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
        disabled={windows.fields.length >= MAX_TIME_WINDOWS}
        onClick={() => windows.append({ dayOfWeek: 'MONDAY', start: '06:00', end: '16:00' })}
        className="self-start"
      >
        Add time window
      </Button>
    </fieldset>
  );
}
