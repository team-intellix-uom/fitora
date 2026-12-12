package com.fitora.crm.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.fitora.common.api.TenantContext;
import com.fitora.crm.domain.LeadStatus;
import com.fitora.crm.repository.LeadFollowUpRepository;
import com.fitora.crm.repository.LeadRepository;
import com.fitora.reporting.api.DashboardMetric;
import com.fitora.reporting.api.DashboardQuery;
import com.fitora.reporting.api.DashboardRole;
import com.fitora.reporting.api.MetricUnit;

/** {@code lead_conversion_rate} and {@code followups_due}, with the counts stubbed. */
class CrmDashboardMetricsTest {

    private static final UUID TENANT = UUID.randomUUID();
    private static final ZoneId COLOMBO = ZoneId.of("Asia/Colombo");
    /** 2026-12-08 15:30 in Colombo. */
    private static final Instant NOW = Instant.parse("2026-12-08T10:00:00Z");
    private static final LocalDate FROM = LocalDate.of(2026, 12, 1);
    private static final LocalDate TO = LocalDate.of(2026, 12, 7);

    private final LeadRepository leads = mock(LeadRepository.class);
    private final LeadFollowUpRepository followUps = mock(LeadFollowUpRepository.class);
    private final CrmDashboardMetrics metrics = new CrmDashboardMetrics(leads, followUps,
            new CrmTime(Clock.fixed(NOW, ZoneOffset.UTC), COLOMBO));
    private TenantContext.Scope scope;

    @BeforeEach
    void bindTenant() {
        scope = TenantContext.enter(TENANT);
    }

    @AfterEach
    void unbindTenant() {
        scope.close();
    }

    private static Instant colomboMidnight(LocalDate date) {
        return date.atStartOfDay(COLOMBO).toInstant();
    }

    /** Stubs created / converted counts for the period starting {@code from}. */
    private void counts(LocalDate from, long created, long converted) {
        when(leads.countCreated(eq(TENANT), eq(colomboMidnight(from)), any(), any(),
                anyBoolean(), anyCollection())).thenAnswer(inv -> {
                    Collection<LeadStatus> statuses = inv.getArgument(3);
                    return statuses.equals(Set.of(LeadStatus.CONVERTED)) ? converted : created;
                });
    }

    @Test
    void conversionRateIsTheConvertedShareOfLeadsCreatedInThePeriod() {
        counts(FROM, 8, 3);
        counts(LocalDate.of(2026, 11, 24), 4, 1);

        DashboardMetric rate = metrics.conversionRate(new DashboardQuery(FROM, TO, null));

        assertThat(rate.key()).isEqualTo("lead_conversion_rate");
        assertThat(rate.unit()).isEqualTo(MetricUnit.PERCENT);
        assertThat(rate.value()).isEqualByComparingTo(new BigDecimal("37.5"));
        assertThat(rate.previousValue()).isEqualByComparingTo(new BigDecimal("25.0"));
        assertThat(rate.warning()).isNull();
        // The period ends at midnight after `to`, in Colombo.
        verify(leads).countCreated(eq(TENANT), eq(colomboMidnight(FROM)),
                eq(colomboMidnight(TO.plusDays(1))), eq(Set.copyOf(List.of(LeadStatus.values()))),
                eq(true), anyCollection());
    }

    @Test
    void conversionRateIsNullWithAWarningWithoutLeads() {
        counts(FROM, 0, 0);
        counts(LocalDate.of(2026, 11, 24), 3, 3);

        DashboardMetric rate = metrics.conversionRate(new DashboardQuery(FROM, TO, null));

        assertThat(rate.value()).isNull();
        assertThat(rate.warning()).isEqualTo(CrmDashboardMetrics.NO_LEADS_WARNING);
        assertThat(rate.previousValue()).isEqualByComparingTo("100.0");
    }

    @Test
    void followUpsDueCountsEverythingBeforeTomorrowInTheBranches() {
        UUID branch = UUID.randomUUID();
        when(followUps.countQueue(eq(TENANT), eq(LeadStatus.OPEN), eq(false),
                eq(List.of(branch)), eq(Instant.EPOCH),
                eq(colomboMidnight(LocalDate.of(2026, 12, 9))))).thenReturn(5L);

        DashboardMetric due = metrics.followUpsDue(new DashboardQuery(FROM, TO, List.of(branch)));

        assertThat(due.key()).isEqualTo("followups_due");
        assertThat(due.value()).isEqualByComparingTo("5");
        assertThat(due.unit()).isEqualTo(MetricUnit.COUNT);
        assertThat(due.previousValue()).isNull();
    }

    @Test
    void ownerGetsBothReceptionOnlyFollowUpsOthersNothing() {
        counts(FROM, 0, 0);
        counts(LocalDate.of(2026, 11, 24), 0, 0);
        DashboardQuery query = new DashboardQuery(FROM, TO, null);

        assertThat(metrics.metrics(DashboardRole.OWNER, query)).extracting(DashboardMetric::key)
                .containsExactly("lead_conversion_rate", "followups_due");
        assertThat(metrics.metrics(DashboardRole.RECEPTION, query))
                .extracting(DashboardMetric::key).containsExactly("followups_due");
        assertThat(metrics.metrics(DashboardRole.FINANCE, query)).isEmpty();
        assertThat(metrics.metrics(DashboardRole.TRAINER, query)).isEmpty();
        assertThat(metrics.metrics(DashboardRole.PLATFORM, query)).isEmpty();
    }
}
