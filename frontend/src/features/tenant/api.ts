/**
 * Tenant & Branch API (docs/api/tenant.md): plain request functions + TanStack Query hooks.
 * Gyms (`/platform/tenants`, Super Admin) are cached under `qk.platform`; the signed-in
 * gym's own branches (`/branches`) under `qk.tenant.branches()`.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import type {
  Branch,
  ChangeTenantPlanRequest,
  ChangeTenantStatusRequest,
  CreateBranchRequest,
  RegisterTenantRequest,
  TenantDetail,
  TenantSearchParams,
  TenantStatusHistoryEntry,
  TenantSummary,
  UpdateBranchRequest,
} from './types';

const tenantKeys = {
  all: qk.platform.all,
  list: (params: TenantSearchParams) => qk.platform.list({ ...params }),
  detail: (id: UUID) => qk.platform.detail(id),
  branches: (id: UUID) => [...qk.platform.detail(id), 'branches'] as const,
  statusHistory: (id: UUID) => [...qk.platform.detail(id), 'status-history'] as const,
};

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export async function searchTenants(params: TenantSearchParams) {
  const { data } = await apiClient.get<PageResponse<TenantSummary>>('/platform/tenants', {
    params,
  });
  return data;
}

export async function getTenant(id: UUID) {
  const { data } = await apiClient.get<TenantDetail>(`/platform/tenants/${id}`);
  return data;
}

export async function listTenantBranches(id: UUID) {
  const { data } = await apiClient.get<Branch[]>(`/platform/tenants/${id}/branches`);
  return data;
}

export async function listTenantStatusHistory(id: UUID) {
  const { data } = await apiClient.get<TenantStatusHistoryEntry[]>(
    `/platform/tenants/${id}/status-history`,
  );
  return data;
}

export async function registerTenant(body: RegisterTenantRequest) {
  const { data } = await apiClient.post<TenantDetail>('/platform/tenants', body);
  return data;
}

export async function changeTenantStatus(id: UUID, body: ChangeTenantStatusRequest) {
  const { data } = await apiClient.patch<TenantDetail>(`/platform/tenants/${id}/status`, body);
  return data;
}

export async function changeTenantPlan(id: UUID, body: ChangeTenantPlanRequest) {
  const { data } = await apiClient.patch<TenantDetail>(`/platform/tenants/${id}/plan`, body);
  return data;
}

export async function listBranches() {
  const { data } = await apiClient.get<Branch[]>('/branches');
  return data;
}

export async function createBranch(body: CreateBranchRequest) {
  const { data } = await apiClient.post<Branch>('/branches', body);
  return data;
}

export async function updateBranch(id: UUID, body: UpdateBranchRequest) {
  const { data } = await apiClient.patch<Branch>(`/branches/${id}`, body);
  return data;
}

// ---------------------------------------------------------------------------
// Gyms (Super Admin)
// ---------------------------------------------------------------------------

export function useTenantsQuery(params: TenantSearchParams) {
  return useQuery({
    queryKey: tenantKeys.list(params),
    queryFn: () => searchTenants(params),
    placeholderData: keepPreviousData,
    // Every screen using it shows its own error state.
    meta: { silent: true },
  });
}

export function useTenantQuery(id: UUID) {
  return useQuery({
    queryKey: tenantKeys.detail(id),
    queryFn: () => getTenant(id),
    meta: { silent: true },
  });
}

export function useTenantBranchesQuery(id: UUID) {
  return useQuery({
    queryKey: tenantKeys.branches(id),
    queryFn: () => listTenantBranches(id),
    meta: { silent: true },
  });
}

/** Newest first; refreshed after every status change (it lives under the gym's detail key). */
export function useTenantStatusHistoryQuery(id: UUID) {
  return useQuery({
    queryKey: tenantKeys.statusHistory(id),
    queryFn: () => listTenantStatusHistory(id),
    meta: { silent: true },
  });
}

export function useRegisterTenantMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: registerTenant,
    // Errors are shown in the form.
    meta: { silent: true },
    onSuccess: (tenant) => {
      queryClient.setQueryData(tenantKeys.detail(tenant.id), tenant);
      return queryClient.invalidateQueries({ queryKey: tenantKeys.all });
    },
  });
}

export function useChangeTenantStatusMutation(id: UUID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ChangeTenantStatusRequest) => changeTenantStatus(id, body),
    onSuccess: (tenant) => queryClient.setQueryData(tenantKeys.detail(id), tenant),
    // Also after an error: a 422 means someone else changed the status first.
    onSettled: () => queryClient.invalidateQueries({ queryKey: tenantKeys.all }),
  });
}

/** FR-TEN-08. Refreshes the gym, the list and the status history (plan changes are in it). */
export function useChangeTenantPlanMutation(id: UUID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ChangeTenantPlanRequest) => changeTenantPlan(id, body),
    onSuccess: (tenant) => queryClient.setQueryData(tenantKeys.detail(id), tenant),
    // Also after an error: a 422 means someone else cancelled the gym first.
    onSettled: () => queryClient.invalidateQueries({ queryKey: tenantKeys.all }),
  });
}

// ---------------------------------------------------------------------------
// Branches of the signed-in gym
// ---------------------------------------------------------------------------

/**
 * The signed-in gym's branches by name, active and inactive (`GET /branches`): every branch
 * for an OWNER, only their own for other staff. Needs no X-Branch-Id, so it can feed the
 * branch switcher.
 */
export function useBranchesQuery({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: qk.tenant.branches(),
    queryFn: listBranches,
    enabled,
    meta: { silent: true },
  });
}

export function useCreateBranchMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createBranch,
    // Errors are shown in the form.
    meta: { silent: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.tenant.branches() }),
  });
}

/** `silent`: the caller shows the errors itself (the branch form). */
export function useUpdateBranchMutation({ silent = false }: { silent?: boolean } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: UUID; body: UpdateBranchRequest }) => updateBranch(id, body),
    meta: { silent },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.tenant.branches() }),
  });
}
