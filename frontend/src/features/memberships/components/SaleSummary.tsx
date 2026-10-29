import type { ReactNode } from 'react';

import { Card, CardBody, CardHeader } from '@/components/ui';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { formatDate } from '@/lib/utils/date';
import { formatLKR } from '@/lib/utils/format';

import { usePricePreviewQuery } from '../api';
import { formatDuration, isBusinessDate, termEndDate } from '../lib/dates';
import { computePricing } from '../lib/pricing';
import type { MemberRef, MembershipPlan } from '../types';

export interface SaleSummaryProps {
  member: MemberRef | null;
  plan: MembershipPlan | null;
  branchName: string | null;
  startDate: string;
  discountPercent: number;
  /** False while the discount field is invalid: totals are not shown. */
  discountValid: boolean;
  /** Confirm button and errors. */
  children?: ReactNode;
}

/**
 * Live sale summary (docs/api/memberships.md#price-maths). The local calculation
 * shows at once; the server's price preview replaces it when it arrives. Both use
 * HALF_UP in cents, so they agree.
 */
export function SaleSummary({
  member,
  plan,
  branchName,
  startDate,
  discountPercent,
  discountValid,
  children,
}: SaleSummaryProps) {
  const debouncedDiscount = useDebounce(discountPercent, 300);
  const preview = usePricePreviewQuery(
    plan?.id ?? null,
    debouncedDiscount,
    discountValid && debouncedDiscount === discountPercent,
  );

  const pricing =
    plan && discountValid
      ? preview.data?.planId === plan.id && preview.data.discountPercent === discountPercent
        ? preview.data
        : computePricing({
            planId: plan.id,
            price: plan.price,
            taxRatePercent: plan.taxRatePercent,
            discountPercent,
          })
      : null;

  const endDate =
    plan && isBusinessDate(startDate)
      ? termEndDate(startDate, plan.durationValue, plan.durationUnit)
      : null;

  const rows: [string, ReactNode][] = [
    ['Member', member ? `${member.fullName} · ${member.memberNumber}` : '—'],
    [
      'Plan',
      plan ? `${plan.name} (${formatDuration(plan.durationValue, plan.durationUnit)})` : '—',
    ],
    ['Branch', branchName ?? '—'],
    ['Starts', isBusinessDate(startDate) ? formatDate(startDate) : '—'],
    ['Ends', endDate ? formatDate(endDate) : '—'],
  ];

  return (
    <Card role="region" className="lg:sticky lg:top-6" aria-labelledby="sale-summary-title">
      <CardHeader title={<span id="sale-summary-title">Summary</span>} />
      <CardBody className="flex flex-col gap-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {rows.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="text-muted">{term}</dt>
              <dd className="text-right text-carbon-900">{value}</dd>
            </div>
          ))}
        </dl>

        <dl
          aria-label="Price"
          aria-live="polite"
          className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 border-t border-border pt-4 text-sm"
        >
          {pricing ? (
            <>
              <dt className="text-muted">Subtotal</dt>
              <dd className="text-right">{formatLKR(pricing.subtotal)}</dd>
              <dt className="text-muted">Discount ({pricing.discountPercent}%)</dt>
              <dd className="text-right">−{formatLKR(pricing.discountAmount)}</dd>
              <dt className="text-muted">Tax ({pricing.taxRatePercent}%)</dt>
              <dd className="text-right">{formatLKR(pricing.taxAmount)}</dd>
              <dt className="text-base font-semibold text-carbon-900">Total</dt>
              <dd className="text-right text-base font-semibold text-carbon-900">
                {formatLKR(pricing.total)}
              </dd>
            </>
          ) : (
            <>
              <dt className="text-muted">Total</dt>
              <dd className="text-right text-muted">
                {plan ? 'Fix the discount to see the total' : 'Choose a plan'}
              </dd>
            </>
          )}
        </dl>

        {children}
      </CardBody>
    </Card>
  );
}
