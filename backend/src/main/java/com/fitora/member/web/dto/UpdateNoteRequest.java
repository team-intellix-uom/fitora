package com.fitora.member.web.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * {@code PATCH /api/v1/members/{id}/notes/{noteId}}. A missing (or null) field is left as it is;
 * a {@code body} that is sent must not be blank.
 */
public record UpdateNoteRequest(
        @Pattern(regexp = "(?s).*\\S.*", message = "REQUIRED")
        @Size(max = 2000, message = "TOO_LONG") String body,
        Boolean pinned) {

    /** Trims the body before validation. */
    public UpdateNoteRequest {
        body = Trim.strip(body);
    }
}
