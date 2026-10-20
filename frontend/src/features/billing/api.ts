/**
 * Billing API: plain request functions + TanStack Query hooks.
 * Pattern: see docs/decisions/002-frontend-architecture.md and @/lib/api/health.ts.
 * CONTRACT: docs/api/billing.md.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import type { InvoiceSummary, Payment, RecordPaymentRequest } from './types';

/** Open invoices of one member are never paged in the UI; 100 is far above real counts. */
const OPEN_INVOICES_PAGE_SIZE = 100;

export const billingKeys = {
  memberOpenInvoices: (memberId: UUID) =>
    [...qk.billing.all, 'member-invoices', memberId, 'open'] as const,
};

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

/** ISSUED and PARTIALLY_PAID invoices of a member, oldest due date first. */
export async function getMemberOpenInvoices(memberId: UUID): Promise<InvoiceSummary[]> {
  const { data } = await apiClient.get<PageResponse<InvoiceSummary>>(
    `/members/${memberId}/invoices`,
    { params: { open: true, size: OPEN_INVOICES_PAGE_SIZE } },
  );
  return data.content;
}

/** Silent: callers render their own error state. */
export function useMemberOpenInvoicesQuery(memberId: UUID) {
  return useQuery({
    queryKey: billingKeys.memberOpenInvoices(memberId),
    queryFn: () => getMemberOpenInvoices(memberId),
    meta: { silent: true },
  });
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

/**
 * The same `idempotencyKey` must be sent on every retry of one payment attempt,
 * so a retried request is never applied twice.
 */
export async function recordPayment(
  body: RecordPaymentRequest,
  idempotencyKey: string,
): Promise<Payment> {
  const { data } = await apiClient.post<Payment>('/payments', body, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  return data;
}

/** Silent: the record-payment dialog shows its own errors. */
export function useRecordPaymentMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      body,
      idempotencyKey,
    }: {
      body: RecordPaymentRequest;
      idempotencyKey: string;
    }) => recordPayment(body, idempotencyKey),
    meta: { silent: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.billing.all }),
  });
}
