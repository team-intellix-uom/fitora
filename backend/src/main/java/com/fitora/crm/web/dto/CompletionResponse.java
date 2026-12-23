package com.fitora.crm.web.dto;

/** Answer of {@code POST /leads/{id}/followups/{followUpId}/complete}. */
public record CompletionResponse(FollowUpResponse completed, FollowUpResponse next) {
}
