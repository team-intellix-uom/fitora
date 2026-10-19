/** All user-facing dates are shown in the gym's timezone. */
export const APP_TIME_ZONE = 'Asia/Colombo';

type DateInput = Date | string | number | null | undefined;

function toDate(input: DateInput): Date | null {
  if (input == null || input === '') return null;
  const d = input instanceof Date ? input : new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIME_ZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const dateTimeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIME_ZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

/** formatDate('2026-01-05T10:00:00Z') -> "05 Jan 2026" */
export function formatDate(input: DateInput): string {
  const d = toDate(input);
  return d ? dateFmt.format(d) : '—';
}

/** formatDateTime('2026-01-05T10:00:00Z') -> "05 Jan 2026, 03:30 pm" */
export function formatDateTime(input: DateInput): string {
  const d = toDate(input);
  return d ? dateTimeFmt.format(d) : '—';
}
