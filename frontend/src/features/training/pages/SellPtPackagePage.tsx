import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2 } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Controller, useForm, type Control, type UseFormRegisterReturn } from 'react-hook-form';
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
import { getErrorMessage } from '@/lib/api/errors';
import { useBranch } from '@/lib/branch';
import { formatDate } from '@/lib/utils/date';
import { formatLKR } from '@/lib/utils/format';

import {
  useMemberPtPackagesQuery,
  useMemberRefQuery,
  usePtPackagesForSaleQuery,
  useSellPtPackageMutation,
} from '../api';
import { MemberPicker, type MemberPickerProps } from '../components/MemberPicker';
import { applyPtSaleError } from '../components/ptSaleErrors';
import { PtSaleSummary } from '../components/PtSaleSummary';
import {
  createPtSellSchema,
  MAX_START_DAYS_AHEAD,
  toSellPtPackageRequest,
  type PtSellFormValues,
} from '../components/ptSellSchema';
import { sessionsLabel, validityLabel } from '../labels';
import { packagePricing } from '../lib/rules';
import { addDays, todayBusinessDate } from '../lib/time';
import { featureMeta } from '../meta';
import type { MemberPtPackage, PtPackage } from '../types';

/**
 * Sell a PT package: member -> package -> start date, with a live summary, then pay
 * now (billing's RecordPaymentDialog) or later. docs/api/training.md#member-packages.
 */
export default function SellPtPackagePage() {
  const [searchParams] = useSearchParams();
  const [sold, setSold] = useState<MemberPtPackage | null>(null);
  const [formKey, setFormKey] = useState(0);

  return (
    <>
      <PageHeader
        title="Sell PT package"
        eyebrow={`Module ${featureMeta.module} · ${featureMeta.name}`}
        description="Choose the member and package, check the summary, then confirm. Payment can be taken now or later."
      />
      {sold ? (
        <SaleComplete
          sale={sold}
          onSellAnother={() => {
            setSold(null);
            setFormKey((k) => k + 1);
          }}
        />
      ) : (
        <SellForm
          key={formKey}
          initialMemberId={searchParams.get('memberId')}
          initialPackageId={searchParams.get('packageId')}
          onSold={setSold}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------

function SellForm({
  initialMemberId,
  initialPackageId,
  onSold,
}: {
  initialMemberId: string | null;
  initialPackageId: string | null;
  onSold: (sale: MemberPtPackage) => void;
}) {
  const today = todayBusinessDate();
  const { selectedBranch } = useBranch();
  const packagesQuery = usePtPackagesForSaleQuery();
  const packages = useMemo(() => packagesQuery.data ?? [], [packagesQuery.data]);
  const sell = useSellPtPackageMutation();
  const [formError, setFormError] = useState<string | null>(null);

  const schema = useMemo(() => createPtSellSchema(today), [today]);
  const form = useForm<PtSellFormValues>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    defaultValues: { member: null, packageId: initialPackageId ?? '', validFrom: today },
  });
  const {
    control,
    register,
    watch,
    setValue,
    getValues,
    handleSubmit,
    formState: { errors },
  } = form;

  const member = watch('member');
  const packageId = watch('packageId');
  const validFrom = watch('validFrom');
  const pkg = packages.find((p) => p.id === packageId) ?? null;

  // ?memberId= prefill (from the member profile).
  const prefill = useMemberRefQuery(initialMemberId);
  useEffect(() => {
    if (prefill.data && !getValues('member')) {
      setValue('member', prefill.data, { shouldValidate: true });
    }
  }, [prefill.data, setValue, getValues]);

  // ?packageId= of a package that is no longer for sale: start without one.
  useEffect(() => {
    if (packagesQuery.isSuccess && packageId && !packages.some((p) => p.id === packageId)) {
      setValue('packageId', '');
    }
  }, [packagesQuery.isSuccess, packages, packageId, setValue]);

  // The member's running packages, so nobody sells a second one by accident.
  const running = useMemberPtPackagesQuery(member?.id ?? null, 'ACTIVE');

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    sell.mutate(toSellPtPackageRequest(values), {
      onSuccess: onSold,
      onError: (error) => {
        setFormError(applyPtSaleError(form, error));
        // An archived package drops out of the choices.
        void packagesQuery.refetch();
      },
    });
  });

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]"
      aria-label="Sell PT package"
    >
      <div className="flex flex-col gap-6">
        {formError && (
          <WarningBanner variant="danger" title="The package was not sold">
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
          {member && running.data && running.data.length > 0 && (
            <WarningBanner variant="info" title="This member already has PT">
              <ul className="flex flex-col gap-0.5">
                {running.data.map((mp) => (
                  <li key={mp.id}>
                    {mp.package.name}: {mp.balance} of {mp.sessionsTotal} sessions left, valid until{' '}
                    {formatDate(mp.validUntil)}
                  </li>
                ))}
              </ul>
            </WarningBanner>
          )}
        </Step>

        <Step number={2} title="Package">
          <PackageChoices
            packages={packages}
            loading={packagesQuery.isPending}
            error={packagesQuery.isError ? getErrorMessage(packagesQuery.error) : null}
            onRetry={() => void packagesQuery.refetch()}
            fieldError={errors.packageId?.message}
            register={register('packageId')}
          />
        </Step>

        <Step number={3} title="Start date">
          <FormField
            label="Valid from"
            required
            error={errors.validFrom?.message}
            hint={`Today or up to ${MAX_START_DAYS_AHEAD} days ahead. This day counts as day 1.`}
            className="sm:max-w-xs"
          >
            <Input
              type="date"
              min={today}
              max={addDays(today, MAX_START_DAYS_AHEAD)}
              {...register('validFrom')}
            />
          </FormField>
        </Step>
      </div>

      <div>
        <PtSaleSummary
          member={member}
          pkg={pkg}
          branchName={selectedBranch?.name ?? null}
          validFrom={validFrom}
        >
          {!selectedBranch && (
            <p className="text-sm text-muted">Choose a branch in the top bar to sell from.</p>
          )}
          <Button type="submit" fullWidth loading={sell.isPending} disabled={!selectedBranch}>
            Confirm sale
          </Button>
        </PtSaleSummary>
      </div>
    </form>
  );
}

/** MemberPicker bound to the form; passes FormField's id/aria wiring to the input. */
function MemberField({
  control,
  ...rest
}: { control: Control<PtSellFormValues> } & Omit<MemberPickerProps, 'value' | 'onChange'>) {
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
  const id = `pt-sell-step-${number}`;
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

function PackageChoices({
  packages,
  loading,
  error,
  onRetry,
  fieldError,
  register,
}: {
  packages: PtPackage[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  fieldError?: string;
  register: UseFormRegisterReturn<'packageId'>;
}) {
  if (loading)
    return (
      <div role="status" aria-label="Loading packages" className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  if (error)
    return (
      <EmptyState
        title="Packages could not be loaded"
        description={error}
        action={
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    );
  if (!packages.length)
    return (
      <EmptyState
        title="No PT packages for sale"
        description="There is no active package. An owner can add one under PT packages."
      />
    );

  return (
    <fieldset aria-describedby={fieldError ? 'pt-sell-package-error' : undefined}>
      <legend className="sr-only">Package</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {packages.map((p) => (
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
                {formatLKR(packagePricing(p.price, p.taxRatePercent).total)}
                {p.taxRatePercent ? ` incl. ${p.taxRatePercent}% tax` : ''}
              </span>
              <span className="text-muted">
                {sessionsLabel(p.sessionCount, p.sessionDurationMinutes)} ·{' '}
                {validityLabel(p.validityDays)}
              </span>
            </span>
          </label>
        ))}
      </div>
      {fieldError && (
        <p id="pt-sell-package-error" role="alert" className="mt-2 text-xs font-medium text-danger">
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
  sale,
  onSellAnother,
}: {
  sale: MemberPtPackage;
  onSellAnother: () => void;
}) {
  const navigate = useNavigate();
  const payable = !!sale.invoiceId && sale.total > 0;
  const [paying, setPaying] = useState(false);
  const profile = memberProfilePath(sale.member.id);

  return (
    <Card>
      <CardBody className="flex flex-col gap-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-success" />
          <div>
            <h2 className="text-section font-semibold text-carbon-900">PT package sold</h2>
            <p className="text-sm text-muted">
              {sale.package.name} for {sale.member.fullName} · {sale.sessionsTotal} sessions, valid{' '}
              {formatDate(sale.validFrom)} to {formatDate(sale.validUntil)}
            </p>
          </div>
        </div>

        <dl className="grid max-w-md grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
          <dt className="text-muted">Total</dt>
          <dd className="font-semibold text-carbon-900">{formatLKR(sale.total)}</dd>
          <dt className="text-muted">Invoice</dt>
          <dd className="text-carbon-900">{sale.invoiceNumber ?? 'Not created'}</dd>
        </dl>

        {sale.total === 0 ? (
          <WarningBanner variant="info" title="Nothing to pay">
            This package is free, so no invoice was created.
          </WarningBanner>
        ) : (
          !sale.invoiceId && (
            <WarningBanner variant="info" title="No invoice to pay yet">
              Billing did not create an invoice for this sale, so payment has to be taken later.
            </WarningBanner>
          )
        )}

        <div className="flex flex-wrap gap-2">
          {payable && <Button onClick={() => setPaying(true)}>Record payment</Button>}
          <Link to={profile} className={buttonVariants({ variant: 'secondary' })}>
            {payable ? 'Pay later' : 'Open member'}
          </Link>
          <Button variant="tertiary" onClick={onSellAnother}>
            Sell another
          </Button>
        </div>
      </CardBody>

      {sale.invoiceId && (
        <RecordPaymentDialog
          open={paying}
          onClose={() => setPaying(false)}
          memberId={sale.member.id}
          invoiceIds={[sale.invoiceId]}
          onSuccess={() => {
            setPaying(false);
            navigate(profile);
          }}
        />
      )}
    </Card>
  );
}
