/**
 * Field rules from docs/api/crm.md ("Field rules"), shared by the mock API and
 * the form schemas. Phone and ID rules follow docs/api/members.md, since a
 * converted lead is registered as a member.
 */
export const NAME_MAX = 60;
export const EMAIL_MAX = 254;
export const SOURCE_DETAIL_MAX = 120;
export const INTEREST_MAX = 200;
export const NOTES_MAX = 1000;
export const LOST_REASON_MAX = 500;
export const ADDRESS_MAX = 120;
export const MAX_SCHEDULE_DAYS = 366;
export const MIN_AGE = 10;
export const MAX_AGE = 120;

const E164 = /^\+[1-9]\d{7,14}$/;
/** Local Sri Lankan numbers: mobiles (07…) and landlines (011…). */
const LK_LOCAL = /^0([1-9]\d{8})$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

/** Digits of a phone search, matched against E.164 (a local leading 0 is dropped). */
export function phoneDigits(search: string): string {
  const digits = search.replace(/\D/g, '');
  return digits.startsWith('0') ? digits.slice(1) : digits;
}

export const ID_PATTERNS = {
  NIC: /^(\d{9}[VX]|\d{12})$/,
  PASSPORT: /^[A-Z0-9]{6,9}$/,
  DRIVING_LICENCE: /^[A-Z]\d{7}$/,
} as const;

const colomboDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' });

/** Today's date (YYYY-MM-DD) in Asia/Colombo. */
export function todayInColombo(now: Date = new Date()): string {
  return colomboDay.format(now);
}

/** Whole years between a YYYY-MM-DD birth date and `today`. */
export function ageOn(dateOfBirth: string, today: string): number {
  const [by, bm, bd] = dateOfBirth.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  if (!by || !bm || !bd || !ty || !tm || !td) return NaN;
  const hadBirthday = tm > bm || (tm === bm && td >= bd);
  return ty - by - (hadBirthday ? 0 : 1);
}

/**
 * `<input type="datetime-local">` value (Colombo wall time, minutes) → ISO
 * instant. Colombo is UTC+05:30 all year (no DST).
 */
export function colomboLocalToIso(value: string): string {
  return new Date(`${value}:00+05:30`).toISOString();
}

/** ISO instant → `datetime-local` value in Colombo time. */
export function isoToColomboLocal(iso: string): string {
  const shifted = new Date(new Date(iso).getTime() + 330 * 60_000);
  return shifted.toISOString().slice(0, 16);
}

/** A `datetime-local` value `minutes` from now (Colombo time). */
export function colomboLocalIn(minutes: number, now: Date = new Date()): string {
  return isoToColomboLocal(new Date(now.getTime() + minutes * 60_000).toISOString());
}
