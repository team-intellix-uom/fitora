/**
 * Form schemas of the tenant screens and their mapping to API requests
 * (docs/api/tenant.md). Field names equal the API's, so server fieldErrors land on
 * the right input via applyFieldErrors. Schemas only validate; values are
 * normalised in the to…Request functions.
 */
import { z } from 'zod';

import {
  ADDRESS_MAX,
  ADDRESS_MIN,
  BRANCH_CODE,
  DEFAULT_TIME_ZONE,
  EMAIL,
  EMAIL_MAX,
  NAME_MAX,
  NAME_MIN,
  REASON_MAX,
  SLUG,
  SLUG_MAX,
  SLUG_MIN,
  isTimeZone,
  toE164,
} from './fieldRules';
import {
  CURRENCY_CODES,
  DEFAULT_CURRENCY,
  PLAN_CODES,
  type Branch,
  type CreateBranchRequest,
  type RegisterTenantRequest,
} from './types';

const text = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .refine((v) => !v || v.length >= min, `Use at least ${min} characters`)
    .refine((v) => v.length <= max, `Use at most ${max} characters`);

const phone = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .refine((v) => !v || toE164(v) !== null, 'Enter a valid phone number, e.g. 077 123 4567');

const optionalEmail = z
  .string()
  .trim()
  .refine((v) => !v || EMAIL.test(v), 'Enter a valid email address')
  .refine((v) => v.length <= EMAIL_MAX, `Use at most ${EMAIL_MAX} characters`);

const e164 = (value: string) => toE164(value) ?? value;

// ---------------------------------------------------------------------------
// Register a gym
// ---------------------------------------------------------------------------

export const registerTenantSchema = z.object({
  gym: z.object({
    name: text('Gym name', NAME_MIN, NAME_MAX),
    slug: text('Gym ID', SLUG_MIN, SLUG_MAX).refine(
      (v) => !v || SLUG.test(v.toLowerCase()),
      'Use letters, numbers and single hyphens, e.g. iron-temple',
    ),
    contactPhone: phone('Phone'),
    address: text('Address', ADDRESS_MIN, ADDRESS_MAX),
  }),
  owner: z.object({
    fullName: text('Full name', NAME_MIN, NAME_MAX),
    email: optionalEmail.refine((v) => v !== '', 'Email is required'),
    phone: phone('Phone'),
  }),
  plan: z.enum(PLAN_CODES),
  startTrial: z.boolean(),
  currency: z.enum(CURRENCY_CODES, { message: 'Choose a currency' }),
});

export type RegisterTenantForm = z.infer<typeof registerTenantSchema>;

export const emptyRegistration: RegisterTenantForm = {
  gym: { name: '', slug: '', contactPhone: '', address: '' },
  owner: { fullName: '', email: '', phone: '' },
  plan: 'BASIC',
  startTrial: true,
  currency: DEFAULT_CURRENCY,
};

export function toRegisterRequest(v: RegisterTenantForm): RegisterTenantRequest {
  return {
    gym: {
      name: v.gym.name,
      slug: v.gym.slug.toLowerCase(),
      contactPhone: e164(v.gym.contactPhone),
      address: v.gym.address,
    },
    owner: {
      fullName: v.owner.fullName,
      email: v.owner.email.toLowerCase(),
      phone: e164(v.owner.phone),
    },
    plan: v.plan,
    startTrial: v.startTrial,
    currency: v.currency,
  };
}

// ---------------------------------------------------------------------------
// Status change (every action needs a reason)
// ---------------------------------------------------------------------------

export const statusReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Give a reason')
    .max(REASON_MAX, `Use at most ${REASON_MAX} characters`),
});

export type StatusReasonForm = z.infer<typeof statusReasonSchema>;

// ---------------------------------------------------------------------------
// Plan change (FR-TEN-08): a plan and a reason
// ---------------------------------------------------------------------------

export const changePlanSchema = statusReasonSchema.extend({
  plan: z.enum(PLAN_CODES, { message: 'Choose a plan' }),
});

export type ChangePlanForm = z.infer<typeof changePlanSchema>;

// ---------------------------------------------------------------------------
// Branch
// ---------------------------------------------------------------------------

export const branchSchema = z.object({
  name: text('Branch name', NAME_MIN, NAME_MAX),
  code: z
    .string()
    .trim()
    .min(1, 'Code is required')
    .refine(
      (v) => !v || BRANCH_CODE.test(v.toUpperCase()),
      'Use 2 to 10 letters, numbers or hyphens, e.g. CMB',
    ),
  address: text('Address', ADDRESS_MIN, ADDRESS_MAX),
  phone: phone('Phone'),
  email: optionalEmail,
  timezone: z.string().refine(isTimeZone, 'Choose a time zone'),
});

export type BranchForm = z.infer<typeof branchSchema>;

export function branchToForm(branch?: Branch): BranchForm {
  return {
    name: branch?.name ?? '',
    code: branch?.code ?? '',
    address: branch?.address ?? '',
    phone: branch?.phone ?? '',
    email: branch?.email ?? '',
    timezone: branch?.timezone ?? DEFAULT_TIME_ZONE,
  };
}

export function toBranchRequest(v: BranchForm): CreateBranchRequest {
  return {
    name: v.name,
    code: v.code.toUpperCase(),
    address: v.address,
    phone: e164(v.phone),
    email: v.email.toLowerCase() || null,
    timezone: v.timezone,
  };
}
