import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

const PAGE_PARAM = 'page';

/**
 * List filters + paging kept in the URL (ADR: URL-worthy UI state lives in
 * search params). Changing a filter resets to the first page.
 * Copy of the auth feature's hook. TODO(ui): use a shared one once @/lib has it.
 */
export function useFilterParams<K extends string>(keys: readonly K[]) {
  const [params, setParams] = useSearchParams();

  const filters = Object.fromEntries(
    keys.map((key) => [key, params.get(key) ?? undefined]),
  ) as Partial<Record<K, string>>;
  const page = Math.max(0, Number(params.get(PAGE_PARAM) ?? 0) || 0);

  const setFilter = useCallback(
    (key: K, value: string | undefined) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set(key, value);
          else next.delete(key);
          next.delete(PAGE_PARAM);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const setPage = useCallback(
    (nextPage: number) => {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        if (nextPage > 0) next.set(PAGE_PARAM, String(nextPage));
        else next.delete(PAGE_PARAM);
        return next;
      });
    },
    [setParams],
  );

  const clearFilters = useCallback(() => setParams({}, { replace: true }), [setParams]);

  const hasFilters = keys.some((key) => !!filters[key]);

  return { filters, page, setFilter, setPage, clearFilters, hasFilters };
}
