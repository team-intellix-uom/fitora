package com.fitora.crm.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.fitora.crm.domain.Lead;
import com.fitora.crm.domain.LeadStatus;

import jakarta.persistence.LockModeType;

/** Leads. Every query takes the tenant: a lead of another tenant is never found. */
public interface LeadRepository extends JpaRepository<Lead, UUID>, JpaSpecificationExecutor<Lead> {

    Optional<Lead> findByIdAndTenantId(UUID id, UUID tenantId);

    /** The lead with its row locked until the transaction ends (writes, conversion). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select l from Lead l where l.id = :id and l.tenantId = :tenantId")
    Optional<Lead> lockByIdAndTenantId(@Param("id") UUID id, @Param("tenantId") UUID tenantId);

    /** Leads with this phone and one of {@code statuses} (at most one open lead per phone). */
    List<Lead> findByTenantIdAndPhoneAndStatusIn(UUID tenantId, String phone,
            Collection<LeadStatus> statuses);

    /**
     * Leads created in {@code [from, to)} in the given branches ({@code allBranches}: every
     * branch; {@code branchIds} must then still be non-empty), with one of {@code statuses}.
     */
    @Query("select count(l) from Lead l where l.tenantId = :tenantId"
            + " and l.createdAt >= :from and l.createdAt < :to and l.status in :statuses"
            + " and (:allBranches = true or l.branchId in :branchIds)")
    long countCreated(@Param("tenantId") UUID tenantId, @Param("from") Instant from,
            @Param("to") Instant to, @Param("statuses") Collection<LeadStatus> statuses,
            @Param("allBranches") boolean allBranches,
            @Param("branchIds") Collection<UUID> branchIds);
}
