import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageParams, PageResponse } from '@/lib/api/types';
import { qk, type ListParams } from '@/lib/query/queryKeys';

import type { MyDashboard, MyVisit } from './types';

// CONTRACT: paths and shapes follow docs/api/portal.md.

// 1. plain request functions (no React)

export async function getMyDashboard(): Promise<MyDashboard> {
  const { data } = await apiClient.get<MyDashboard>('/me/dashboard');
  return data;
}

export async function listMyVisits(params: PageParams): Promise<PageResponse<MyVisit>> {
  const { data } = await apiClient.get<PageResponse<MyVisit>>('/me/attendance', { params });
  return data;
}

// 2. query keys

const keys = {
  dashboard: [...qk.portal.all, 'dashboard'] as const,
  visits: (params: ListParams) => [...qk.portal.all, 'visits', params] as const,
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

export function useMyVisitsQuery(params: PageParams) {
  return useQuery({
    queryKey: keys.visits({ ...params }),
    queryFn: () => listMyVisits(params),
    placeholderData: keepPreviousData,
    // The page renders its own error state.
    meta: { silent: true },
  });
}
