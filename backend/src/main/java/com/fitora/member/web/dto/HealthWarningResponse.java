package com.fitora.member.web.dto;

import java.time.Instant;
import java.util.UUID;

import com.fitora.member.domain.Severity;

public record HealthWarningResponse(UUID id, String condition, Severity severity, String notes,
        boolean active, Instant createdAt, Instant updatedAt) {
}
