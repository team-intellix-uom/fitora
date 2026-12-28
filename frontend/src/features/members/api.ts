/**
 * Members API (docs/api/members.md): plain request functions + TanStack Query hooks.
 */
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageResponse, UUID } from '@/lib/api/types';
import { qk } from '@/lib/query/queryKeys';

import { normalizeIdNumber } from './fieldRules';
import type {
  DocumentCategory,
  IdType,
  EmergencyContact,
  EmergencyContactInput,
  HealthWarning,
  HealthWarningInput,
  Member,
  MemberDocument,
  MemberNote,
  MemberSearchParams,
  MemberSummary,
  RegisterMemberRequest,
  UpdateMemberRequest,
} from './types';

/**
 * A member's sub-resources live under the member's detail key, so invalidating
 * qk.members.all (or the member) also refreshes them.
 */
export const memberKeys = {
  detail: (id: UUID) => qk.members.detail(id),
  notes: (id: UUID) => [...qk.members.detail(id), 'notes'] as const,
  documents: (id: UUID) => [...qk.members.detail(id), 'documents'] as const,
};

export const NOTES_PAGE_SIZE = 20;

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

export async function getMember(id: UUID) {
  const { data } = await apiClient.get<Member>(`/members/${id}`);
  return data;
}

export async function updateMember(id: UUID, body: UpdateMemberRequest) {
  const { data } = await apiClient.put<Member>(`/members/${id}`, body);
  return data;
}

export async function replaceEmergencyContacts(id: UUID, body: EmergencyContactInput[]) {
  const { data } = await apiClient.put<EmergencyContact[]>(
    `/members/${id}/emergency-contacts`,
    body,
  );
  return data;
}

export async function replaceHealthWarnings(id: UUID, body: HealthWarningInput[]) {
  const { data } = await apiClient.put<HealthWarning[]>(`/members/${id}/health-warnings`, body);
  return data;
}

export async function deleteMemberPhoto(id: UUID) {
  await apiClient.delete(`/members/${id}/photo`);
}

export async function archiveMember(id: UUID, reason: string | null = null) {
  const { data } = await apiClient.post<Member>(`/members/${id}/archive`, { reason });
  return data;
}

export async function restoreMember(id: UUID) {
  const { data } = await apiClient.post<Member>(`/members/${id}/restore`);
  return data;
}

/** OWNER only, archived members only; can't be undone. */
export async function eraseMember(id: UUID) {
  const { data } = await apiClient.post<Member>(`/members/${id}/erase`);
  return data;
}

/**
 * The archived member registered with this exact ID, or null. Search has no ID
 * filter and its rows carry no ID, so each hit is confirmed against the profile.
 * `allBranches` (OWNER only) looks beyond the current branch.
 */
export async function findArchivedMemberById(
  idType: IdType,
  idNumber: string,
  { allBranches = false }: { allBranches?: boolean } = {},
): Promise<Member | null> {
  const normalized = normalizeIdNumber(idNumber);
  const page = await searchMembers({
    search: normalized,
    status: ['ARCHIVED'],
    size: 10,
    ...(allBranches ? { branchId: 'ALL' } : {}),
  });
  for (const hit of page.content) {
    const member = await getMember(hit.id);
    if (
      member.status === 'ARCHIVED' &&
      member.idType === idType &&
      normalizeIdNumber(member.idNumber ?? '') === normalized
    ) {
      return member;
    }
  }
  return null;
}

export async function regenerateQrToken(id: UUID) {
  const { data } = await apiClient.post<{ qrToken: string }>(`/members/${id}/qr-token`);
  return data;
}

export async function listMemberNotes(id: UUID, page: number) {
  const { data } = await apiClient.get<PageResponse<MemberNote>>(`/members/${id}/notes`, {
    params: { page, size: NOTES_PAGE_SIZE },
  });
  return data;
}

export async function createMemberNote(id: UUID, body: { body: string; pinned: boolean }) {
  const { data } = await apiClient.post<MemberNote>(`/members/${id}/notes`, body);
  return data;
}

export async function updateMemberNote(
  id: UUID,
  noteId: UUID,
  body: { body?: string; pinned?: boolean },
) {
  const { data } = await apiClient.patch<MemberNote>(`/members/${id}/notes/${noteId}`, body);
  return data;
}

export async function deleteMemberNote(id: UUID, noteId: UUID) {
  await apiClient.delete(`/members/${id}/notes/${noteId}`);
}

export async function listMemberDocuments(id: UUID) {
  const { data } = await apiClient.get<MemberDocument[]>(`/members/${id}/documents`);
  return data;
}

export interface UploadDocumentInput {
  file: File;
  category: DocumentCategory;
  description: string;
}

export async function uploadMemberDocument(id: UUID, input: UploadDocumentInput) {
  const form = new FormData();
  form.append('file', input.file);
  form.append('category', input.category);
  if (input.description) form.append('description', input.description);
  const { data } = await apiClient.post<MemberDocument>(`/members/${id}/documents`, form);
  return data;
}

export async function deleteMemberDocument(id: UUID, docId: UUID) {
  await apiClient.delete(`/members/${id}/documents/${docId}`);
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

export function useMemberQuery(id: UUID) {
  return useQuery({
    queryKey: memberKeys.detail(id),
    queryFn: () => getMember(id),
    // The profile shows 403/404 in place; no toast on top.
    meta: { silent: true },
  });
}

export function useMemberNotesQuery(id: UUID) {
  return useInfiniteQuery({
    queryKey: memberKeys.notes(id),
    queryFn: ({ pageParam }) => listMemberNotes(id, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
  });
}

function useInvalidate(key: readonly unknown[]) {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: key });
}

export function useCreateMemberNoteMutation(id: UUID) {
  const invalidate = useInvalidate(memberKeys.notes(id));
  return useMutation({
    mutationFn: (body: { body: string; pinned: boolean }) => createMemberNote(id, body),
    onSuccess: invalidate,
  });
}

export function useUpdateMemberNoteMutation(id: UUID) {
  const invalidate = useInvalidate(memberKeys.notes(id));
  return useMutation({
    mutationFn: ({ noteId, ...body }: { noteId: UUID; body?: string; pinned?: boolean }) =>
      updateMemberNote(id, noteId, body),
    onSuccess: invalidate,
  });
}

export function useDeleteMemberNoteMutation(id: UUID) {
  const invalidate = useInvalidate(memberKeys.notes(id));
  return useMutation({
    mutationFn: (noteId: UUID) => deleteMemberNote(id, noteId),
    onSuccess: invalidate,
  });
}

export function useMemberDocumentsQuery(id: UUID) {
  return useQuery({
    queryKey: memberKeys.documents(id),
    queryFn: () => listMemberDocuments(id),
  });
}

export function useUploadMemberDocumentMutation(id: UUID) {
  const invalidate = useInvalidate(memberKeys.documents(id));
  return useMutation({
    mutationFn: (input: UploadDocumentInput) => uploadMemberDocument(id, input),
    onSuccess: invalidate,
  });
}

export function useDeleteMemberDocumentMutation(id: UUID) {
  const invalidate = useInvalidate(memberKeys.documents(id));
  return useMutation({
    mutationFn: (docId: UUID) => deleteMemberDocument(id, docId),
    onSuccess: invalidate,
  });
}

/** After a write that returns the member: show it at once and refresh the lists. */
function useMemberSaved() {
  const qc = useQueryClient();
  return (member: Member) => {
    qc.setQueryData(memberKeys.detail(member.id), member);
    return qc.invalidateQueries({ queryKey: qk.members.lists() });
  };
}

/** After a write to part of a member: refetch the member and the lists. */
function useMemberChanged(id: UUID) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: memberKeys.detail(id), exact: true }),
      qc.invalidateQueries({ queryKey: qk.members.lists() }),
    ]);
}

export function useUpdateMemberMutation(id: UUID) {
  const saved = useMemberSaved();
  return useMutation({
    mutationFn: (body: UpdateMemberRequest) => updateMember(id, body),
    // The drawer maps errors to fields itself.
    meta: { silent: true },
    onSuccess: saved,
  });
}

export function useReplaceEmergencyContactsMutation(id: UUID) {
  const changed = useMemberChanged(id);
  return useMutation({
    mutationFn: (body: EmergencyContactInput[]) => replaceEmergencyContacts(id, body),
    onSuccess: changed,
  });
}

export function useReplaceHealthWarningsMutation(id: UUID) {
  const changed = useMemberChanged(id);
  return useMutation({
    mutationFn: (body: HealthWarningInput[]) => replaceHealthWarnings(id, body),
    onSuccess: changed,
  });
}

export function useDeleteMemberPhotoMutation(id: UUID) {
  const changed = useMemberChanged(id);
  return useMutation({ mutationFn: () => deleteMemberPhoto(id), onSuccess: changed });
}

export function useArchiveMemberMutation(id: UUID) {
  const saved = useMemberSaved();
  return useMutation({ mutationFn: () => archiveMember(id), onSuccess: saved });
}

export function useRestoreMemberMutation(id: UUID) {
  const saved = useMemberSaved();
  return useMutation({ mutationFn: () => restoreMember(id), onSuccess: saved });
}

export function useEraseMemberMutation(id: UUID) {
  const qc = useQueryClient();
  const saved = useMemberSaved();
  return useMutation({
    mutationFn: () => eraseMember(id),
    onSuccess: (member) => {
      // Don't keep the deleted notes and documents in the cache.
      void qc.resetQueries({ queryKey: memberKeys.notes(id) });
      void qc.resetQueries({ queryKey: memberKeys.documents(id) });
      return saved(member);
    },
  });
}

/** Restore with the id chosen at call time (the registration wizard's archived match). */
export function useRestoreArchivedMemberMutation() {
  const saved = useMemberSaved();
  return useMutation({
    mutationFn: (id: UUID) => restoreMember(id),
    // The wizard's dialog explains failures itself.
    meta: { silent: true },
    onSuccess: saved,
  });
}

export function useRegenerateQrMutation(id: UUID) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => regenerateQrToken(id),
    onSuccess: ({ qrToken }) =>
      qc.setQueryData<Member>(memberKeys.detail(id), (m) => (m ? { ...m, qrToken } : m)),
  });
}
