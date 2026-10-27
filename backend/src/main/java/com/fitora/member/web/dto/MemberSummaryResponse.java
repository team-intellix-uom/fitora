package com.fitora.member.web.dto;

import java.time.LocalDate;
import java.util.UUID;

import com.fitora.member.domain.MemberStatus;
import com.fitora.member.domain.Severity;

/** A row in the members list ({@code MemberSummary} in docs/api/members.md). */
public record MemberSummaryResponse(
        UUID id,
        String memberNumber,
        String firstName,
        String lastName,
        String preferredName,
        String phone,
        String email,
        String photoUrl,
        MemberStatus status,
        UUID homeBranchId,
        String homeBranchName,
        UUID assignedTrainerId,
        String assignedTrainerName,
        LocalDate joinedOn,
        int activeHealthWarningCount,
        Severity highestActiveSeverity) {
}
