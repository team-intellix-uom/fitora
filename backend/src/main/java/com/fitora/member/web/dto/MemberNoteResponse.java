package com.fitora.member.web.dto;

import java.time.Instant;
import java.util.UUID;

/** {@code MemberNote} in docs/api/members.md. */
public record MemberNoteResponse(
        UUID id,
        String body,
        boolean pinned,
        UUID authorId,
        String authorName,
        Instant createdAt,
        Instant updatedAt) {
}
