package com.fitora.auth.domain;

import java.util.List;
import java.util.UUID;

import com.fitora.auth.api.Roles;

/** Someone who can sign in: a gym's {@link User} or a {@link PlatformUser}. */
public interface Account {

    UUID getId();

    /** {@code null} for a platform user. */
    UUID getTenantId();

    String getEmail();

    String getFullName();

    Roles getRole();

    List<UUID> getAllowedBranchIds();

    UUID getMemberId();

    LoginState getLogin();
}
