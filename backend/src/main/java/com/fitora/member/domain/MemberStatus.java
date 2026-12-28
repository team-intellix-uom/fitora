package com.fitora.member.domain;

/**
 * Lifecycle status. ARCHIVED is set only through archive/restore, ERASED only through erase (and is
 * final).
 */
public enum MemberStatus {
    ACTIVE, INACTIVE, ARCHIVED, ERASED
}
