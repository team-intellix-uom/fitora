import { isApiError, type ApiError } from '@/lib/api/errors';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_NUGEGODA_BRANCH_ID,
  PULSE_KANDY_BRANCH_ID,
  PULSE_TENANT_ID,
  setMockTenant,
} from '@/mocks/db';

import { getDashboard } from './api';
import { DASHBOARD_ROLES, type DashboardRole } from './types';

const OCTOBER = { from: '2026-10-01', to: '2026-10-27' };

async function apiErrorOf(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (isApiError(error)) return error;
    throw error;
  }
  throw new Error('Expected the request to fail');
}

const valueOf = async (role: DashboardRole, key: string, branchId?: string) => {
  const data = await getDashboard(role, { ...OCTOBER, branchId });
  return data.metrics.find((m) => m.key === key)?.value;
};

describe('dashboard mocks', () => {
  it.each(DASHBOARD_ROLES)('%s returns metrics, one series and one warning', async (role) => {
    const data = await getDashboard(role, OCTOBER);

    expect(data.metrics.length).toBeGreaterThanOrEqual(4);
    data.metrics.forEach((m) => expect(m.key).toMatch(/^[a-z0-9]+(_[a-z0-9]+)*$/));

    const available = data.metrics.filter((m) => m.value !== null);
    available.forEach((m) => {
      expect(m.value).toBeGreaterThanOrEqual(0);
      expect(m.previousValue).not.toBeNull();
    });

    expect(data.series).toHaveLength(1);
    expect(data.series[0]!.points.length).toBeGreaterThan(0);

    expect(data.warnings).toHaveLength(1);
    const missing = data.metrics.filter((m) => m.value === null);
    expect(missing.map((m) => m.key)).toEqual([data.warnings[0]!.key]);
  });

  it('reception has the build-order keys', async () => {
    const data = await getDashboard('reception', OCTOBER);
    expect(data.metrics.map((m) => m.key)).toEqual(
      expect.arrayContaining([
        'checkins_today',
        'occupancy_now',
        'visits_period',
        'expiring_7d',
        'followups_due',
      ]),
    );
    expect(data.series[0]!.key).toBe('checkins_by_hour');
  });

  it('daily series cover the range', async () => {
    const data = await getDashboard('owner', { from: '2026-10-01', to: '2026-10-07' });
    expect(data.series[0]!.points.map((p) => p.x)).toEqual([
      '2026-10-01',
      '2026-10-02',
      '2026-10-03',
      '2026-10-04',
      '2026-10-05',
      '2026-10-06',
      '2026-10-07',
    ]);
  });

  it('a branch counts only its share', async () => {
    const all = (await valueOf('owner', 'visits_period'))!;
    const colombo = (await valueOf('owner', 'visits_period', ATLAS_COLOMBO_BRANCH_ID))!;
    const nugegoda = (await valueOf('owner', 'visits_period', ATLAS_NUGEGODA_BRANCH_ID))!;
    expect(colombo).toBeLessThan(all);
    expect(nugegoda).toBeLessThan(colombo);
  });

  it('rejects an impossible range', async () => {
    const error = await apiErrorOf(getDashboard('owner', { from: '2026-10-10', to: '2026-10-01' }));
    expect(error.status).toBe(400);
  });

  it('404s an unknown dashboard', async () => {
    const error = await apiErrorOf(getDashboard('nope' as DashboardRole));
    expect(error.status).toBe(404);
  });

  describe('tenant isolation', () => {
    const tenantRoles = DASHBOARD_ROLES.filter((r) => r !== 'platform');

    it.each(tenantRoles)('another tenant gets an empty %s dashboard', async (role) => {
      setMockTenant(PULSE_TENANT_ID);
      const data = await getDashboard(role, { ...OCTOBER, branchId: PULSE_KANDY_BRANCH_ID });
      expect(data).toEqual({ metrics: [], series: [], warnings: [] });
    });

    it("another tenant gets 404 for the demo gym's branch", async () => {
      setMockTenant(PULSE_TENANT_ID);
      const error = await apiErrorOf(
        getDashboard('owner', { ...OCTOBER, branchId: ATLAS_COLOMBO_BRANCH_ID }),
      );
      expect(error.status).toBe(404);
      expect(error.code).toBe('BRANCH_NOT_FOUND');
    });
  });
});
