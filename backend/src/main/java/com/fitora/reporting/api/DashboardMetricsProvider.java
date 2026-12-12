package com.fitora.reporting.api;

import java.util.List;

/**
 * Implemented by every module that has numbers for a dashboard (docs/contracts.md,
 * "Cross-module extension points"). Reporting collects the metrics of all providers for
 * {@code GET /api/v1/dashboards/{role}}; the keys are listed in docs/contracts.md under
 * "Metrics keys".
 *
 * <p>Called with the tenant bound ({@code TenantContext}). Return only the metrics this module has
 * for {@code role}, or an empty list.
 */
public interface DashboardMetricsProvider {

    List<DashboardMetric> metrics(DashboardRole role, DashboardQuery query);
}
