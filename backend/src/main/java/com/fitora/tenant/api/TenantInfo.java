package com.fitora.tenant.api;

import java.util.UUID;

/**
 * What other modules need to know about a gym.
 *
 * @param slug the gym ID users type at sign-in (lower case)
 * @param timezone IANA zone of the gym's business dates, e.g. {@code Asia/Colombo}
 */
public record TenantInfo(UUID id, String name, String slug, TenantStatus status, String timezone) {

    /** See {@link TenantStatus#isOperational()}. */
    public boolean operational() {
        return status.isOperational();
    }
}
