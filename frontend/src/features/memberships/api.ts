/**
 * Memberships API: plain request functions + TanStack Query hooks.
 * Pattern: see docs/decisions/002-frontend-architecture.md and @/lib/api/health.ts.
 * CONTRACT: docs/api/memberships.md.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { MemberSummary } from '@/features/members';
import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import type {
  MemberMemberships,
  MemberRef,
  Membership,
  MembershipPlan,
  PlanCategory,
  PlanListParams,
  PlanRequest,
  PricePreview,
  SellMembershipRequest,
} from './types';

export const membershipKeys = {
  categories: () => [...qk.memberships.all, 'categories'] as const,
  plans: () => [...qk.memberships.all, 'plans'] as const,
  planList: (params: PlanListParams) => [...qk.memberships.all, 'plans', 'list', params] as const,
  plansForSale: (branchId: UUID) => [...qk.memberships.all, 'plans', 'for-sale', branchId] as const,
  pricePreview: (planId: UUID, discountPercent: number) =>
    [...qk.memberships.all, 'plans', 'price-preview', planId, discountPercent] as const,
  memberSearch: (search: string) => [...qk.memberships.all, 'member-search', search] as const,
  memberRef: (id: UUID) => [...qk.memberships.all, 'member-ref', id] as const,
  member: (memberId: UUID) => [...qk.memberships.all, 'member', memberId] as const,
  memberMemberships: (memberId: UUID) =>
    [...qk.memberships.all, 'member', memberId, 'memberships'] as const,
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

// ---------------------------------------------------------------------------
// Members (Module 4, docs/api/members.md) — for the sell flow's member step
// ---------------------------------------------------------------------------

const MEMBER_SEARCH_SIZE = 10;

const toMemberRef = (m: MemberSummary): MemberRef => ({
  id: m.id,
  memberNumber: m.memberNumber,
  fullName: `${m.firstName} ${m.lastName}`,
});

export async function searchMembers(search: string): Promise<MemberRef[]> {
  const { data } = await apiClient.get<PageResponse<MemberSummary>>('/members', {
    params: { search, size: MEMBER_SEARCH_SIZE },
  });
  return data.content.map(toMemberRef);
}

/** Silent: the picker shows its own error line. */
export function useMemberSearchQuery(search: string) {
  const term = search.trim();
  return useQuery({
    queryKey: membershipKeys.memberSearch(term),
    queryFn: () => searchMembers(term),
    enabled: term.length > 0,
    meta: { silent: true },
  });
}

export async function getMemberRef(id: UUID): Promise<MemberRef> {
  const { data } = await apiClient.get<MemberSummary>(`/members/${id}`);
  return toMemberRef(data);
}

/** Prefills `?memberId=` on the sell page. Silent: the page falls back to the picker. */
export function useMemberRefQuery(id: UUID | null) {
  return useQuery({
    queryKey: membershipKeys.memberRef(id ?? ''),
    queryFn: () => getMemberRef(id!),
    enabled: !!id,
    meta: { silent: true },
  });
}

// ---------------------------------------------------------------------------
// Selling
// ---------------------------------------------------------------------------

export async function getPlansForSale(branchId: UUID): Promise<MembershipPlan[]> {
  const { data } = await apiClient.get<MembershipPlan[]>('/membership-plans/for-sale', {
    params: { branchId },
  });
  return data;
}

/** Silent: the sell page renders its own error state. */
export function usePlansForSaleQuery(branchId: UUID | null) {
  return useQuery({
    queryKey: membershipKeys.plansForSale(branchId ?? ''),
    queryFn: () => getPlansForSale(branchId!),
    enabled: !!branchId,
    meta: { silent: true },
  });
}

export async function getPricePreview(
  planId: UUID,
  discountPercent: number,
): Promise<PricePreview> {
  const { data } = await apiClient.get<PricePreview>(`/membership-plans/${planId}/price-preview`, {
    params: { discountPercent },
  });
  return data;
}

/** Server check of the live summary. Silent: the local calculation stays on screen. */
export function usePricePreviewQuery(
  planId: UUID | null,
  discountPercent: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: membershipKeys.pricePreview(planId ?? '', discountPercent),
    queryFn: () => getPricePreview(planId!, discountPercent),
    enabled: enabled && !!planId,
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

export async function getMemberMemberships(memberId: UUID): Promise<MemberMemberships> {
  const { data } = await apiClient.get<MemberMemberships>(`/members/${memberId}/memberships`);
  return data;
}

/** Silent: callers render their own states. */
export function useMemberMembershipsQuery(memberId: UUID | null) {
  return useQuery({
    queryKey: membershipKeys.memberMemberships(memberId ?? ''),
    queryFn: () => getMemberMemberships(memberId!),
    enabled: !!memberId,
    meta: { silent: true },
  });
}

export async function sellMembership(body: SellMembershipRequest): Promise<Membership> {
  const { data } = await apiClient.post<Membership>('/memberships', body);
  return data;
}

/** Silent: the sell page maps field errors and shows the rest in a banner. */
export function useSellMembershipMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sellMembership,
    meta: { silent: true },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.memberships.all }),
        // The sale created an invoice.
        queryClient.invalidateQueries({ queryKey: qk.billing.all }),
      ]),
  });
}
