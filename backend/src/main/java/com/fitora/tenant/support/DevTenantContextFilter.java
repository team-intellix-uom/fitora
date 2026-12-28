package com.fitora.tenant.support;

import java.io.IOException;
import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import com.fitora.common.api.TenantContext;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Binds {@link TenantContext} for each request from {@link DevCurrentCaller} (no tenant for a
 * Super Admin), and unbinds it afterwards.
 *
 * <p>TODO(F4/F5): delete once auth's JWT filter binds {@code TenantContext} from the token's
 * {@code tid}.
 */
@Component
public class DevTenantContextFilter extends OncePerRequestFilter {

    private final DevCurrentCaller caller;

    public DevTenantContextFilter(DevCurrentCaller caller) {
        this.caller = caller;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        UUID tenantId = caller.tenantId(request);
        if (tenantId == null) {
            chain.doFilter(request, response);
            return;
        }
        try (TenantContext.Scope ignored = TenantContext.enter(tenantId)) {
            chain.doFilter(request, response);
        }
    }
}
