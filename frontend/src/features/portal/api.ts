import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import { qk } from '@/lib/query/queryKeys';

import type { MyDashboard } from './types';

// CONTRACT: paths and shapes follow docs/api/portal.md.

// 1. plain request functions (no React)

export async function getMyDashboard(): Promise<MyDashboard> {
  const { data } = await apiClient.get<MyDashboard>('/me/dashboard');
  return data;
}

// 2. query keys

const keys = {
  dashboard: [...qk.portal.all, 'dashboard'] as const,
};

// 3. hooks

export function useMyDashboardQuery() {
  return useQuery({
    queryKey: keys.dashboard,
    queryFn: getMyDashboard,
    // The page renders its own error state.
    meta: { silent: true },
  });
}
