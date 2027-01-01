import { z } from 'zod';

import { hasTwoDecimals, SLOT_STEP_MINUTES } from '../lib/rules';
import type { PtPackage, PtPackageRequest } from '../types';

/** Limits from docs/api/training.md#types (PtPackage). */
export const NAME_MAX_LENGTH = 100;
export const DESCRIPTION_MAX_LENGTH = 500;
export const MAX_SESSIONS = 200;
export const MAX_VALIDITY_DAYS = 730;
export const MIN_DURATION_MINUTES = 15;
export const MAX_DURATION_MINUTES = 180;

/** 15, 30, … 180 minutes. */
export const SESSION_DURATIONS = Array.from(
  { length: MAX_DURATION_MINUTES / SLOT_STEP_MINUTES },
  (_, i) => (i + 1) * SLOT_STEP_MINUTES,
);

const number = (message: string) => z.number({ invalid_type_error: message });
const wholeNumber = (max: number, unit: string) => {
  const message = `Enter 1 to ${max} ${unit}`;
  return number(message).int(message).min(1, message).max(max, message);
};

export const ptPackageSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name')
    .max(NAME_MAX_LENGTH, `Use ${NAME_MAX_LENGTH} characters or fewer`),
  description: z
    .string()
    .max(DESCRIPTION_MAX_LENGTH, `Use ${DESCRIPTION_MAX_LENGTH} characters or fewer`),
  sessionCount: wholeNumber(MAX_SESSIONS, 'sessions'),
  validityDays: wholeNumber(MAX_VALIDITY_DAYS, 'days'),
  sessionDurationMinutes: number('Choose a session length')
    .int()
    .min(MIN_DURATION_MINUTES, 'Choose a session length')
    .max(MAX_DURATION_MINUTES, 'Choose a session length')
    .refine((m) => m % SLOT_STEP_MINUTES === 0, 'Use 15-minute steps'),
  price: number('Enter a price of 0 or more')
    .min(0, 'Enter a price of 0 or more')
    .refine(hasTwoDecimals, 'At most 2 decimal places'),
  taxRatePercent: number('Enter a tax rate from 0 to 100')
    .min(0, 'Enter a tax rate from 0 to 100')
    .max(100, 'Enter a tax rate from 0 to 100')
    .refine(hasTwoDecimals, 'At most 2 decimal places'),
});

export type PtPackageFormValues = z.input<typeof ptPackageSchema>;

export const emptyPtPackageValues = (): PtPackageFormValues => ({
  name: '',
  description: '',
  sessionCount: 10,
  validityDays: 60,
  sessionDurationMinutes: 60,
  price: Number.NaN,
  taxRatePercent: 0,
});

export const ptPackageToValues = (p: PtPackage): PtPackageFormValues => ({
  name: p.name,
  description: p.description ?? '',
  sessionCount: p.sessionCount,
  validityDays: p.validityDays,
  sessionDurationMinutes: p.sessionDurationMinutes,
  price: p.price,
  taxRatePercent: p.taxRatePercent,
});

export const valuesToPtPackageRequest = (v: PtPackageFormValues): PtPackageRequest => ({
  name: v.name.trim(),
  description: v.description.trim() || null,
  sessionCount: v.sessionCount,
  validityDays: v.validityDays,
  sessionDurationMinutes: v.sessionDurationMinutes,
  price: v.price,
  taxRatePercent: v.taxRatePercent,
});
