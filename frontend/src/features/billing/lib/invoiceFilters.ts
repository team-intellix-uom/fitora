import { INVOICE_SOURCES, INVOICE_STATUSES, type InvoiceListParams } from '../types';

import {
  hasAnyFilter,
  isDateParam,
  isOneOf,
  readPage,
  withFilters as withListFilters,
  withoutFilters,
} from './listFilters';

export { readPage, withPage } from './listFilters';

/**
 * Invoice list filters live in the URL so Back from a detail page keeps them.
 * `memberName` is display-only (the picker's label); it is never sent to the API.
 */
export const INVOICE_FILTER_KEYS = [
  'search',
  'status',
  'source',
  'memberId',
  'memberName',
  'from',
  'to',
  'branchId',
] as const;
export type InvoiceFilterKey = (typeof INVOICE_FILTER_KEYS)[number];

export const INVOICE_PAGE_SIZE = 20;

/** URL -> GET /invoices params. Unknown or malformed values are dropped. */
export function toInvoiceListParams(sp: URLSearchParams): InvoiceListParams {
  const params: InvoiceListParams = { page: readPage(sp), size: INVOICE_PAGE_SIZE };
  const search = sp.get('search')?.trim();
  if (search) params.search = search;
  const status = sp.get('status');
  if (isOneOf(INVOICE_STATUSES, status)) params.status = status;
  const source = sp.get('source');
  if (isOneOf(INVOICE_SOURCES, source)) params.source = source;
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
export function withFilters(
  sp: URLSearchParams,
  changes: Partial<Record<InvoiceFilterKey, string | null>>,
): URLSearchParams {
  return withListFilters(sp, changes);
}

export function hasActiveFilters(sp: URLSearchParams): boolean {
  return hasAnyFilter(sp, INVOICE_FILTER_KEYS);
}

export function clearFilters(sp: URLSearchParams): URLSearchParams {
  return withoutFilters(sp, INVOICE_FILTER_KEYS);
}
