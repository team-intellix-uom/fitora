package com.fitora.common.api;

import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/**
 * The tenant (gym) the current request or job acts for. Every tenant-scoped read and write uses
 * it. It always comes from the access token, never from the request body, path or query
 * (docs/api/auth.md).
 *
 * <p>Bind it per thread with {@link #enter(UUID)} in a try-with-resources block. Closing the scope
 * restores the previous value, so nested scopes (a job that works through several tenants) are
 * safe:
 *
 * <pre>{@code
 * try (TenantContext.Scope ignored = TenantContext.enter(tenantId)) {
 *     branchApi.listBranches();
 * }
 * }</pre>
 *
 * <p>A {@code SUPER_ADMIN} request has no tenant: {@link #currentTenantId()} is empty and
 * {@link #requireTenantId()} throws.
 *
 * <p>Written by Member 1 with the tenant core (F4). It belongs to common (Member 5, see
 * docs/contracts.md), who may extend it. Until the auth module's JWT filter binds it, the tenant
 * module's {@code DevTenantContextFilter} does.
 */
public final class TenantContext {

    private static final ThreadLocal<UUID> CURRENT = new ThreadLocal<>();

    private TenantContext() {
    }

    /** The bound tenant, or empty outside a scope (e.g. a platform request). */
    public static Optional<UUID> currentTenantId() {
        return Optional.ofNullable(CURRENT.get());
    }

    /**
     * The bound tenant.
     *
     * @throws IllegalStateException when no tenant is bound to this thread
     */
    public static UUID requireTenantId() {
        UUID tenantId = CURRENT.get();
        if (tenantId == null) {
            throw new IllegalStateException(
                    "No tenant is bound to this thread; run inside TenantContext.enter(tenantId)");
        }
        return tenantId;
    }

    /** Binds {@code tenantId} to this thread until the returned scope is closed. */
    public static Scope enter(UUID tenantId) {
        Objects.requireNonNull(tenantId, "tenantId");
        UUID previous = CURRENT.get();
        CURRENT.set(tenantId);
        return new Scope(previous);
    }

    /** Restores the tenant that was bound before {@link #enter(UUID)}. Closing twice is a no-op. */
    public static final class Scope implements AutoCloseable {

        private final UUID previous;
        private boolean closed;

        private Scope(UUID previous) {
            this.previous = previous;
        }

        @Override
        public void close() {
            if (closed) {
                return;
            }
            closed = true;
            if (previous == null) {
                CURRENT.remove();
            } else {
                CURRENT.set(previous);
            }
        }
    }
}
