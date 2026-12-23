package com.fitora.member.web.dto;

import java.util.UUID;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * An emergency contact in a request. {@code id} is optional: on {@code PUT /{id}/emergency-contacts}
 * it keeps an existing row (an unknown id adds a new one); register ignores it.
 */
public record EmergencyContactInput(
        UUID id,
        @NotBlank(message = "REQUIRED") @Size(max = 60, message = "TOO_LONG") String name,
        @NotBlank(message = "REQUIRED") @Size(max = 60, message = "TOO_LONG") String relationship,
        @NotBlank(message = "REQUIRED")
        @Pattern(regexp = Patterns.E164, message = "INVALID_PHONE") String phone,
        @Pattern(regexp = Patterns.E164, message = "INVALID_PHONE") String alternatePhone) {

    /** Trims the name and phones before validation. */
    public EmergencyContactInput {
        name = Trim.strip(name);
        phone = Trim.strip(phone);
        alternatePhone = Trim.strip(alternatePhone);
    }
}
