package com.fitora.tenant.web.dto;

import java.time.Instant;
import java.util.UUID;

import com.fitora.tenant.api.TenantStatus;
import com.fitora.tenant.domain.TenantStatusHistory;

/** {@code TenantStatusHistoryEntry} of docs/api/tenant.md. */
public record TenantStatusHistoryResponse(UUID id, TenantStatusHistory.Action action,
        TenantStatus fromStatus, TenantStatus toStatus, String reason, UUID changedBy,
        Instant changedAt) {

    public static TenantStatusHistoryResponse from(TenantStatusHistory row) {
        return new TenantStatusHistoryResponse(row.getId(), row.getAction(), row.getFromStatus(),
                row.getToStatus(), row.getReason(), row.getChangedBy(), row.getChangedAt());
    }
}
