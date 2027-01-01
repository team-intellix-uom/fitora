import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button, FormField, Input, Select, toast, WarningBanner } from '@/components/ui';
import { applyFieldErrors, getErrorMessage, isApiError } from '@/lib/api/errors';
import { formatLKR } from '@/lib/utils/format';

import { useSavePtPackageMutation } from '../api';
import { hasTwoDecimals, packagePricing, pricePerSession } from '../lib/rules';
import { TRAINING_ERROR_CODES, type PtPackage } from '../types';

import { Drawer } from './Drawer';
import {
  DESCRIPTION_MAX_LENGTH,
  emptyPtPackageValues,
  MAX_SESSIONS,
  MAX_VALIDITY_DAYS,
  ptPackageSchema,
  ptPackageToValues,
  SESSION_DURATIONS,
  valuesToPtPackageRequest,
  type PtPackageFormValues,
} from './ptPackageSchema';
import { Textarea } from './Textarea';

export interface PtPackageDrawerProps {
  open: boolean;
  onClose: () => void;
  /** The package to edit; omit to create one. */
  pkg?: PtPackage | null;
}

/** Create or edit a PT package (OWNER). docs/api/training.md#packages--pt-packages. */
export function PtPackageDrawer({ open, onClose, pkg }: PtPackageDrawerProps) {
  const formId = useId();
  const save = useSavePtPackageMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PtPackageFormValues>({
    resolver: zodResolver(ptPackageSchema),
    defaultValues: pkg ? ptPackageToValues(pkg) : emptyPtPackageValues(),
  });
  const {
    register,
    reset,
    watch,
    setError,
    handleSubmit,
    formState: { errors, isDirty },
  } = form;

  // Every opening starts from the package (or a blank form).
  useEffect(() => {
    if (!open) return;
    reset(pkg ? ptPackageToValues(pkg) : emptyPtPackageValues());
    setFormError(null);
  }, [open, pkg, reset]);

  const price = watch('price');
  const taxRatePercent = watch('taxRatePercent');
  const sessionCount = watch('sessionCount');
  const priced =
    Number.isFinite(price) &&
    price >= 0 &&
    hasTwoDecimals(price) &&
    Number.isFinite(taxRatePercent) &&
    taxRatePercent >= 0 &&
    taxRatePercent <= 100 &&
    hasTwoDecimals(taxRatePercent);
  const total = priced ? packagePricing(price, taxRatePercent).total : null;

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    save.mutate(
      { id: pkg?.id, body: valuesToPtPackageRequest(values) },
      {
        onSuccess: (saved) => {
          toast.success(pkg ? `${saved.name} saved` : `${saved.name} created`);
          onClose();
        },
        onError: (error) => {
          if (isApiError(error) && error.code === TRAINING_ERROR_CODES.packageNameTaken) {
            setError(
              'name',
              { message: 'A package with this name already exists' },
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
      title={pkg ? `Edit ${pkg.name}` : 'New PT package'}
      description={
        pkg ? 'Changes apply to new sales only; sold packages keep their terms.' : undefined
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={save.isPending} disabled={!!pkg && !isDirty}>
            {pkg ? 'Save changes' : 'Create package'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {formError && (
          <WarningBanner variant="danger" title="Could not save the package">
            {formError}
          </WarningBanner>
        )}

        <FormField label="Name" required error={errors.name?.message}>
          <Input {...register('name')} autoComplete="off" />
        </FormField>

        <FormField
          label="Description"
          error={errors.description?.message}
          hint={`Up to ${DESCRIPTION_MAX_LENGTH} characters`}
        >
          <Textarea {...register('description')} />
        </FormField>

        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Sessions" required error={errors.sessionCount?.message}>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_SESSIONS}
              step={1}
              {...register('sessionCount', { valueAsNumber: true })}
            />
          </FormField>
          <FormField label="Session length" required error={errors.sessionDurationMinutes?.message}>
            <Select {...register('sessionDurationMinutes', { valueAsNumber: true })}>
              {SESSION_DURATIONS.map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            label="Valid for (days)"
            required
            error={errors.validityDays?.message}
            hint="From the start date, which counts as day 1."
          >
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_VALIDITY_DAYS}
              step={1}
              {...register('validityDays', { valueAsNumber: true })}
            />
          </FormField>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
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
        </div>

        <p aria-live="polite" className="text-sm text-muted">
          {total === null
            ? 'Enter the price and tax rate to see the total.'
            : `Total incl. tax ${formatLKR(total)}` +
              (Number.isInteger(sessionCount) && sessionCount >= 1
                ? ` · ${formatLKR(pricePerSession(total, sessionCount))} per session`
                : '')}
        </p>
      </form>
    </Drawer>
  );
}
