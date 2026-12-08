import type { UUID } from '@/lib/api/types';

import type { InvoiceSummary } from '../types';

import { fromCents, sumMoney, toCents } from './money';

export interface Allocation {
  invoiceId: UUID;
  amount: number;
}

type Allocatable = Pick<InvoiceSummary, 'id' | 'balanceDue'>;

/** Σ balanceDue of the invoices. */
export function totalBalance(invoices: readonly Allocatable[]): number {
  return sumMoney(invoices.map((i) => i.balanceDue));
}

/**
 * Spread `amount` over the invoices in the given order (pass them oldest due first,
 * as GET /members/{id}/invoices?open=true returns them), each capped at its
 * balanceDue. Invoices that receive nothing are left out. Any amount above the
 * total balance is not allocated (the form blocks overpayment).
 */
export function allocatePayment(invoices: readonly Allocatable[], amount: number): Allocation[] {
  let remaining = Math.max(0, toCents(amount));
  const allocations: Allocation[] = [];
  for (const invoice of invoices) {
    if (remaining === 0) break;
    const applied = Math.min(remaining, toCents(invoice.balanceDue));
    if (applied <= 0) continue;
    allocations.push({ invoiceId: invoice.id, amount: fromCents(applied) });
    remaining -= applied;
  }
  return allocations;
}
