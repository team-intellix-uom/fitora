package com.fitora.tenant.api;

import java.util.Optional;
import java.util.UUID;

/**
 * The tenant module's public API for gyms (docs/contracts.md). Not tenant-scoped: auth uses it at
 * sign-in, before any tenant is bound.
 *
 * <p>New gyms are announced with {@code com.fitora.tenant.events.TenantRegisteredEvent}, status
 * changes with {@code TenantStatusChangedEvent}.
 */
public interface TenantApi {

    /** Any status, cancelled included. */
    Optional<TenantInfo> findById(UUID tenantId);

    /**
     * The gym with this slug (the "Gym ID" on the sign-in page), any status. Case and surrounding
     * spaces are ignored; {@code null} finds nothing.
     */
    Optional<TenantInfo> findBySlug(String slug);
}
