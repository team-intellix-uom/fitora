package com.fitora.tenant.web.dto;

import static com.fitora.tenant.domain.FieldRules.REASON_MAX;
import static com.fitora.tenant.domain.FieldRules.REQUIRED;
import static com.fitora.tenant.domain.FieldRules.TOO_LONG;

import com.fitora.tenant.domain.FieldRules;
import com.fitora.tenant.domain.TenantStatusAction;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Body of {@code PATCH /platform/tenants/{id}/status}. {@code reason} is trimmed; the service
 * requires it for {@code SUSPEND} and {@code CANCEL}.
 */
public record ChangeTenantStatusRequest(
        @NotNull(message = REQUIRED) TenantStatusAction action,
        @Size(max = REASON_MAX, message = TOO_LONG) String reason) {

    public ChangeTenantStatusRequest {
        reason = FieldRules.trimToNull(reason);
    }
}
