/**
 * Public API of the Reporting feature — the ONLY file other code may import from:
 *   import { reportingFeature } from '@/features/reporting';
 */
import { defineFeature } from '@/lib/router';

import { featureMeta } from './meta';
import { nav, routes } from './routes';

export const reportingFeature = defineFeature({ meta: featureMeta, routes, nav });
export { handlers as mockHandlers } from './mocks';

// Shared dashboard framework (see dashboards/<role>/README.md).
export { getDashboard, useDashboard } from './api';
export { BarChartCard, type BarChartCardProps } from './components/BarChartCard';
export { BranchFilter, type BranchFilterProps } from './components/BranchFilter';
export type { ChartCardProps } from './components/ChartCard';
export { formatSeriesX, formatTick, summariseSeries } from './components/chartTheme';
export { DashboardLayout, type DashboardLayoutProps } from './components/DashboardLayout';
export { DateRangeFilter, type DateRangeFilterProps } from './components/DateRangeFilter';
export { KpiGrid, type KpiGridProps } from './components/KpiGrid';
export { LineChartCard, type LineChartCardProps } from './components/LineChartCard';
export { ListCard, type ListCardItem, type ListCardProps } from './components/ListCard';
export { ReportPage, type ReportColumn, type ReportPageProps } from './components/ReportPage';
export { downloadCsv, toCsv, type CsvValue } from './csv';
export { formatDateLine } from './dates';
export { formatMetricValue, metricDelta, warningFor } from './metricFormat';
export {
  DATE_RANGES,
  DATE_RANGE_LABEL,
  DEFAULT_DATE_RANGE,
  useDashboardFilters,
  type DateRangePreset,
} from './useDashboardFilters';
export {
  DASHBOARD_ROLES,
  type DashboardFilters,
  type DashboardResponse,
  type DashboardRole,
  type DashboardWarning,
  type Metric,
  type MetricUnit,
  type Series,
  type SeriesPoint,
} from './types';

// Reception dashboard (Member 5): the full page and the parts used on the reception home page.
export {
  BusyHoursCard,
  ExpiringSoonCard,
  FollowUpsDueCard,
  RECEPTION_KPI_KEYS,
  ReceptionDashboard,
  ReceptionKpis,
  useReceptionDashboard,
  type BusyHoursCardProps,
  type ExpiringSoonCardProps,
  type ReceptionKpiKey,
  type ReceptionKpisProps,
} from './dashboards/reception';
