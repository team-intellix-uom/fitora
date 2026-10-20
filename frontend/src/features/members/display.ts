import type { BadgeVariant } from '@/components/ui';

import type { Gender, IdType, MemberStatus, MemberSummary, Severity } from './types';

export const MEMBER_STATUS_BADGE: Record<MemberStatus, { label: string; variant: BadgeVariant }> = {
  ACTIVE: { label: 'Active', variant: 'active' },
  INACTIVE: { label: 'Inactive', variant: 'pending' },
  ARCHIVED: { label: 'Archived', variant: 'neutral' },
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

type Named = Pick<MemberSummary, 'firstName' | 'lastName'>;

export const memberFullName = (m: Named) => `${m.firstName} ${m.lastName}`;

export const memberInitials = (m: Named) =>
  `${m.firstName.charAt(0)}${m.lastName.charAt(0)}`.toUpperCase();
