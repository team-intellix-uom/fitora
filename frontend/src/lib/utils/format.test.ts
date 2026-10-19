import { formatDate, formatDateTime } from './date';
import { formatLKR, formatNumber, formatPercent } from './format';

describe('formatLKR', () => {
  it.each([
    [12500, 'LKR 12,500.00'],
    [0, 'LKR 0.00'],
    [1234567.891, 'LKR 1,234,567.89'],
    [99.5, 'LKR 99.50'],
    [-250, '-LKR 250.00'],
  ])('formats %d as %s', (amount, expected) => {
    expect(formatLKR(amount)).toBe(expected);
  });

  it('renders a dash for missing values', () => {
    expect(formatLKR(null)).toBe('—');
    expect(formatLKR(undefined)).toBe('—');
    expect(formatLKR(Number.NaN)).toBe('—');
  });
});

describe('formatNumber / formatPercent', () => {
  it('groups thousands', () => {
    expect(formatNumber(1234567)).toBe('1,234,567');
  });

  it('formats a ratio as a percentage', () => {
    expect(formatPercent(0.125)).toBe('12.5%');
    expect(formatPercent(1)).toBe('100%');
  });
});

describe('date formatting (Asia/Colombo)', () => {
  it('converts UTC to Colombo time (UTC+05:30)', () => {
    // 20:00 UTC on 5 Jan is 01:30 on 6 Jan in Colombo.
    expect(formatDate('2026-01-05T20:00:00Z')).toBe('06 Jan 2026');
    expect(formatDateTime('2026-01-05T20:00:00Z')).toMatch(/06 Jan 2026,? 01:30 am/i);
  });

  it('renders a dash for empty or invalid input', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('not a date')).toBe('—');
  });
});
