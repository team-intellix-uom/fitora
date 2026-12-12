package com.fitora.tenant.support;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Temporary caller while there is no authentication. Configured with {@code fitora.dev.*}
 * (application.yml); each request may override it with headers, for manual testing from the
 * frontend, curl or tests:
 *
 * <ul>
 *   <li>{@value #ROLE_HEADER}: a {@link CallerRole}, default {@code fitora.dev.role} (OWNER);
 *   <li>{@value #TENANT_HEADER}: the gym's id, default {@code fitora.dev.tenant-id} (Atlas
 *       Fitness). A {@code SUPER_ADMIN} has no tenant;
 *   <li>{@value #BRANCHES_HEADER}: comma-separated branch ids of a non-owner, default
 *       {@code fitora.dev.branch-ids} (Colombo). Owners and Super Admins get none (= all).
 * </ul>
 *
 * <p>Values that don't parse are ignored and the default is used.
 *
 * <p>TODO(F5): delete with {@link CurrentCaller} and {@link DevTenantContextFilter} once auth's
 * JWT filter sets {@code CurrentUser} and {@code TenantContext}. These headers must never reach
 * production.
 */
@Component
public class DevCurrentCaller implements CurrentCaller {

    public static final String ROLE_HEADER = "X-Dev-Role";
    public static final String TENANT_HEADER = "X-Dev-Tenant-Id";
    public static final String BRANCHES_HEADER = "X-Dev-Branch-Ids";

    private final CallerRole defaultRole;
    private final UUID defaultTenantId;
    private final List<UUID> defaultBranchIds;

    public DevCurrentCaller(
            @Value("${fitora.dev.role:OWNER}") CallerRole defaultRole,
            @Value("${fitora.dev.tenant-id:00000000-0000-0000-0000-0000000000aa}")
            UUID defaultTenantId,
            @Value("${fitora.dev.branch-ids:00000000-0000-0000-0000-0000000000b1}")
            List<UUID> defaultBranchIds) {
        this.defaultRole = defaultRole;
        this.defaultTenantId = defaultTenantId;
        this.defaultBranchIds = List.copyOf(defaultBranchIds);
    }

    @Override
    public CallerRole role() {
        return role(currentRequest().orElse(null));
    }

    @Override
    public List<UUID> branchIds() {
        return branchIds(currentRequest().orElse(null));
    }

    /** The caller's role for {@code request} (null = no request: the default). */
    public CallerRole role(HttpServletRequest request) {
        return header(request, ROLE_HEADER)
                .flatMap(DevCurrentCaller::parseRole)
                .orElse(defaultRole);
    }

    /** The gym {@code request} acts for, or {@code null} for a Super Admin. */
    public UUID tenantId(HttpServletRequest request) {
        if (role(request) == CallerRole.SUPER_ADMIN) {
            return null;
        }
        return header(request, TENANT_HEADER)
                .flatMap(DevCurrentCaller::parseUuid)
                .orElse(defaultTenantId);
    }

    /** The caller's branches for {@code request}; empty for owners and Super Admins. */
    public List<UUID> branchIds(HttpServletRequest request) {
        CallerRole role = role(request);
        if (role == CallerRole.OWNER || role == CallerRole.SUPER_ADMIN) {
            return List.of();
        }
        Optional<String> header = header(request, BRANCHES_HEADER);
        if (header.isEmpty()) {
            return defaultBranchIds;
        }
        List<UUID> ids = new ArrayList<>();
        for (String part : header.get().split(",")) {
            parseUuid(part).ifPresent(ids::add);
        }
        return List.copyOf(ids);
    }

    private static Optional<HttpServletRequest> currentRequest() {
        return RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes a
                ? Optional.of(a.getRequest())
                : Optional.empty();
    }

    private static Optional<String> header(HttpServletRequest request, String name) {
        if (request == null) {
            return Optional.empty();
        }
        String value = request.getHeader(name);
        return value == null || value.isBlank() ? Optional.empty() : Optional.of(value.strip());
    }

    private static Optional<CallerRole> parseRole(String value) {
        try {
            return Optional.of(CallerRole.valueOf(value.strip().toUpperCase(Locale.ROOT)));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private static Optional<UUID> parseUuid(String value) {
        try {
            return Optional.of(UUID.fromString(value.strip()));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
