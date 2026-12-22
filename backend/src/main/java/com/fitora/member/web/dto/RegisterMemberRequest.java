package com.fitora.member.web.dto;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.fitora.member.domain.Gender;
import com.fitora.member.domain.IdType;
import com.fitora.member.validation.ValidMemberFields;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** {@code POST /api/v1/members}. Field rules: docs/api/members.md#field-rules. */
@ValidMemberFields
public record RegisterMemberRequest(
        @NotBlank(message = "REQUIRED") @Size(max = 60, message = "TOO_LONG") String firstName,
        @NotBlank(message = "REQUIRED") @Size(max = 60, message = "TOO_LONG") String lastName,
        @Size(max = 60, message = "TOO_LONG") String preferredName,
        @NotNull(message = "REQUIRED") Gender gender,
        @NotNull(message = "REQUIRED") LocalDate dateOfBirth,
        @NotBlank(message = "REQUIRED")
        @Pattern(regexp = Patterns.E164, message = "INVALID_PHONE") String phone,
        @Email(message = "INVALID_EMAIL")
        @Pattern(regexp = Patterns.EMAIL, message = "INVALID_EMAIL")
        @Size(max = 254, message = "TOO_LONG") String email,
        @NotNull(message = "REQUIRED") @Valid AddressDto address,
        @NotNull(message = "REQUIRED") IdType idType,
        @NotBlank(message = "REQUIRED") String idNumber,
        UUID homeBranchId,
        LocalDate joinedOn,
        @NotEmpty(message = "MIN_ONE") @Size(max = 5, message = "TOO_MANY")
        List<@NotNull(message = "REQUIRED") @Valid EmergencyContactInput> emergencyContacts,
        List<@NotNull(message = "REQUIRED") @Valid HealthWarningInput> healthWarnings,
        Boolean createPortalAccess) implements MemberFieldsInput {

    /** Trims names, phone and email before validation. */
    public RegisterMemberRequest {
        firstName = Trim.strip(firstName);
        lastName = Trim.strip(lastName);
        preferredName = Trim.strip(preferredName);
        phone = Trim.strip(phone);
        email = Trim.strip(email);
    }
}
