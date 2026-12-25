package com.fitora.auth.api;

import java.util.List;
import java.util.UUID;

/**
 * A gym user to create with {@link UserProvisioningApi}.
 *
 * @param email matched case-insensitively, unique in the gym
 * @param password the initial password, in clear; only its hash is stored
 * @param phone E.164, or {@code null}
 * @param role any role but {@code SUPER_ADMIN}
 * @param branchIds branches of the gym the user may act in; required for RECEPTIONIST, TRAINER and
 *     FINANCE, ignored for OWNER (all branches)
 * @param memberId the member record; required for MEMBER, otherwise {@code null}
 */
public record NewUser(UUID tenantId, String email, String password, String fullName, String phone,
        Roles role, List<UUID> branchIds, UUID memberId) {

    public NewUser {
        branchIds = branchIds == null ? List.of() : List.copyOf(branchIds);
    }

    /** Keeps the password out of logs. */
    @Override
    public String toString() {
        return "NewUser[tenantId=" + tenantId + ", role=" + role + "]";
    }
}
