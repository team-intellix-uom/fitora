package com.fitora.attendance.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.fitora.attendance.domain.Visit;

/**
 * Visits. Every query takes the tenant: a visit of another tenant is never found. Specifications
 * come from {@link VisitSpecifications}, which always filter by tenant.
 */
public interface VisitRepository extends JpaRepository<Visit, UUID>,
        JpaSpecificationExecutor<Visit> {

    Optional<Visit> findByIdAndTenantId(UUID id, UUID tenantId);

    /** Members in the gym now: open visits at the branch. */
    @Query("select count(v) from Visit v where v.tenantId = :tenantId and v.branchId = :branchId"
            + " and v.checkedOutAt is null")
    long countOpen(@Param("tenantId") UUID tenantId, @Param("branchId") UUID branchId);

    /** One member's visits at every branch ({@code /me/attendance}). */
    Page<Visit> findByTenantIdAndMemberId(UUID tenantId, UUID memberId, Pageable pageable);

    /**
     * Visits that started in {@code [from, to)} in the given branches ({@code allBranches}: every
     * branch; {@code branchIds} must then still be non-empty).
     */
    @Query("select count(v) from Visit v where v.tenantId = :tenantId"
            + " and v.checkedInAt >= :from and v.checkedInAt < :to"
            + " and (:allBranches = true or v.branchId in :branchIds)")
    long countCheckedIn(@Param("tenantId") UUID tenantId, @Param("from") Instant from,
            @Param("to") Instant to, @Param("allBranches") boolean allBranches,
            @Param("branchIds") Collection<UUID> branchIds);

    /**
     * Open visits that started at or after {@code since} (00:00 today) in the given branches, as
     * in {@link #countCheckedIn}. Read-only: an open visit from an earlier day is not counted,
     * whether or not it has been closed yet.
     */
    @Query("select count(v) from Visit v where v.tenantId = :tenantId"
            + " and v.checkedOutAt is null and v.checkedInAt >= :since"
            + " and (:allBranches = true or v.branchId in :branchIds)")
    long countOpenSince(@Param("tenantId") UUID tenantId, @Param("since") Instant since,
            @Param("allBranches") boolean allBranches,
            @Param("branchIds") Collection<UUID> branchIds);

    /** Visits at the branch that started in {@code [from, to)}, e.g. one business day. */
    @Query("select v from Visit v where v.tenantId = :tenantId and v.branchId = :branchId"
            + " and v.checkedInAt >= :from and v.checkedInAt < :to")
    List<Visit> findCheckedInBetween(@Param("tenantId") UUID tenantId,
            @Param("branchId") UUID branchId, @Param("from") Instant from,
            @Param("to") Instant to);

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
