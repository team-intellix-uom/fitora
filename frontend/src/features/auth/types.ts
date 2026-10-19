/**
 * Auth domain types. Mirror docs/api/auth.md.
 * Session types (AuthUser, TokenResponse, LoginRequest) live in @/lib/auth.
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 */
import type { UUID } from '@/lib/api/types';

export interface ForgotPasswordRequest {
  /** Omitted for platform admins. */
  tenantSlug?: string;
  email: string;
}

export interface TokenPasswordRequest {
  token: string;
  newPassword: string;
}

export interface VerifyEmailResponse {
  email: string;
}

/** Error codes of the password/token endpoints (docs/api/auth.md). */
export const TOKEN_ERROR = {
  TOKEN_INVALID: 'TOKEN_INVALID',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  INVITATION_ALREADY_ACCEPTED: 'INVITATION_ALREADY_ACCEPTED',
} as const;

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

/** An active session (refresh-token family) of the signed-in user. */
export interface Session {
  id: UUID;
  /** Parsed user agent, e.g. "Chrome on Windows". */
  device: string;
  ip: string;
  location: string | null;
  createdAt: string;
  lastSeenAt: string;
  /** The session making the request. */
  current: boolean;
}

export type LoginFailureCode =
  'INVALID_CREDENTIALS' | 'ACCOUNT_LOCKED' | 'ACCOUNT_DISABLED' | 'TENANT_NOT_OPERATIONAL';

export interface LoginAttempt {
  id: UUID;
  at: string;
  ip: string;
  device: string;
  success: boolean;
  failureCode: LoginFailureCode | null;
}

/** Error codes of POST /auth/change-password. */
export const CHANGE_PASSWORD_ERROR = {
  INVALID_CURRENT_PASSWORD: 'INVALID_CURRENT_PASSWORD',
  PASSWORD_UNCHANGED: 'PASSWORD_UNCHANGED',
} as const;
