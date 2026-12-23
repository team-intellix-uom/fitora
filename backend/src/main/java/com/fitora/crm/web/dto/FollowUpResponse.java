package com.fitora.crm.web.dto;

import java.time.Instant;
import java.util.UUID;

import com.fitora.crm.domain.FollowUpChannel;
import com.fitora.crm.domain.FollowUpOutcome;
import com.fitora.crm.domain.FollowUpStatus;
import com.fitora.crm.domain.LeadFollowUp;

/** {@code FollowUp} of docs/api/crm.md#types. */
public record FollowUpResponse(
        UUID id,
        UUID leadId,
        FollowUpChannel channel,
        FollowUpStatus status,
        Instant dueAt,
        Instant completedAt,
        FollowUpOutcome outcome,
        String notes,
        boolean overdue,
        Instant createdAt) {

    public static FollowUpResponse from(LeadFollowUp f, Instant now) {
        return f == null ? null : new FollowUpResponse(f.getId(), f.getLeadId(), f.getChannel(),
                f.getStatus(), f.getDueAt(), f.getCompletedAt(), f.getOutcome(), f.getNotes(),
                f.isOverdue(now), f.getCreatedAt());
    }
}
