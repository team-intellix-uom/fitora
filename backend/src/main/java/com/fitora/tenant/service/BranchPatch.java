package com.fitora.tenant.service;

/**
 * The fields a {@code POST /branches} or {@code PATCH /branches/{id}} body sent, as read by the
 * web layer. {@code active} is used only by PATCH.
 */
public record BranchPatch(
        PatchField<String> name,
        PatchField<String> code,
        PatchField<String> address,
        PatchField<String> phone,
        PatchField<String> email,
        PatchField<String> timezone,
        PatchField<Boolean> active) {
}
