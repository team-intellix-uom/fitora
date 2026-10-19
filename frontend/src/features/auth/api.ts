import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageParams, PageResponse, UUID } from '@/lib/api/types';
import type { TokenResponse } from '@/lib/auth';
import { qk } from '@/lib/query/queryKeys';

import type {
  AuditLogEntry,
  AuditLogFilters,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  InviteStaffRequest,
  LoginAttempt,
  Session,
  StaffUser,
  StaffUserFilters,
  TokenPasswordRequest,
  UpdateStaffRequest,
  VerifyEmailResponse,
} from './types';

// CONTRACT: paths and shapes follow docs/api/auth.md.

// 1. plain request functions (no React)

export async function forgotPassword(body: ForgotPasswordRequest): Promise<void> {
  await apiClient.post('/auth/forgot-password', body);
}

export async function resetPassword(body: TokenPasswordRequest): Promise<void> {
  await apiClient.post('/auth/reset-password', body);
}

export async function acceptInvitation(body: TokenPasswordRequest): Promise<TokenResponse> {
  const { data } = await apiClient.post<TokenResponse>('/auth/accept-invitation', body);
  return data;
}

export async function verifyEmail(token: string): Promise<VerifyEmailResponse> {
  const { data } = await apiClient.get<VerifyEmailResponse>('/auth/verify-email', {
    params: { token },
  });
  return data;
}

export async function resendVerification(): Promise<void> {
  await apiClient.post('/auth/resend-verification');
}

export async function changePassword(body: ChangePasswordRequest): Promise<void> {
  await apiClient.post('/auth/change-password', body);
}

export async function listSessions(): Promise<Session[]> {
  const { data } = await apiClient.get<Session[]>('/auth/sessions');
  return data;
}

export async function revokeSession(id: UUID): Promise<void> {
  await apiClient.delete(`/auth/sessions/${id}`);
}

export async function listLoginHistory(params: PageParams): Promise<PageResponse<LoginAttempt>> {
  const { data } = await apiClient.get<PageResponse<LoginAttempt>>('/auth/login-history', {
    params,
  });
  return data;
}

// Staff users (OWNER)

export type StaffUserListParams = PageParams & StaffUserFilters;

export async function listStaffUsers(
  params: StaffUserListParams,
): Promise<PageResponse<StaffUser>> {
  const { data } = await apiClient.get<PageResponse<StaffUser>>('/users', { params });
  return data;
}

export async function inviteStaffUser(body: InviteStaffRequest): Promise<StaffUser> {
  const { data } = await apiClient.post<StaffUser>('/users/invite', body);
  return data;
}

export async function updateStaffUser({
  id,
  ...body
}: UpdateStaffRequest & { id: UUID }): Promise<StaffUser> {
  const { data } = await apiClient.put<StaffUser>(`/users/${id}`, body);
  return data;
}

export async function setStaffUserActive({
  id,
  active,
}: {
  id: UUID;
  active: boolean;
}): Promise<StaffUser> {
  const { data } = await apiClient.post<StaffUser>(
    `/users/${id}/${active ? 'activate' : 'deactivate'}`,
  );
  return data;
}

export async function listStaffLoginHistory(
  id: UUID,
  params: PageParams,
): Promise<PageResponse<LoginAttempt>> {
  const { data } = await apiClient.get<PageResponse<LoginAttempt>>(`/users/${id}/login-history`, {
    params,
  });
  return data;
}

// Audit log (OWNER)

export type AuditLogListParams = PageParams & AuditLogFilters;

export async function listAuditLogs(
  params: AuditLogListParams,
): Promise<PageResponse<AuditLogEntry>> {
  const { data } = await apiClient.get<PageResponse<AuditLogEntry>>('/audit-logs', { params });
  return data;
}

// 2. hooks — the auth screens render their own error states, hence `silent`.

export function useForgotPasswordMutation() {
  return useMutation({ mutationFn: forgotPassword, meta: { silent: true } });
}

export function useResetPasswordMutation() {
  return useMutation({ mutationFn: resetPassword, meta: { silent: true } });
}

export function useAcceptInvitationMutation() {
  return useMutation({ mutationFn: acceptInvitation, meta: { silent: true } });
}

export function useVerifyEmailQuery(token: string | null) {
  return useQuery({
    queryKey: qk.auth.verifyEmail(token ?? ''),
    queryFn: () => verifyEmail(token ?? ''),
    enabled: !!token,
    retry: false,
    staleTime: Infinity,
    meta: { silent: true },
  });
}

export function useResendVerificationMutation() {
  return useMutation({ mutationFn: resendVerification });
}

export function useChangePasswordMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: changePassword,
    // The form renders its own errors.
    meta: { silent: true },
    // The server revokes the user's other sessions.
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.auth.sessions }),
  });
}

export function useSessionsQuery() {
  return useQuery({ queryKey: qk.auth.sessions, queryFn: listSessions });
}

export function useRevokeSessionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: revokeSession,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.auth.sessions }),
  });
}

export function useLoginHistoryQuery(params: PageParams) {
  return useQuery({
    queryKey: qk.auth.loginHistory({ ...params }),
    queryFn: () => listLoginHistory(params),
    placeholderData: keepPreviousData,
  });
}

export function useStaffUsersQuery(params: StaffUserListParams) {
  return useQuery({
    queryKey: qk.users.list({ ...params }),
    queryFn: () => listStaffUsers(params),
    placeholderData: keepPreviousData,
  });
}

export function useInviteStaffUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: inviteStaffUser,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.users.all }),
  });
}

export function useUpdateStaffUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateStaffUser,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.users.all }),
  });
}

export function useSetStaffUserActiveMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: setStaffUserActive,
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.users.all }),
  });
}

export function useStaffLoginHistoryQuery(id: UUID | null, params: PageParams) {
  return useQuery({
    queryKey: qk.users.loginHistory(id ?? '', { ...params }),
    queryFn: () => listStaffLoginHistory(id ?? '', params),
    enabled: !!id,
  });
}

export function useAuditLogsQuery(params: AuditLogListParams) {
  return useQuery({
    queryKey: qk.auditLogs.list({ ...params }),
    queryFn: () => listAuditLogs(params),
    placeholderData: keepPreviousData,
  });
}
