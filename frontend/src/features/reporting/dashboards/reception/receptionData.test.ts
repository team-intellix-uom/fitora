import type { DashboardResponse } from '../../types';

import { RECEPTION_KPI_KEYS, pickMetrics, receptionBranchId } from './receptionData';

const COLOMBO = '00000000-0000-0000-0000-0000000000b1';
const NUGEGODA = '00000000-0000-0000-0000-0000000000b2';

const metric = (key: string) => ({
  key,
  label: key,
  value: 1,
  unit: 'count' as const,
  previousValue: null,
});

describe('pickMetrics', () => {
  const data: DashboardResponse = {
    metrics: ['followups_due', 'class_bookings_today', 'checkins_today', 'occupancy_now'].map(
      metric,
    ),
    series: [{ key: 'checkins_by_hour', label: 'Check-ins by hour', points: [] }],
    warnings: [{ key: 'class_bookings_today', message: 'Unavailable.' }],
  };

  it('keeps only the given keys, in the given order, with series and warnings', () => {
    const picked = pickMetrics(data, RECEPTION_KPI_KEYS);
    expect(picked?.metrics.map((m) => m.key)).toEqual([
      'checkins_today',
      'occupancy_now',
      'followups_due',
    ]);
    expect(picked?.series).toBe(data.series);
    expect(picked?.warnings).toBe(data.warnings);
  });

  it('passes undefined through', () => {
    expect(pickMetrics(undefined, RECEPTION_KPI_KEYS)).toBeUndefined();
  });
});

describe('receptionBranchId', () => {
  it('uses the selected branch when it is one of the user’s branches', () => {
    expect(receptionBranchId({ branchIds: [COLOMBO, NUGEGODA] }, NUGEGODA)).toBe(NUGEGODA);
  });

  it('falls back to the user’s own branch when another branch is selected', () => {
    expect(receptionBranchId({ branchIds: [COLOMBO] }, NUGEGODA)).toBe(COLOMBO);
    expect(receptionBranchId({ branchIds: [COLOMBO] }, null)).toBe(COLOMBO);
  });

  it('uses the selected branch for a user without a branch list', () => {
    expect(receptionBranchId({ branchIds: [] }, NUGEGODA)).toBe(NUGEGODA);
    expect(receptionBranchId(null, null)).toBeUndefined();
  });
});
