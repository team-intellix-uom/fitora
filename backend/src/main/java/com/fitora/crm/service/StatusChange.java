package com.fitora.crm.service;

import com.fitora.crm.domain.LeadStatus;

/** Body of {@code PATCH /leads/{id}/status}. {@code lostReason} is required for LOST. */
public record StatusChange(LeadStatus status, String lostReason) {
}
