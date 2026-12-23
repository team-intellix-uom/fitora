package com.fitora.crm.service;

import java.util.UUID;

import com.fitora.crm.domain.LeadSource;

/**
 * Body of {@code POST /leads}. {@code branchId} defaults to {@code X-Branch-Id};
 * {@code firstFollowUp} optionally schedules the first follow-up.
 */
public record NewLead(
        String firstName,
        String lastName,
        String phone,
        String email,
        LeadSource source,
        String sourceDetail,
        String interest,
        String notes,
        UUID branchId,
        FollowUpPlan firstFollowUp) {
}
