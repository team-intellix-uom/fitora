/**
 * Auth domain types. Mirror docs/api/auth.md.
 * Session types (AuthUser, TokenResponse, LoginRequest) live in @/lib/auth.
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 */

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
