/**
 * MSW handlers for the member portal (docs/api/portal.md), picked up by
 * src/mocks/registry.ts via `mockHandlers` in index.ts. /me/attendance is
 * mocked by the attendance feature, which serves it.
 *
 * Demo member (Atlas Fitness, member@atlasfitness.lk). The page URL picks the case:
 *   /portal                 ACTIVE   Gold Annual, ~120 days left, LKR 4,500.00 owed
 *   /portal?demo=expiring   EXPIRING Monthly Standard, 6 days left, LKR 2,500.00 owed
 *   /portal?demo=expired    EXPIRED  ended 8 days ago, nothing owed
 *   /portal?demo=frozen     FROZEN   Gold Annual, frozen, nothing owed
 * Tests pick a case with setPortalDemoScenario() instead. Dates are relative
 * to today in Asia/Colombo.
 */
import { http, HttpResponse, type HttpHandler } from 'msw';

import { APP_TIME_ZONE } from '@/lib/utils/date';
import { ATLAS_TENANT_ID, apiUrl, currentTenantId, onMockDbReset } from '@/mocks/db';

import type { MyDashboard } from './types';

export const PORTAL_DEMO_SCENARIOS = ['active', 'expiring', 'expired', 'frozen'] as const;
export type PortalDemoScenario = (typeof PORTAL_DEMO_SCENARIOS)[number];

const colomboDateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE });

/** Today + `days` as YYYY-MM-DD in Asia/Colombo. */
function colomboDatePlus(days: number): string {
  const today = colomboDateFmt.format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function dashboardFor(scenario: PortalDemoScenario): MyDashboard {
  switch (scenario) {
    case 'expiring':
      return {
        membership: {
          status: 'EXPIRING',
          planName: 'Monthly Standard',
          endDate: colomboDatePlus(6),
          daysLeft: 6,
        },
        outstandingBalance: 2500,
        unreadCount: 2,
      };
    case 'expired':
      return {
        membership: {
          status: 'EXPIRED',
          planName: 'Monthly Standard',
          endDate: colomboDatePlus(-8),
          daysLeft: 0,
        },
        outstandingBalance: 0,
        unreadCount: 2,
      };
    case 'frozen':
      return {
        membership: {
          status: 'FROZEN',
          planName: 'Gold Annual',
          endDate: colomboDatePlus(200),
          daysLeft: 200,
        },
        outstandingBalance: 0,
        unreadCount: 2,
      };
    case 'active':
      return {
        membership: {
          status: 'ACTIVE',
          planName: 'Gold Annual',
          endDate: colomboDatePlus(120),
          daysLeft: 120,
        },
        outstandingBalance: 4500,
        unreadCount: 2,
      };
  }
}

const isScenario = (value: string | null): value is PortalDemoScenario =>
  (PORTAL_DEMO_SCENARIOS as readonly (string | null)[]).includes(value);

let scenarioOverride: PortalDemoScenario | null = null;
onMockDbReset(() => {
  scenarioOverride = null;
});

/** Test helper: pick the demo case (reset after each test). */
export function setPortalDemoScenario(scenario: PortalDemoScenario): void {
  scenarioOverride = scenario;
}

function currentScenario(): PortalDemoScenario {
  if (scenarioOverride) return scenarioOverride;
  const fromUrl = new URLSearchParams(globalThis.location?.search ?? '').get('demo');
  return isScenario(fromUrl) ? fromUrl : 'active';
}

const portalHandlers: HttpHandler[] = [
  http.get(apiUrl('/me/dashboard'), () => {
    // Only the Atlas demo member has data; anyone else sees an empty portal.
    if (currentTenantId() !== ATLAS_TENANT_ID) {
      return HttpResponse.json<MyDashboard>({
        membership: null,
        outstandingBalance: 0,
        unreadCount: 0,
      });
    }
    return HttpResponse.json(dashboardFor(currentScenario()));
  }),
];

export const handlers: HttpHandler[] = import.meta.env.DEV ? portalHandlers : [];
