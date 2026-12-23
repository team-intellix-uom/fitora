package com.fitora.tenant.repository;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.fitora.tenant.domain.Tenant;

import jakarta.persistence.LockModeType;

/** Gyms on the platform. Not tenant-scoped (a platform table). */
public interface TenantRepository extends JpaRepository<Tenant, UUID>,
        JpaSpecificationExecutor<Tenant> {

    /** {@code slug} must already be lower case. */
    boolean existsBySlug(String slug);

    /** {@code slug} must already be lower case. */
    Optional<Tenant> findBySlug(String slug);

    /** {@code email} must already be lower case. */
    boolean existsByOwner_Email(String email);

    /**
     * Locks the gym's row until the transaction ends, so branch writes of one gym run one at a
     * time (unique codes, at least one active branch).
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Tenant t where t.id = :id")
    Optional<Tenant> lockById(@Param("id") UUID id);
}
