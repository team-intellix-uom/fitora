/**
 * Tenant & Branch domain types. CONTRACT: mirror docs/api/tenant.md.
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 */
import type { PageParams, UUID } from '@/lib/api/types';

export const TENANT_STATUSES = ['TRIAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

/** Fixed list for CORE; there is no plans endpoint. */
export const PLAN_CODES = ['BASIC', 'STANDARD', 'PREMIUM'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export type TenantStatusAction = 'SUSPEND' | 'ACTIVATE' | 'CANCEL';

export interface TenantSummary {
  id: UUID;
  name: string;
  slug: string;
  ownerEmail: string;
  plan: PlanCode;
  status: TenantStatus;
  branchCount: number;
  createdAt: string;
}

export interface TenantOwner {
  fullName: string;
  email: string;
  phone: string;
}

export interface TenantSubscription {
  plan: PlanCode;
  status: TenantStatus;
  startedOn: string;
  trialEndsOn: string | null;
  currentPeriodEndsOn: string | null;
}

export interface TenantDetail extends TenantSummary {
  contactPhone: string;
  address: string;
  timezone: string;
  owner: TenantOwner;
  subscription: TenantSubscription;
  statusChangedAt: string;
  statusReason: string | null;
}

export interface TenantSearchParams extends PageParams {
  status?: TenantStatus;
  plan?: PlanCode;
  search?: string;
}

export interface RegisterTenantRequest {
  gym: { name: string; slug: string; contactPhone: string; address: string };
  owner: TenantOwner;
  plan: PlanCode;
  startTrial: boolean;
}

export interface ChangeTenantStatusRequest {
  action: TenantStatusAction;
  reason?: string;
}

export interface Branch {
  id: UUID;
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string | null;
  timezone: string;
  active: boolean;
  createdAt: string;
}

export interface CreateBranchRequest {
  name: string;
  code: string;
  address: string;
  phone: string;
  email?: string | null;
  timezone?: string;
}

export type UpdateBranchRequest = Partial<CreateBranchRequest & { active: boolean }>;
