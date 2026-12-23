package com.fitora.crm.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.common.api.TenantContext;
import com.fitora.crm.domain.LeadStatus;
import com.fitora.crm.repository.LeadFollowUpRepository;
import com.fitora.crm.repository.LeadRepository;
import com.fitora.reporting.api.DashboardMetric;
import com.fitora.reporting.api.DashboardMetricsProvider;
import com.fitora.reporting.api.DashboardQuery;
import com.fitora.reporting.api.DashboardRole;
import com.fitora.reporting.api.MetricUnit;

/**
 * CRM's dashboard numbers (docs/api/crm.md#dashboard-metrics):
 *
 * <ul>
 *   <li>{@value #CONVERSION_RATE} (owner): of the leads created in the period, the share that
 *       are {@code CONVERTED} now, in percent with one decimal; {@code null} with a warning when
 *       no lead was created;
 *   <li>{@value #FOLLOWUPS_DUE} (owner, reception): scheduled follow-ups of open leads due before
 *       tomorrow 00:00, overdue included. A "right now" number: the period is ignored.
 * </ul>
 */
@Component
@Transactional(readOnly = true)
public class CrmDashboardMetrics implements DashboardMetricsProvider {

    public static final String CONVERSION_RATE = "lead_conversion_rate";
    public static final String FOLLOWUPS_DUE = "followups_due";

    static final String NO_LEADS_WARNING = "No leads were created in this period.";

    private static final Set<LeadStatus> ALL_STATUSES = EnumSet.allOf(LeadStatus.class);
    private static final Set<LeadStatus> CONVERTED = EnumSet.of(LeadStatus.CONVERTED);
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private final LeadRepository leads;
    private final LeadFollowUpRepository followUps;
    private final CrmTime time;

    public CrmDashboardMetrics(LeadRepository leads, LeadFollowUpRepository followUps,
            CrmTime time) {
        this.leads = leads;
        this.followUps = followUps;
        this.time = time;
    }

    @Override
    public List<DashboardMetric> metrics(DashboardRole role, DashboardQuery query) {
        List<DashboardMetric> metrics = new ArrayList<>();
        if (role == DashboardRole.OWNER) {
            metrics.add(conversionRate(query));
        }
        if (role == DashboardRole.OWNER || role == DashboardRole.RECEPTION) {
            metrics.add(followUpsDue(query));
        }
        return metrics;
    }

    DashboardMetric conversionRate(DashboardQuery query) {
        BigDecimal value = rate(query);
        BigDecimal previous = rate(query.previousPeriod());
        return new DashboardMetric(CONVERSION_RATE, "Lead conversion rate", value,
                MetricUnit.PERCENT, previous, value == null ? NO_LEADS_WARNING : null);
    }

    DashboardMetric followUpsDue(DashboardQuery query) {
        UUID tenantId = TenantContext.requireTenantId();
        long due = followUps.countQueue(tenantId, LeadStatus.OPEN, query.allBranches(),
                branchParam(query, tenantId), Instant.EPOCH, time.startOfTomorrow());
        return new DashboardMetric(FOLLOWUPS_DUE, "Lead follow-ups due", BigDecimal.valueOf(due),
                MetricUnit.COUNT, null, null);
    }

    /** Converted ÷ created in the period × 100, or {@code null} when none were created. */
    private BigDecimal rate(DashboardQuery query) {
        UUID tenantId = TenantContext.requireTenantId();
        Instant from = time.startOf(query.from());
        Instant to = time.startOf(query.to().plusDays(1));
        Collection<UUID> branches = branchParam(query, tenantId);
        long created = leads.countCreated(tenantId, from, to, ALL_STATUSES, query.allBranches(),
                branches);
        if (created == 0) {
            return null;
        }
        long converted = leads.countCreated(tenantId, from, to, CONVERTED, query.allBranches(),
                branches);
        return BigDecimal.valueOf(converted).multiply(HUNDRED)
                .divide(BigDecimal.valueOf(created), 1, RoundingMode.HALF_UP);
    }

    /** {@code in :branchIds} needs a non-empty list even when every branch counts. */
    private static Collection<UUID> branchParam(DashboardQuery query, UUID tenantId) {
        return query.allBranches() || query.branchIds().isEmpty()
                ? List.of(tenantId) : query.branchIds();
    }
}
