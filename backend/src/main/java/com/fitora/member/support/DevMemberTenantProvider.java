package com.fitora.member.support;

import java.util.UUID;

import org.springframework.stereotype.Component;

/**
 * Temporary: every request belongs to one fixed dev tenant, the same id the frontend mock auth
 * uses ({@code frontend/src/lib/auth/mockAuth.ts}).
 *
 * <p>TODO(F4): delete once {@code TenantContext} resolves the tenant from the access token.
 */
@Component
public class DevMemberTenantProvider implements MemberTenantProvider {

    public static final UUID DEV_TENANT_ID = UUID.fromString("00000000-0000-0000-0000-0000000000aa");

    @Override
    public UUID currentTenantId() {
        return DEV_TENANT_ID;
    }
}
