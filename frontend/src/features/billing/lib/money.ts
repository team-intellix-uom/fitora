import type { DiscountType } from '../types';

/**
 * Invoice money maths, shared by the UI (live totals) and mocks.ts so both always
 * agree with docs/api/billing.md#invoice-maths. Everything runs in integer cents
 * and percentages in basis points, so HALF_UP rounding is exact (no float drift).
 * The API boundary uses JSON numbers with 2 decimals (LKR).
 */

/** Amount in cents (LKR × 100). */
export type Cents = number;

/** LKR -> cents. Non-finite input (an empty form field) counts as 0. */
export function toCents(amount: number): Cents {
  if (!Number.isFinite(amount)) return 0;
  // toFixed first strips float noise such as 0.29 * 100 = 28.999999999999996.
  const scaled = Number((Math.abs(amount) * 100).toFixed(4));
  return Math.sign(amount) * Math.round(scaled);
}

export function fromCents(cents: Cents): number {
  return cents / 100;
}

/** Percent with up to 2 decimals -> basis points (15 -> 1500, 12.5 -> 1250). */
export function toBasisPoints(percent: number): number {
  return toCents(percent);
}

/** numerator / denominator rounded HALF_UP (away from zero on .5). */
export function divideHalfUp(numerator: number, denominator: number): number {
  const sign = Math.sign(numerator) * Math.sign(denominator);
  const n = Math.abs(numerator);
  const d = Math.abs(denominator);
  return sign * Math.floor((2 * n + d) / (2 * d));
}

/** `percent`% of `cents`, rounded HALF_UP to the cent. */
export function percentOf(cents: Cents, percent: number): Cents {
  return divideHalfUp(cents * toBasisPoints(percent), 10_000);
}

/** Round an LKR amount HALF_UP to 2 decimals. */
export function roundMoney(amount: number): number {
  return fromCents(toCents(amount));
}

/** Exact sum of LKR amounts. */
export function sumMoney(amounts: readonly number[]): number {
  return fromCents(amounts.reduce<Cents>((total, a) => total + toCents(a), 0));
}

/** Exact a − b of LKR amounts. */
export function subtractMoney(a: number, b: number): number {
  return fromCents(toCents(a) - toCents(b));
}

// ---------------------------------------------------------------------------
// Invoice lines
// ---------------------------------------------------------------------------

export interface LineInput {
  quantity: number;
  unitPrice: number;
  discountType: DiscountType;
  discountValue: number;
  /** Percent. */
  taxRate: number;
}

export interface LineAmounts {
  lineSubtotal: number;
  discountAmount: number;
  lineTax: number;
  lineTotal: number;
}

export interface InvoiceTotals {
  lines: LineAmounts[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
}

interface LineCents {
  subtotal: Cents;
  discount: Cents;
  tax: Cents;
  total: Cents;
}

function lineCents(line: LineInput): LineCents {
  const quantity = Number.isFinite(line.quantity) ? Math.trunc(line.quantity) : 0;
  const subtotal = toCents(line.unitPrice) * quantity;
  const discount =
    line.discountType === 'PERCENT'
      ? percentOf(subtotal, line.discountValue)
      : toCents(line.discountValue);
  // Tax is on the discounted amount.
  const tax = percentOf(subtotal - discount, line.taxRate);
  return { subtotal, discount, tax, total: subtotal - discount + tax };
}

/**
 * subtotal = Σ quantity × unitPrice; discountAmount = AMOUNT value, or PERCENT of the
 * line subtotal (HALF_UP); lineTax = (subtotal − discount) × taxRate (HALF_UP).
 */
export function computeLine(line: LineInput): LineAmounts {
  const c = lineCents(line);
  return {
    lineSubtotal: fromCents(c.subtotal),
    discountAmount: fromCents(c.discount),
    lineTax: fromCents(c.tax),
    lineTotal: fromCents(c.total),
  };
}

export function computeTotals(lines: readonly LineInput[]): InvoiceTotals {
  const cents = lines.map(lineCents);
  const sum = (pick: (c: LineCents) => Cents) => fromCents(cents.reduce((t, c) => t + pick(c), 0));
  return {
    lines: lines.map(computeLine),
    subtotal: sum((c) => c.subtotal),
    discountTotal: sum((c) => c.discount),
    taxTotal: sum((c) => c.tax),
    total: sum((c) => c.total),
  };
}
