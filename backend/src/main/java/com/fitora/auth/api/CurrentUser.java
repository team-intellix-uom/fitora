package com.fitora.auth.api;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;

/**
 * The signed-in user of the current request. Inject it; every method reads the request's access
 * token. Outside an authenticated request the methods throw
 * {@link org.springframework.security.core.AuthenticationException} ({@code 401}).
 */
public interface CurrentUser {

    UUID id();

    /** The user's gym; {@code null} for a {@code SUPER_ADMIN}. */
    UUID tenantId();

    Roles role();

    /**
     * Branches the user may act in. Empty for an {@code OWNER} (every branch of the gym) and
     * where branches don't apply; use {@link #canActIn} to check one.
     */
    List<UUID> branchIds();

    /** The user's member record; {@code null} unless the role is {@code MEMBER}. Reads the database. */
    UUID memberId();

    /** Reads the database. */
    String fullName();

    default boolean hasRole(Roles... roles) {
        return Arrays.asList(roles).contains(role());
    }

    /**
     * Whether the user may act in {@code branchId}. For an {@code OWNER} always true: checking that
     * the branch belongs to the gym is {@code BranchApi}'s job.
     */
    default boolean canActIn(UUID branchId) {
        return role() == Roles.OWNER || branchIds().contains(branchId);
    }
}
