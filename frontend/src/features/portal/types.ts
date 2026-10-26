/**
 * Member Portal domain types. Mirror docs/api/portal.md.
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 */
import type { UUID } from '@/lib/api/types';

export const MEMBERSHIP_STATUSES = ['ACTIVE', 'EXPIRING', 'EXPIRED', 'FROZEN'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export interface MyMembership {
  status: MembershipStatus;
  planName: string;
  /** YYYY-MM-DD */
  endDate: string;
  /** Whole days from today to endDate; 0 once expired. */
  daysLeft: number;
}

export interface MyDashboard {
  /** null = the member has no membership. */
  membership: MyMembership | null;
  /** LKR, 2 decimals; 0 = nothing owed. */
  outstandingBalance: number;
  unreadCount: number;
}

/** One of my own visits (GET /me/attendance). */
export interface MyVisit {
  id: UUID;
  checkInAt: string;
  /** null = still in the gym. */
  checkOutAt: string | null;
  branchName: string;
}
