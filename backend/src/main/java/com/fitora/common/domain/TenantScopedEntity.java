package com.fitora.common.domain;

import java.util.Objects;
import java.util.UUID;

import com.fitora.common.api.TenantContext;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.PrePersist;

/**
 * Base class of every tenant-scoped entity: it carries the {@code tenant_id} column that every
 * tenant table has and every query filters by. {@code ArchitectureTest} requires it for every
 * {@code @Entity} except the platform ones ({@code Tenant}, {@code SubscriptionPlan},
 * {@code PlatformUser}).
 *
 * <p>The tenant is set once and never changes. Pass it to the constructor, or leave it out and it
 * is taken from {@link TenantContext} when the entity is first saved.
 *
 * <p>Written by Member 1 with the tenant core (F4); belongs to common (Member 5, see
 * docs/contracts.md).
 */
@MappedSuperclass
public abstract class TenantScopedEntity {

    @Column(name = "tenant_id", nullable = false, updatable = false)
    private UUID tenantId;

    /** The tenant comes from {@link TenantContext} on first save. */
    protected TenantScopedEntity() {
    }

    /** For writes outside the caller's tenant, e.g. the platform creating a new gym's branch. */
    protected TenantScopedEntity(UUID tenantId) {
        this.tenantId = Objects.requireNonNull(tenantId, "tenantId");
    }

    public UUID getTenantId() {
        return tenantId;
    }

    @PrePersist
    void assignTenantFromContext() {
        if (tenantId == null) {
            tenantId = TenantContext.requireTenantId();
        }
    }
}
