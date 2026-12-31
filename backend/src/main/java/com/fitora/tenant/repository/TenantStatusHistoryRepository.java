package com.fitora.tenant.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.fitora.tenant.domain.TenantStatusHistory;

/** Status history rows. Every query takes the tenant. */
public interface TenantStatusHistoryRepository extends JpaRepository<TenantStatusHistory, UUID> {

    /** Newest first; the id only makes the order stable for rows with the same time. */
    @Query("select h from TenantStatusHistory h where h.tenantId = :tenantId"
            + " order by h.changedAt desc, h.id desc")
    List<TenantStatusHistory> findAllOfTenant(@Param("tenantId") UUID tenantId);
}
