/**
 * Members API (docs/api/members.md): plain request functions + TanStack Query hooks.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import type { Member, MemberSearchParams, MemberSummary, RegisterMemberRequest } from './types';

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

export async function registerMember(body: RegisterMemberRequest) {
  const { data } = await apiClient.post<Member>('/members', body);
  return data;
}

export async function uploadMemberPhoto(id: UUID, file: File) {
  const form = new FormData();
  form.append('file', file);
  const { data } = await apiClient.put<{ photoUrl: string }>(`/members/${id}/photo`, form);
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

export function useRegisterMemberMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: registerMember,
    // The wizard maps every error to a field or step itself.
    meta: { silent: true },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.members.lists() }),
  });
}

export function useUploadMemberPhotoMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, file }: { id: UUID; file: File }) => uploadMemberPhoto(id, file),
    // Callers explain a failed upload in context (the member itself is already saved).
    meta: { silent: true },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.members.all }),
  });
}
