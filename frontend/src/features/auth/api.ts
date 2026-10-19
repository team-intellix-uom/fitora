import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api/client';
import type { PageParams, PageResponse, UUID } from '@/lib/api/types';
import type { TokenResponse } from '@/lib/auth';
import { qk } from '@/lib/query/queryKeys';

import type {
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginAttempt,
  Session,
  TokenPasswordRequest,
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
