package com.fitora.tenant.service;

import static com.fitora.tenant.domain.FieldRules.ADDRESS_MAX;
import static com.fitora.tenant.domain.FieldRules.ADDRESS_MIN;
import static com.fitora.tenant.domain.FieldRules.BRANCH_CODE_PATTERN;
import static com.fitora.tenant.domain.FieldRules.EMAIL_MAX;
import static com.fitora.tenant.domain.FieldRules.INVALID_BRANCH_CODE;
import static com.fitora.tenant.domain.FieldRules.INVALID_EMAIL;
import static com.fitora.tenant.domain.FieldRules.INVALID_PHONE;
import static com.fitora.tenant.domain.FieldRules.NAME_MAX;
import static com.fitora.tenant.domain.FieldRules.NAME_MIN;
import static com.fitora.tenant.domain.FieldRules.PHONE_PATTERN;
import static com.fitora.tenant.domain.FieldRules.REQUIRED;
import static com.fitora.tenant.domain.FieldRules.TOO_LONG;
import static com.fitora.tenant.domain.FieldRules.TOO_SHORT;

import com.fitora.tenant.domain.Branch;
import com.fitora.tenant.domain.FieldRules;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * The editable fields of a branch, normalised (trimmed; blank is {@code null}; code upper case,
 * email lower case) and checked with Bean Validation. Create and PATCH both build one, from
 * defaults or from the stored branch with the sent fields on top, so the rules are the same.
 */
public record BranchFields(
        @NotNull(message = REQUIRED)
        @Size(min = NAME_MIN, message = TOO_SHORT)
        @Size(max = NAME_MAX, message = TOO_LONG)
        String name,

        @NotNull(message = REQUIRED)
        @Pattern(regexp = BRANCH_CODE_PATTERN, message = INVALID_BRANCH_CODE)
        String code,

        @NotNull(message = REQUIRED)
        @Size(min = ADDRESS_MIN, message = TOO_SHORT)
        @Size(max = ADDRESS_MAX, message = TOO_LONG)
        String address,

        @NotNull(message = REQUIRED)
        @Pattern(regexp = PHONE_PATTERN, message = INVALID_PHONE)
        String phone,

        @Email(message = INVALID_EMAIL)
        @Size(max = EMAIL_MAX, message = TOO_LONG)
        String email,

        @NotNull(message = REQUIRED)
        @ValidTimeZone
        String timezone) {

    public BranchFields {
        name = FieldRules.trimToNull(name);
        code = FieldRules.upperTrimToNull(code);
        address = FieldRules.trimToNull(address);
        phone = FieldRules.trimToNull(phone);
        email = FieldRules.lowerTrimToNull(email);
        timezone = FieldRules.trimToNull(timezone);
    }

    static BranchFields of(Branch branch) {
        return new BranchFields(branch.getName(), branch.getCode(), branch.getAddress(),
                branch.getPhone(), branch.getEmail(), branch.getTimezone());
    }

    /** These fields with the ones {@code patch} sent on top. */
    BranchFields with(BranchPatch patch) {
        return new BranchFields(
                patch.name().orElse(name),
                patch.code().orElse(code),
                patch.address().orElse(address),
                patch.phone().orElse(phone),
                patch.email().orElse(email),
                patch.timezone().orElse(timezone));
    }
}
