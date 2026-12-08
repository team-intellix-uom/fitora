/**
 * Attendance domain types. Mirror docs/api/attendance.md.
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 */
import type { PageParams, UUID } from '@/lib/api/types';

/** Decision codes from Member 3's MembershipValidationApi. */
export const ACCESS_REASON_CODES = [
  'OK',
  'NO_MEMBERSHIP',
  'NOT_STARTED',
  'EXPIRED',
  'FROZEN',
  'CANCELLED',
  'BRANCH_NOT_ALLOWED',
  'OUTSIDE_ALLOWED_TIME',
  'MEMBER_ARCHIVED',
] as const;

export type AccessReasonCode = (typeof ACCESS_REASON_CODES)[number];

/** ProblemDetail codes of POST /attendance/check-in. */
export const ALREADY_CHECKED_IN = 'ALREADY_CHECKED_IN';
export const MEMBER_NOT_FOUND = 'MEMBER_NOT_FOUND';

export const CHECK_IN_METHODS = ['QR', 'MANUAL'] as const;
export type CheckInMethod = (typeof CHECK_IN_METHODS)[number];

export const VISIT_STATUSES = ['IN', 'OUT'] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export interface MemberSummary {
  id: UUID;
  /** "MEM-000123" */
  memberNumber: string;
  fullName: string;
  phone: string | null;
  /** null = show initials. */
  photoUrl: string | null;
}

export interface MembershipSnapshot {
  planName: string;
  /** YYYY-MM-DD */
  startDate: string;
  /** YYYY-MM-DD */
  endDate: string;
  daysLeft: number;
  /** YYYY-MM-DD, set for FROZEN. */
  frozenUntil: string | null;
  /** [] = every branch. */
  allowedBranchNames: string[];
  /** Local times "HH:mm"; null = any time. */
  allowedHours: { from: string; to: string } | null;
}

export type CheckInRequest = { qrToken: string } | { memberId: UUID };

export interface CheckInResult {
  allowed: boolean;
  reasonCode: AccessReasonCode;
  message: string;
  visitId: UUID | null;
  checkedInAt: string | null;
  member: MemberSummary;
  membership: MembershipSnapshot | null;
  hasHealthWarnings: boolean;
}

export interface Visit {
  id: UUID;
  member: MemberSummary;
  branchId: UUID;
  branchName: string;
  checkedInAt: string;
  /** null = still in the gym. */
  checkedOutAt: string | null;
  method: CheckInMethod;
}

export interface Occupancy {
  branchId: UUID;
  current: number;
  capacity: number | null;
  asOf: string;
}

export interface DailySummary {
  /** YYYY-MM-DD */
  date: string;
  totalVisits: number;
  uniqueMembers: number;
  deniedAttempts: number;
  /** 0–23 local time; null if no visits. */
  peakHour: number | null;
  byHour: { hour: number; count: number }[];
}

export interface VisitFilters {
  /** YYYY-MM-DD (inclusive) */
  from?: string;
  /** YYYY-MM-DD (inclusive) */
  to?: string;
  search?: string;
  memberId?: UUID;
  method?: CheckInMethod;
  status?: VisitStatus;
}

export type VisitListParams = PageParams & VisitFilters;
