/**
 * Members domain types. Mirror docs/api/members.md (CONTRACT: change the doc first).
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 */
import type { PageParams, UUID } from '@/lib/api/types';

export const MEMBER_STATUSES = ['ACTIVE', 'INACTIVE', 'ARCHIVED', 'ERASED'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const GENDERS = ['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY'] as const;
export type Gender = (typeof GENDERS)[number];

export const ID_TYPES = ['NIC', 'PASSPORT', 'DRIVING_LICENCE'] as const;
export type IdType = (typeof ID_TYPES)[number];

export const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type Severity = (typeof SEVERITIES)[number];

export type PortalAccess = 'NONE' | 'INVITED' | 'ACTIVE';

export const DOCUMENT_CATEGORIES = ['ID_COPY', 'MEDICAL_CLEARANCE', 'WAIVER', 'OTHER'] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export interface Address {
  line1: string;
  line2: string | null;
  city: string;
  postalCode: string | null;
}

export interface EmergencyContact {
  id: UUID;
  name: string;
  relationship: string;
  /** E.164 */
  phone: string;
  alternatePhone: string | null;
}

export interface HealthWarning {
  id: UUID;
  condition: string;
  severity: Severity;
  notes: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Row in the members list. */
export interface MemberSummary {
  id: UUID;
  /** "MEM-000001" */
  memberNumber: string;
  firstName: string;
  lastName: string;
  preferredName: string | null;
  /** Null only when ERASED. */
  phone: string | null;
  email: string | null;
  photoUrl: string | null;
  status: MemberStatus;
  homeBranchId: UUID;
  homeBranchName: string;
  assignedTrainerId: UUID | null;
  assignedTrainerName: string | null;
  /** YYYY-MM-DD */
  joinedOn: string;
  activeHealthWarningCount: number;
  highestActiveSeverity: Severity | null;
}

/** Full profile. Date of birth, address and ID are null only when ERASED. */
export interface Member extends MemberSummary {
  gender: Gender;
  /** YYYY-MM-DD */
  dateOfBirth: string | null;
  address: Address | null;
  idType: IdType | null;
  idNumber: string | null;
  qrToken: string;
  portalAccess: PortalAccess;
  emergencyContacts: EmergencyContact[];
  healthWarnings: HealthWarning[];
  archivedAt: string | null;
  archiveReason: string | null;
  erasedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MemberNote {
  id: UUID;
  body: string;
  pinned: boolean;
  authorId: UUID;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemberDocument {
  id: UUID;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  category: DocumentCategory;
  description: string | null;
  /** Pre-signed GET URL. */
  url: string;
  uploadedById: UUID;
  uploadedByName: string;
  uploadedAt: string;
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export type EmergencyContactInput = Omit<EmergencyContact, 'id'> & { id?: UUID };
export type HealthWarningInput = Pick<
  HealthWarning,
  'condition' | 'severity' | 'notes' | 'active'
> & {
  id?: UUID;
};

interface MemberDetailsInput {
  firstName: string;
  lastName: string;
  preferredName: string | null;
  gender: Gender;
  dateOfBirth: string;
  phone: string;
  email: string | null;
  address: Address;
  idType: IdType;
  idNumber: string;
  /** Register: defaults to X-Branch-Id when omitted. */
  homeBranchId?: UUID;
  joinedOn?: string;
}

export interface RegisterMemberRequest extends MemberDetailsInput {
  emergencyContacts: EmergencyContactInput[];
  healthWarnings: HealthWarningInput[];
  createPortalAccess: boolean;
}

export interface UpdateMemberRequest extends MemberDetailsInput {
  homeBranchId: UUID;
  joinedOn: string;
  status: Exclude<MemberStatus, 'ARCHIVED' | 'ERASED'>;
}

export interface MemberSearchParams extends PageParams {
  search?: string;
  /** Omitted = ACTIVE + INACTIVE. */
  status?: MemberStatus[];
  /** OWNER only: a branch id, or `ALL` for every branch instead of X-Branch-Id. */
  branchId?: string;
  /** A trainer id, or `none` for members without a trainer. */
  trainerId?: string;
  gender?: Gender;
  hasHealthWarnings?: boolean;
  joinedFrom?: string;
  joinedTo?: string;
}
