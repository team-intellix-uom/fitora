import { PAYMENT_METHODS, type PaymentListParams } from '../types';

import {
  hasAnyFilter,
  isDateParam,
  isOneOf,
  readPage,
  withFilters as withListFilters,
  withoutFilters,
} from './listFilters';

/**
 * Payment list filters, kept in the URL like the invoice ones.
 * `memberName` is display-only (the picker's label); it is never sent to the API.
 * `from`/`to` are business dates of `paidAt` (docs/api/billing.md#get-payments).
 */
export const PAYMENT_FILTER_KEYS = [
  'search',
  'method',
  'memberId',
  'memberName',
  'from',
  'to',
  'branchId',
] as const;
export type PaymentFilterKey = (typeof PAYMENT_FILTER_KEYS)[number];

export const PAYMENT_PAGE_SIZE = 20;

/** URL -> GET /payments params. Unknown or malformed values are dropped. */
export function toPaymentListParams(sp: URLSearchParams): PaymentListParams {
  const params: PaymentListParams = { page: readPage(sp), size: PAYMENT_PAGE_SIZE };
  const search = sp.get('search')?.trim();
  if (search) params.search = search;
  const method = sp.get('method');
  if (isOneOf(PAYMENT_METHODS, method)) params.method = method;
  const memberId = sp.get('memberId');
  if (memberId) params.memberId = memberId;
  const from = sp.get('from');
  if (isDateParam(from)) params.from = from;
  const to = sp.get('to');
  if (isDateParam(to)) params.to = to;
  const branchId = sp.get('branchId');
  if (branchId) params.branchId = branchId;
  return params;
}

/** Changing any filter goes back to the first page. */
export function withPaymentFilters(
  sp: URLSearchParams,
  changes: Partial<Record<PaymentFilterKey, string | null>>,
): URLSearchParams {
  return withListFilters(sp, changes);
}

export function hasActivePaymentFilters(sp: URLSearchParams): boolean {
  return hasAnyFilter(sp, PAYMENT_FILTER_KEYS);
}

export function clearPaymentFilters(sp: URLSearchParams): URLSearchParams {
  return withoutFilters(sp, PAYMENT_FILTER_KEYS);
}
