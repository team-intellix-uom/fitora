package com.fitora.member.support;

import java.util.UUID;

import org.springframework.stereotype.Component;

/**
 * Temporary: every request is made by the receptionist of the frontend mock auth
 * ({@code frontend/src/lib/auth/mockAuth.ts}).
 *
 * <p>TODO(F5): delete once {@code CurrentUser} resolves the user from the access token.
 */
@Component
public class DevMemberCurrentStaff implements MemberCurrentStaff {

    public static final UUID DEV_USER_ID = UUID.fromString("00000000-0000-0000-0000-000000000003");
    public static final String DEV_USER_NAME = "Demo Receptionist";

    @Override
    public UUID userId() {
        return DEV_USER_ID;
    }

    @Override
    public String fullName() {
        return DEV_USER_NAME;
    }
}
