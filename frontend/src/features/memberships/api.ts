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

import { saveBlob } from './lib/download';
import type {
  CancelMembershipRequest,
  ExpiringMembership,
  ExpiringParams,
  FreezeMembershipRequest,
  MemberMemberships,
  MemberRef,
  Membership,
  MembershipEvent,
  MembershipPlan,
  MembershipStatusSummary,
  MembershipTransaction,
  RenewMembershipRequest,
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
  memberStatus: (memberId: UUID) => [...qk.memberships.all, 'member', memberId, 'status'] as const,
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

// ---------------------------------------------------------------------------
// Member profile tab: history, transactions, lifecycle actions
// ---------------------------------------------------------------------------

export const MEMBER_TAB_PAGE_SIZE = 10;

export async function getMembershipHistory(
  memberId: UUID,
  page: number,
): Promise<PageResponse<MembershipEvent>> {
  const { data } = await apiClient.get<PageResponse<MembershipEvent>>(
    `/members/${memberId}/membership-history`,
    { params: { page, size: MEMBER_TAB_PAGE_SIZE } },
  );
  return data;
}

/** Silent: the tab renders its own error state. */
export function useMembershipHistoryQuery(memberId: UUID, page: number) {
  return useQuery({
    queryKey: [...membershipKeys.member(memberId), 'history', page] as const,
    queryFn: () => getMembershipHistory(memberId, page),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

export async function getMembershipTransactions(
  memberId: UUID,
  page: number,
): Promise<PageResponse<MembershipTransaction>> {
  const { data } = await apiClient.get<PageResponse<MembershipTransaction>>(
    `/members/${memberId}/membership-transactions`,
    { params: { page, size: MEMBER_TAB_PAGE_SIZE } },
  );
  return data;
}

/** Silent: the tab renders its own error state. */
export function useMembershipTransactionsQuery(memberId: UUID, page: number) {
  return useQuery({
    queryKey: [...membershipKeys.member(memberId), 'transactions', page] as const,
    queryFn: () => getMembershipTransactions(memberId, page),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

export async function renewMembership(id: UUID, body: RenewMembershipRequest): Promise<Membership> {
  const { data } = await apiClient.post<Membership>(`/memberships/${id}/renew`, body);
  return data;
}

export async function freezeMembership(
  id: UUID,
  body: FreezeMembershipRequest,
): Promise<Membership> {
  const { data } = await apiClient.post<Membership>(`/memberships/${id}/freeze`, body);
  return data;
}

export async function unfreezeMembership(id: UUID): Promise<Membership> {
  const { data } = await apiClient.post<Membership>(`/memberships/${id}/unfreeze`);
  return data;
}

export async function cancelMembership(
  id: UUID,
  body: CancelMembershipRequest,
): Promise<Membership> {
  const { data } = await apiClient.post<Membership>(`/memberships/${id}/cancel`, body);
  return data;
}

function useInvalidateMemberships(alsoBilling = false) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.memberships.all }),
      alsoBilling && queryClient.invalidateQueries({ queryKey: qk.billing.all }),
    ]);
}

/** Silent: the renew dialog maps errors itself. Creates an invoice, so billing refetches too. */
export function useRenewMembershipMutation() {
  const invalidate = useInvalidateMemberships(true);
  return useMutation({
    mutationFn: ({ id, body }: { id: UUID; body: RenewMembershipRequest }) =>
      renewMembership(id, body),
    meta: { silent: true },
    onSuccess: invalidate,
  });
}

/** Silent: the freeze dialog maps errors itself. */
export function useFreezeMembershipMutation() {
  const invalidate = useInvalidateMemberships();
  return useMutation({
    mutationFn: ({ id, body }: { id: UUID; body: FreezeMembershipRequest }) =>
      freezeMembership(id, body),
    meta: { silent: true },
    onSuccess: invalidate,
  });
}

/** Errors use the global toast (a confirm dialog has nowhere else to show them). */
export function useUnfreezeMembershipMutation() {
  const invalidate = useInvalidateMemberships();
  return useMutation({ mutationFn: unfreezeMembership, onSuccess: invalidate });
}

/** Silent: the cancel dialog shows its own error. */
export function useCancelMembershipMutation() {
  const invalidate = useInvalidateMemberships();
  return useMutation({
    mutationFn: ({ id, body }: { id: UUID; body: CancelMembershipRequest }) =>
      cancelMembership(id, body),
    meta: { silent: true },
    onSuccess: invalidate,
  });
}

// ---------------------------------------------------------------------------
// Expiring memberships
// ---------------------------------------------------------------------------

export async function getExpiring(
  params: ExpiringParams,
): Promise<PageResponse<ExpiringMembership>> {
  const { data } = await apiClient.get<PageResponse<ExpiringMembership>>('/memberships/expiring', {
    params,
  });
  return data;
}

/** Silent: the page renders its own error state. Keeps the old page while paging. */
export function useExpiringQuery(params: ExpiringParams) {
  return useQuery({
    queryKey: [...qk.memberships.all, 'expiring', params] as const,
    queryFn: () => getExpiring(params),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });
}

/** The same rows as CSV (no paging), fetched with the bearer token and saved. */
export async function downloadExpiringCsv(
  params: Omit<ExpiringParams, 'page' | 'size' | 'sort'>,
  today: string,
): Promise<void> {
  const { data } = await apiClient.get<Blob>('/memberships/expiring.csv', {
    params,
    responseType: 'blob',
  });
  saveBlob(data, `expiring-memberships-${today}.csv`);
}

// ---------------------------------------------------------------------------
// Public: membership status for other features (exported from index.ts)
// ---------------------------------------------------------------------------

export async function getMemberMembershipStatus(memberId: UUID): Promise<MembershipStatusSummary> {
  const { data } = await apiClient.get<MembershipStatusSummary>(
    `/members/${memberId}/membership-status`,
  );
  return data;
}

/**
 * A member's membership status (docs/api/memberships.md, "Provided to other modules"):
 * `status` is `NONE` when the member never had one. Lives under qk.memberships.all, so
 * every sale, renewal, freeze or cancel refreshes it. Cached for a minute because lists
 * render one per row. Silent: callers show "—" on error.
 *
 *   const { data } = useMemberMembershipStatus(member.id);
 *   data && data.status !== 'NONE' ? <MembershipStatusBadge status={data.status} /> : 'No membership'
 */
export function useMemberMembershipStatus(memberId: UUID | null | undefined) {
  return useQuery({
    queryKey: membershipKeys.memberStatus(memberId ?? ''),
    queryFn: () => getMemberMembershipStatus(memberId!),
    enabled: !!memberId,
    staleTime: 60_000,
    meta: { silent: true },
  });
}
