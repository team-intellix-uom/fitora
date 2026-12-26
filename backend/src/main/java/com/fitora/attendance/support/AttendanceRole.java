package com.fitora.attendance.support;

/** Roles from docs/api/auth.md#roles. TODO(F5): use auth's {@code Roles} once merged. */
public enum AttendanceRole {
    SUPER_ADMIN,
    OWNER,
    RECEPTIONIST,
    TRAINER,
    FINANCE,
    MEMBER
}
