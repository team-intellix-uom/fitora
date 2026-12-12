package com.fitora.tenant.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.fitora.tenant.domain.Branch;

/** Branches. Every query takes the tenant: a branch of another tenant is never found. */
public interface BranchRepository extends JpaRepository<Branch, UUID> {

    /** A tenant's branch count, for {@code TenantSummary.branchCount}. */
    interface TenantBranchCount {
        UUID getTenantId();

        long getBranchCount();
    }

    @Query("select b from Branch b where b.tenantId = :tenantId order by lower(b.name), b.id")
    List<Branch> findAllOfTenant(@Param("tenantId") UUID tenantId);

    Optional<Branch> findByIdAndTenantId(UUID id, UUID tenantId);

    List<Branch> findByTenantIdAndIdIn(UUID tenantId, Collection<UUID> ids);

    boolean existsByIdAndTenantId(UUID id, UUID tenantId);

    /** {@code code} must already be upper case. */
    boolean existsByTenantIdAndCode(UUID tenantId, String code);

    /** {@code code} must already be upper case. */
    boolean existsByTenantIdAndCodeAndIdNot(UUID tenantId, String code, UUID id);

    boolean existsByTenantIdAndActiveTrueAndIdNot(UUID tenantId, UUID id);

    long countByTenantId(UUID tenantId);

    @Query("select b.tenantId as tenantId, count(b) as branchCount from Branch b"
            + " where b.tenantId in :tenantIds group by b.tenantId")
    List<TenantBranchCount> countByTenantIds(@Param("tenantIds") Collection<UUID> tenantIds);
}
