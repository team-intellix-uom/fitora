package com.fitora.tenant.api;

/** Lifecycle of a gym on the platform (docs/api/tenant.md). {@code CANCELLED} is final. */
public enum TenantStatus {
    TRIAL,
    ACTIVE,
    SUSPENDED,
    CANCELLED;

    /**
     * Whether the gym's users may sign in and work. Otherwise login answers
     * {@code 403 TENANT_NOT_OPERATIONAL} (docs/api/auth.md).
     */
    public boolean isOperational() {
        return this == TRIAL || this == ACTIVE;
    }
}
