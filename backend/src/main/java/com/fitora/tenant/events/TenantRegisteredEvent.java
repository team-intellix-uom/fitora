package com.fitora.tenant.events;

import java.time.Instant;
import java.util.UUID;

import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.api.TenantStatus;

/**
 * A Super Admin registered a gym ({@code POST /api/v1/platform/tenants}). Published as a Spring
 * application event inside the registering transaction.
 *
 * <p>The auth module creates the {@code OWNER} user from it and sends the invitation
 * (docs/api/tenant.md). Listen with {@code @TransactionalEventListener} (default phase
 * {@code AFTER_COMMIT}), so nothing happens for a registration that is rolled back.
 *
 * @param mainBranchId the {@code MAIN} branch created with the gym
 * @param ownerEmail lower case
 * @param occurredAt when the gym was created ({@code createdAt})
 */
public record TenantRegisteredEvent(
        UUID tenantId,
        String name,
        String slug,
        PlanCode plan,
        TenantStatus status,
        UUID mainBranchId,
        String ownerFullName,
        String ownerEmail,
        String ownerPhone,
        Instant occurredAt) {
}
