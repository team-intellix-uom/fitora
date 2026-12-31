/**
 * Field rules of docs/api/tenant.md (backend: tenant.domain.FieldRules), shared by the
 * form schemas and the mock API.
 */
export const NAME_MIN = 2;
export const NAME_MAX = 80;
export const SLUG_MIN = 3;
export const SLUG_MAX = 40;
export const ADDRESS_MIN = 5;
export const ADDRESS_MAX = 200;
export const EMAIL_MAX = 254;
export const REASON_MAX = 500;
export const TRIAL_DAYS = 14;
export const DEFAULT_TIME_ZONE = 'Asia/Colombo';

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const BRANCH_CODE = /^[A-Z0-9-]{2,10}$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164 = /^\+[1-9]\d{7,14}$/;
/** Local Sri Lankan numbers: mobiles (07…) and landlines (011…). */
const LK_LOCAL = /^0([1-9]\d{8})$/;

export function isE164(value: string): boolean {
  return E164.test(value);
}

/** "077 123 4567" or E.164 → E.164; null when it is neither. */
export function toE164(input: string): string | null {
  const compact = input.replace(/[\s()-]/g, '');
  const local = LK_LOCAL.exec(compact);
  if (local) return `+94${local[1]}`;
  return isE164(compact) ? compact : null;
}

/** "+94771234567" → "077 123 4567"; other numbers unchanged. */
export function formatPhone(e164: string): string {
  const lk = /^\+94(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return lk ? `0${lk[1]} ${lk[2]} ${lk[3]}` : e164;
}

/** Suggested gym ID for a gym name: "Iron Temple (Galle)" → "iron-temple-galle". */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, SLUG_MAX)
    .replace(/^-+|-+$/g, '');
}

export function isTimeZone(value: string): boolean {
  try {
    // An IANA region, not an offset such as "+05:30".
    return /^[A-Za-z]/.test(value) && !!new Intl.DateTimeFormat('en', { timeZone: value });
  } catch {
    return false;
  }
}

/** Every IANA time zone the browser knows, plus `current` if it isn't one of them. */
export function timeZoneOptions(current?: string): string[] {
  const zones = Intl.supportedValuesOf('timeZone');
  return [...new Set([DEFAULT_TIME_ZONE, ...(current ? [current] : []), ...zones])].sort();
}
