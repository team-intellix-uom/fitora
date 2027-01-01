import {
  CONSUMING_STATUSES,
  type AvailabilitySlot,
  type FreeSlot,
  type MemberPtPackageStatus,
  type OpeningHours,
  type PtSessionStatus,
} from '../types';

import { addDays, dayOfWeekOf, instantAt, toMinutes } from './time';

/**
 * PT rules from docs/api/training.md, shared by the mocks and the UI so both
 * agree on balances, late cancels and free slots.
 */

/** Free-slot and booking grid, in minutes. */
export const SLOT_STEP_MINUTES = 15;
/** Late-cancel window when the branch has no setting (docs/api/training.md). */
export const DEFAULT_LATE_CANCEL_HOURS = 12;

/** LKR or percent with up to 2 decimals -> hundredths (toFixed strips float noise). */
function toHundredths(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.sign(value) * Math.round(Number((Math.abs(value) * 100).toFixed(4)));
}

/** Money and percents carry at most 2 decimals (docs/api/training.md#conventions). */
export function hasTwoDecimals(value: number): boolean {
  return Number.isFinite(value) && Math.abs(Math.round(value * 100) - value * 100) < 1e-6;
}

/**
 * Package price maths (docs/api/training.md#package-maths). Runs in integer cents
 * and basis points, so HALF_UP rounding is exact; the API boundary uses LKR numbers.
 */
export function packagePricing(price: number, taxRatePercent: number) {
  const subtotal = toHundredths(price);
  const basis = subtotal * toHundredths(taxRatePercent);
  const tax = Math.floor((2 * basis + 10_000) / 20_000); // basis / 10 000, half up
  return { subtotal: subtotal / 100, taxAmount: tax / 100, total: (subtotal + tax) / 100 };
}

/** Display only: total (incl. tax) per session, rounded to the cent. */
export function pricePerSession(total: number, sessionCount: number): number {
  if (sessionCount < 1) return 0;
  return Math.round(toHundredths(total) / sessionCount) / 100;
}

/** Last valid day: validFrom counts as day 1. */
export function validUntilOf(validFrom: string, validityDays: number): string {
  return addDays(validFrom, validityDays - 1);
}

export function packageBalance(sessionsTotal: number, statuses: readonly PtSessionStatus[]) {
  const consuming: readonly PtSessionStatus[] = CONSUMING_STATUSES;
  const sessionsUsed = statuses.filter((s) => consuming.includes(s)).length;
  const upcomingBooked = statuses.filter((s) => s === 'BOOKED').length;
  return { sessionsUsed, upcomingBooked, balance: sessionsTotal - sessionsUsed - upcomingBooked };
}

/** EXHAUSTED wins over EXPIRED; a package not started yet is ACTIVE. */
export function packageStatus(
  sessionsTotal: number,
  sessionsUsed: number,
  validUntil: string,
  today: string,
): MemberPtPackageStatus {
  if (sessionsUsed >= sessionsTotal) return 'EXHAUSTED';
  if (validUntil < today) return 'EXPIRED';
  return 'ACTIVE';
}

/** Half-open ranges [aStart, aEnd) and [bStart, bEnd) share time. Works on minutes or ISO instants. */
export function rangesOverlap<T extends number | string>(aStart: T, aEnd: T, bStart: T, bEnd: T) {
  return aStart < bEnd && bStart < aEnd;
}

/** Indexes of slots that overlap another slot on the same day (any branch). */
export function findAvailabilityOverlaps(slots: readonly AvailabilitySlot[]): number[] {
  const clashing = new Set<number>();
  slots.forEach((a, i) => {
    slots.forEach((b, j) => {
      if (
        i < j &&
        a.dayOfWeek === b.dayOfWeek &&
        rangesOverlap(toMinutes(a.start), toMinutes(a.end), toMinutes(b.start), toMinutes(b.end))
      ) {
        clashing.add(j);
      }
    });
  });
  return [...clashing].sort((x, y) => x - y);
}

/** The branch's hours on the slot's day, or null when it is closed then. */
export function openingHoursFor(
  hours: readonly OpeningHours[],
  branchId: string,
  dayOfWeek: string,
): OpeningHours | null {
  return hours.find((h) => h.branchId === branchId && h.dayOfWeek === dayOfWeek) ?? null;
}

export function insideOpeningHours(
  slot: AvailabilitySlot,
  hours: readonly OpeningHours[],
): boolean {
  const open = openingHoursFor(hours, slot.branchId, slot.dayOfWeek);
  return (
    !!open &&
    toMinutes(slot.start) >= toMinutes(open.open) &&
    toMinutes(slot.end) <= toMinutes(open.close)
  );
}

export function lateCancelAtOf(startAt: string, lateCancelHours: number): string {
  return new Date(new Date(startAt).getTime() - lateCancelHours * 3_600_000).toISOString();
}

/** A cancel at `now` is late from `startAt − lateCancelHours` on (the boundary is late). */
export function isLateCancel(startAt: string, lateCancelHours: number, now: Date = new Date()) {
  return now.getTime() >= new Date(lateCancelAtOf(startAt, lateCancelHours)).getTime();
}

/**
 * A booked session is inside its late-cancel window from `lateCancelAt` (the boundary
 * is late) until it starts: a cancel now uses it up, a reschedule deserves a warning.
 */
export function insideLateCancelWindow(
  session: { startAt: string; lateCancelAt: string },
  now: Date = new Date(),
): boolean {
  const t = now.getTime();
  return t >= new Date(session.lateCancelAt).getTime() && t < new Date(session.startAt).getTime();
}

/** The branch's window in hours, read off a session (startAt − lateCancelAt). */
export function lateCancelHoursOfSession(session: { startAt: string; lateCancelAt: string }) {
  return Math.round(
    (new Date(session.startAt).getTime() - new Date(session.lateCancelAt).getTime()) / 3_600_000,
  );
}

export interface FreeSlotsInput {
  date: string;
  durationMinutes: number;
  branchId: string;
  availability: readonly AvailabilitySlot[];
  openingHours: readonly OpeningHours[];
  /** Booked sessions of the trainer (and the member, if given), any branch. */
  busy: readonly { startAt: string; endAt: string }[];
  now?: Date;
}

/**
 * Bookable starts on the 15-minute grid: inside the trainer's availability at the
 * branch and the branch's opening hours, after `now`, clear of every busy range.
 */
export function computeFreeSlots(input: FreeSlotsInput): FreeSlot[] {
  const { date, durationMinutes, branchId, availability, openingHours, busy } = input;
  const now = (input.now ?? new Date()).toISOString();
  const day = dayOfWeekOf(date);
  const open = openingHoursFor(openingHours, branchId, day);
  if (!open) return [];
  const windows = availability
    .filter((s) => s.dayOfWeek === day && s.branchId === branchId)
    .map((s) => ({
      start: Math.max(toMinutes(s.start), toMinutes(open.open)),
      end: Math.min(toMinutes(s.end), toMinutes(open.close)),
    }))
    .sort((a, b) => a.start - b.start);

  const slots: FreeSlot[] = [];
  for (const w of windows) {
    const first = Math.ceil(w.start / SLOT_STEP_MINUTES) * SLOT_STEP_MINUTES;
    for (let m = first; m + durationMinutes <= w.end; m += SLOT_STEP_MINUTES) {
      const startAt = instantAt(date, m);
      const endAt = instantAt(date, m + durationMinutes);
      if (startAt <= now) continue;
      if (busy.some((b) => rangesOverlap(startAt, endAt, b.startAt, b.endAt))) continue;
      if (slots.some((s) => s.startAt === startAt)) continue;
      slots.push({ startAt, endAt });
    }
  }
  return slots;
}
