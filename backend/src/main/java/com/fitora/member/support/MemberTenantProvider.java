package com.fitora.member.support;

import java.util.UUID;

/**
 * The tenant of the current request. It always comes from the access token, never from the
 * request body, path or query.
 *
 * <p>TODO(F4): replace with {@code TenantContext} from the tenant core and delete this interface.
 */
public interface MemberTenantProvider {

    UUID currentTenantId();
}
