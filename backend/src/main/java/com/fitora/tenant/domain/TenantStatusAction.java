package com.fitora.tenant.domain;

import java.util.Optional;

import com.fitora.tenant.api.TenantStatus;

/** What a Super Admin can do to a gym's status ({@code PATCH /platform/tenants/{id}/status}). */
public enum TenantStatusAction {
    ACTIVATE,
    SUSPEND,
    CANCEL;

    /**
     * The status after this action, or empty when it isn't allowed (docs/api/tenant.md):
     *
     * <pre>
     * From \ action | ACTIVATE | SUSPEND   | CANCEL
     * TRIAL         | ACTIVE   | SUSPENDED | CANCELLED
     * ACTIVE        | -        | SUSPENDED | CANCELLED
     * SUSPENDED     | ACTIVE   | -         | CANCELLED
     * CANCELLED     | -        | -         | -
     * </pre>
     */
    public Optional<TenantStatus> nextStatus(TenantStatus current) {
        TenantStatus next = switch (this) {
            case ACTIVATE -> current == TenantStatus.TRIAL || current == TenantStatus.SUSPENDED
                    ? TenantStatus.ACTIVE : null;
            case SUSPEND -> current == TenantStatus.TRIAL || current == TenantStatus.ACTIVE
                    ? TenantStatus.SUSPENDED : null;
            case CANCEL -> current == TenantStatus.CANCELLED ? null : TenantStatus.CANCELLED;
        };
        return Optional.ofNullable(next);
    }

    /** {@code SUSPEND} and {@code CANCEL} need a reason; it is ignored for {@code ACTIVATE}. */
    public boolean requiresReason() {
        return this != ACTIVATE;
    }
}
