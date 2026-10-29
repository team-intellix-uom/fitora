import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';

import {
  Button,
  FormField,
  Input,
  Modal,
  Select,
  Skeleton,
  toast,
  WarningBanner,
} from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import type { UUID } from '@/lib/api/types';
import { useBranch } from '@/lib/branch';
import { formatDate } from '@/lib/utils/date';
import { formatLKR } from '@/lib/utils/format';

import { usePlansForSaleQuery, useRenewMembershipMutation } from '../../api';
import { addDays, formatDuration, termEndDate, todayBusinessDate } from '../../lib/dates';
import { computePricing, hasTwoDecimals } from '../../lib/pricing';
import type { Membership, MembershipStatus } from '../../types';
import { applySaleError } from '../saleErrors';
import { createRenewSchema, MAX_START_DAYS_AHEAD, type RenewFormValues } from '../sellSchema';

/** What renewing needs; built from a Membership or an expiring-list row. */
export interface RenewTarget {
  membershipId: UUID;
  memberName: string;
  planId: UUID;
  planName: string;
  endDate: string;
  status: MembershipStatus;
}

export interface RenewDialogProps {
  target: RenewTarget | null;
  onClose: () => void;
  onRenewed?: (renewal: Membership) => void;
}

/** Default start: the day after the term, or today once it has expired (contract). */
export function defaultRenewStart(target: Pick<RenewTarget, 'endDate' | 'status'>, today: string) {
  const next = addDays(target.endDate, 1);
  return target.status === 'EXPIRED' || next < today ? today : next;
}

/** POST /memberships/{id}/renew with plan, start date and discount. */
export function RenewDialog({ target, onClose, onRenewed }: RenewDialogProps) {
  return (
    <Modal
      open={!!target}
      onClose={onClose}
      size="md"
      title={target ? `Renew ${target.memberName}'s membership` : 'Renew membership'}
      description={
        target ? `Current: ${target.planName}, ends ${formatDate(target.endDate)}.` : undefined
      }
      closeOnOverlayClick={false}
    >
      {/* Mounted only while open, so every opening starts from the defaults. */}
      {target && <RenewForm target={target} onClose={onClose} onRenewed={onRenewed} />}
    </Modal>
  );
}

function RenewForm({
  target,
  onClose,
  onRenewed,
}: {
  target: RenewTarget;
  onClose: () => void;
  onRenewed?: (renewal: Membership) => void;
}) {
  const formId = useId();
  const today = todayBusinessDate();
  const { selectedBranch } = useBranch();
  const plansQuery = usePlansForSaleQuery(selectedBranch?.id ?? null);
  const plans = useMemo(() => plansQuery.data ?? [], [plansQuery.data]);
  const renew = useRenewMembershipMutation();
  const [formError, setFormError] = useState<string | null>(null);

  const plansRef = useRef(plans);
  plansRef.current = plans;
  const resolver = useMemo<Resolver<RenewFormValues>>(
    () => (values, context, options) =>
      zodResolver(
        createRenewSchema({
          plan: plansRef.current.find((p) => p.id === values.planId) ?? null,
          today,
        }),
      )(values, context, options),
    [today],
  );

  const form = useForm<RenewFormValues>({
    resolver,
    mode: 'onChange',
    defaultValues: {
      planId: '',
      startDate: defaultRenewStart(target, today),
      discountPercent: 0,
    },
  });
  const {
    register,
    watch,
    setValue,
    trigger,
    getValues,
    handleSubmit,
    formState: { errors },
  } = form;

  // Default to the current plan once the plans arrive (if it is still sold here).
  useEffect(() => {
    if (getValues('planId') || !plans.length) return;
    const same = plans.find((p) => p.id === target.planId);
    setValue('planId', same?.id ?? plans[0]!.id, { shouldValidate: true });
  }, [plans, target.planId, getValues, setValue]);

  const planId = watch('planId');
  const startDate = watch('startDate');
  const discountPercent = watch('discountPercent');
  const plan = plans.find((p) => p.id === planId) ?? null;

  useEffect(() => {
    if (!plan) return;
    if (plan.maxDiscountPercent === 0) setValue('discountPercent', 0);
    void trigger('discountPercent');
  }, [plan, setValue, trigger]);

  const discountValid =
    Number.isFinite(discountPercent) &&
    discountPercent >= 0 &&
    hasTwoDecimals(discountPercent) &&
    discountPercent <= (plan?.maxDiscountPercent ?? 100);
  const pricing =
    plan && discountValid
      ? computePricing({
          planId: plan.id,
          price: plan.price,
          taxRatePercent: plan.taxRatePercent,
          discountPercent,
        })
      : null;

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    renew.mutate(
      { id: target.membershipId, body: values },
      {
        onSuccess: (renewal) => {
          toast.success(`Renewed: ${renewal.plan.name} from ${formatDate(renewal.startDate)}`);
          onRenewed?.(renewal);
          onClose();
        },
        onError: (error) => setFormError(applySaleError(form, error)),
      },
    );
  });

  if (plansQuery.isPending && selectedBranch)
    return (
      <div role="status" aria-label="Loading plans" className="flex flex-col gap-3">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );

  return (
    <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      {formError && (
        <WarningBanner variant="danger" title="Not renewed">
          {formError}
        </WarningBanner>
      )}
      {plansQuery.isError && (
        <WarningBanner variant="danger" title="Plans could not be loaded">
          {getErrorMessage(plansQuery.error)}
        </WarningBanner>
      )}

      <FormField
        label="Plan"
        required
        error={errors.planId?.message}
        hint={`Plans sold at ${selectedBranch?.name ?? 'this branch'}.`}
      >
        <Select {...register('planId')} placeholder="Choose a plan">
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {formatLKR(p.price)} / {formatDuration(p.durationValue, p.durationUnit)}
            </option>
          ))}
        </Select>
      </FormField>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Start date" required error={errors.startDate?.message}>
          <Input
            type="date"
            min={today}
            max={addDays(today, MAX_START_DAYS_AHEAD)}
            {...register('startDate')}
          />
        </FormField>
        <FormField
          label="Discount (%)"
          error={errors.discountPercent?.message}
          hint={
            plan
              ? plan.maxDiscountPercent
                ? `Up to ${plan.maxDiscountPercent}%.`
                : 'No discount on this plan.'
              : undefined
          }
        >
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            disabled={!plan || plan.maxDiscountPercent === 0}
            {...register('discountPercent', { valueAsNumber: true })}
          />
        </FormField>
      </div>

      <p aria-live="polite" className="rounded-lg bg-page px-4 py-3 text-sm text-carbon-900">
        {plan && pricing ? (
          <>
            {formatDate(startDate)} to{' '}
            {formatDate(termEndDate(startDate, plan.durationValue, plan.durationUnit))} ·{' '}
            <span className="font-semibold">{formatLKR(pricing.total)}</span>
            {pricing.taxAmount > 0 && ` incl. ${formatLKR(pricing.taxAmount)} tax`}
          </>
        ) : (
          'Choose a plan and a valid discount to see the total.'
        )}
      </p>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={renew.isPending} disabled={!discountValid || !plan}>
          Renew
        </Button>
      </div>
    </form>
  );
}
