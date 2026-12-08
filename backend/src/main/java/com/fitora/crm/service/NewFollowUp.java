package com.fitora.crm.service;

import java.time.Instant;

import com.fitora.crm.domain.FollowUpChannel;
import com.fitora.crm.domain.FollowUpOutcome;

/**
 * Body of {@code POST /leads/{id}/followups}. {@code SCHEDULE} needs {@code dueAt}; {@code LOG}
 * needs {@code outcome}, and {@code completedAt} defaults to now.
 */
public record NewFollowUp(
        FollowUpAction action,
        FollowUpChannel channel,
        Instant dueAt,
        FollowUpOutcome outcome,
        Instant completedAt,
        String notes) {
}
