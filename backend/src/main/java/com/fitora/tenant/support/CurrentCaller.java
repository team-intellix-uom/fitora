package com.fitora.tenant.support;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;

/**
 * The signed-in user of the current request, as far as the tenant module needs it. The tenant
 * itself comes from {@code TenantContext}.
 *
 * <p>TODO(F5): replace with {@code CurrentUser} from the auth module and delete this interface
 * and {@link DevCurrentCaller}.
 */
public interface CurrentCaller {

    CallerRole role();

    /** Branches the caller may act in; empty means every branch (an owner) or not applicable. */
    List<UUID> branchIds();

    default boolean hasRole(CallerRole... roles) {
        return Arrays.asList(roles).contains(role());
    }
}
