/**
 * CRM domain types (docs/api/crm.md › Types).
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 */
import type { PageParams, UUID } from '@/lib/api/types';

export const LEAD_STATUSES = ['NEW', 'CONTACTED', 'TRIAL', 'CONVERTED', 'LOST'] as const;
/** Open: NEW, CONTACTED, TRIAL. Closed: CONVERTED (final), LOST (can be reopened). */
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const OPEN_STATUSES = ['NEW', 'CONTACTED', 'TRIAL'] as const satisfies readonly LeadStatus[];

export const LEAD_SOURCES = [
  'WALK_IN',
  'PHONE',
  'WEBSITE',
  'SOCIAL_MEDIA',
  'REFERRAL',
  'OTHER',
] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const FOLLOW_UP_CHANNELS = ['CALL', 'WHATSAPP', 'SMS', 'EMAIL', 'VISIT', 'OTHER'] as const;
export type FollowUpChannel = (typeof FOLLOW_UP_CHANNELS)[number];

export type FollowUpStatus = 'SCHEDULED' | 'DONE' | 'CANCELLED';

export const FOLLOW_UP_OUTCOMES = ['REACHED', 'NO_ANSWER', 'LEFT_MESSAGE', 'WRONG_NUMBER'] as const;
export type FollowUpOutcome = (typeof FOLLOW_UP_OUTCOMES)[number];

export interface Lead {
  id: UUID;
  branchId: UUID;
  branchName: string | null;
  firstName: string;
  lastName: string | null;
  fullName: string;
  /** E.164 */
  phone: string;
  email: string | null;
  source: LeadSource;
  sourceDetail: string | null;
  interest: string | null;
  notes: string | null;
  status: LeadStatus;
  lostReason: string | null;
  statusChangedAt: string;
  lastContactedAt: string | null;
  nextFollowUpAt: string | null;
  overdue: boolean;
  convertedMember: { id: UUID; memberNumber: string } | null;
  convertedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FollowUp {
  id: UUID;
  leadId: UUID;
  channel: FollowUpChannel;
  status: FollowUpStatus;
  dueAt: string | null;
  completedAt: string | null;
  outcome: FollowUpOutcome | null;
  notes: string | null;
  overdue: boolean;
  createdAt: string;
}

/** A row of the follow-up work queue (GET /leads/followups). */
export interface FollowUpQueueItem extends FollowUp {
  lead: { id: UUID; fullName: string; phone: string; status: LeadStatus; branchId: UUID };
}

/** `followUp` filter of GET /leads. */
export type LeadFollowUpFilter = 'OVERDUE' | 'DUE' | 'NONE';
/** `due` filter of GET /leads/followups. */
export type QueueDue = 'OVERDUE' | 'DUE' | 'UPCOMING';

export interface LeadSearchParams extends PageParams {
  status?: LeadStatus[];
  source?: LeadSource[];
  search?: string;
  followUp?: LeadFollowUpFilter;
  /** OWNER only: a branch id or 'ALL'; replaces X-Branch-Id. */
  branchId?: string;
}

export interface FollowUpQueueParams extends PageParams {
  due?: QueueDue;
  /** OWNER only: a branch id or 'ALL'. */
  branchId?: string;
}

export interface FollowUpPlan {
  channel: FollowUpChannel;
  dueAt: string;
}

export interface CreateLeadRequest {
  firstName: string;
  lastName: string | null;
  phone: string;
  email: string | null;
  source: LeadSource;
  sourceDetail: string | null;
  interest: string | null;
  notes: string | null;
  branchId?: UUID | null;
  firstFollowUp?: FollowUpPlan | null;
}

export type UpdateLeadRequest = Partial<Omit<CreateLeadRequest, 'firstFollowUp'>>;

export interface ChangeStatusRequest {
  status: LeadStatus;
  lostReason?: string | null;
}

export type NewFollowUpRequest =
  | { action: 'SCHEDULE'; channel: FollowUpChannel; dueAt: string; notes?: string | null }
  | {
      action: 'LOG';
      channel: FollowUpChannel;
      outcome: FollowUpOutcome;
      completedAt?: string | null;
      notes?: string | null;
    };

export interface CompleteFollowUpRequest {
  outcome: FollowUpOutcome;
  notes?: string | null;
  completedAt?: string | null;
  next?: FollowUpPlan | null;
}

export interface RescheduleFollowUpRequest {
  channel?: FollowUpChannel;
  dueAt?: string;
  notes?: string | null;
}

export const GENDERS = ['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY'] as const;
export type Gender = (typeof GENDERS)[number];
export const ID_TYPES = ['NIC', 'PASSPORT', 'DRIVING_LICENCE'] as const;
export type IdType = (typeof ID_TYPES)[number];

/** POST /leads/{id}/convert: the member registration fields (docs/api/members.md). */
export interface ConvertLeadRequest {
  firstName: string;
  lastName: string;
  preferredName: string | null;
  gender: Gender;
  dateOfBirth: string;
  phone: string;
  email: string | null;
  address: { line1: string; line2: string | null; city: string; postalCode: string | null };
  idType: IdType;
  idNumber: string;
  homeBranchId?: UUID | null;
  joinedOn?: string | null;
  emergencyContacts: {
    name: string;
    relationship: string;
    phone: string;
    alternatePhone: string | null;
  }[];
}

export interface ConversionResult {
  lead: Lead;
  member: { id: UUID; memberNumber: string; fullName: string };
}

export interface CompletionResult {
  completed: FollowUp;
  next: FollowUp | null;
}
