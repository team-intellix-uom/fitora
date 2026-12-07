import type { UUID } from '@/lib/api/types';

import type { PricePreview } from '../types';

/**
 * Membership price maths (docs/api/memberships.md#price-maths), shared by the live
 * sale summary and mocks.ts so both always agree. Runs in integer cents and basis
 * points, so HALF_UP rounding is exact; the API boundary uses LKR numbers.
 */

type Cents = number;

/** LKR or percent with up to 2 decimals -> hundredths. Non-finite (an empty field) is 0. */
function toHundredths(value: number): number {
  if (!Number.isFinite(value)) return 0;
  // toFixed first strips float noise such as 0.29 * 100 = 28.999999999999996.
  const scaled = Number((Math.abs(value) * 100).toFixed(4));
  return Math.sign(value) * Math.round(scaled);
}

const fromCents = (cents: Cents) => cents / 100;

/** numerator / denominator rounded HALF_UP (away from zero on .5). */
function divideHalfUp(numerator: number, denominator: number): number {
  const sign = Math.sign(numerator) * Math.sign(denominator);
  const n = Math.abs(numerator);
  const d = Math.abs(denominator);
  return sign * Math.floor((2 * n + d) / (2 * d));
}

/** `percent`% of `cents`, rounded HALF_UP to the cent. */
function percentOf(cents: Cents, percent: number): Cents {
  return divideHalfUp(cents * toHundredths(percent), 10_000);
}

export interface PricingInput {
  planId: UUID;
  price: number;
  taxRatePercent: number;
  discountPercent: number;
}

export function computePricing({
  planId,
  price,
  taxRatePercent,
  discountPercent,
}: PricingInput): PricePreview {
  const subtotal = toHundredths(price);
  const discount = percentOf(subtotal, discountPercent);
  const taxable = subtotal - discount;
  const tax = percentOf(taxable, taxRatePercent);
  return {
    planId,
    discountPercent,
    subtotal: fromCents(subtotal),
    discountAmount: fromCents(discount),
    taxableAmount: fromCents(taxable),
    taxRatePercent,
    taxAmount: fromCents(tax),
    total: fromCents(taxable + tax),
  };
}

/** True when `value` has at most 2 decimals. */
export function hasTwoDecimals(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}
