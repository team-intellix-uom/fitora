/**
 * Field rules from docs/api/members.md ("Field rules"), shared by the mock API
 * and the registration/edit form schemas so both enforce the same thing.
 */
import type { IdType } from './types';

export const NAME_MAX = 60;
export const ADDRESS_MAX = 120;
export const CONDITION_MAX = 120;
export const HEALTH_NOTES_MAX = 1000;
export const MIN_AGE = 10;
export const MAX_AGE = 120;
export const MAX_EMERGENCY_CONTACTS = 5;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const DOCUMENT_DESCRIPTION_MAX = 200;
export const DOCUMENT_LIMIT = 20;
export const NOTE_MAX = 2000;
export const PIN_LIMIT = 5;

const E164 = /^\+[1-9]\d{7,14}$/;
/** Local Sri Lankan numbers: mobiles (07…) and landlines (011…, 081…). */
const LK_LOCAL = /^0([1-9]\d{8})$/;

export function isE164(value: string): boolean {
  return E164.test(value);
}

/**
 * Accepts local Sri Lankan numbers ("077 123 4567", "011 250 0000") and E.164;
 * returns E.164, or null when it is neither.
 */
export function toE164(input: string): string | null {
  const compact = input.replace(/[\s()-]/g, '');
  const local = LK_LOCAL.exec(compact);
  if (local) return `+94${local[1]}`;
  return isE164(compact) ? compact : null;
}

/** "+94771234567" -> "077 123 4567"; other numbers are returned unchanged. */
export function formatPhone(e164: string): string {
  const lk = /^\+94(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return lk ? `0${lk[1]} ${lk[2]} ${lk[3]}` : e164;
}

const ID_PATTERNS: Record<IdType, RegExp> = {
  NIC: /^(\d{9}[VX]|\d{12})$/,
  PASSPORT: /^[A-Z0-9]{6,9}$/,
  DRIVING_LICENCE: /^[A-Z]\d{7}$/,
};

/** fieldErrors[].code for a bad idNumber, per id type. */
export const ID_ERROR_CODE: Record<IdType, string> = {
  NIC: 'INVALID_NIC',
  PASSPORT: 'INVALID_PASSPORT',
  DRIVING_LICENCE: 'INVALID_LICENCE',
};

/** ID numbers are stored trimmed and upper-case. */
export function normalizeIdNumber(value: string): string {
  return value.trim().toUpperCase();
}

export function isValidIdNumber(idType: IdType, value: string): boolean {
  return ID_PATTERNS[idType].test(normalizeIdNumber(value));
}

/** Whole years between a YYYY-MM-DD birth date and `today` (YYYY-MM-DD). */
export function ageOn(dateOfBirth: string, today: string): number {
  const [by, bm, bd] = dateOfBirth.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  if (!by || !bm || !bd || !ty || !tm || !td) return NaN;
  const hadBirthday = tm > bm || (tm === bm && td >= bd);
  return ty - by - (hadBirthday ? 0 : 1);
}

const colomboDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' });

/** Today as YYYY-MM-DD in Asia/Colombo. */
export function todayInColombo(now: Date = new Date()): string {
  return colomboDay.format(now);
}
