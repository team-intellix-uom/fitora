package com.fitora.member.web.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Address in requests and responses. */
public record AddressDto(
        @NotBlank(message = "REQUIRED") @Size(max = 120, message = "TOO_LONG") String line1,
        @Size(max = 120, message = "TOO_LONG") String line2,
        @NotBlank(message = "REQUIRED") @Size(max = 120, message = "TOO_LONG") String city,
        @Size(max = 20, message = "TOO_LONG") String postalCode) {
}
