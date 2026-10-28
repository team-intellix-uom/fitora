import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

import type { UUID } from '@/lib/api/types';

import { addDays, colomboToday, isIsoDate, startOfMonth } from './dates';
import type { DashboardFilters } from './types';

export const DATE_RANGES = ['today', '7d', 'month', 'custom'] as const;

export type DateRangePreset = (typeof DATE_RANGES)[number];

export const DATE_RANGE_LABEL: Record<DateRangePreset, string> = {
  today: 'Today',
  '7d': 'Last 7 days',
  month: 'This month',
  custom: 'Custom',
};

export const DEFAULT_DATE_RANGE: Exclude<DateRangePreset, 'custom'> = 'month';

const RANGE_PARAM = 'range';
const FROM_PARAM = 'from';
const TO_PARAM = 'to';
const BRANCH_PARAM = 'branchId';

const isPreset = (value: string | null): value is DateRangePreset =>
  (DATE_RANGES as readonly (string | null)[]).includes(value);

/** A preset's `from`/`to` in Asia/Colombo, both included. */
export function presetRange(preset: Exclude<DateRangePreset, 'custom'>, now = new Date()) {
  const today = colomboToday(now);
  if (preset === 'today') return { from: today, to: today };
  if (preset === '7d') return { from: addDays(today, -6), to: today };
  return { from: startOfMonth(today), to: today };
}

/**
 * Dashboard filters kept in the URL (`?range=7d&branchId=…`, or
 * `?range=custom&from=…&to=…`) so a refresh keeps them. Missing or invalid
 * values fall back to "This month" and all branches.
 */
export function useDashboardFilters() {
  const [params, setParams] = useSearchParams();

  const rawRange = params.get(RANGE_PARAM);
  const range: DateRangePreset = isPreset(rawRange) ? rawRange : DEFAULT_DATE_RANGE;
  const customFrom = params.get(FROM_PARAM) ?? '';
  const customTo = params.get(TO_PARAM) ?? '';
  const branchId: UUID | undefined = params.get(BRANCH_PARAM) || undefined;

  const customInvalid = isIsoDate(customFrom) && isIsoDate(customTo) && customFrom > customTo;

  let dates: Pick<DashboardFilters, 'from' | 'to'>;
  if (range === 'custom') {
    dates = {
      from: isIsoDate(customFrom) ? customFrom : undefined,
      // An impossible range would just return 400; ignore `to` until fixed.
      to: isIsoDate(customTo) && !customInvalid ? customTo : undefined,
    };
  } else {
    dates = presetRange(range);
  }
  const filters: DashboardFilters = { ...dates, branchId };

  const update = useCallback(
    (change: (next: URLSearchParams) => void) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          change(next);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const setRange = useCallback(
    (preset: DateRangePreset) =>
      update((next) => {
        const current = next.get(RANGE_PARAM);
        next.set(RANGE_PARAM, preset);
        if (preset !== 'custom') {
          next.delete(FROM_PARAM);
          next.delete(TO_PARAM);
          return;
        }
        // Start the custom dates from the preset that was showing.
        if (!next.get(FROM_PARAM) && !next.get(TO_PARAM)) {
          const shown = isPreset(current) && current !== 'custom' ? current : DEFAULT_DATE_RANGE;
          const { from, to } = presetRange(shown);
          next.set(FROM_PARAM, from);
          next.set(TO_PARAM, to);
        }
      }),
    [update],
  );

  const setCustomDate = useCallback(
    (which: 'from' | 'to', value: string) =>
      update((next) => {
        next.set(RANGE_PARAM, 'custom');
        const key = which === 'from' ? FROM_PARAM : TO_PARAM;
        if (value) next.set(key, value);
        else next.delete(key);
      }),
    [update],
  );

  const setBranch = useCallback(
    (id: UUID | undefined) =>
      update((next) => {
        if (id) next.set(BRANCH_PARAM, id);
        else next.delete(BRANCH_PARAM);
      }),
    [update],
  );

  return {
    filters,
    range,
    custom: { from: customFrom, to: customTo, invalid: customInvalid },
    setRange,
    setCustomDate,
    setBranch,
  };
}
