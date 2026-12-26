package com.fitora.attendance.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.attendance.repository.VisitRepository;
import com.fitora.common.api.TenantContext;
import com.fitora.reporting.api.DashboardMetric;
import com.fitora.reporting.api.DashboardMetricsProvider;
import com.fitora.reporting.api.DashboardQuery;
import com.fitora.reporting.api.DashboardRole;
import com.fitora.reporting.api.MetricUnit;

/**
 * Attendance's dashboard numbers (docs/api/attendance.md#dashboard-metrics), in the branches of
 * the query:
 *
 * <ul>
 *   <li>{@value #CHECKINS_TODAY} (reception): visits that started today; previous value
 *       yesterday's. A "today" number: the period is ignored;
 *   <li>{@value #OCCUPANCY_NOW} (reception): members in the gym now, i.e. open visits that started
 *       today. A "right now" number with no previous value;
 *   <li>{@value #VISITS_PERIOD} (owner, reception): visits that started in the period; previous
 *       value the previous period of equal length.
 * </ul>
 *
 * <p>Only reads: it is called inside reporting's request, so visits left open from an earlier day
 * are left out rather than closed here.
 */
@Component
@Transactional(readOnly = true)
public class AttendanceDashboardMetrics implements DashboardMetricsProvider {

    public static final String CHECKINS_TODAY = "checkins_today";
    public static final String OCCUPANCY_NOW = "occupancy_now";
    public static final String VISITS_PERIOD = "visits_period";

    private final VisitRepository visits;
    private final AttendanceTime time;

    public AttendanceDashboardMetrics(VisitRepository visits, AttendanceTime time) {
        this.visits = visits;
        this.time = time;
    }

    @Override
    public List<DashboardMetric> metrics(DashboardRole role, DashboardQuery query) {
        List<DashboardMetric> metrics = new ArrayList<>();
        if (role == DashboardRole.RECEPTION) {
            metrics.add(checkInsToday(query));
            metrics.add(occupancyNow(query));
        }
        if (role == DashboardRole.OWNER || role == DashboardRole.RECEPTION) {
            metrics.add(visitsPeriod(query));
        }
        return metrics;
    }

    DashboardMetric checkInsToday(DashboardQuery query) {
        LocalDate today = time.today();
        return new DashboardMetric(CHECKINS_TODAY, "Check-ins today",
                count(query, today, today), MetricUnit.COUNT,
                count(query, today.minusDays(1), today.minusDays(1)), null);
    }

    DashboardMetric occupancyNow(DashboardQuery query) {
        UUID tenantId = TenantContext.requireTenantId();
        long open = visits.countOpenSince(tenantId, time.startOfToday(), query.allBranches(),
                branchParam(query, tenantId));
        return new DashboardMetric(OCCUPANCY_NOW, "Inside now", BigDecimal.valueOf(open),
                MetricUnit.COUNT, null, null);
    }

    DashboardMetric visitsPeriod(DashboardQuery query) {
        DashboardQuery previous = query.previousPeriod();
        return new DashboardMetric(VISITS_PERIOD, "Visits", count(query, query.from(), query.to()),
                MetricUnit.COUNT, count(query, previous.from(), previous.to()), null);
    }

    /** Visits that started from {@code from} to {@code to} (business dates, inclusive). */
    private BigDecimal count(DashboardQuery query, LocalDate from, LocalDate to) {
        UUID tenantId = TenantContext.requireTenantId();
        return BigDecimal.valueOf(visits.countCheckedIn(tenantId, time.startOf(from),
                time.startOf(to.plusDays(1)), query.allBranches(), branchParam(query, tenantId)));
    }

    /** {@code in :branchIds} needs a non-empty list even when every branch counts. */
    private static Collection<UUID> branchParam(DashboardQuery query, UUID tenantId) {
        return query.allBranches() || query.branchIds().isEmpty()
                ? List.of(tenantId) : query.branchIds();
    }
}
