package com.fitora.crm.web.dto;

import java.time.Instant;
import java.util.UUID;

import com.fitora.crm.domain.FollowUpChannel;
import com.fitora.crm.domain.FollowUpOutcome;
import com.fitora.crm.domain.FollowUpStatus;
import com.fitora.crm.domain.Lead;
import com.fitora.crm.domain.LeadFollowUp;
import com.fitora.crm.domain.LeadStatus;

/** {@code FollowUpQueueItem} of docs/api/crm.md#types: a follow-up and its lead. */
public record FollowUpQueueItemResponse(
        UUID id,
        UUID leadId,
        FollowUpChannel channel,
        FollowUpStatus status,
        Instant dueAt,
        Instant completedAt,
        FollowUpOutcome outcome,
        String notes,
        boolean overdue,
        Instant createdAt,
        LeadRef lead) {

    public record LeadRef(UUID id, String fullName, String phone, LeadStatus status,
            UUID branchId) {
    }

    public static FollowUpQueueItemResponse from(LeadFollowUp f, Lead lead, Instant now) {
        return new FollowUpQueueItemResponse(f.getId(), f.getLeadId(), f.getChannel(),
                f.getStatus(), f.getDueAt(), f.getCompletedAt(), f.getOutcome(), f.getNotes(),
                f.isOverdue(now), f.getCreatedAt(),
                new LeadRef(lead.getId(), lead.fullName(), lead.getPhone(), lead.getStatus(),
                        lead.getBranchId()));
    }
}
