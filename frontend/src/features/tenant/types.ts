/**
 * Tenant & Branch types. Mirror docs/api/tenant.md (backend: com.fitora.tenant.web.dto).
 * Dates (`startedOn`, …) are YYYY-MM-DD; timestamps (`createdAt`, …) are ISO-8601 UTC.
 */
import type { PageParams, UUID } from '@/lib/api/types';

export const TENANT_STATUSES = ['TRIAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

/** Fixed list for CORE; there is no plans endpoint. */
export const PLAN_CODES = ['BASIC', 'STANDARD', 'PREMIUM'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

/** ISO 4217 codes a gym can work in (FR-TEN-02); fixed list for CORE. */
export const CURRENCY_CODES = ['LKR', 'USD', 'EUR', 'GBP', 'INR'] as const;
export type CurrencyCode = (typeof CURRENCY_CODES)[number];
export const DEFAULT_CURRENCY: CurrencyCode = 'LKR';

export const TENANT_STATUS_ACTIONS = ['ACTIVATE', 'SUSPEND', 'CANCEL'] as const;
export type TenantStatusAction = (typeof TENANT_STATUS_ACTIONS)[number];

export interface TenantSummary {
  id: UUID;
  name: string;
  /** Shown as "Gym ID": staff type it to sign in. */
  slug: string;
  ownerEmail: string;
  plan: PlanCode;
  status: TenantStatus;
  /** Set at registration (default LKR). */
  currency: CurrencyCode;
  /** Active and inactive branches. */
  branchCount: number;
  createdAt: string;
}

export interface TenantDetail extends TenantSummary {
  contactPhone: string;
  address: string;
  timezone: string;
  owner: { fullName: string; email: string; phone: string };
  subscription: {
    plan: PlanCode;
    status: TenantStatus;
    startedOn: string;
    trialEndsOn: string | null;
    currentPeriodEndsOn: string | null;
  };
  statusChangedAt: string;
  /** Reason of the last status change; every change is in the status history. */
  statusReason: string | null;
}

export interface TenantSearchParams extends PageParams {
  status?: TenantStatus;
  plan?: PlanCode;
  search?: string;
}

export interface RegisterTenantRequest {
  gym: { name: string; slug: string; contactPhone: string; address: string };
  owner: { fullName: string; email: string; phone: string };
  plan: PlanCode;
  startTrial: boolean;
  /** Optional for the API (default LKR); the form always sends it. */
  currency?: CurrencyCode;
}

/** PATCH /platform/tenants/{id}/plan (FR-TEN-08). The same plan again is a no-op. */
export interface ChangeTenantPlanRequest {
  plan: PlanCode;
  /** Required, 1–500 characters. */
  reason: string;
}

export interface ChangeTenantStatusRequest {
  action: TenantStatusAction;
  /** Required for every action (FR-TEN-07), 1–500 characters. */
  reason: string;
}

/** REGISTER, then one entry per status change and per plan change. */
export type TenantHistoryAction = 'REGISTER' | TenantStatusAction | 'CHANGE_PLAN';

/** GET /platform/tenants/{id}/status-history, newest first. */
export interface TenantStatusHistoryEntry {
  id: UUID;
  action: TenantHistoryAction;
  /** null for REGISTER. */
  fromStatus: TenantStatus | null;
  /** For CHANGE_PLAN the same as fromStatus: the status doesn't change. */
  toStatus: TenantStatus;
  /** Set only for CHANGE_PLAN. */
  fromPlan: PlanCode | null;
  /** Set only for CHANGE_PLAN. */
  toPlan: PlanCode | null;
  /** null for REGISTER. */
  reason: string | null;
  /** User id; null until auth exists. */
  changedBy: UUID | null;
  changedAt: string;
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
  email: string | null;
  timezone: string;
}

/** A field left out is unchanged; `email: null` clears the email. */
export type UpdateBranchRequest = Partial<CreateBranchRequest & { active: boolean }>;
