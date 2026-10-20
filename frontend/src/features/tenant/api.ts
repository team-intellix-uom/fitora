/**
 * Tenant & Branch API (docs/api/tenant.md): plain request functions + TanStack Query hooks.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import type {
  Branch,
  ChangeTenantStatusRequest,
  CreateBranchRequest,
  RegisterTenantRequest,
  TenantDetail,
  TenantSearchParams,
  TenantSummary,
  UpdateBranchRequest,
} from './types';

// ---------------------------------------------------------------------------
// Platform tenants (SUPER_ADMIN)
// ---------------------------------------------------------------------------

export async function listTenants(params: TenantSearchParams) {
  const { data } = await apiClient.get<PageResponse<TenantSummary>>('/platform/tenants', {
    params,
  });
  return data;
}

export async function getTenant(id: UUID) {
  const { data } = await apiClient.get<TenantDetail>(`/platform/tenants/${id}`);
  return data;
}

export async function getTenantBranches(id: UUID) {
  const { data } = await apiClient.get<Branch[]>(`/platform/tenants/${id}/branches`);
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

const tenantBranchesKey = (id: UUID) => [...qk.tenant.detail(id), 'branches'] as const;

export function useTenantsQuery(params: TenantSearchParams) {
  return useQuery({
    queryKey: qk.tenant.list({ ...params }),
    queryFn: () => listTenants(params),
    placeholderData: (previous) => previous,
  });
}

export function useTenantQuery(id: UUID) {
  return useQuery({
    queryKey: qk.tenant.detail(id),
    queryFn: () => getTenant(id),
    // The page renders NotFound for a 404, so no error toast for it.
    meta: { silent: true },
  });
}

export function useTenantBranchesQuery(id: UUID, enabled = true) {
  return useQuery({
    queryKey: tenantBranchesKey(id),
    queryFn: () => getTenantBranches(id),
    enabled,
  });
}

export function useRegisterTenantMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: registerTenant,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.tenant.lists() }),
  });
}

export function useChangeTenantStatusMutation(id: UUID) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ChangeTenantStatusRequest) => changeTenantStatus(id, body),
    onSuccess: (tenant) => {
      qc.setQueryData(qk.tenant.detail(id), tenant);
      return qc.invalidateQueries({ queryKey: qk.tenant.lists() });
    },
  });
}

// ---------------------------------------------------------------------------
// Branches of the signed-in tenant
// ---------------------------------------------------------------------------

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

/** Branches of the signed-in tenant (the branch switcher's data source). */
export function useBranchesQuery() {
  return useQuery({ queryKey: qk.tenant.branches(), queryFn: listBranches });
}

export function useCreateBranchMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createBranch,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.tenant.branches() }),
  });
}

export function useUpdateBranchMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: UUID; body: UpdateBranchRequest }) => updateBranch(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.tenant.branches() }),
  });
}
