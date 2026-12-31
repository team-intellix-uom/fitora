package com.fitora.tenant.web.dto;

import static com.fitora.tenant.domain.FieldRules.REASON_MAX;
import static com.fitora.tenant.domain.FieldRules.REQUIRED;
import static com.fitora.tenant.domain.FieldRules.TOO_LONG;

import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.domain.FieldRules;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Body of {@code PATCH /platform/tenants/{id}/plan} (SRS FR-TEN-08). {@code reason} is trimmed,
 * so a blank one is missing; it is required, 1–500 characters.
 */
public record ChangeTenantPlanRequest(
        @NotNull(message = REQUIRED) PlanCode plan,
        @NotNull(message = REQUIRED) @Size(max = REASON_MAX, message = TOO_LONG) String reason) {

    public ChangeTenantPlanRequest {
        reason = FieldRules.trimToNull(reason);
    }
}
