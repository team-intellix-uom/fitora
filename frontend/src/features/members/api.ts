/**
 * Members API (docs/api/members.md): plain request functions + TanStack Query hooks.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageResponse } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import type { MemberSearchParams, MemberSummary } from './types';

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export async function searchMembers(params: MemberSearchParams) {
  const { data } = await apiClient.get<PageResponse<MemberSummary>>('/members', {
    params,
    // CONTRACT: repeatable params are sent as status=A&status=B (no brackets).
    paramsSerializer: { indexes: null },
  });
  return data;
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

export function useMembersQuery(params: MemberSearchParams) {
  return useQuery({
    queryKey: qk.members.list({ ...params }),
    queryFn: () => searchMembers(params),
    // Keep the old page on screen while the next search/page loads.
    placeholderData: keepPreviousData,
  });
}
