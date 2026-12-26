package com.fitora.attendance.service;

import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.fitora.attendance.support.AttendanceCaller;
import com.fitora.common.api.ApiException;
import com.fitora.tenant.api.BranchApi;

/**
 * The branch of a request: the {@code X-Branch-Id} header, which must be a branch of the current
 * tenant and one of the caller's branches. Anything else is {@code 400 BRANCH_REQUIRED}, the same
 * answer for a missing, malformed, unknown or other tenant's branch.
 */
@Component
public class BranchScope {

    public static final String BRANCH_REQUIRED = "BRANCH_REQUIRED";

    private final BranchApi branches;
    private final AttendanceCaller caller;

    public BranchScope(BranchApi branches, AttendanceCaller caller) {
        this.branches = branches;
        this.caller = caller;
    }

    /** The branch named by {@code header}. */
    public UUID require(String header) {
        return parse(header)
                .filter(branches::isBranchOfCurrentTenant)
                .filter(caller::canActIn)
                .orElseThrow(BranchScope::branchRequired);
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

    private static ApiException branchRequired() {
        return new ApiException(HttpStatus.BAD_REQUEST, BRANCH_REQUIRED, "Branch required",
                "Select one of your branches first.");
    }
}
