import { useQuery } from '@tanstack/react-query';

import { qk } from '@/lib/query/queryKeys';

import { apiClient } from './client';

export interface HealthResponse {
  status: string;
}

export async function getHealth(): Promise<HealthResponse> {
  const { data } = await apiClient.get<HealthResponse>('/health');
  return data;
}

/** Proves the API layer works end to end. Silent: the UI renders its own status. */
export function useHealthQuery() {
  return useQuery({
    queryKey: qk.health,
    queryFn: getHealth,
    retry: false,
    staleTime: 60_000,
    meta: { silent: true },
  });
}
