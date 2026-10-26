/**
 * Auth domain types. Mirror docs/api/auth.md.
 * Session types (AuthUser, TokenResponse, LoginRequest) live in @/lib/auth.
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 */
import type { UUID } from '@/lib/api/types';
import type { STAFF_ROLES } from '@/lib/auth';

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

// Staff users — /api/v1/users (OWNER)

export const STAFF_STATUSES = ['ACTIVE', 'INACTIVE', 'INVITED'] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number];

export type StaffRole = (typeof STAFF_ROLES)[number];

export interface StaffUser {
  id: UUID;
  fullName: string;
  email: string;
  /** E.164, e.g. "+94771234567" */
  phone: string | null;
  role: StaffRole;
  /** [] = all branches (OWNER only) */
  branchIds: UUID[];
  status: StaffStatus;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface StaffUserFilters {
  search?: string;
  role?: StaffRole;
  branchId?: UUID;
  status?: StaffStatus;
}

export interface InviteStaffRequest {
  fullName: string;
  email: string;
  phone?: string;
  role: StaffRole;
  branchIds: UUID[];
}

/** Email cannot be changed. */
export type UpdateStaffRequest = Omit<InviteStaffRequest, 'email'>;

/** Error codes of the staff-user endpoints. */
export const STAFF_ERROR = {
  EMAIL_ALREADY_EXISTS: 'EMAIL_ALREADY_EXISTS',
  CANNOT_DEACTIVATE_SELF: 'CANNOT_DEACTIVATE_SELF',
  CANNOT_CHANGE_OWN_ROLE: 'CANNOT_CHANGE_OWN_ROLE',
  LAST_OWNER: 'LAST_OWNER',
} as const;

// Audit log — /api/v1/audit-logs (OWNER)

export interface AuditLogEntry {
  id: UUID;
  at: string;
  /** null for system actions */
  userId: UUID | null;
  userName: string | null;
  action: string;
  entityType: string;
  entityId: UUID | null;
  ip: string | null;
  details: Record<string, unknown>;
}

export interface AuditLogFilters {
  /** yyyy-mm-dd, inclusive, Asia/Colombo */
  from?: string;
  to?: string;
  userId?: UUID;
  action?: string;
  entityType?: string;
}
