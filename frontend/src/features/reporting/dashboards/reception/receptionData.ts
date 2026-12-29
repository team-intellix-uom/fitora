import { useQueryClient } from '@tanstack/react-query';

import type { UUID } from '@/lib/api/types';
import { useAuth, type AuthUser } from '@/lib/auth';
import { useBranch } from '@/lib/branch';

import { dashboardKeys, useDashboard } from '../../api';
import type { DashboardFilters, DashboardResponse } from '../../types';
import { useDashboardFilters } from '../../useDashboardFilters';

/** The reception KPIs, in display order (class_bookings_today is left out). */
export const RECEPTION_KPI_KEYS = [
  'checkins_today',
  'occupancy_now',
  'visits_period',
  'expiring_7d',
  'followups_due',
] as const;

export type ReceptionKpiKey = (typeof RECEPTION_KPI_KEYS)[number];

/** The response with only the metrics in `keys`, in that order (series and warnings kept). */
export function pickMetrics(
  data: DashboardResponse | undefined,
  keys: readonly string[],
): DashboardResponse | undefined {
  if (!data) return undefined;
  const metrics = keys.flatMap((key) => data.metrics.filter((m) => m.key === key));
  return { ...data, metrics };
}

/**
 * The branch the reception dashboard shows: the selected (X-Branch-Id) branch when it is one
 * of the user's branches, else the user's first branch. A receptionist never sees another
 * branch. Undefined only for a user without a branch list (all branches).
 */
export function receptionBranchId(
  user: Pick<AuthUser, 'branchIds'> | null | undefined,
  selectedBranchId: UUID | null,
): UUID | undefined {
  const own = user?.branchIds ?? [];
  if (!own.length) return selectedBranchId ?? undefined;
  return selectedBranchId && own.includes(selectedBranchId) ? selectedBranchId : own[0];
}

/**
 * GET /dashboards/reception for the URL's date range and the user's own branch
 * (a `branchId` in the URL is ignored). `refresh` marks it stale and refetches it, e.g. after
 * a check-in or check-out changes the numbers.
 */
export function useReceptionDashboard() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { selectedBranchId } = useBranch();
  const { filters: urlFilters } = useDashboardFilters();

  const filters: DashboardFilters = {
    from: urlFilters.from,
    to: urlFilters.to,
    branchId: receptionBranchId(user, selectedBranchId),
  };
  const refresh = () =>
    void qc.invalidateQueries({ queryKey: dashboardKeys.dashboard('reception', filters) });
  return { filters, refresh, ...useDashboard('reception', filters) };
}
