import { AxiosError, type AxiosResponse } from 'axios';

import { apiClient } from '@/lib/api/client';
import { ApiError, toApiError } from '@/lib/api/errors';
import type { ProblemDetail, UUID } from '@/lib/api/types';

import type { Role } from './roles';

// CONTRACT: all shapes/paths in this file follow docs/api/auth.md.

/** User as returned by POST /auth/login, /auth/refresh and GET /auth/me. */
export interface ApiAuthUser {
  id: UUID;
  fullName: string;
  email: string;
  role: Role;
  /** null for SUPER_ADMIN (platform level) */
  tenantId: UUID | null;
  tenantName: string | null;
  /** Branches the user may act in; [] = all branches (OWNER) or not applicable. */
  branchIds: UUID[];
  /** Set only for role MEMBER. */
  memberId: UUID | null;
  emailVerified: boolean;
}

export interface AuthUser extends ApiAuthUser {
  /** Alias of `fullName`, kept for shell code written against the skeleton. */
  name: string;
}

export function toAuthUser(user: ApiAuthUser): AuthUser {
  return { ...user, name: user.fullName };
}

export interface LoginRequest {
  /** Gym slug; omitted for platform admins. */
  tenantSlug?: string;
  email: string;
  password: string;
}

export interface TokenResponse {
  accessToken: string;
  /** seconds */
  expiresIn: number;
  user: ApiAuthUser;
}

export const AUTH_ERROR = {
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',
  TENANT_NOT_OPERATIONAL: 'TENANT_NOT_OPERATIONAL',
} as const;

/** ApiError plus the auth-specific ProblemDetail extensions (docs/api/auth.md). */
export class AuthApiError extends ApiError {
  /** ISO timestamp, present for ACCOUNT_LOCKED. */
  readonly lockedUntil?: string;

  constructor(base: ApiError, lockedUntil?: string) {
    super(base);
    this.lockedUntil = lockedUntil;
  }
}

export function isAuthApiError(error: unknown): error is AuthApiError {
  return error instanceof AuthApiError;
}

function toAuthApiError(response: AxiosResponse<unknown>): AuthApiError {
  const base = toApiError(
    new AxiosError('Request failed', undefined, response.config, response.request, response),
  );
  const data = response.data as (ProblemDetail & { lockedUntil?: unknown }) | null;
  const lockedUntil = typeof data?.lockedUntil === 'string' ? data.lockedUntil : undefined;
  return new AuthApiError(base, lockedUntil);
}

/**
 * Login answers 401 for wrong credentials. It must not go through the client's
 * refresh-on-401 path, and its lockedUntil extension must survive, so 4xx
 * responses are resolved here and converted to AuthApiError.
 */
export async function loginRequest(body: LoginRequest): Promise<TokenResponse> {
  const response = await apiClient.post<TokenResponse>('/auth/login', body, {
    validateStatus: (status) => status < 500,
  });
  if (response.status >= 300) throw toAuthApiError(response);
  return response.data;
}

export async function logoutRequest(): Promise<void> {
  await apiClient.post('/auth/logout');
}

export async function logoutAllRequest(): Promise<void> {
  await apiClient.post('/auth/logout-all');
}

export async function fetchCurrentUser(): Promise<ApiAuthUser> {
  const { data } = await apiClient.get<ApiAuthUser>('/auth/me');
  return data;
}
