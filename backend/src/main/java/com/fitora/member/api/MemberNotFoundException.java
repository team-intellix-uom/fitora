package com.fitora.member.api;

import com.fitora.common.api.NotFoundException;

/** {@code 404 MEMBER_NOT_FOUND}: no such member in this tenant (another tenant's member included). */
public class MemberNotFoundException extends NotFoundException {

    public MemberNotFoundException() {
        super("MEMBER_NOT_FOUND", "Member not found", "No such member in this tenant.");
    }
}
