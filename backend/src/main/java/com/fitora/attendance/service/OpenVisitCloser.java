package com.fitora.attendance.service;

import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.fitora.attendance.repository.VisitRepository;
import com.fitora.common.api.TenantContext;

/**
 * Closes the current tenant's visits left open from an earlier day, at 23:59:59 of their check-in
 * day (docs/api/attendance.md). Every attendance request calls it first, so a visit is never seen
 * open on a later day and never blocks a check-in.
 */
@Component
public class OpenVisitCloser {

    private final VisitRepository visits;
    private final AttendanceTime time;
    private final TransactionTemplate transaction;

    public OpenVisitCloser(VisitRepository visits, AttendanceTime time,
            PlatformTransactionManager transactionManager) {
        this.visits = visits;
        this.time = time;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    /**
     * Closes them in a transaction of its own, so a 404 or 409 of the request that follows doesn't
     * undo it, and returns the current tenant.
     */
    public UUID closeEarlierDays() {
        UUID tenantId = TenantContext.requireTenantId();
        transaction.executeWithoutResult(status ->
                visits.closeOpenBefore(tenantId, time.startOfToday(), time.zone().getId()));
        return tenantId;
    }
}
