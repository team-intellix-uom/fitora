package com.fitora.member.api;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Registers a member from a CRM lead. The field rules are those of {@code POST /api/v1/members}
 * (docs/api/members.md#field-rules), and so are the field paths in a
 * {@link MemberValidationException}.
 *
 * @param leadId the converted lead; carried into {@code MemberCreatedEvent}
 * @param homeBranchId required: there is no {@code X-Branch-Id} here
 * @param gender {@code MALE}, {@code FEMALE}, {@code OTHER} or {@code PREFER_NOT_TO_SAY}
 * @param idType {@code NIC}, {@code PASSPORT} or {@code DRIVING_LICENCE}
 * @param joinedOn {@code null} means today (Asia/Colombo)
 * @param emergencyContacts 1 to 5
 */
public record CreateMemberFromLead(
        UUID leadId,
        UUID homeBranchId,
        String firstName,
        String lastName,
        String preferredName,
        String gender,
        LocalDate dateOfBirth,
        String phone,
        String email,
        Address address,
        String idType,
        String idNumber,
        LocalDate joinedOn,
        List<EmergencyContact> emergencyContacts) {

    public record Address(String line1, String line2, String city, String postalCode) {
    }

    public record EmergencyContact(String name, String relationship, String phone,
            String alternatePhone) {
    }
}
