package com.fitora.member.api;

import java.util.UUID;

/** A row of a member picker (billing, memberships, attendance): enough to recognise the member. */
public record MemberPickerItem(
        UUID id,
        String memberNumber,
        String firstName,
        String lastName,
        String preferredName,
        String phone,
        String photoUrl,
        MemberApiStatus status) {
}
