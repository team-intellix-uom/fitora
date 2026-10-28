import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Controller,
  useForm,
  type Control,
  type Resolver,
  type UseFormRegisterReturn,
} from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { PageHeader } from '@/components/common';
import {
  Button,
  buttonVariants,
  Card,
  CardBody,
  EmptyState,
  FormField,
  Input,
  Skeleton,
  WarningBanner,
} from '@/components/ui';
import { RecordPaymentDialog } from '@/features/billing';
import { memberProfilePath } from '@/features/members';
import { applyFieldErrors, getErrorMessage, isApiError } from '@/lib/api/errors';
import { useBranch } from '@/lib/branch';
import { formatDate } from '@/lib/utils/date';
import { formatLKR } from '@/lib/utils/format';

import {
  useMemberMembershipsQuery,
  useMemberRefQuery,
  usePlansForSaleQuery,
  useSellMembershipMutation,
} from '../api';
import { MemberPicker, type MemberPickerProps } from '../components/MemberPicker';
import { SaleSummary } from '../components/SaleSummary';
import {
  createSellSchema,
  MAX_START_DAYS_AHEAD,
  START_DATE_IN_PAST_MESSAGE,
  toSellRequest,
  type SellFormValues,
} from '../components/sellSchema';
import { addDays, formatDuration, todayBusinessDate } from '../lib/dates';
import { hasTwoDecimals } from '../lib/pricing';
import { featureMeta } from '../meta';
import { MEMBERSHIP_ERROR_CODES, type Membership, type MembershipPlan } from '../types';

/** Statuses that block a new term over the same dates (docs: Overlap). */
const BLOCKING = new Set(['PENDING', 'ACTIVE', 'FROZEN']);

/**
 * Sell a membership: member -> plan -> start date -> discount, with a live summary,
 * then pay now (billing's RecordPaymentDialog) or later. docs/api/memberships.md.
 */
export default function SellMembershipPage() {
  const [searchParams] = useSearchParams();
  const memberIdParam = searchParams.get('memberId');
  const [sold, setSold] = useState<Membership | null>(null);
  const [formKey, setFormKey] = useState(0);

  return (
    <>
      <PageHeader
        title="Sell membership"
        eyebrow={`Module ${featureMeta.module} · ${featureMeta.name}`}
        description="Choose the member and plan, check the summary, then confirm. Payment can be taken now or later."
      />
      {sold ? (
        <SaleComplete
          membership={sold}
          onSellAnother={() => {
            setSold(null);
            setFormKey((k) => k + 1);
          }}
        />
      ) : (
        <SellForm key={formKey} initialMemberId={memberIdParam} onSold={setSold} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------

function SellForm({
  initialMemberId,
  onSold,
}: {
  initialMemberId: string | null;
  onSold: (membership: Membership) => void;
}) {
  const today = todayBusinessDate();
  const { selectedBranch } = useBranch();
  const plansQuery = usePlansForSaleQuery(selectedBranch?.id ?? null);
  const plans = useMemo(() => plansQuery.data ?? [], [plansQuery.data]);
  const sell = useSellMembershipMutation();
  const [formError, setFormError] = useState<string | null>(null);

  // The cap depends on the chosen plan, so the resolver looks it up on every run.
  const plansRef = useRef(plans);
  plansRef.current = plans;
  const resolver = useMemo<Resolver<SellFormValues>>(
    () => (values, context, options) =>
      zodResolver(
        createSellSchema({
          plan: plansRef.current.find((p) => p.id === values.planId) ?? null,
          today,
        }),
      )(values, context, options),
    [today],
  );

  const form = useForm<SellFormValues>({
    resolver,
    mode: 'onChange',
    defaultValues: { member: null, planId: '', startDate: today, discountPercent: 0 },
  });
  const {
    control,
    register,
    watch,
    setValue,
    setError,
    trigger,
    getFieldState,
    handleSubmit,
    formState: { errors },
  } = form;

  const member = watch('member');
  const planId = watch('planId');
  const startDate = watch('startDate');
  const discountPercent = watch('discountPercent');
  const plan = plans.find((p) => p.id === planId) ?? null;

  // ?memberId= prefill (from the member profile).
  const prefill = useMemberRefQuery(initialMemberId);
  useEffect(() => {
    if (prefill.data && !form.getValues('member')) {
      setValue('member', prefill.data, { shouldValidate: true });
    }
  }, [prefill.data, setValue, form]);

  // A member with a running or upcoming membership: start the new one the day after.
  const memberships = useMemberMembershipsQuery(member?.id ?? null);
  const blocking = useMemo(() => {
    const live = (memberships.data?.memberships ?? []).filter((m) => BLOCKING.has(m.status));
    return live.sort((a, b) => b.endDate.localeCompare(a.endDate))[0] ?? null;
  }, [memberships.data]);
  useEffect(() => {
    if (getFieldState('startDate').isDirty) return;
    const next = blocking && blocking.endDate >= today ? addDays(blocking.endDate, 1) : today;
    setValue('startDate', next, { shouldValidate: true });
  }, [blocking, today, setValue, getFieldState]);

  // A new plan has a new cap: re-check the discount (and clear it if none is allowed).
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

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    sell.mutate(toSellRequest(values), {
      onSuccess: onSold,
      onError: (error) => {
        if (isApiError(error)) {
          if (error.code === MEMBERSHIP_ERROR_CODES.startDateInPast) {
            setError('startDate', { message: START_DATE_IN_PAST_MESSAGE }, { shouldFocus: true });
            return;
          }
          if (error.code === MEMBERSHIP_ERROR_CODES.discountAboveMax) {
            setError(
              'discountPercent',
              { message: error.detail ?? 'The discount is above the max for this plan' },
              { shouldFocus: true },
            );
            return;
          }
        }
        if (!applyFieldErrors(form, error)) setFormError(getErrorMessage(error));
      },
    });
  });

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]"
      aria-label="Sell membership"
    >
      <div className="flex flex-col gap-6">
        {formError && (
          <WarningBanner variant="danger" title="The membership was not sold">
            {formError}
          </WarningBanner>
        )}

        <Step number={1} title="Member">
          <FormField label="Member" required error={errors.member?.message}>
            <MemberField
              control={control}
              placeholder={
                initialMemberId && prefill.isPending
                  ? 'Loading member…'
                  : 'Search name or member number'
              }
            />
          </FormField>
          {member && blocking && (
            <WarningBanner variant="info" title="This member already has a membership">
              {blocking.plan.name} ({blocking.status.toLowerCase()}) runs until{' '}
              {formatDate(blocking.endDate)}. The new one starts after it.
            </WarningBanner>
          )}
        </Step>

        <Step number={2} title="Plan">
          <p className="text-sm text-muted">
            Plans sold at{' '}
            <span className="font-medium text-carbon-900">
              {selectedBranch?.name ?? 'no branch'}
            </span>
            . Switch branch in the top bar to see other plans.
          </p>
          <PlanChoices
            plans={plans}
            loading={plansQuery.isPending && !!selectedBranch}
            error={plansQuery.isError ? getErrorMessage(plansQuery.error) : null}
            onRetry={() => void plansQuery.refetch()}
            fieldError={errors.planId?.message}
            register={register('planId')}
          />
        </Step>

        <Step number={3} title="Start date">
          <FormField
            label="Start date"
            required
            error={errors.startDate?.message}
            hint={`Today or up to ${MAX_START_DAYS_AHEAD} days ahead.`}
            className="sm:max-w-xs"
          >
            <Input
              type="date"
              min={today}
              max={addDays(today, MAX_START_DAYS_AHEAD)}
              {...register('startDate')}
            />
          </FormField>
        </Step>

        <Step number={4} title="Discount">
          <FormField
            label="Discount (%)"
            error={errors.discountPercent?.message}
            hint={
              plan
                ? plan.maxDiscountPercent === 0
                  ? 'This plan allows no discount.'
                  : `Up to ${plan.maxDiscountPercent}% for this plan.`
                : 'Choose a plan first.'
            }
            className="sm:max-w-xs"
          >
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              max={plan?.maxDiscountPercent ?? 100}
              step="0.01"
              disabled={!plan || plan.maxDiscountPercent === 0}
              {...register('discountPercent', { valueAsNumber: true })}
            />
          </FormField>
        </Step>
      </div>

      <div>
        <SaleSummary
          member={member}
          plan={plan}
          branchName={selectedBranch?.name ?? null}
          startDate={startDate}
          discountPercent={discountPercent}
          discountValid={discountValid}
        >
          <Button type="submit" fullWidth loading={sell.isPending} disabled={!discountValid}>
            Confirm sale
          </Button>
        </SaleSummary>
      </div>
    </form>
  );
}

/** MemberPicker bound to the form; passes FormField's id/aria wiring to the input. */
function MemberField({
  control,
  ...rest
}: { control: Control<SellFormValues> } & Omit<MemberPickerProps, 'value' | 'onChange'>) {
  return (
    <Controller
      control={control}
      name="member"
      render={({ field }) => (
        <MemberPicker
          ref={field.ref}
          value={field.value}
          onChange={(m) => field.onChange(m)}
          {...rest}
        />
      )}
    />
  );
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  const id = `sell-step-${number}`;
  return (
    <section aria-labelledby={id} className="rounded-xl border border-border bg-surface p-5">
      <h2
        id={id}
        className="mb-4 flex items-center gap-3 text-section font-semibold text-carbon-900"
      >
        <span
          aria-hidden="true"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-subtle text-sm text-brand-primary-hover"
        >
          {number}
        </span>
        {title}
      </h2>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

function PlanChoices({
  plans,
  loading,
  error,
  onRetry,
  fieldError,
  register,
}: {
  plans: MembershipPlan[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  fieldError?: string;
  register: UseFormRegisterReturn<'planId'>;
}) {
  if (loading)
    return (
      <div role="status" aria-label="Loading plans" className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  if (error)
    return (
      <EmptyState
        title="Plans could not be loaded"
        description={error}
        action={
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    );
  if (!plans.length)
    return (
      <EmptyState
        title="No plans for sale here"
        description="No active plan is valid at this branch. An owner can add one under Membership plans."
      />
    );

  const groups = new Map<string, MembershipPlan[]>();
  for (const p of plans) groups.set(p.categoryName, [...(groups.get(p.categoryName) ?? []), p]);

  return (
    <fieldset aria-describedby={fieldError ? 'sell-plan-error' : undefined}>
      <legend className="sr-only">Plan</legend>
      <div className="flex flex-col gap-4">
        {[...groups].map(([category, items]) => (
          <div key={category}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
              {category}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {items.map((p) => (
                <label
                  key={p.id}
                  className="flex cursor-pointer gap-3 rounded-lg border border-border p-4 hover:bg-carbon-50 has-[:checked]:border-brand-primary has-[:checked]:bg-brand-subtle"
                >
                  <input
                    type="radio"
                    value={p.id}
                    {...register}
                    className="mt-1 h-4 w-4 accent-brand-primary"
                  />
                  <span className="flex flex-col gap-0.5 text-sm">
                    <span className="font-semibold text-carbon-900">{p.name}</span>
                    <span className="text-carbon-900">
                      {formatLKR(p.price)} · {formatDuration(p.durationValue, p.durationUnit)}
                    </span>
                    <span className="text-muted">
                      {p.maxDiscountPercent
                        ? `Up to ${p.maxDiscountPercent}% discount`
                        : 'No discount'}
                      {p.taxRatePercent ? ` · ${p.taxRatePercent}% tax` : ''}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      {fieldError && (
        <p id="sell-plan-error" role="alert" className="mt-2 text-xs font-medium text-danger">
          {fieldError}
        </p>
      )}
    </fieldset>
  );
}

// ---------------------------------------------------------------------------
// After the sale
// ---------------------------------------------------------------------------

function SaleComplete({
  membership,
  onSellAnother,
}: {
  membership: Membership;
  onSellAnother: () => void;
}) {
  const navigate = useNavigate();
  const [paying, setPaying] = useState(false);
  const profile = memberProfilePath(membership.member.id, 'memberships');

  return (
    <Card>
      <CardBody className="flex flex-col gap-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-success" />
          <div>
            <h2 className="text-section font-semibold text-carbon-900">Membership sold</h2>
            <p className="text-sm text-muted">
              {membership.plan.name} for {membership.member.fullName} ·{' '}
              {formatDate(membership.startDate)} to {formatDate(membership.endDate)}
            </p>
          </div>
        </div>

        <dl className="grid max-w-md grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
          <dt className="text-muted">Total</dt>
          <dd className="font-semibold text-carbon-900">{formatLKR(membership.pricing.total)}</dd>
          <dt className="text-muted">Balance due</dt>
          <dd className="text-carbon-900">{formatLKR(membership.balanceDue)}</dd>
          <dt className="text-muted">Invoice</dt>
          <dd className="text-carbon-900">{membership.invoiceNumber ?? 'Not created'}</dd>
        </dl>

        {!membership.invoiceId && membership.pricing.total > 0 && (
          <WarningBanner variant="info" title="No invoice to pay yet">
            Billing did not create an invoice for this sale, so payment has to be taken later.
          </WarningBanner>
        )}

        <div className="flex flex-wrap gap-2">
          {membership.invoiceId && membership.balanceDue > 0 && (
            <Button onClick={() => setPaying(true)}>Record payment</Button>
          )}
          <Link to={profile} className={buttonVariants({ variant: 'secondary' })}>
            Pay later
          </Link>
          <Button variant="tertiary" onClick={onSellAnother}>
            Sell another
          </Button>
        </div>
      </CardBody>

      {membership.invoiceId && (
        <RecordPaymentDialog
          open={paying}
          onClose={() => setPaying(false)}
          memberId={membership.member.id}
          invoiceIds={[membership.invoiceId]}
          onSuccess={() => {
            setPaying(false);
            navigate(profile);
          }}
        />
      )}
    </Card>
  );
}
