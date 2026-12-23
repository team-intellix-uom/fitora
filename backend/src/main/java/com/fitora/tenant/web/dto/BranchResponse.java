package com.fitora.tenant.web.dto;

import java.time.Instant;
import java.util.UUID;

import com.fitora.tenant.domain.Branch;

/** {@code Branch} of docs/api/tenant.md. */
public record BranchResponse(
        UUID id,
        String name,
        String code,
        String address,
        String phone,
        String email,
        String timezone,
        boolean active,
        Instant createdAt) {

    public static BranchResponse from(Branch branch) {
        return new BranchResponse(branch.getId(), branch.getName(), branch.getCode(),
                branch.getAddress(), branch.getPhone(), branch.getEmail(), branch.getTimezone(),
                branch.isActive(), branch.getCreatedAt());
    }
}
