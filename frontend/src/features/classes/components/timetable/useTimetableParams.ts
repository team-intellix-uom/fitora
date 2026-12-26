import { useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

import { useBranch } from '@/lib/branch';

import { addDays, isBusinessDate, startOfWeek, todayBusinessDate } from '../../lib/dates';

export const TIMETABLE_FILTERS = ['type', 'instructor', 'room'] as const;
export type TimetableFilter = (typeof TIMETABLE_FILTERS)[number];

/** Week (any date in it) and filters of the timetable, kept in the URL. */
export function useTimetableParams() {
  const { selectedBranchId } = useBranch();
  const [params, setParams] = useSearchParams();

  const requested = params.get('week');
  const currentMonday = startOfWeek(todayBusinessDate());
  const monday = isBusinessDate(requested) ? startOfWeek(requested) : currentMonday;

  const patch = useCallback(
    (values: Record<string, string | undefined>) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(values)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  // Rooms belong to a branch: a room filter means nothing after switching.
  const branchRef = useRef(selectedBranchId);
  useEffect(() => {
    if (branchRef.current === selectedBranchId) return;
    branchRef.current = selectedBranchId;
    patch({ room: undefined });
  }, [selectedBranchId, patch]);

  const filters = Object.fromEntries(
    TIMETABLE_FILTERS.map((key) => [key, params.get(key) ?? '']),
  ) as Record<TimetableFilter, string>;

  /** Shows the week that contains `date`. */
  const showWeekOf = (date: string) => {
    const target = startOfWeek(date);
    patch({ week: target === currentMonday ? undefined : target });
  };

  return {
    monday,
    isCurrentWeek: monday === currentMonday,
    showWeekOf,
    previousWeek: () => showWeekOf(addDays(monday, -7)),
    nextWeek: () => showWeekOf(addDays(monday, 7)),
    thisWeek: () => showWeekOf(currentMonday),
    filters,
    filtered: TIMETABLE_FILTERS.some((key) => !!filters[key]),
    setFilter: (key: TimetableFilter, value: string) => patch({ [key]: value }),
    clearFilters: () => patch({ type: undefined, instructor: undefined, room: undefined }),
  };
}

export type TimetableParams = ReturnType<typeof useTimetableParams>;
