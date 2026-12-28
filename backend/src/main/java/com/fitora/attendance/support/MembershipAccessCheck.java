package com.fitora.attendance.support;

import java.time.Instant;
import java.util.UUID;

/**
 * The membership side of a check-in decision: is the member's membership current, valid at this
 * branch and inside its allowed hours at {@code at}? Called with the tenant bound. Archived members
 * never reach it; attendance answers {@code MEMBER_ARCHIVED} itself.
 *
 * <p>TODO(Member 3): delegate to
 * {@code MembershipValidationApi.checkAccess(memberId, branchId, at)} once the membership module
 * publishes it (Requests in docs/contracts.md), and delete
 * {@link DefaultMembershipAccessCheck}.
 */
public interface MembershipAccessCheck {

    AccessDecision check(UUID memberId, UUID branchId, Instant at);
}
