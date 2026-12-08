import type { BadgeVariant } from '@/components/ui';

import type {
  FollowUpChannel,
  FollowUpOutcome,
  FollowUpStatus,
  Gender,
  IdType,
  LeadSource,
  LeadStatus,
} from './types';

export const LEAD_STATUS_BADGE: Record<LeadStatus, { label: string; variant: BadgeVariant }> = {
  NEW: { label: 'New', variant: 'pending' },
  CONTACTED: { label: 'Contacted', variant: 'pending' },
  TRIAL: { label: 'Trial', variant: 'active' },
  CONVERTED: { label: 'Converted', variant: 'active' },
  LOST: { label: 'Lost', variant: 'expired' },
};

export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  WALK_IN: 'Walk-in',
  PHONE: 'Phone',
  WEBSITE: 'Website',
  SOCIAL_MEDIA: 'Social media',
  REFERRAL: 'Referral',
  OTHER: 'Other',
};

export const CHANNEL_LABEL: Record<FollowUpChannel, string> = {
  CALL: 'Call',
  WHATSAPP: 'WhatsApp',
  SMS: 'SMS',
  EMAIL: 'Email',
  VISIT: 'Visit',
  OTHER: 'Other',
};

export const OUTCOME_LABEL: Record<FollowUpOutcome, string> = {
  REACHED: 'Reached',
  NO_ANSWER: 'No answer',
  LEFT_MESSAGE: 'Left a message',
  WRONG_NUMBER: 'Wrong number',
};

export const FOLLOW_UP_STATUS_LABEL: Record<FollowUpStatus, string> = {
  SCHEDULED: 'Scheduled',
  DONE: 'Done',
  CANCELLED: 'Cancelled',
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

export const isOpenStatus = (status: LeadStatus) =>
  status === 'NEW' || status === 'CONTACTED' || status === 'TRIAL';
