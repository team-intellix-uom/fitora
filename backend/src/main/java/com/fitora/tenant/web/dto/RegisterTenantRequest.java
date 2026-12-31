package com.fitora.tenant.web.dto;

import static com.fitora.tenant.domain.FieldRules.ADDRESS_MAX;
import static com.fitora.tenant.domain.FieldRules.ADDRESS_MIN;
import static com.fitora.tenant.domain.FieldRules.EMAIL_MAX;
import static com.fitora.tenant.domain.FieldRules.INVALID_EMAIL;
import static com.fitora.tenant.domain.FieldRules.INVALID_PHONE;
import static com.fitora.tenant.domain.FieldRules.INVALID_SLUG;
import static com.fitora.tenant.domain.FieldRules.NAME_MAX;
import static com.fitora.tenant.domain.FieldRules.NAME_MIN;
import static com.fitora.tenant.domain.FieldRules.PHONE_PATTERN;
import static com.fitora.tenant.domain.FieldRules.REQUIRED;
import static com.fitora.tenant.domain.FieldRules.SLUG_MAX;
import static com.fitora.tenant.domain.FieldRules.SLUG_MIN;
import static com.fitora.tenant.domain.FieldRules.SLUG_PATTERN;
import static com.fitora.tenant.domain.FieldRules.TOO_LONG;
import static com.fitora.tenant.domain.FieldRules.TOO_SHORT;

import com.fitora.tenant.api.CurrencyCode;
import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.domain.FieldRules;
import com.fitora.tenant.service.NewTenant;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Body of {@code POST /platform/tenants}. Strings are trimmed (blank = missing); the slug and
 * emails are lower-cased before they are checked. {@code currency} is optional (default
 * {@code LKR}); an unknown code is {@code INVALID_FORMAT}, like an unknown plan.
 */
public record RegisterTenantRequest(
        @NotNull(message = REQUIRED) @Valid Gym gym,
        @NotNull(message = REQUIRED) @Valid Owner owner,
        @NotNull(message = REQUIRED) PlanCode plan,
        @NotNull(message = REQUIRED) Boolean startTrial,
        CurrencyCode currency) {

    public RegisterTenantRequest {
        currency = currency == null ? CurrencyCode.DEFAULT : currency;
    }

    /** The gym's own details. */
    public record Gym(
            @NotNull(message = REQUIRED)
            @Size(min = NAME_MIN, message = TOO_SHORT)
            @Size(max = NAME_MAX, message = TOO_LONG)
            String name,

            @NotNull(message = REQUIRED)
            @Size(min = SLUG_MIN, message = TOO_SHORT)
            @Size(max = SLUG_MAX, message = TOO_LONG)
            @Pattern(regexp = SLUG_PATTERN, message = INVALID_SLUG)
            String slug,

            @NotNull(message = REQUIRED)
            @Pattern(regexp = PHONE_PATTERN, message = INVALID_PHONE)
            String contactPhone,

            @NotNull(message = REQUIRED)
            @Size(min = ADDRESS_MIN, message = TOO_SHORT)
            @Size(max = ADDRESS_MAX, message = TOO_LONG)
            String address) {

        public Gym {
            name = FieldRules.trimToNull(name);
            slug = FieldRules.lowerTrimToNull(slug);
            contactPhone = FieldRules.trimToNull(contactPhone);
            address = FieldRules.trimToNull(address);
        }
    }

    /** The first owner; auth creates the user and invites them. */
    public record Owner(
            @NotNull(message = REQUIRED)
            @Size(min = NAME_MIN, message = TOO_SHORT)
            @Size(max = NAME_MAX, message = TOO_LONG)
            String fullName,

            @NotNull(message = REQUIRED)
            @Email(message = INVALID_EMAIL)
            @Size(max = EMAIL_MAX, message = TOO_LONG)
            String email,

            @NotNull(message = REQUIRED)
            @Pattern(regexp = PHONE_PATTERN, message = INVALID_PHONE)
            String phone) {

        public Owner {
            fullName = FieldRules.trimToNull(fullName);
            email = FieldRules.lowerTrimToNull(email);
            phone = FieldRules.trimToNull(phone);
        }
    }

    /** Only after validation. */
    public NewTenant toNewTenant() {
        return new NewTenant(gym.name(), gym.slug(), gym.contactPhone(), gym.address(),
                owner.fullName(), owner.email(), owner.phone(), plan, startTrial, currency);
    }
}
