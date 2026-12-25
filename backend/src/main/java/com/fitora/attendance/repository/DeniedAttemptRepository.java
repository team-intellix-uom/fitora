package com.fitora.attendance.repository;

import java.time.Instant;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.fitora.attendance.domain.DeniedAttempt;

/** Refused check-ins. Queries take the tenant, as in {@link VisitRepository}. */
public interface DeniedAttemptRepository extends JpaRepository<DeniedAttempt, UUID> {

    /** Refused check-ins at the branch in {@code [from, to)}. */
    @Query("select count(a) from DeniedAttempt a where a.tenantId = :tenantId"
            + " and a.branchId = :branchId and a.attemptedAt >= :from and a.attemptedAt < :to")
    long countBetween(@Param("tenantId") UUID tenantId, @Param("branchId") UUID branchId,
            @Param("from") Instant from, @Param("to") Instant to);
}
