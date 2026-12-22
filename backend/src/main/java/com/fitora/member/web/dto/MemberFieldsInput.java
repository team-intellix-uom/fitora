package com.fitora.member.web.dto;

import java.time.LocalDate;

import com.fitora.member.domain.IdType;
import com.fitora.member.domain.MemberStatus;

/** The fields {@code @ValidMemberFields} checks against each other on register and update. */
public interface MemberFieldsInput {

    IdType idType();

    String idNumber();

    LocalDate dateOfBirth();

    LocalDate joinedOn();

    String email();

    /** Register only; {@code null} elsewhere. */
    default Boolean createPortalAccess() {
        return null;
    }

    /** Update only; {@code null} elsewhere. */
    default MemberStatus status() {
        return null;
    }
}
