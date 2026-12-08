package com.fitora.crm.service;

import java.time.Instant;

import com.fitora.crm.domain.FollowUpOutcome;

/**
 * Body of {@code POST /leads/{id}/followups/{followUpId}/complete}. {@code next} optionally
 * schedules the following follow-up in the same request.
 */
public record CompleteFollowUp(
        FollowUpOutcome outcome,
        String notes,
        Instant completedAt,
        FollowUpPlan next) {
}
