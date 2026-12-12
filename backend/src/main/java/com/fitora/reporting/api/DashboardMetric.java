package com.fitora.reporting.api;

import java.math.BigDecimal;

/**
 * One number of a dashboard, as a module supplies it.
 *
 * @param key snake_case and stable, e.g. {@code lead_conversion_rate} (docs/contracts.md)
 * @param value {@code null} when it can't be computed; {@code warning} then says why
 * @param previousValue the same metric over the previous period of equal length, or {@code null}
 *     when there is none (e.g. a "right now" number)
 * @param warning shown instead of the value, or {@code null}
 */
public record DashboardMetric(String key, String label, BigDecimal value, MetricUnit unit,
        BigDecimal previousValue, String warning) {
}
