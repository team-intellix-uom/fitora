package com.fitora.member.web.dto;

import java.util.UUID;

/** {@code PUT /api/v1/members/{id}/trainer}. {@code trainerId: null} unassigns. */
public record AssignTrainerRequest(UUID trainerId) {
}
