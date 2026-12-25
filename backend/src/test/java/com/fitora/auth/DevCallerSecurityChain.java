package com.fitora.auth;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.stereotype.Component;

import com.fitora.auth.api.Roles;
import com.fitora.auth.security.AuthPrincipal;

import jakarta.servlet.Filter;
import jakarta.servlet.http.HttpServletRequest;

/**
 * Tests only: lets the other modules' tests keep calling the API without an access token, as the
 * caller of their {@code X-Dev-*} headers (docs/api/tenant.md#development-stand-ins-until-auth).
 * Component scanning finds it in full application tests and in {@code @WebMvcTest} slices. A
 * request with an {@code Authorization} header goes through the real security, and
 * {@code fitora.test.dev-callers=false} turns this off altogether, as the auth tests do.
 *
 * <p>It lives in the test sources, so it is never part of the application.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@ConditionalOnProperty(name = "fitora.test.dev-callers", havingValue = "true",
        matchIfMissing = true)
class DevCallerSecurityChain implements SecurityFilterChain {

    private static final String ATLAS = "00000000-0000-0000-0000-0000000000aa";

    @Override
    public boolean matches(HttpServletRequest request) {
        return request.getHeader("Authorization") == null;
    }

    @Override
    public List<Filter> getFilters() {
        return List.of((request, response, chain) -> {
            SecurityContext context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(caller((HttpServletRequest) request).toAuthentication());
            SecurityContextHolder.setContext(context);
            try {
                chain.doFilter(request, response);
            } finally {
                SecurityContextHolder.clearContext();
            }
        });
    }

    /** The role's demo account of the gym (DevUserSeeder); its tenant is bound by the dev filter. */
    private static AuthPrincipal caller(HttpServletRequest request) {
        String roleHeader = request.getHeader("X-Dev-Role");
        String tenant = request.getHeader("X-Dev-Tenant-Id");
        Roles role = role(roleHeader);
        boolean atlas = tenant == null || tenant.equals(ATLAS);
        UUID userId = UUID.fromString("00000000-0000-0000-000" + (atlas ? 0 : 1)
                + "-00000000000" + (role.ordinal() + 1));
        return new AuthPrincipal(userId, role == Roles.SUPER_ADMIN ? null
                : UUID.fromString(tenant == null ? ATLAS : tenant), role, List.of());
    }

    /** Like the stand-ins: any case, and OWNER when missing or unknown. */
    private static Roles role(String header) {
        return Arrays.stream(Roles.values())
                .filter(r -> header != null && r.name().equalsIgnoreCase(header.strip()))
                .findFirst().orElse(Roles.OWNER);
    }
}
