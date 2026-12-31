import { leaveSchema } from './leaveSchema';

function issues(fromDate: string, toDate: string, reason = 'Course') {
  const result = leaveSchema.safeParse({ fromDate, toDate, reason });
  return result.success
    ? []
    : result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}

describe('leaveSchema', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 31 Dec 2026, 10:00 Colombo.
    vi.setSystemTime(new Date('2026-12-31T04:30:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('accepts leave from today, up to 90 days inclusive', () => {
    expect(issues('2026-12-31', '2026-12-31')).toEqual([]);
    expect(issues('2026-12-31', '2027-03-30')).toEqual([]);
  });

  it('rejects leave starting in the past', () => {
    expect(issues('2026-12-30', '2026-12-31')).toEqual([
      { path: 'fromDate', message: 'Leave cannot start in the past' },
    ]);
  });

  it('rejects an end before the start, and more than 90 days', () => {
    expect(issues('2027-01-05', '2027-01-04')).toEqual([
      { path: 'toDate', message: 'End on or after the start' },
    ]);
    expect(issues('2026-12-31', '2027-03-31')).toEqual([
      { path: 'toDate', message: 'Leave can be up to 90 days' },
    ]);
  });

  it('needs a reason', () => {
    expect(issues('2027-01-05', '2027-01-05', '   ')).toEqual([
      { path: 'reason', message: 'Enter a reason' },
    ]);
  });
});
