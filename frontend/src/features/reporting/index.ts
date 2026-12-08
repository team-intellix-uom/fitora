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
export { BranchFilter, type BranchFilterProps } from './components/BranchFilter';
export { DateRangeFilter, type DateRangeFilterProps } from './components/DateRangeFilter';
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
