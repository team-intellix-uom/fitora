package com.fitora.auth.security;

import java.util.Collections;
import java.util.Enumeration;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;

import com.fitora.auth.api.Roles;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;

/**
 * The request as the rest of the application sees it. Two jobs:
 *
 * <ul>
 *   <li>Temporary bridge: the tenant and CRM modules still read their caller from {@code X-Dev-*}
 *       headers (docs/api/tenant.md#development-stand-ins-until-auth). Whatever the client sent
 *       there is dropped, and for a signed-in user the headers carry the access token's values.
 *       TODO: remove once those modules use {@code CurrentUser}.
 *   <li>{@code X-Branch-Id} is dropped for roles without branches.
 * </ul>
 */
class CallerRequest extends HttpServletRequestWrapper {

    static final String BRANCH_HEADER = "X-Branch-Id";

    private static final String DEV_ROLE = "X-Dev-Role";
    private static final String DEV_TENANT = "X-Dev-Tenant-Id";
    private static final String DEV_BRANCHES = "X-Dev-Branch-Ids";
    /** The stand-ins ignore a blank value and use their default branch; this parses to no branch. */
    private static final String NO_BRANCHES = "none";

    /** Replaced headers; an empty value means the header is absent. */
    private final Map<String, String> replaced = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);

    /** @param principal {@code null} when nobody is signed in */
    CallerRequest(HttpServletRequest request, AuthPrincipal principal) {
        super(request);
        replaced.put(DEV_ROLE, "");
        replaced.put(DEV_TENANT, "");
        replaced.put(DEV_BRANCHES, "");
        if (principal == null) {
            return;
        }
        replaced.put(DEV_ROLE, principal.role().name());
        replaced.put(DEV_BRANCHES, principal.branchIds().isEmpty() ? NO_BRANCHES
                : principal.branchIds().stream().map(UUID::toString)
                        .collect(Collectors.joining(",")));
        if (principal.tenantId() != null) {
            replaced.put(DEV_TENANT, principal.tenantId().toString());
        }
        if (principal.role() == Roles.SUPER_ADMIN || principal.role() == Roles.MEMBER) {
            replaced.put(BRANCH_HEADER, "");
        }
    }

    @Override
    public String getHeader(String name) {
        String value = replaced.get(name);
        if (value == null) {
            return super.getHeader(name);
        }
        return value.isEmpty() ? null : value;
    }

    @Override
    public Enumeration<String> getHeaders(String name) {
        String value = replaced.get(name);
        if (value == null) {
            return super.getHeaders(name);
        }
        return value.isEmpty() ? Collections.emptyEnumeration()
                : Collections.enumeration(Set.of(value));
    }

    @Override
    public Enumeration<String> getHeaderNames() {
        Set<String> names = new LinkedHashSet<>(Collections.list(super.getHeaderNames()));
        names.removeIf(replaced::containsKey);
        replaced.forEach((name, value) -> {
            if (!value.isEmpty()) {
                names.add(name);
            }
        });
        return Collections.enumeration(names);
    }
}
