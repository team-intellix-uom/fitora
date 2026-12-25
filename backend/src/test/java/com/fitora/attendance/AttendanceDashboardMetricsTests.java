package com.fitora.attendance;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;

import com.fitora.attendance.service.AttendanceDashboardMetrics;
import com.fitora.common.api.TenantContext;
import com.fitora.reporting.api.DashboardMetric;
import com.fitora.reporting.api.DashboardQuery;
import com.fitora.reporting.api.DashboardRole;
import com.fitora.reporting.api.MetricUnit;

/**
 * Attendance's {@code DashboardMetricsProvider}, called as reporting does: with the tenant bound.
 * {@link #NOW} is 2026-12-24 09:30 in Asia/Colombo.
 */
@EnabledIf("com.fitora.attendance.AttendanceApiTestBase#databaseAvailable")
class AttendanceDashboardMetricsTests extends AttendanceApiTestBase {

    private static final String TODAY = "2026-12-24";

    @Autowired
    private AttendanceDashboardMetrics provider;

    /** The week 2026-12-18..24 and the given branches (null: all). */
    private static DashboardQuery week(List<UUID> branchIds) {
        return new DashboardQuery(LocalDate.of(2026, 12, 18), LocalDate.of(2026, 12, 24),
                branchIds);
    }

    private Map<String, DashboardMetric> metrics(UUID tenantId, DashboardRole role,
            DashboardQuery query) {
        try (TenantContext.Scope ignored = TenantContext.enter(tenantId)) {
            return provider.metrics(role, query).stream()
                    .collect(Collectors.toMap(DashboardMetric::key, Function.identity()));
        }
    }

    private void seedVisits() {
        // Today: 2 at Colombo (1 still in), 1 at Nugegoda (still in).
        visit(nimal, ATLAS, COLOMBO, colombo(TODAY, "06:00"), colombo(TODAY, "07:00"), "QR");
        visit(kasun, ATLAS, COLOMBO, colombo(TODAY, "08:00"), null, "QR");
        visit(nimal, ATLAS, NUGEGODA, colombo(TODAY, "08:30"), null, "QR");
        // Yesterday: 1 at Colombo, left open (not in the gym today).
        visit(nimal, ATLAS, COLOMBO, colombo("2026-12-23", "20:00"), null, "QR");
        // Earlier this week, and in the previous week (12-11..17).
        visit(kasun, ATLAS, COLOMBO, colombo("2026-12-18", "00:10"),
                colombo("2026-12-18", "01:00"), "QR");
        visit(kasun, ATLAS, COLOMBO, colombo("2026-12-17", "23:50"),
                colombo("2026-12-17", "23:55"), "QR");
        visit(kasun, ATLAS, NUGEGODA, colombo("2026-12-11", "07:00"),
                colombo("2026-12-11", "08:00"), "QR");
        // Another gym.
        visit(sameera, PULSE, KANDY, colombo(TODAY, "07:00"), null, "QR");
    }

    @Test
    void receptionGetsTodayOccupancyAndVisitsForAllBranches() {
        seedVisits();

        Map<String, DashboardMetric> m = metrics(ATLAS, DashboardRole.RECEPTION, week(null));

        assertThat(m).containsOnlyKeys("checkins_today", "occupancy_now", "visits_period");
        DashboardMetric today = m.get("checkins_today");
        assertThat(today.value()).isEqualByComparingTo("3");
        assertThat(today.previousValue()).isEqualByComparingTo("1");
        assertThat(today.unit()).isEqualTo(MetricUnit.COUNT);
        assertThat(today.label()).isEqualTo("Check-ins today");
        DashboardMetric occupancy = m.get("occupancy_now");
        assertThat(occupancy.value()).isEqualByComparingTo("2");
        assertThat(occupancy.previousValue()).isNull();
        assertThat(occupancy.label()).isEqualTo("Inside now");
        DashboardMetric visits = m.get("visits_period");
        assertThat(visits.value()).isEqualByComparingTo("5");
        assertThat(visits.previousValue()).isEqualByComparingTo("2");
        assertThat(visits.label()).isEqualTo("Visits");
        assertThat(m.values()).allMatch(metric -> metric.warning() == null);
    }

    @Test
    void countsOnlyTheQueriedBranches() {
        seedVisits();

        Map<String, DashboardMetric> colomboOnly =
                metrics(ATLAS, DashboardRole.RECEPTION, week(List.of(COLOMBO)));

        assertThat(colomboOnly.get("checkins_today").value()).isEqualByComparingTo("2");
        assertThat(colomboOnly.get("occupancy_now").value()).isEqualByComparingTo("1");
        assertThat(colomboOnly.get("visits_period").value()).isEqualByComparingTo("4");
        assertThat(colomboOnly.get("visits_period").previousValue()).isEqualByComparingTo("1");

        Map<String, DashboardMetric> none =
                metrics(ATLAS, DashboardRole.RECEPTION, week(List.of()));
        assertThat(none.get("visits_period").value()).isEqualByComparingTo(BigDecimal.ZERO);
    }

    @Test
    void theOwnerGetsVisitsOnlyAndOtherDashboardsNothing() {
        seedVisits();

        assertThat(metrics(ATLAS, DashboardRole.OWNER, week(null))).containsOnlyKeys(
                "visits_period");
        assertThat(metrics(ATLAS, DashboardRole.FINANCE, week(null))).isEmpty();
        assertThat(metrics(ATLAS, DashboardRole.TRAINER, week(null))).isEmpty();
        assertThat(metrics(ATLAS, DashboardRole.PLATFORM, week(null))).isEmpty();
    }

    @Test
    void anotherGymCountsOnlyItsOwn() {
        seedVisits();

        Map<String, DashboardMetric> pulse = metrics(PULSE, DashboardRole.RECEPTION, week(null));

        assertThat(pulse.get("checkins_today").value()).isEqualByComparingTo("1");
        assertThat(pulse.get("occupancy_now").value()).isEqualByComparingTo("1");
        assertThat(pulse.get("visits_period").value()).isEqualByComparingTo("1");
        // Atlas's Colombo id means nothing to Pulse.
        assertThat(metrics(PULSE, DashboardRole.RECEPTION, week(List.of(COLOMBO)))
                .get("visits_period").value()).isEqualByComparingTo(BigDecimal.ZERO);
    }

    @Test
    void readingMetricsChangesNothing() {
        seedVisits();

        metrics(ATLAS, DashboardRole.RECEPTION, week(null));

        assertThat(jdbc.queryForObject("SELECT count(*) FROM attendance_visit WHERE"
                + " checked_out_at IS NULL AND tenant_id = ?", Integer.class, ATLAS)).isEqualTo(3);
    }
}
