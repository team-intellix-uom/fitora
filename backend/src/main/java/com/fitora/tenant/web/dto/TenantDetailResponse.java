package com.fitora.tenant.web.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import com.fitora.tenant.api.CurrencyCode;
import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.api.TenantStatus;
import com.fitora.tenant.domain.Tenant;

/** {@code TenantDetail} of docs/api/tenant.md: the summary fields plus details. */
public record TenantDetailResponse(
        UUID id,
        String name,
        String slug,
        String ownerEmail,
        PlanCode plan,
        TenantStatus status,
        CurrencyCode currency,
        long branchCount,
        Instant createdAt,
        String contactPhone,
        String address,
        String timezone,
        Owner owner,
        Subscription subscription,
        Instant statusChangedAt,
        String statusReason) {

    /** {@code owner}. */
    public record Owner(String fullName, String email, String phone) {
    }

    /** {@code subscription}; plan and status repeat the gym's. */
    public record Subscription(
            PlanCode plan,
            TenantStatus status,
            LocalDate startedOn,
            LocalDate trialEndsOn,
            LocalDate currentPeriodEndsOn) {
    }

    /** @param branchCount active and inactive branches */
    public static TenantDetailResponse from(Tenant tenant, long branchCount) {
        return new TenantDetailResponse(tenant.getId(), tenant.getName(), tenant.getSlug(),
                tenant.getOwner().getEmail(), tenant.getPlan(), tenant.getStatus(),
                tenant.getCurrency(), branchCount,
                tenant.getCreatedAt(), tenant.getContactPhone(), tenant.getAddress(),
                tenant.getTimezone(),
                new Owner(tenant.getOwner().getFullName(), tenant.getOwner().getEmail(),
                        tenant.getOwner().getPhone()),
                new Subscription(tenant.getPlan(), tenant.getStatus(),
                        tenant.getSubscription().getStartedOn(),
                        tenant.getSubscription().getTrialEndsOn(),
                        tenant.getSubscription().getCurrentPeriodEndsOn()),
                tenant.getStatusChangedAt(), tenant.getStatusReason());
    }
}
