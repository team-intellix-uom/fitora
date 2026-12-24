package com.fitora.auth.web;

import java.util.List;
import java.util.UUID;

import com.fitora.auth.api.Roles;
import com.fitora.auth.domain.Account;
import com.fitora.tenant.api.TenantInfo;

/** {@code AuthUser} of docs/api/auth.md#types. */
public record AuthUserResponse(UUID id, String fullName, String email, Roles role, UUID tenantId,
        String tenantName, List<UUID> branchIds, UUID memberId, boolean emailVerified) {

    /** @param tenant {@code null} for a platform admin */
    static AuthUserResponse from(Account account, TenantInfo tenant) {
        return new AuthUserResponse(account.getId(), account.getFullName(), account.getEmail(),
                account.getRole(), account.getTenantId(), tenant == null ? null : tenant.name(),
                account.getAllowedBranchIds(), account.getMemberId(),
                account.getLogin().isEmailVerified());
    }
}
