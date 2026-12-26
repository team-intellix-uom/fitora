package com.fitora.attendance.support;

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
 * Temporary caller while there is no authentication, read the same way as the tenant module's
 * dev caller (docs/api/tenant.md#development-stand-ins-until-auth): {@code fitora.dev.role} and
 * {@code fitora.dev.branch-ids}, overridden per request by {@value #ROLE_HEADER} and
 * {@value #BRANCHES_HEADER}. A {@code MEMBER} names their member record with
 * {@value #MEMBER_HEADER}. The tenant ({@code X-Dev-Tenant-Id}) is bound to
 * {@code TenantContext} by the tenant module's filter.
 *
 * <p>TODO(F5): delete once auth's {@code CurrentUser} is merged. Never in production.
 */
@Component
public class DevAttendanceCaller implements AttendanceCaller {

    public static final String ROLE_HEADER = "X-Dev-Role";
    public static final String BRANCHES_HEADER = "X-Dev-Branch-Ids";
    public static final String MEMBER_HEADER = "X-Dev-Member-Id";

    private final AttendanceRole defaultRole;
    private final List<UUID> defaultBranchIds;

    public DevAttendanceCaller(
            @Value("${fitora.dev.role:OWNER}") AttendanceRole defaultRole,
            @Value("${fitora.dev.branch-ids:00000000-0000-0000-0000-0000000000b1}")
            List<UUID> defaultBranchIds) {
        this.defaultRole = defaultRole;
        this.defaultBranchIds = List.copyOf(defaultBranchIds);
    }

    @Override
    public AttendanceRole role() {
        return header(ROLE_HEADER).flatMap(DevAttendanceCaller::parseRole).orElse(defaultRole);
    }

    @Override
    public List<UUID> branchIds() {
        AttendanceRole role = role();
        if (role == AttendanceRole.OWNER || role == AttendanceRole.SUPER_ADMIN) {
            return List.of();
        }
        Optional<String> header = header(BRANCHES_HEADER);
        if (header.isEmpty()) {
            return defaultBranchIds;
        }
        List<UUID> ids = new ArrayList<>();
        for (String part : header.get().split(",")) {
            parseUuid(part).ifPresent(ids::add);
        }
        return List.copyOf(ids);
    }

    @Override
    public UUID memberId() {
        if (role() != AttendanceRole.MEMBER) {
            return null;
        }
        return header(MEMBER_HEADER).flatMap(DevAttendanceCaller::parseUuid).orElse(null);
    }

    private static Optional<String> header(String name) {
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes a)) {
            return Optional.empty();
        }
        HttpServletRequest request = a.getRequest();
        String value = request.getHeader(name);
        return value == null || value.isBlank() ? Optional.empty() : Optional.of(value.strip());
    }

    private static Optional<AttendanceRole> parseRole(String value) {
        try {
            return Optional.of(AttendanceRole.valueOf(value.strip().toUpperCase(Locale.ROOT)));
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
