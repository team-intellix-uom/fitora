import type { ReactNode } from 'react';

import { Card, CardBody, CardHeader } from '@/components/ui';
import { formatDate } from '@/lib/utils/date';
import { formatLKR } from '@/lib/utils/format';

import { sessionsLabel } from '../labels';
import { packagePricing, validUntilOf } from '../lib/rules';
import { isBusinessDate } from '../lib/time';
import type { MemberRef, PtPackage } from '../types';

export interface PtSaleSummaryProps {
  member: MemberRef | null;
  pkg: PtPackage | null;
  branchName: string | null;
  validFrom: string;
  /** Confirm button. */
  children?: ReactNode;
}

/**
 * Live sale summary (docs/api/training.md#package-maths). There is no price
 * preview endpoint; lib/rules works in cents with HALF_UP like the backend.
 */
export function PtSaleSummary({
  member,
  pkg,
  branchName,
  validFrom,
  children,
}: PtSaleSummaryProps) {
  const pricing = pkg ? packagePricing(pkg.price, pkg.taxRatePercent) : null;
  const validDate = isBusinessDate(validFrom);
  const validUntil = pkg && validDate ? validUntilOf(validFrom, pkg.validityDays) : null;

  const rows: [string, ReactNode][] = [
    ['Member', member ? `${member.fullName} · ${member.memberNumber}` : '—'],
    ['Package', pkg?.name ?? '—'],
    ['Sessions', pkg ? sessionsLabel(pkg.sessionCount, pkg.sessionDurationMinutes) : '—'],
    ['Branch', branchName ?? '—'],
    ['Valid from', validDate ? formatDate(validFrom) : '—'],
    ['Valid until', validUntil ? formatDate(validUntil) : '—'],
  ];

  return (
    <Card role="region" className="lg:sticky lg:top-6" aria-labelledby="pt-sale-summary-title">
      <CardHeader title={<span id="pt-sale-summary-title">Summary</span>} />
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
          {pkg && pricing ? (
            <>
              <dt className="text-muted">Subtotal</dt>
              <dd className="text-right">{formatLKR(pricing.subtotal)}</dd>
              <dt className="text-muted">Tax ({pkg.taxRatePercent}%)</dt>
              <dd className="text-right">{formatLKR(pricing.taxAmount)}</dd>
              <dt className="text-base font-semibold text-carbon-900">Total</dt>
              <dd className="text-right text-base font-semibold text-carbon-900">
                {formatLKR(pricing.total)}
              </dd>
            </>
          ) : (
            <>
              <dt className="text-muted">Total</dt>
              <dd className="text-right text-muted">No package yet</dd>
            </>
          )}
        </dl>

        {children}
      </CardBody>
    </Card>
  );
}
