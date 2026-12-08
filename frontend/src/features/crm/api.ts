/**
 * CRM API (docs/api/crm.md): plain request functions + TanStack Query hooks.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import type {
  ChangeStatusRequest,
  CompleteFollowUpRequest,
  CompletionResult,
  ConversionResult,
  ConvertLeadRequest,
  CreateLeadRequest,
  FollowUp,
  FollowUpQueueItem,
  FollowUpQueueParams,
  Lead,
  LeadSearchParams,
  NewFollowUpRequest,
  RescheduleFollowUpRequest,
  UpdateLeadRequest,
} from './types';

/** Follow-ups live under the lead's key, so invalidating a lead refreshes them too. */
export const crmKeys = {
  all: qk.crm.all,
  lists: qk.crm.lists,
  list: (params: LeadSearchParams) => qk.crm.list({ ...params }),
  detail: (id: UUID) => qk.crm.detail(id),
  followUps: (id: UUID) => [...qk.crm.detail(id), 'followups'] as const,
  queue: (params: FollowUpQueueParams) => [...qk.crm.all, 'queue', params] as const,
};

// CONTRACT: repeatable params are sent as status=A&status=B (no brackets).
const repeatable = { paramsSerializer: { indexes: null } } as const;

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export async function searchLeads(params: LeadSearchParams) {
  const { data } = await apiClient.get<PageResponse<Lead>>('/leads', { params, ...repeatable });
  return data;
}

export async function getLead(id: UUID) {
  const { data } = await apiClient.get<Lead>(`/leads/${id}`);
  return data;
}

export async function createLead(body: CreateLeadRequest) {
  const { data } = await apiClient.post<Lead>('/leads', body);
  return data;
}

export async function updateLead(id: UUID, body: UpdateLeadRequest) {
  const { data } = await apiClient.patch<Lead>(`/leads/${id}`, body);
  return data;
}

export async function changeLeadStatus(id: UUID, body: ChangeStatusRequest) {
  const { data } = await apiClient.patch<Lead>(`/leads/${id}/status`, body);
  return data;
}

export async function deleteLead(id: UUID) {
  await apiClient.delete(`/leads/${id}`);
}

export async function convertLead(id: UUID, body: ConvertLeadRequest) {
  const { data } = await apiClient.post<ConversionResult>(`/leads/${id}/convert`, body);
  return data;
}

export async function listFollowUps(leadId: UUID) {
  const { data } = await apiClient.get<FollowUp[]>(`/leads/${leadId}/followups`);
  return data;
}

export async function createFollowUp(leadId: UUID, body: NewFollowUpRequest) {
  const { data } = await apiClient.post<FollowUp>(`/leads/${leadId}/followups`, body);
  return data;
}

export async function completeFollowUp(
  leadId: UUID,
  followUpId: UUID,
  body: CompleteFollowUpRequest,
) {
  const { data } = await apiClient.post<CompletionResult>(
    `/leads/${leadId}/followups/${followUpId}/complete`,
    body,
  );
  return data;
}

export async function rescheduleFollowUp(
  leadId: UUID,
  followUpId: UUID,
  body: RescheduleFollowUpRequest,
) {
  const { data } = await apiClient.patch<FollowUp>(
    `/leads/${leadId}/followups/${followUpId}`,
    body,
  );
  return data;
}

export async function cancelFollowUp(leadId: UUID, followUpId: UUID) {
  const { data } = await apiClient.post<FollowUp>(
    `/leads/${leadId}/followups/${followUpId}/cancel`,
  );
  return data;
}

export async function getFollowUpQueue(params: FollowUpQueueParams) {
  const { data } = await apiClient.get<PageResponse<FollowUpQueueItem>>('/leads/followups', {
    params,
  });
  return data;
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

export function useLeadsQuery(params: LeadSearchParams) {
  return useQuery({
    queryKey: crmKeys.list(params),
    queryFn: () => searchLeads(params),
    placeholderData: keepPreviousData,
  });
}

export function useLeadQuery(id: UUID | undefined) {
  return useQuery({
    queryKey: crmKeys.detail(id ?? ''),
    queryFn: () => getLead(id!),
    enabled: !!id,
    meta: { silent: true },
  });
}

export function useFollowUpsQuery(leadId: UUID) {
  return useQuery({ queryKey: crmKeys.followUps(leadId), queryFn: () => listFollowUps(leadId) });
}

/**
 * The follow-up work queue: scheduled follow-ups of open leads, soonest first.
 * Public (index.ts): the owner dashboard's "Overdue follow-ups" card uses
 * `useFollowUpQueueQuery({ due: 'OVERDUE', size: 5 })`.
 */
export function useFollowUpQueueQuery(params: FollowUpQueueParams = {}) {
  return useQuery({
    queryKey: crmKeys.queue(params),
    queryFn: () => getFollowUpQueue(params),
    placeholderData: keepPreviousData,
  });
}

/** Any lead write: refresh lists, the queue and that lead (with its follow-ups). */
function useInvalidateLead() {
  const queryClient = useQueryClient();
  return (lead?: Lead) => {
    if (lead) queryClient.setQueryData(crmKeys.detail(lead.id), lead);
    return queryClient.invalidateQueries({ queryKey: crmKeys.all });
  };
}

export function useCreateLeadMutation() {
  const invalidate = useInvalidateLead();
  return useMutation({
    mutationFn: createLead,
    // Field errors and the duplicate phone are shown in the form.
    meta: { silent: true },
    onSuccess: (lead) => invalidate(lead),
  });
}

export function useUpdateLeadMutation(id: UUID) {
  const invalidate = useInvalidateLead();
  return useMutation({
    mutationFn: (body: UpdateLeadRequest) => updateLead(id, body),
    meta: { silent: true },
    onSuccess: (lead) => invalidate(lead),
  });
}

export function useChangeLeadStatusMutation(id: UUID) {
  const invalidate = useInvalidateLead();
  return useMutation({
    mutationFn: (body: ChangeStatusRequest) => changeLeadStatus(id, body),
    meta: { silent: true },
    onSuccess: (lead) => invalidate(lead),
  });
}

export function useDeleteLeadMutation(id: UUID) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteLead(id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: crmKeys.detail(id) });
      return queryClient.invalidateQueries({ queryKey: crmKeys.lists() });
    },
  });
}

export function useConvertLeadMutation(id: UUID) {
  const invalidate = useInvalidateLead();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ConvertLeadRequest) => convertLead(id, body),
    meta: { silent: true },
    onSuccess: (result) => {
      // The new member shows up in the members list.
      void queryClient.invalidateQueries({ queryKey: qk.members.all });
      return invalidate(result.lead);
    },
  });
}

export function useCreateFollowUpMutation(leadId: UUID) {
  const invalidate = useInvalidateLead();
  return useMutation({
    mutationFn: (body: NewFollowUpRequest) => createFollowUp(leadId, body),
    meta: { silent: true },
    onSuccess: () => invalidate(),
  });
}

export function useCompleteFollowUpMutation(leadId: UUID) {
  const invalidate = useInvalidateLead();
  return useMutation({
    mutationFn: ({ followUpId, body }: { followUpId: UUID; body: CompleteFollowUpRequest }) =>
      completeFollowUp(leadId, followUpId, body),
    meta: { silent: true },
    onSuccess: () => invalidate(),
  });
}

export function useRescheduleFollowUpMutation(leadId: UUID) {
  const invalidate = useInvalidateLead();
  return useMutation({
    mutationFn: ({ followUpId, body }: { followUpId: UUID; body: RescheduleFollowUpRequest }) =>
      rescheduleFollowUp(leadId, followUpId, body),
    meta: { silent: true },
    onSuccess: () => invalidate(),
  });
}

export function useCancelFollowUpMutation(leadId: UUID) {
  const invalidate = useInvalidateLead();
  return useMutation({
    mutationFn: (followUpId: UUID) => cancelFollowUp(leadId, followUpId),
    onSuccess: () => invalidate(),
  });
}
