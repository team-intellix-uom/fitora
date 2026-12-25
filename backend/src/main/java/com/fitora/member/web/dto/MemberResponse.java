package com.fitora.member.web.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.fitora.member.domain.Gender;
import com.fitora.member.domain.IdType;
import com.fitora.member.domain.MemberStatus;
import com.fitora.member.domain.PortalAccess;
import com.fitora.member.domain.Severity;

/**
 * The full profile ({@code Member} in docs/api/members.md): the summary fields, then the rest.
 * Phone, date of birth, address and ID are null only when ERASED.
 */
public record MemberResponse(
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
        Severity highestActiveSeverity,
        Gender gender,
        LocalDate dateOfBirth,
        AddressDto address,
        IdType idType,
        String idNumber,
        String qrToken,
        PortalAccess portalAccess,
        List<EmergencyContactResponse> emergencyContacts,
        List<HealthWarningResponse> healthWarnings,
        Instant archivedAt,
        String archiveReason,
        Instant erasedAt,
        Instant createdAt,
        Instant updatedAt) {
}
