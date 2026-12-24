package com.fitora.attendance.support;

import java.util.Objects;

import com.fitora.attendance.domain.AccessReasonCode;

/**
 * Whether a member may enter a branch now, and the membership the decision is based on.
 *
 * @param membership {@code null} when there is none to show ({@code NO_MEMBERSHIP},
 *     {@code MEMBER_ARCHIVED}, or not known yet)
 */
public record AccessDecision(AccessReasonCode reasonCode, MembershipSnapshot membership) {

    public AccessDecision {
        Objects.requireNonNull(reasonCode, "reasonCode");
    }

    public boolean allowed() {
        return reasonCode.allowed();
    }
}
