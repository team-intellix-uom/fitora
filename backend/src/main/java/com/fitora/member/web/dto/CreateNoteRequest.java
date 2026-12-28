package com.fitora.member.web.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** {@code POST /api/v1/members/{id}/notes}. {@code pinned} defaults to false. */
public record CreateNoteRequest(
        @NotBlank(message = "REQUIRED") @Size(max = 2000, message = "TOO_LONG") String body,
        Boolean pinned) {

    /** Trims the body before validation. */
    public CreateNoteRequest {
        body = Trim.strip(body);
    }
}
