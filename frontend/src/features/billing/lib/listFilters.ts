/**
 * URL-backed list filters shared by the billing list pages (invoices, payments).
 * Filters live in the URL so Back from a detail page keeps them.
 */

export const isOneOf = <T extends string>(values: readonly T[], value: string | null): value is T =>
  value !== null && (values as readonly string[]).includes(value);

export const isDateParam = (value: string | null): value is string =>
  value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value);

export function readPage(sp: URLSearchParams): number {
  const page = Number(sp.get('page'));
  return Number.isInteger(page) && page > 0 ? page : 0;
}

/**
 * Set (or clear, with null/'') filters. Changing any filter goes back to the
 * first page, since the old page number may no longer exist.
 */
export function withFilters<K extends string>(
  sp: URLSearchParams,
  changes: Partial<Record<K, string | null>>,
): URLSearchParams {
  const next = new URLSearchParams(sp);
  for (const [key, value] of Object.entries<string | null | undefined>(changes)) {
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

export function hasAnyFilter(sp: URLSearchParams, keys: readonly string[]): boolean {
  return keys.some((key) => sp.has(key));
}

export function withoutFilters(sp: URLSearchParams, keys: readonly string[]): URLSearchParams {
  const next = new URLSearchParams(sp);
  keys.forEach((key) => next.delete(key));
  next.delete('page');
  return next;
}
