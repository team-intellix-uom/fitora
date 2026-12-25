package com.fitora.auth.security;

import java.io.IOException;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

import com.fitora.auth.api.Roles;
import com.fitora.common.api.ApiException;
import com.fitora.common.api.TenantContext;
import com.fitora.tenant.api.BranchApi;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Signs the request in with its {@code Authorization: Bearer} access token, binds
 * {@link TenantContext} to the token's gym and checks {@code X-Branch-Id}; both contexts are
 * cleared afterwards. Without a valid token the request goes on anonymously, and the endpoints that
 * need a user answer {@code 401}.
 *
 * <p>Not a {@code @Component}: Spring Boot would also run it outside the security chain.
 */
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String BEARER = "Bearer ";

    private final JwtService jwt;
    private final BranchApi branches;
    private final HandlerExceptionResolver exceptions;

    public JwtAuthenticationFilter(JwtService jwt, BranchApi branches,
            HandlerExceptionResolver exceptions) {
        this.jwt = jwt;
        this.branches = branches;
        this.exceptions = exceptions;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        AuthPrincipal principal = bearerToken(request).flatMap(jwt::read).orElse(null);
        CallerRequest caller = new CallerRequest(request, principal);
        if (principal == null) {
            chain.doFilter(caller, response);
            return;
        }
        if (!branchAllowed(caller, principal)) {
            exceptions.resolveException(caller, response, null, new ApiException(
                    HttpStatus.FORBIDDEN, "FORBIDDEN", "Forbidden",
                    "You can't act in this branch."));
            return;
        }
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(principal.toAuthentication());
        SecurityContextHolder.setContext(context);
        try {
            if (principal.tenantId() == null) {
                chain.doFilter(caller, response);
            } else {
                try (TenantContext.Scope ignored = TenantContext.enter(principal.tenantId())) {
                    chain.doFilter(caller, response);
                }
            }
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    private static Optional<String> bearerToken(HttpServletRequest request) {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        return header != null && header.regionMatches(true, 0, BEARER, 0, BEARER.length())
                ? Optional.of(header.substring(BEARER.length()).strip())
                : Optional.empty();
    }

    private boolean branchAllowed(CallerRequest request, AuthPrincipal principal) {
        String header = request.getHeader(CallerRequest.BRANCH_HEADER);
        if (header == null || header.isBlank() || ignoresBranch(request)) {
            return true;
        }
        UUID branchId;
        try {
            branchId = UUID.fromString(header.strip());
        } catch (IllegalArgumentException e) {
            return false;
        }
        return principal.role() == Roles.OWNER
                ? branches.isBranchOfTenant(principal.tenantId(), branchId)
                : principal.branchIds().contains(branchId);
    }

    /**
     * The client sends its last selected branch with every request. These endpoints don't use it,
     * and must work while it is out of date: restoring the session, the health check and listing
     * the branches to choose from.
     */
    private static boolean ignoresBranch(HttpServletRequest request) {
        String path = request.getRequestURI();
        return path.startsWith("/api/v1/auth/")
                || path.equals("/api/v1/health")
                || path.equals("/api/v1/branches")
                        && HttpMethod.GET.matches(request.getMethod());
    }
}
