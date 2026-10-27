import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import { qk } from '@/lib/query/queryKeys';

import type { DashboardFilters, DashboardResponse, DashboardRole } from './types';

// CONTRACT: GET /api/v1/dashboards/{role}?from&to&branchId (shared metrics contract).

// 1. plain request functions (no React)

export async function getDashboard(
  role: DashboardRole,
  filters: DashboardFilters = {},
): Promise<DashboardResponse> {
  const { from, to, branchId } = filters;
  const { data } = await apiClient.get<DashboardResponse>(`/dashboards/${role}`, {
    // axios leaves out undefined params, so "all branches" sends no branchId.
    params: { from, to, branchId },
  });
  return data;
}

// 2. query keys (under qk.reporting so one invalidation refreshes everything)

export const dashboardKeys = {
  all: qk.reporting.all,
  dashboard: (role: DashboardRole, filters: DashboardFilters) =>
    [...qk.reporting.all, 'dashboard', role, filters] as const,
};

// 3. hooks

/** One role's dashboard numbers for the given range and branch. */
export function useDashboard(role: DashboardRole, filters: DashboardFilters = {}) {
  const { from, to, branchId } = filters;
  // Only the three params go into the key, so equal filters share one cache entry.
  const params: DashboardFilters = { from, to, branchId };
  return useQuery({
    queryKey: dashboardKeys.dashboard(role, params),
    queryFn: () => getDashboard(role, params),
    // Keep the old numbers on screen while a new filter loads.
    placeholderData: keepPreviousData,
  });
}
