package com.fitora.member.web.dto;

import jakarta.validation.constraints.Size;

/** {@code POST /api/v1/members/{id}/archive}; the body itself is optional. */
public record ArchiveMemberRequest(@Size(max = 500, message = "TOO_LONG") String reason) {
}
