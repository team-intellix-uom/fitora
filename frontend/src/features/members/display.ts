import type { BadgeVariant } from '@/components/ui';

import { ageOn, todayInColombo } from './fieldRules';
import type {
  Address,
  DocumentCategory,
  Gender,
  IdType,
  MemberStatus,
  MemberSummary,
  PortalAccess,
  Severity,
} from './types';

export const MEMBER_STATUS_BADGE: Record<MemberStatus, { label: string; variant: BadgeVariant }> = {
  ACTIVE: { label: 'Active', variant: 'active' },
  INACTIVE: { label: 'Inactive', variant: 'pending' },
  ARCHIVED: { label: 'Archived', variant: 'neutral' },
  ERASED: { label: 'Erased', variant: 'expired' },
};

export const GENDER_LABEL: Record<Gender, string> = {
  MALE: 'Male',
  FEMALE: 'Female',
  OTHER: 'Other',
  PREFER_NOT_TO_SAY: 'Prefer not to say',
};

export const ID_TYPE_LABEL: Record<IdType, string> = {
  NIC: 'NIC',
  PASSPORT: 'Passport',
  DRIVING_LICENCE: 'Driving licence',
};

export const SEVERITY_LABEL: Record<Severity, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
};

/** Archived and erased members can't be changed (server: MEMBER_ARCHIVED, MEMBER_ERASED). */
export const isReadOnlyMember = (m: Pick<MemberSummary, 'status'>) =>
  m.status === 'ARCHIVED' || m.status === 'ERASED';

type Named = Pick<MemberSummary, 'firstName' | 'lastName'>;

export const memberFullName = (m: Named) => `${m.firstName} ${m.lastName}`;

export const memberInitials = (m: Named) =>
  `${m.firstName.charAt(0)}${m.lastName.charAt(0)}`.toUpperCase();

export const PORTAL_ACCESS_LABEL: Record<PortalAccess, string> = {
  NONE: 'No portal access',
  INVITED: 'Invited, not signed in yet',
  ACTIVE: 'Active',
};

export const DOCUMENT_CATEGORY_LABEL: Record<DocumentCategory, string> = {
  ID_COPY: 'ID copy',
  MEDICAL_CLEARANCE: 'Medical clearance',
  WAIVER: 'Waiver',
  OTHER: 'Other',
};

export const formatAddress = (a: Address) =>
  [a.line1, a.line2, a.city, a.postalCode].filter(Boolean).join(', ');

/** "31 years" from a YYYY-MM-DD birth date. */
export function ageText(dateOfBirth: string): string {
  const age = ageOn(dateOfBirth, todayInColombo());
  return Number.isFinite(age) ? `${age} years` : '';
}

/** 2048 -> "2 KB", 3_500_000 -> "3.3 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
