/**
 * Reporting domain types. Mirror the backend DTOs from docs/contracts.md.
 * Shared building blocks (UUID, PageResponse, PageParams) live in @/lib/api/types.
 */
import type { UUID } from '@/lib/api/types';

// CONTRACT: shared metrics contract (GET /api/v1/dashboards/{role}); keys are
// proposed in docs/contracts.md › Requests until the reporting backend confirms them.

/** The dashboards served by GET /dashboards/{role}. */
export const DASHBOARD_ROLES = ['platform', 'owner', 'reception', 'finance', 'trainer'] as const;

export type DashboardRole = (typeof DASHBOARD_ROLES)[number];

export type MetricUnit = 'count' | 'LKR' | 'percent';

/** One number on a dashboard. `value: null` = unavailable (see `warnings`). */
export interface Metric {
  /** snake_case, e.g. `checkins_today`. */
  key: string;
  label: string;
  value: number | null;
  unit: MetricUnit;
  /** Same metric over the previous period of equal length, for "change vs previous period". */
  previousValue: number | null;
}

export interface SeriesPoint {
  /** A business date (`YYYY-MM-DD`) or a label such as an hour (`06:00`). */
  x: string;
  y: number;
}

export interface Series {
  key: string;
  label: string;
  points: SeriesPoint[];
}

/** Why a metric could not be computed. `key` is the metric's key. */
export interface DashboardWarning {
  key: string;
  message: string;
}

export interface DashboardResponse {
  metrics: Metric[];
  series: Series[];
  warnings: DashboardWarning[];
}

/**
 * Query params of GET /dashboards/{role}. Dates are `YYYY-MM-DD` in
 * Asia/Colombo, both included; no `branchId` = all branches.
 */
export interface DashboardFilters {
  from?: string;
  to?: string;
  branchId?: UUID;
}
