/**
 * MSW handlers for the dashboards (GET /dashboards/{role}), picked up by
 * src/mocks/registry.ts via `mockHandlers` in index.ts: they run in tests and,
 * with VITE_USE_MOCKS=true, in the browser.
 *
 * Demo data is for the demo gym (Atlas Fitness). Numbers are computed from the
 * date, not stored, so they are stable across reloads and react to filters:
 *   - period metrics add up a per-day value over `from`..`to`;
 *   - snapshot metrics are read on one day (end of range, or today);
 *   - previousValue is the same metric over the previous period of equal length;
 *   - a branch counts its share (Colombo 65 %, Nugegoda 35 %); no branchId = all.
 * Every role has one series and one unavailable metric (value null + a warning).
 * Other tenants get an empty dashboard; a branch of another tenant is a 404.
 * `platform` is not tenant-scoped. Role checks are left to the route guards.
 */
import { http, HttpResponse, type HttpHandler } from 'msw';

import type { FieldError, UUID } from '@/lib/api/types';
import {
  ATLAS_COLOMBO_BRANCH_ID,
  ATLAS_NUGEGODA_BRANCH_ID,
  ATLAS_TENANT_ID,
  apiUrl,
  branchesOf,
  currentTenantId,
  notFound,
  validationError,
} from '@/mocks/db';

import { addDays, colomboToday, daysBetween, isIsoDate, startOfMonth } from './dates';
import {
  DASHBOARD_ROLES,
  type DashboardResponse,
  type DashboardRole,
  type DashboardWarning,
  type Metric,
  type MetricUnit,
  type Series,
} from './types';

interface DateRange {
  from: string;
  to: string;
}

interface DashboardContext {
  range: DateRange;
  previous: DateRange;
  today: string;
  /** Part of the gym the request covers: 1 for all branches. */
  share: number;
}

const BRANCH_SHARE: Record<UUID, number> = {
  [ATLAS_COLOMBO_BRANCH_ID]: 0.65,
  [ATLAS_NUGEGODA_BRANCH_ID]: 0.35,
};

/** Daily series show at most the last 31 days of the range. */
const MAX_SERIES_POINTS = 31;

const EMPTY_DASHBOARD: DashboardResponse = { metrics: [], series: [], warnings: [] };

// ---------------------------------------------------------------------------
// Deterministic demo numbers
// ---------------------------------------------------------------------------

const dayNumber = (date: string) => Math.round(Date.parse(date) / 86_400_000);

/** A repeatable day-to-day swing around 1, e.g. 0.8–1.2 for amp 0.2. */
function wobble(date: string, seed: number, amp = 0.2): number {
  return 1 + amp * Math.sin(dayNumber(date) * 1.3 + seed);
}

function round(value: number, unit: MetricUnit): number {
  // Money to the nearest LKR 50 so it reads like real takings.
  if (unit === 'LKR') return Math.round(value / 50) * 50;
  if (unit === 'percent') return Math.round(value * 10) / 10;
  return Math.round(value);
}

function eachDay({ from, to }: DateRange): string[] {
  return Array.from({ length: daysBetween(from, to) }, (_, i) => addDays(from, i));
}

type Daily = (date: string) => number;

const dailyRate =
  (base: number, seed: number, amp?: number): Daily =>
  (date) =>
    base * wobble(date, seed, amp);

function sumOver(range: DateRange, daily: Daily): number {
  return eachDay(range).reduce((total, date) => total + daily(date), 0);
}

interface MetricInfo {
  key: string;
  label: string;
  unit: MetricUnit;
}

/** A total over the range (visits, revenue, new members…). */
function periodMetric(ctx: DashboardContext, info: MetricInfo, daily: Daily): Metric {
  return {
    ...info,
    value: round(sumOver(ctx.range, daily) * ctx.share, info.unit),
    previousValue: round(sumOver(ctx.previous, daily) * ctx.share, info.unit),
  };
}

/** A count on one day (active members, occupancy…), compared with an earlier day. */
function snapshotMetric(
  ctx: DashboardContext,
  info: MetricInfo,
  daily: Daily,
  on: string,
  previousOn: string,
): Metric {
  return {
    ...info,
    value: round(daily(on) * ctx.share, info.unit),
    previousValue: round(daily(previousOn) * ctx.share, info.unit),
  };
}

/** A metric the backend could not compute: value null and a warning. */
function unavailable(info: MetricInfo, message: string): [Metric, DashboardWarning] {
  return [{ ...info, value: null, previousValue: null }, { key: info.key, message }];
}

function dailySeries(
  ctx: DashboardContext,
  info: Omit<MetricInfo, 'unit'>,
  unit: MetricUnit,
  daily: Daily,
): Series {
  const days = eachDay(ctx.range).slice(-MAX_SERIES_POINTS);
  return {
    ...info,
    points: days.map((date) => ({ x: date, y: round(daily(date) * ctx.share, unit) })),
  };
}

function dashboard(
  metrics: Metric[],
  series: Series,
  [missing, warning]: [Metric, DashboardWarning],
): DashboardResponse {
  return { metrics: [...metrics, missing], series: [series], warnings: [warning] };
}

// ---------------------------------------------------------------------------
// One builder per role
// ---------------------------------------------------------------------------

/** Check-ins per hour, 06:00–21:00: morning and after-work peaks. */
const HOURLY_PROFILE = [9, 12, 10, 6, 4, 3, 3, 4, 4, 5, 7, 11, 13, 10, 6, 3];
const HOURLY_TOTAL = HOURLY_PROFILE.reduce((a, b) => a + b, 0);
const FIRST_HOUR = 6;

const visitsDaily = dailyRate(210, 1);
const revenueDaily = dailyRate(96_000, 2, 0.25);

/** New tenants sign up on roughly one day in six. */
const newTenantsDaily: Daily = (date) => (dayNumber(date) % 6 === 0 ? 1 : 0);

const builders: Record<DashboardRole, (ctx: DashboardContext) => DashboardResponse> = {
  platform: (ctx) =>
    dashboard(
      [
        snapshotMetric(
          ctx,
          { key: 'active_tenants', label: 'Active tenants', unit: 'count' },
          dailyRate(42, 3, 0.03),
          ctx.range.to,
          ctx.previous.to,
        ),
        periodMetric(ctx, { key: 'new_tenants', label: 'New tenants', unit: 'count' }, newTenantsDaily),
        snapshotMetric(
          ctx,
          { key: 'total_members', label: 'Members across tenants', unit: 'count' },
          dailyRate(18_450, 4, 0.02),
          ctx.range.to,
          ctx.previous.to,
        ),
        periodMetric(
          ctx,
          { key: 'platform_revenue', label: 'Subscription revenue', unit: 'LKR' },
          dailyRate(34_000, 5, 0.1),
        ),
      ],
      dailySeries(ctx, { key: 'new_tenants_daily', label: 'New tenants per day' }, 'count', newTenantsDaily),
      unavailable(
        { key: 'tenant_churn_rate', label: 'Tenant churn rate', unit: 'percent' },
        'Tenant churn rate needs a full billing cycle of subscription data.',
      ),
    ),

  owner: (ctx) =>
    dashboard(
      [
        snapshotMetric(
          ctx,
          { key: 'active_members', label: 'Active members', unit: 'count' },
          dailyRate(640, 6, 0.03),
          ctx.range.to,
          ctx.previous.to,
        ),
        periodMetric(
          ctx,
          { key: 'new_members', label: 'New members', unit: 'count' },
          dailyRate(2.4, 7, 0.5),
        ),
        periodMetric(ctx, { key: 'revenue', label: 'Revenue', unit: 'LKR' }, revenueDaily),
        periodMetric(ctx, { key: 'visits_period', label: 'Visits', unit: 'count' }, visitsDaily),
        snapshotMetric(
          ctx,
          { key: 'expiring_30d', label: 'Expiring in 30 days', unit: 'count' },
          dailyRate(74, 8, 0.15),
          ctx.today,
          addDays(ctx.today, -30),
        ),
      ],
      dailySeries(ctx, { key: 'revenue_daily', label: 'Revenue per day' }, 'LKR', revenueDaily),
      unavailable(
        { key: 'lead_conversion_rate', label: 'Lead conversion rate', unit: 'percent' },
        'Lead conversion rate is unavailable: lead data could not be loaded.',
      ),
    ),

  reception: (ctx) => {
    const visits = periodMetric(
      ctx,
      { key: 'visits_period', label: 'Visits', unit: 'count' },
      visitsDaily,
    );
    const visitsTotal = visits.value ?? 0;
    return dashboard(
      [
        snapshotMetric(
          ctx,
          { key: 'checkins_today', label: 'Check-ins today', unit: 'count' },
          visitsDaily,
          ctx.today,
          addDays(ctx.today, -1),
        ),
        snapshotMetric(
          ctx,
          { key: 'occupancy_now', label: 'Inside now', unit: 'count' },
          dailyRate(38, 9, 0.3),
          ctx.today,
          addDays(ctx.today, -1),
        ),
        visits,
        snapshotMetric(
          ctx,
          { key: 'expiring_7d', label: 'Expiring in 7 days', unit: 'count' },
          dailyRate(18, 10, 0.25),
          ctx.today,
          addDays(ctx.today, -7),
        ),
        snapshotMetric(
          ctx,
          { key: 'followups_due', label: 'Lead follow-ups due', unit: 'count' },
          dailyRate(12, 11, 0.3),
          ctx.today,
          addDays(ctx.today, -1),
        ),
      ],
      {
        key: 'checkins_by_hour',
        label: 'Check-ins by hour',
        // The range's visits spread over the opening hours.
        points: HOURLY_PROFILE.map((weight, i) => ({
          x: `${String(FIRST_HOUR + i).padStart(2, '0')}:00`,
          y: Math.round((visitsTotal * weight) / HOURLY_TOTAL),
        })),
      },
      unavailable(
        { key: 'class_bookings_today', label: 'Class bookings today', unit: 'count' },
        'Class bookings are unavailable: class data could not be loaded.',
      ),
    );
  },

  finance: (ctx) =>
    dashboard(
      [
        periodMetric(ctx, { key: 'revenue', label: 'Revenue', unit: 'LKR' }, revenueDaily),
        periodMetric(
          ctx,
          { key: 'payments_count', label: 'Payments', unit: 'count' },
          dailyRate(31, 12, 0.25),
        ),
        snapshotMetric(
          ctx,
          { key: 'outstanding_amount', label: 'Outstanding', unit: 'LKR' },
          dailyRate(412_500, 13, 0.08),
          ctx.range.to,
          ctx.previous.to,
        ),
        snapshotMetric(
          ctx,
          { key: 'overdue_invoices', label: 'Overdue invoices', unit: 'count' },
          dailyRate(23, 14, 0.15),
          ctx.range.to,
          ctx.previous.to,
        ),
      ],
      dailySeries(ctx, { key: 'revenue_daily', label: 'Revenue per day' }, 'LKR', revenueDaily),
      unavailable(
        { key: 'refunds_total', label: 'Refunds', unit: 'LKR' },
        'Refunds are unavailable: refund data could not be loaded.',
      ),
    ),

  trainer: (ctx) => {
    const ptDaily = dailyRate(5.5, 15, 0.4);
    return dashboard(
      [
        snapshotMetric(
          ctx,
          { key: 'assigned_clients', label: 'Assigned clients', unit: 'count' },
          dailyRate(24, 16, 0.05),
          ctx.range.to,
          ctx.previous.to,
        ),
        periodMetric(
          ctx,
          { key: 'pt_sessions_completed', label: 'PT sessions completed', unit: 'count' },
          ptDaily,
        ),
        snapshotMetric(
          ctx,
          { key: 'upcoming_sessions', label: 'Upcoming sessions', unit: 'count' },
          dailyRate(11, 17, 0.2),
          ctx.today,
          addDays(ctx.today, -1),
        ),
        periodMetric(
          ctx,
          { key: 'classes_taught', label: 'Classes taught', unit: 'count' },
          dailyRate(1.2, 18, 0.5),
        ),
      ],
      dailySeries(ctx, { key: 'pt_sessions_daily', label: 'PT sessions per day' }, 'count', ptDaily),
      unavailable(
        { key: 'client_attendance_rate', label: 'Client attendance rate', unit: 'percent' },
        'Client attendance rate is unavailable: attendance data could not be loaded.',
      ),
    );
  },
};

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

const isDashboardRole = (value: unknown): value is DashboardRole =>
  typeof value === 'string' && (DASHBOARD_ROLES as readonly string[]).includes(value);

/** `from`/`to` from the query, defaulting to this month so far (Asia/Colombo). */
function readRange(params: URLSearchParams, today: string): DateRange | FieldError[] {
  const from = params.get('from') ?? startOfMonth(today);
  const to = params.get('to') ?? today;
  const errors: FieldError[] = [];
  if (!isIsoDate(from)) errors.push({ field: 'from', message: 'Must be a date (YYYY-MM-DD)' });
  if (!isIsoDate(to)) errors.push({ field: 'to', message: 'Must be a date (YYYY-MM-DD)' });
  if (!errors.length && from > to) errors.push({ field: 'to', message: "Must be on or after 'from'" });
  return errors.length ? errors : { from, to };
}

export const handlers: HttpHandler[] = import.meta.env.DEV
  ? [
      http.get(apiUrl('/dashboards/:role'), ({ request, params }) => {
        const { role } = params;
        if (!isDashboardRole(role)) return notFound('DASHBOARD_NOT_FOUND', 'Unknown dashboard');

        const query = new URL(request.url).searchParams;
        const today = colomboToday();
        const range = readRange(query, today);
        if (Array.isArray(range)) return validationError(range);

        const days = daysBetween(range.from, range.to);
        const previous = { from: addDays(range.from, -days), to: addDays(range.from, -1) };

        if (role === 'platform') {
          return HttpResponse.json(builders.platform({ range, previous, today, share: 1 }));
        }

        const branchId = query.get('branchId');
        if (branchId && !branchesOf(currentTenantId()).some((b) => b.id === branchId)) {
          return notFound('BRANCH_NOT_FOUND', 'Branch not found');
        }
        if (currentTenantId() !== ATLAS_TENANT_ID) return HttpResponse.json(EMPTY_DASHBOARD);

        const share = branchId ? (BRANCH_SHARE[branchId] ?? 1) : 1;
        return HttpResponse.json(builders[role]({ range, previous, today, share }));
      }),
    ]
  : [];
