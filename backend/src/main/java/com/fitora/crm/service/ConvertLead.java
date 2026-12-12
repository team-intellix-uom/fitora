package com.fitora.crm.service;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.fitora.member.api.CreateMemberFromLead;

/**
 * Body of {@code POST /leads/{id}/convert}: every member field, as {@code POST /members} takes it
 * (docs/api/members.md#field-rules). The member module validates it; {@code homeBranchId}
 * defaults to the lead's branch.
 */
public record ConvertLead(
        String firstName,
        String lastName,
        String preferredName,
        String gender,
        LocalDate dateOfBirth,
        String phone,
        String email,
        CreateMemberFromLead.Address address,
        String idType,
        String idNumber,
        UUID homeBranchId,
        LocalDate joinedOn,
        List<CreateMemberFromLead.EmergencyContact> emergencyContacts) {

    /** The member module's command for {@code leadId}, registered in {@code homeBranchId}. */
    CreateMemberFromLead toCommand(UUID leadId, UUID homeBranchId) {
        return new CreateMemberFromLead(leadId, homeBranchId, firstName, lastName, preferredName,
                gender, dateOfBirth, phone, email, address, idType, idNumber, joinedOn,
                emergencyContacts);
    }
}
