package com.fitora.crm.service;

import java.time.Instant;

import com.fitora.crm.domain.FollowUpChannel;

/** Body of {@code PATCH /leads/{id}/followups/{followUpId}}: only the sent fields change. */
public record FollowUpPatch(
        PatchField<FollowUpChannel> channel,
        PatchField<Instant> dueAt,
        PatchField<String> notes) {
}
