package com.fitora.crm.service;

import java.time.Instant;

import com.fitora.crm.domain.FollowUpChannel;

/** A follow-up to schedule: {@code firstFollowUp} on create, {@code next} on complete. */
public record FollowUpPlan(FollowUpChannel channel, Instant dueAt) {
}
