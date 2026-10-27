package com.fitora.member.support;

import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Component;

/**
 * Temporary branch lookup for the member module.
 *
 * <p>TODO(F4): replace with the tenant module's branch API. Until then every UUID counts as a
 * branch of the current tenant, and the names are placeholders.
 */
@Component
public class MemberBranchDirectory {

    /** The branch the frontend mock auth gives non-owner staff. */
    public static final UUID DEV_MAIN_BRANCH_ID =
            UUID.fromString("00000000-0000-0000-0000-0000000000b1");

    private static final Map<UUID, String> KNOWN_NAMES = Map.of(DEV_MAIN_BRANCH_ID, "Main branch");

    public boolean isBranchOfTenant(UUID tenantId, UUID branchId) {
        return branchId != null;
    }

    public String branchName(UUID branchId) {
        String name = KNOWN_NAMES.get(branchId);
        return name != null ? name : "Branch " + branchId.toString().substring(0, 8);
    }
}
