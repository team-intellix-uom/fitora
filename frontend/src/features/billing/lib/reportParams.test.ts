import { periodLabel, rangeError, readDate, readGroupBy, readRange } from './reportParams';

const sp = (init: string) => new URLSearchParams(init);
const TODAY = '2026-10-19';

describe('report params', () => {
  it('reads a valid date or falls back', () => {
    expect(readDate(sp('date=2026-10-01'), 'date', TODAY)).toBe('2026-10-01');
    expect(readDate(sp('date=2026-02-30'), 'date', TODAY)).toBe(TODAY);
    expect(readDate(sp(''), 'date', TODAY)).toBe(TODAY);
  });

  it('defaults the range to this month up to today', () => {
    expect(readRange(sp(''), TODAY)).toEqual({ from: '2026-10-01', to: TODAY, error: null });
    expect(readRange(sp('from=2026-09-01&to=2026-09-30'), TODAY)).toEqual({
      from: '2026-09-01',
      to: '2026-09-30',
      error: null,
    });
  });

  it('rejects reversed and too-long ranges', () => {
    expect(rangeError('2026-10-02', '2026-10-01')).toMatch(/on or before/);
    expect(rangeError('2025-10-18', '2026-10-19')).toMatch(/366 days/); // 367 days
    expect(rangeError('2025-10-19', '2026-10-19')).toBeNull(); // 366 days
  });

  it('reads groupBy, defaulting to DAY', () => {
    expect(readGroupBy(sp('groupBy=MONTH'))).toBe('MONTH');
    expect(readGroupBy(sp('groupBy=YEAR'))).toBe('DAY');
  });

  it('labels periods', () => {
    expect(periodLabel('2026-10-05', 'DAY')).toMatch(/^(5 Oct|Oct 5)$/);
    expect(periodLabel('2026-10', 'MONTH')).toMatch(/^Oct 2026$/);
  });
});
