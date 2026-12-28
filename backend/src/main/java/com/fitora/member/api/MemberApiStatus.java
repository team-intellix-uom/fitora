package com.fitora.member.api;

/** A member's status as other modules see it (same values as {@code MemberStatus} in the API docs). */
public enum MemberApiStatus {
    ACTIVE,
    INACTIVE,
    ARCHIVED,
    /** Personal data erased; the name reads "Erased member". Treat it like ARCHIVED. */
    ERASED
}
