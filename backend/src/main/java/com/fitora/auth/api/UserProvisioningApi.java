package com.fitora.auth.api;

import java.util.UUID;

/** Creates gym users for other modules, e.g. a member's portal account. */
public interface UserProvisioningApi {

    /**
     * Creates an enabled user whose email is not verified yet, in the caller's transaction if there
     * is one. The caller must have checked that it may do this for {@code user.tenantId()}.
     *
     * @return the new user's id
     * @throws com.fitora.common.api.ConflictException {@code 409 EMAIL_ALREADY_EXISTS}
     * @throws com.fitora.common.api.ApiException {@code 400 BRANCH_NOT_IN_TENANT} or
     *     {@code 400 PASSWORD_POLICY}
     * @throws IllegalArgumentException for a role, member or branch combination that can't exist
     */
    UUID createUser(NewUser user);
}
