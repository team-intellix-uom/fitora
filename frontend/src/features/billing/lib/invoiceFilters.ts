import { INVOICE_SOURCES, INVOICE_STATUSES, type InvoiceListParams } from '../types';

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

const isOneOf = <T extends string>(values: readonly T[], value: string | null): value is T =>
  value !== null && (values as readonly string[]).includes(value);

const isBusinessDate = (value: string | null): value is string =>
  value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value);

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
  if (isBusinessDate(from)) params.from = from;
  const to = sp.get('to');
  if (isBusinessDate(to)) params.to = to;
  const branchId = sp.get('branchId');
  if (branchId) params.branchId = branchId;
  return params;
}

export function readPage(sp: URLSearchParams): number {
  const page = Number(sp.get('page'));
  return Number.isInteger(page) && page > 0 ? page : 0;
}

/**
 * Set (or clear, with null/'') filters. Changing any filter goes back to the
 * first page, since the old page number may no longer exist.
 */
export function withFilters(
  sp: URLSearchParams,
  changes: Partial<Record<InvoiceFilterKey, string | null>>,
): URLSearchParams {
  const next = new URLSearchParams(sp);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  next.delete('page');
  return next;
}

export function withPage(sp: URLSearchParams, page: number): URLSearchParams {
  const next = new URLSearchParams(sp);
  if (page > 0) next.set('page', String(page));
  else next.delete('page');
  return next;
}

export function hasActiveFilters(sp: URLSearchParams): boolean {
  return INVOICE_FILTER_KEYS.some((key) => sp.has(key));
}

export function clearFilters(sp: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(sp);
  INVOICE_FILTER_KEYS.forEach((key) => next.delete(key));
  next.delete('page');
  return next;
}
