package com.fitora.attendance.support;

import java.time.Instant;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.fitora.attendance.domain.AccessReasonCode;

/**
 * Temporary decision while the membership module has no {@code MembershipValidationApi}: every
 * member that isn't archived may enter, with no membership to show.
 *
 * <p>TODO(Member 3): delete with the switch to {@code MembershipValidationApi}.
 */
@Component
public class DefaultMembershipAccessCheck implements MembershipAccessCheck {

    @Override
    public AccessDecision check(UUID memberId, UUID branchId, Instant at) {
        return new AccessDecision(AccessReasonCode.OK, null);
    }
}
