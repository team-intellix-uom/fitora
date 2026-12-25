package com.fitora.auth.api;

/** The roles of docs/api/auth.md#roles. Authorities are {@code ROLE_<name>}. */
public enum Roles {
    /** Platform operator; has no tenant. */
    SUPER_ADMIN,
    OWNER,
    RECEPTIONIST,
    TRAINER,
    FINANCE,
    MEMBER
}
