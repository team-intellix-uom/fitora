package com.fitora.tenant.web.dto;

import java.time.Instant;
import java.util.UUID;

import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.api.TenantStatus;
import com.fitora.tenant.domain.Tenant;

/** {@code TenantSummary} of docs/api/tenant.md. */
public record TenantSummaryResponse(
        UUID id,
        String name,
        String slug,
        String ownerEmail,
        PlanCode plan,
        TenantStatus status,
        long branchCount,
        Instant createdAt) {

    /** @param branchCount active and inactive branches */
    public static TenantSummaryResponse from(Tenant tenant, long branchCount) {
        return new TenantSummaryResponse(tenant.getId(), tenant.getName(), tenant.getSlug(),
                tenant.getOwner().getEmail(), tenant.getPlan(), tenant.getStatus(), branchCount,
                tenant.getCreatedAt());
    }
}
