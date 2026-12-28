import { z } from 'zod';

import { PLAN_CODES } from './types';

/** Rules shared with the mock handlers (docs/api/tenant.md, Types). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const BRANCH_CODE_PATTERN = /^[A-Z0-9-]{2,10}$/;
export const E164_PATTERN = /^\+[1-9]\d{7,14}$/;
export const REASON_MAX = 500;
export const EMAIL_MAX = 254;
export const DEFAULT_TIMEZONE = 'Asia/Colombo';

/** True for an IANA time zone the browser knows, e.g. `Asia/Colombo`. */
export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const phone = z.string().trim().regex(E164_PATTERN, 'Use international format, e.g. +94771234567');
const email = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(EMAIL_MAX, `At most ${EMAIL_MAX} characters`);

export const registerGymSchema = z.object({
  gym: z.object({
    name: z.string().trim().min(2, 'At least 2 characters').max(80, 'At most 80 characters'),
    // The backend lower-cases the slug before checking it (docs/api/tenant.md).
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, 'At least 3 characters')
      .max(40, 'At most 40 characters')
      .regex(SLUG_PATTERN, 'Lowercase letters, numbers and single hyphens only'),
    contactPhone: phone,
    address: z.string().trim().min(5, 'Enter the address').max(200, 'At most 200 characters'),
  }),
  owner: z.object({
    fullName: z.string().trim().min(2, 'At least 2 characters').max(80, 'At most 80 characters'),
    email,
    phone,
  }),
  plan: z.enum(PLAN_CODES, { message: 'Choose a plan' }),
  startTrial: z.boolean(),
});
export type RegisterGymValues = z.infer<typeof registerGymSchema>;

export const branchSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(80, 'At most 80 characters'),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(BRANCH_CODE_PATTERN, '2–10 characters: A–Z, 0–9 or hyphen'),
  address: z.string().trim().min(5, 'Enter the address').max(200, 'At most 200 characters'),
  phone,
  email: z.union([z.literal(''), email]),
  timezone: z
    .string()
    .trim()
    .min(1, 'Choose a time zone')
    .refine((tz) => tz === '' || isTimeZone(tz), 'Choose a valid time zone'),
  active: z.boolean(),
});
export type BranchValues = z.infer<typeof branchSchema>;

/** Add / settings form; activating and deactivating are separate row actions. */
export const branchFormSchema = branchSchema.omit({ active: true });
export type BranchFormValues = z.infer<typeof branchFormSchema>;

export const statusReasonSchema = z
  .string()
  .trim()
  .min(1, 'Give a reason')
  .max(REASON_MAX, `At most ${REASON_MAX} characters`);
