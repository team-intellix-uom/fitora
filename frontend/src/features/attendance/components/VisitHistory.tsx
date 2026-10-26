import { useEffect, useState } from 'react';

import { Button, FormField, Input } from '@/components/ui';
import { useDebounce } from '@/lib/hooks/useDebounce';

import { useVisitsQuery } from '../api';
import {
  CHECK_IN_METHODS,
  VISIT_STATUSES,
  type CheckInMethod,
  type VisitFilters,
  type VisitStatus,
} from '../types';
import { useFilterParams } from '../useFilterParams';

import { Select } from './Select';
import { METHOD_LABEL, VisitTable } from './VisitTable';

export const HISTORY_FILTER_KEYS = ['from', 'to', 'search', 'method', 'status'] as const;
const PAGE_SIZE = 20;

const STATUS_LABEL: Record<VisitStatus, string> = { IN: 'In the gym', OUT: 'Checked out' };

const isMethod = (v: string | undefined): v is CheckInMethod =>
  (CHECK_IN_METHODS as readonly (string | undefined)[]).includes(v);
const isStatus = (v: string | undefined): v is VisitStatus =>
  (VISIT_STATUSES as readonly (string | undefined)[]).includes(v);

/** Current history filters from the URL, validated (also used by the CSV export). */
export function useHistoryFilters() {
  const params = useFilterParams(HISTORY_FILTER_KEYS);
  const { from, to, search, method, status } = params.filters;
  const rangeInvalid = !!from && !!to && from > to;
  const filters: VisitFilters = {
    from,
    // An impossible range would just return 400; ignore `to` until fixed.
    to: rangeInvalid ? undefined : to,
    search,
    method: isMethod(method) ? method : undefined,
    status: isStatus(status) ? status : undefined,
  };
  return { ...params, filters, raw: params.filters, rangeInvalid };
}

export function VisitHistory() {
  const { filters, raw, rangeInvalid, page, setFilter, setPage, clearFilters, hasFilters } =
    useHistoryFilters();

  // Search box: type freely, push to the URL once typing pauses.
  const [search, setSearch] = useState(raw.search ?? '');
  const debouncedSearch = useDebounce(search.trim(), 300);
  useEffect(() => {
    if (debouncedSearch !== (raw.search ?? '')) setFilter('search', debouncedSearch);
  }, [debouncedSearch, raw.search, setFilter]);

  const visits = useVisitsQuery({ page, size: PAGE_SIZE, ...filters });

  return (
    <>
      <div
        role="search"
        aria-label="Filter attendance"
        className="mb-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]"
      >
        <FormField label="Search">
          <Input
            type="search"
            placeholder="Name, MEM- number or phone"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </FormField>
        <FormField label="From">
          <Input
            type="date"
            value={raw.from ?? ''}
            max={raw.to}
            onChange={(e) => setFilter('from', e.target.value)}
          />
        </FormField>
        <FormField label="To" error={rangeInvalid ? "'To' must be on or after 'From'" : undefined}>
          <Input
            type="date"
            value={raw.to ?? ''}
            min={raw.from}
            onChange={(e) => setFilter('to', e.target.value)}
          />
        </FormField>
        <FormField label="Method">
          <Select value={raw.method ?? ''} onChange={(e) => setFilter('method', e.target.value)}>
            <option value="">All methods</option>
            {CHECK_IN_METHODS.map((m) => (
              <option key={m} value={m}>
                {METHOD_LABEL[m]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Status">
          <Select value={raw.status ?? ''} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">All visits</option>
            {VISIT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </FormField>
        {hasFilters && (
          <Button
            variant="tertiary"
            onClick={() => {
              setSearch('');
              clearFilters();
            }}
          >
            Clear filters
          </Button>
        )}
      </div>

      <VisitTable
        caption="Attendance history"
        page={visits.data}
        isLoading={visits.isPending}
        isError={visits.isError}
        onRetry={() => void visits.refetch()}
        onPageChange={setPage}
        emptyTitle={hasFilters ? 'No visits match these filters' : 'No visits recorded yet'}
        emptyDescription={hasFilters ? 'Try a wider date range or clear the filters.' : undefined}
      />
    </>
  );
}
