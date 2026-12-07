import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';

import {
  Button,
  Checkbox,
  FormField,
  Input,
  Select,
  Switch,
  toast,
  WarningBanner,
} from '@/components/ui';
import { applyFieldErrors, getErrorMessage, isApiError } from '@/lib/api/errors';

import { useSavePlanMutation } from '../api';
import { DURATION_UNIT_LABEL } from '../labels';
import {
  DURATION_UNITS,
  MEMBERSHIP_ERROR_CODES,
  type MembershipPlan,
  type PlanCategory,
} from '../types';

import { AccessRuleEditor } from './AccessRuleEditor';
import { Drawer } from './Drawer';
import {
  DESCRIPTION_MAX_LENGTH,
  emptyPlanValues,
  planSchema,
  planToValues,
  valuesToRequest,
  type PlanFormValues,
} from './planSchema';
import { Textarea } from './Textarea';

export interface PlanDrawerProps {
  open: boolean;
  onClose: () => void;
  /** The plan to edit; omit to create one. */
  plan?: MembershipPlan | null;
  categories: PlanCategory[];
  /** Preselected category when creating. */
  defaultCategoryId?: string;
}

/** Create or edit a membership plan (OWNER). docs/api/memberships.md#plans. */
export function PlanDrawer({
  open,
  onClose,
  plan,
  categories,
  defaultCategoryId,
}: PlanDrawerProps) {
  const formId = useId();
  const save = useSavePlanMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PlanFormValues>({
    resolver: zodResolver(planSchema),
    defaultValues: plan ? planToValues(plan) : emptyPlanValues(defaultCategoryId),
  });
  const {
    register,
    reset,
    watch,
    setValue,
    setError,
    handleSubmit,
    formState: { errors, isDirty },
  } = form;

  // Every opening starts from the plan (or a blank form).
  useEffect(() => {
    if (!open) return;
    reset(plan ? planToValues(plan) : emptyPlanValues(defaultCategoryId ?? categories[0]?.id));
    setFormError(null);
  }, [open, plan, defaultCategoryId, categories, reset]);

  const freezeAllowed = watch('freezeAllowed');
  const includesClasses = watch('includesClasses');

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    save.mutate(
      { id: plan?.id, body: valuesToRequest(values) },
      {
        onSuccess: (saved) => {
          toast.success(plan ? `${saved.name} saved` : `${saved.name} created`);
          onClose();
        },
        onError: (error) => {
          if (isApiError(error) && error.code === MEMBERSHIP_ERROR_CODES.planNameTaken) {
            setError(
              'name',
              { message: 'A plan with this name already exists' },
              { shouldFocus: true },
            );
            return;
          }
          if (!applyFieldErrors(form, error)) setFormError(getErrorMessage(error));
        },
      },
    );
  });

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={plan ? `Edit ${plan.name}` : 'New plan'}
      description={
        plan ? 'Changes apply to new sales only; sold memberships keep their terms.' : undefined
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={save.isPending}
            disabled={!!plan && !isDirty}
          >
            {plan ? 'Save changes' : 'Create plan'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && (
          <WarningBanner variant="danger" title="Could not save the plan">
            {formError}
          </WarningBanner>
        )}

        <FormField label="Name" required error={errors.name?.message}>
          <Input {...register('name')} autoComplete="off" />
        </FormField>

        <FormField label="Category" required error={errors.categoryId?.message}>
          <Select {...register('categoryId')} placeholder="Choose a category">
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField
          label="Description"
          error={errors.description?.message}
          hint={`Up to ${DESCRIPTION_MAX_LENGTH} characters`}
        >
          <Textarea {...register('description')} />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="Duration" required error={errors.durationValue?.message}>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              {...register('durationValue', { valueAsNumber: true })}
            />
          </FormField>
          <FormField label="Unit" required error={errors.durationUnit?.message}>
            <Select {...register('durationUnit')}>
              {DURATION_UNITS.map((u) => (
                <option key={u} value={u}>
                  {DURATION_UNIT_LABEL[u]}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Price (LKR)" required error={errors.price?.message}>
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              {...register('price', { valueAsNumber: true })}
            />
          </FormField>
          <FormField label="Tax rate (%)" required error={errors.taxRatePercent?.message}>
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step="0.01"
              {...register('taxRatePercent', { valueAsNumber: true })}
            />
          </FormField>
          <FormField label="Max discount (%)" required error={errors.maxDiscountPercent?.message}>
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step="0.01"
              {...register('maxDiscountPercent', { valueAsNumber: true })}
            />
          </FormField>
        </div>

        <Switch
          label="Allow freezing"
          description="Members can pause the membership; the end date moves back by the frozen days."
          checked={freezeAllowed}
          onCheckedChange={(checked) => setValue('freezeAllowed', checked, { shouldDirty: true })}
        />
        {freezeAllowed && (
          <FormField
            label="Max freeze days per term"
            required
            error={errors.maxFreezeDaysPerTerm?.message}
          >
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={365}
              step={1}
              {...register('maxFreezeDaysPerTerm', { valueAsNumber: true })}
            />
          </FormField>
        )}

        <Checkbox
          label="Includes group classes"
          checked={includesClasses}
          onChange={(e) => setValue('includesClasses', e.target.checked, { shouldDirty: true })}
        />

        <AccessRuleEditor form={form} />
      </form>
    </Drawer>
  );
}
