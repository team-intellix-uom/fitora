package com.fitora.auth.security;

import java.util.List;
import java.util.UUID;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import com.fitora.auth.api.Roles;

/**
 * Who an access token belongs to.
 *
 * @param tenantId {@code null} for a {@code SUPER_ADMIN}
 */
public record AuthPrincipal(UUID userId, UUID tenantId, Roles role, List<UUID> branchIds) {

    public AuthPrincipal {
        branchIds = List.copyOf(branchIds);
    }

    public Authentication toAuthentication() {
        return UsernamePasswordAuthenticationToken.authenticated(this, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
