package com.fitora.attendance.repository;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.fitora.attendance.domain.Visit;

/** Visits. Every query takes the tenant: a visit of another tenant is never found. */
public interface VisitRepository extends JpaRepository<Visit, UUID> {

    Optional<Visit> findByIdAndTenantId(UUID id, UUID tenantId);

    /** The member's open visit at the branch (at most one, by a partial unique index). */
    @Query("select v from Visit v where v.tenantId = :tenantId and v.memberId = :memberId"
            + " and v.branchId = :branchId and v.checkedOutAt is null")
    Optional<Visit> findOpen(@Param("tenantId") UUID tenantId, @Param("memberId") UUID memberId,
            @Param("branchId") UUID branchId);

    /**
     * Closes the tenant's visits still open from before {@code before} (00:00 today in
     * {@code zone}) at 23:59:59 of their check-in day in {@code zone}.
     *
     * @return the number of visits closed
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = "UPDATE attendance_visit"
            + " SET checked_out_at = (CAST(checked_in_at AT TIME ZONE :zone AS date)"
            + " + TIME '23:59:59') AT TIME ZONE :zone, version = version + 1"
            + " WHERE tenant_id = :tenantId AND checked_out_at IS NULL AND checked_in_at < :before",
            nativeQuery = true)
    int closeOpenBefore(@Param("tenantId") UUID tenantId, @Param("before") Instant before,
            @Param("zone") String zone);
}
