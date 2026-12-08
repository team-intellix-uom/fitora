package com.fitora.crm.service;

import static com.fitora.crm.domain.CrmFieldRules.EMAIL_MAX;
import static com.fitora.crm.domain.CrmFieldRules.INTEREST_MAX;
import static com.fitora.crm.domain.CrmFieldRules.INVALID_EMAIL;
import static com.fitora.crm.domain.CrmFieldRules.INVALID_PHONE;
import static com.fitora.crm.domain.CrmFieldRules.NAME_MAX;
import static com.fitora.crm.domain.CrmFieldRules.NOTES_MAX;
import static com.fitora.crm.domain.CrmFieldRules.PHONE_PATTERN;
import static com.fitora.crm.domain.CrmFieldRules.REQUIRED;
import static com.fitora.crm.domain.CrmFieldRules.SOURCE_DETAIL_MAX;
import static com.fitora.crm.domain.CrmFieldRules.TOO_LONG;

import java.util.UUID;

import com.fitora.crm.domain.CrmFieldRules;
import com.fitora.crm.domain.LeadDetails;
import com.fitora.crm.domain.LeadSource;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * The editable fields of a lead, normalised (trimmed; blank is {@code null}; email lower case) and
 * checked with Bean Validation. Create and PATCH both build one, so the rules are the same.
 */
public record LeadFields(
        @NotNull(message = REQUIRED)
        UUID branchId,

        @NotNull(message = REQUIRED)
        @Size(max = NAME_MAX, message = TOO_LONG)
        String firstName,

        @Size(max = NAME_MAX, message = TOO_LONG)
        String lastName,

        @NotNull(message = REQUIRED)
        @Pattern(regexp = PHONE_PATTERN, message = INVALID_PHONE)
        String phone,

        @Email(message = INVALID_EMAIL)
        @Size(max = EMAIL_MAX, message = TOO_LONG)
        String email,

        @NotNull(message = REQUIRED)
        LeadSource source,

        @Size(max = SOURCE_DETAIL_MAX, message = TOO_LONG)
        String sourceDetail,

        @Size(max = INTEREST_MAX, message = TOO_LONG)
        String interest,

        @Size(max = NOTES_MAX, message = TOO_LONG)
        String notes) {

    public LeadFields {
        firstName = CrmFieldRules.trimToNull(firstName);
        lastName = CrmFieldRules.trimToNull(lastName);
        phone = CrmFieldRules.trimToNull(phone);
        email = CrmFieldRules.lowerTrimToNull(email);
        sourceDetail = CrmFieldRules.trimToNull(sourceDetail);
        interest = CrmFieldRules.trimToNull(interest);
        notes = CrmFieldRules.trimToNull(notes);
    }

    static LeadFields of(NewLead lead, UUID branchId) {
        return new LeadFields(branchId, lead.firstName(), lead.lastName(), lead.phone(),
                lead.email(), lead.source(), lead.sourceDetail(), lead.interest(), lead.notes());
    }

    static LeadFields of(LeadDetails d) {
        return new LeadFields(d.branchId(), d.firstName(), d.lastName(), d.phone(), d.email(),
                d.source(), d.sourceDetail(), d.interest(), d.notes());
    }

    /** These fields with the ones {@code patch} sent on top. */
    LeadFields with(LeadPatch patch) {
        return new LeadFields(
                patch.branchId().orElse(branchId),
                patch.firstName().orElse(firstName),
                patch.lastName().orElse(lastName),
                patch.phone().orElse(phone),
                patch.email().orElse(email),
                patch.source().orElse(source),
                patch.sourceDetail().orElse(sourceDetail),
                patch.interest().orElse(interest),
                patch.notes().orElse(notes));
    }

    LeadDetails toDetails() {
        return new LeadDetails(branchId, firstName, lastName, phone, email, source, sourceDetail,
                interest, notes);
    }
}
