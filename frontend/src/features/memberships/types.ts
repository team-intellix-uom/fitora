/**
 * Memberships domain types. CONTRACT: mirror docs/api/memberships.md.
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 */
import type { PageParams, UUID } from '@/lib/api/types';

export const DURATION_UNITS = ['DAYS', 'WEEKS', 'MONTHS', 'YEARS'] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];

export const PLAN_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export const ACCESS_SCOPES = ['ALL_BRANCHES', 'SELECTED_BRANCHES'] as const;
export type AccessScope = (typeof ACCESS_SCOPES)[number];

export const DAYS_OF_WEEK = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export const MEMBERSHIP_STATUSES = ['PENDING', 'ACTIVE', 'FROZEN', 'EXPIRED', 'CANCELLED'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const MEMBERSHIP_EVENT_TYPES = [
  'SOLD',
  'RENEWED',
  'ACTIVATED',
  'FROZEN',
  'UNFROZEN',
  'CANCELLED',
  'EXPIRED',
] as const;
export type MembershipEventType = (typeof MEMBERSHIP_EVENT_TYPES)[number];

export const MEMBERSHIP_TRANSACTION_TYPES = ['SALE', 'RENEWAL'] as const;
export type MembershipTransactionType = (typeof MEMBERSHIP_TRANSACTION_TYPES)[number];

/** Day ranges offered on the expiring page. */
export const EXPIRING_WINDOWS = [7, 14, 30] as const;
export type ExpiringWindow = (typeof EXPIRING_WINDOWS)[number];

/** Error codes from docs/api/memberships.md#error-code-index. */
export const MEMBERSHIP_ERROR_CODES = {
  overlapping: 'OVERLAPPING_MEMBERSHIP',
  invalidTransition: 'INVALID_STATUS_TRANSITION',
  discountAboveMax: 'DISCOUNT_ABOVE_MAX',
  startDateInPast: 'START_DATE_IN_PAST',
  memberArchived: 'MEMBER_ARCHIVED',
  planArchived: 'PLAN_ARCHIVED',
  planNotAvailableAtBranch: 'PLAN_NOT_AVAILABLE_AT_BRANCH',
  freezeNotAllowed: 'FREEZE_NOT_ALLOWED',
  freezeLimitExceeded: 'FREEZE_LIMIT_EXCEEDED',
  freezeDatesInvalid: 'FREEZE_DATES_INVALID',
  planNameTaken: 'PLAN_NAME_TAKEN',
} as const;

export interface MemberRef {
  id: UUID;
  memberNumber: string;
  fullName: string;
}

export interface PlanCategory {
  id: UUID;
  name: string;
  description: string | null;
  sortOrder: number;
  planCount: number;
}

export interface TimeWindow {
  dayOfWeek: DayOfWeek;
  /** "HH:mm" */
  start: string;
  /** "HH:mm", after start */
  end: string;
}

export interface AccessRules {
  scope: AccessScope;
  /** [] when ALL_BRANCHES. */
  branchIds: UUID[];
  /** [] = any time the branch is open. */
  timeWindows: TimeWindow[];
}

export interface MembershipPlan {
  id: UUID;
  name: string;
  categoryId: UUID;
  categoryName: string;
  description: string | null;
  durationValue: number;
  durationUnit: DurationUnit;
  price: number;
  taxRatePercent: number;
  maxDiscountPercent: number;
  freezeAllowed: boolean;
  /** 0 when freezeAllowed is false. */
  maxFreezeDaysPerTerm: number;
  includesClasses: boolean;
  access: AccessRules;
  status: PlanStatus;
  createdAt: string;
  updatedAt: string;
}

export type PlanRequest = Omit<
  MembershipPlan,
  'id' | 'categoryName' | 'status' | 'createdAt' | 'updatedAt'
>;

/** Copy of the plan taken at sale time. */
export interface PlanSnapshot {
  planId: UUID;
  name: string;
  categoryName: string;
  durationValue: number;
  durationUnit: DurationUnit;
  price: number;
  taxRatePercent: number;
  maxDiscountPercent: number;
  freezeAllowed: boolean;
  maxFreezeDaysPerTerm: number;
  includesClasses: boolean;
  access: AccessRules;
}

export interface PricePreview {
  planId: UUID;
  discountPercent: number;
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxRatePercent: number;
  taxAmount: number;
  total: number;
}

export interface FreezePeriod {
  id: UUID;
  startDate: string;
  /** Inclusive. */
  endDate: string;
  days: number;
  reason: string;
  createdAt: string;
  unfrozenAt: string | null;
}

export interface Membership {
  id: UUID;
  member: MemberRef;
  plan: PlanSnapshot;
  branchId: UUID;
  branchName: string;
  startDate: string;
  /** Includes freeze extensions. */
  endDate: string;
  status: MembershipStatus;
  /** endDate − today (0 = last day); null unless ACTIVE or FROZEN. */
  daysLeft: number | null;
  totalFrozenDays: number;
  remainingFreezeDays: number;
  /** The running or scheduled freeze. */
  currentFreeze: FreezePeriod | null;
  freezes: FreezePeriod[];
  pricing: PricePreview;
  invoiceId: UUID | null;
  invoiceNumber: string | null;
  balanceDue: number;
  renewedFromId: UUID | null;
  renewalId: UUID | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
}

export interface MemberMemberships {
  /** The ACTIVE or FROZEN one. */
  current: Membership | null;
  /** Newest startDate first. */
  memberships: Membership[];
}

export interface MembershipStatusSummary {
  memberId: UUID;
  status: MembershipStatus | 'NONE';
  membershipId: UUID | null;
  planName: string | null;
  startDate: string | null;
  endDate: string | null;
  daysLeft: number | null;
  /** ACTIVE/FROZEN and daysLeft ≤ 7. */
  expiringSoon: boolean;
}

export interface MembershipEvent {
  id: UUID;
  membershipId: UUID;
  planName: string;
  type: MembershipEventType;
  occurredAt: string;
  actorName: string | null;
  details: string | null;
}

export interface MembershipTransaction {
  id: UUID;
  membershipId: UUID;
  type: MembershipTransactionType;
  date: string;
  planName: string;
  invoiceId: UUID | null;
  invoiceNumber: string | null;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
}

export interface ExpiringMembership {
  membershipId: UUID;
  member: MemberRef & { phone: string | null };
  planId: UUID;
  planName: string;
  branchId: UUID;
  branchName: string;
  status: 'ACTIVE' | 'FROZEN';
  endDate: string;
  daysLeft: number;
  balanceDue: number;
}

// ---------------------------------------------------------------------------
// Requests and query params
// ---------------------------------------------------------------------------

export interface PlanListParams extends PageParams {
  search?: string;
  categoryId?: UUID;
  status?: PlanStatus | 'ALL';
  branchId?: UUID;
}

export interface SellMembershipRequest {
  memberId: UUID;
  planId: UUID;
  startDate: string;
  discountPercent: number;
}

export interface RenewMembershipRequest {
  planId?: UUID;
  startDate?: string;
  discountPercent?: number;
}

export interface FreezeMembershipRequest {
  startDate: string;
  endDate: string;
  reason: string;
}

export interface CancelMembershipRequest {
  reason: string;
}

export interface ExpiringParams extends PageParams {
  days?: number;
  branchId?: UUID;
  search?: string;
}
