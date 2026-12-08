package com.fitora.crm.service;

import java.util.UUID;

import com.fitora.crm.domain.LeadSource;

/** Body of {@code PATCH /leads/{id}}: only the sent fields change. */
public record LeadPatch(
        PatchField<String> firstName,
        PatchField<String> lastName,
        PatchField<String> phone,
        PatchField<String> email,
        PatchField<LeadSource> source,
        PatchField<String> sourceDetail,
        PatchField<String> interest,
        PatchField<String> notes,
        PatchField<UUID> branchId) {
}
