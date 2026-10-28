/**
 * Memberships API: plain request functions + TanStack Query hooks.
 * Pattern: see docs/decisions/002-frontend-architecture.md and @/lib/api/health.ts.
 * CONTRACT: docs/api/memberships.md.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import type { MembershipPlan, PlanCategory, PlanListParams, PlanRequest } from './types';

export const membershipKeys = {
  categories: () => [...qk.memberships.all, 'categories'] as const,
  plans: () => [...qk.memberships.all, 'plans'] as const,
  planList: (params: PlanListParams) => [...qk.memberships.all, 'plans', 'list', params] as const,
};

// ---------------------------------------------------------------------------
// Plan categories
// ---------------------------------------------------------------------------

export async function getPlanCategories(): Promise<PlanCategory[]> {
  const { data } = await apiClient.get<PlanCategory[]>('/membership-plan-categories');
  return data;
}

/** Silent: pages render their own error state. */
export function usePlanCategoriesQuery() {
  return useQuery({
    queryKey: membershipKeys.categories(),
    queryFn: getPlanCategories,
    staleTime: 5 * 60_000,
    meta: { silent: true },
  });
}

// ---------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------

export async function getPlans(params: PlanListParams): Promise<PageResponse<MembershipPlan>> {
  const { data } = await apiClient.get<PageResponse<MembershipPlan>>('/membership-plans', {
    params,
  });
  return data;
}

/** Silent: the plans page renders its own error state. Keeps the old page while paging. */
export function usePlansQuery(params: PlanListParams) {
  return useQuery({
    queryKey: membershipKeys.planList(params),
    queryFn: () => getPlans(params),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

export async function createPlan(body: PlanRequest): Promise<MembershipPlan> {
  const { data } = await apiClient.post<MembershipPlan>('/membership-plans', body);
  return data;
}

export async function updatePlan(id: UUID, body: PlanRequest): Promise<MembershipPlan> {
  const { data } = await apiClient.put<MembershipPlan>(`/membership-plans/${id}`, body);
  return data;
}

export async function archivePlan(id: UUID): Promise<MembershipPlan> {
  const { data } = await apiClient.post<MembershipPlan>(`/membership-plans/${id}/archive`);
  return data;
}

export async function restorePlan(id: UUID): Promise<MembershipPlan> {
  const { data } = await apiClient.post<MembershipPlan>(`/membership-plans/${id}/restore`);
  return data;
}

function useInvalidatePlans() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: membershipKeys.plans() }),
      queryClient.invalidateQueries({ queryKey: membershipKeys.categories() }),
    ]);
}

/** Create (no id) or update a plan. Silent: the drawer maps field errors itself. */
export function useSavePlanMutation() {
  const invalidate = useInvalidatePlans();
  return useMutation({
    mutationFn: ({ id, body }: { id?: UUID; body: PlanRequest }) =>
      id ? updatePlan(id, body) : createPlan(body),
    meta: { silent: true },
    onSuccess: invalidate,
  });
}

/** Archive or restore. Errors use the global toast. */
export function useSetPlanArchivedMutation() {
  const invalidate = useInvalidatePlans();
  return useMutation({
    mutationFn: ({ id, archived }: { id: UUID; archived: boolean }) =>
      archived ? archivePlan(id) : restorePlan(id),
    onSuccess: invalidate,
  });
}
