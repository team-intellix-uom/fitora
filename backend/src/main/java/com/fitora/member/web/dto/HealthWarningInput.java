package com.fitora.member.web.dto;

import java.util.UUID;

import com.fitora.member.domain.Severity;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * A health warning in a request. {@code active} defaults to true. {@code id} is optional: on
 * {@code PUT /{id}/health-warnings} it keeps an existing row (an unknown id adds a new one);
 * register ignores it.
 */
public record HealthWarningInput(
        UUID id,
        @NotBlank(message = "REQUIRED") @Size(max = 120, message = "TOO_LONG") String condition,
        @NotNull(message = "REQUIRED") Severity severity,
        @Size(max = 1000, message = "TOO_LONG") String notes,
        Boolean active) {
}
