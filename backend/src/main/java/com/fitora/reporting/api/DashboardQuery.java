package com.fitora.reporting.api;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * The filters of one dashboard request, already checked by reporting. The tenant is the current
 * one ({@code TenantContext}).
 *
 * @param from first business date (Asia/Colombo), inclusive
 * @param to last business date (Asia/Colombo), inclusive; not before {@code from}
 * @param branchIds the branches to count; {@code null} means every branch of the tenant
 */
public record DashboardQuery(LocalDate from, LocalDate to, List<UUID> branchIds) {

    public DashboardQuery {
        if (from == null || to == null || to.isBefore(from)) {
            throw new IllegalArgumentException("from and to are required and from <= to");
        }
        branchIds = branchIds == null ? null : List.copyOf(branchIds);
    }

    /** Whether every branch is counted. */
    public boolean allBranches() {
        return branchIds == null;
    }

    /** The period of equal length just before this one, for {@code previousValue}. */
    public DashboardQuery previousPeriod() {
        long days = to.toEpochDay() - from.toEpochDay() + 1;
        LocalDate previousTo = from.minusDays(1);
        return new DashboardQuery(previousTo.minusDays(days - 1), previousTo, branchIds);
    }
}
