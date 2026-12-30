package com.fitora.billing.service;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.fitora.tenant.api.BranchApi;

/**
 * The branches named by a billing request.
 *
 * <ul>
 *   <li>{@code X-Branch-Id} (where an invoice or payment is taken) must be a branch of this gym,
 *       else {@code 400 BRANCH_REQUIRED}. Whether the caller may act in it is checked earlier by
 *       auth's filter (as for the member module), which answers {@code 403} itself.
 *   <li>A {@code branchId} filter must be a branch of this gym, else {@code 404 BRANCH_NOT_FOUND}.
 * </ul>
 */
@Component
public class BranchGuard {

    private final BranchApi branches;

    public BranchGuard(BranchApi branches) {
        this.branches = branches;
    }

    /** The branch of an {@code X-Branch-Id} header value. */
    public UUID requireCurrent(String header) {
        return parse(header)
                .filter(branches::isBranchOfCurrentTenant)
                .orElseThrow(BillingErrors::branchRequired);
    }

    /** {@code branchId} itself when it is a branch of this gym; {@code null} stays null. */
    public UUID requireFilter(UUID branchId) {
        if (branchId != null && !branches.isBranchOfCurrentTenant(branchId)) {
            throw BillingErrors.branchNotFound();
        }
        return branchId;
    }

    /**
     * A {@code branchId} list filter for a caller limited to {@code scope} ({@code null}: every
     * branch). Not a branch of this gym: {@code 404 BRANCH_NOT_FOUND}; outside the scope:
     * {@code 403 FORBIDDEN}.
     */
    public UUID requireListable(UUID branchId, Set<UUID> scope) {
        requireFilter(branchId);
        if (branchId != null && scope != null && !scope.contains(branchId)) {
            throw BillingErrors.branchForbidden();
        }
        return branchId;
    }

    /** {@code branchId} itself when it is a branch of this gym. */
    public UUID requireBranch(UUID branchId) {
        if (branchId == null || !branches.isBranchOfCurrentTenant(branchId)) {
            throw BillingErrors.branchRequired();
        }
        return branchId;
    }

    private static Optional<UUID> parse(String header) {
        if (header == null || header.isBlank()) {
            return Optional.empty();
        }
        try {
            return Optional.of(UUID.fromString(header.strip()));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
