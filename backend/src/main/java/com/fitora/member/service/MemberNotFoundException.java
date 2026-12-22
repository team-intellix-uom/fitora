package com.fitora.member.service;

/** {@code 404 MEMBER_NOT_FOUND}: no such member in this tenant (another tenant's member included). */
public class MemberNotFoundException extends RuntimeException {

    public MemberNotFoundException() {
        super("No such member in this tenant.");
    }
}
