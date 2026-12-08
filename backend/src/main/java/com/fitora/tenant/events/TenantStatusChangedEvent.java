package com.fitora.tenant.events;

import java.time.Instant;
import java.util.UUID;

import com.fitora.tenant.api.TenantStatus;

/**
 * A Super Admin suspended, re-activated or cancelled a gym
 * ({@code PATCH /api/v1/platform/tenants/{id}/status}). Published inside the transaction; listen
 * with {@code @TransactionalEventListener}. The auth module may use it to end the sessions of a
 * gym that is no longer operational ({@link TenantStatus#isOperational()}).
 *
 * @param reason the given reason for {@code SUSPEND} / {@code CANCEL}; {@code null} on activation
 */
public record TenantStatusChangedEvent(
        UUID tenantId,
        TenantStatus previousStatus,
        TenantStatus status,
        String reason,
        Instant occurredAt) {
}
