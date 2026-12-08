package com.fitora.crm.web.dto;

import java.time.Instant;
import java.util.UUID;

import com.fitora.crm.domain.Lead;
import com.fitora.crm.domain.LeadSource;
import com.fitora.crm.domain.LeadStatus;

/** {@code Lead} of docs/api/crm.md#types. */
public record LeadResponse(
        UUID id,
        UUID branchId,
        String branchName,
        String firstName,
        String lastName,
        String fullName,
        String phone,
        String email,
        LeadSource source,
        String sourceDetail,
        String interest,
        String notes,
        LeadStatus status,
        String lostReason,
        Instant statusChangedAt,
        Instant lastContactedAt,
        Instant nextFollowUpAt,
        boolean overdue,
        ConvertedMember convertedMember,
        Instant convertedAt,
        Instant createdAt,
        Instant updatedAt) {

    /** The member a converted lead became. */
    public record ConvertedMember(UUID id, String memberNumber) {
    }

    /** @param branchName the lead's branch name ({@code null} when unknown) */
    public static LeadResponse from(Lead lead, String branchName, Instant now) {
        ConvertedMember member = lead.getConvertedMemberId() == null ? null
                : new ConvertedMember(lead.getConvertedMemberId(), lead.getConvertedMemberNumber());
        return new LeadResponse(lead.getId(), lead.getBranchId(), branchName,
                lead.getFirstName(), lead.getLastName(), lead.fullName(), lead.getPhone(),
                lead.getEmail(), lead.getSource(), lead.getSourceDetail(), lead.getInterest(),
                lead.getNotes(), lead.getStatus(), lead.getLostReason(),
                lead.getStatusChangedAt(), lead.getLastContactedAt(), lead.getNextFollowUpAt(),
                lead.isOverdue(now), member, lead.getConvertedAt(), lead.getCreatedAt(),
                lead.getUpdatedAt());
    }
}
