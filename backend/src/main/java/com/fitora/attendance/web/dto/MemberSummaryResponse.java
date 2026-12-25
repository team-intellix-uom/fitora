package com.fitora.attendance.web.dto;

import java.util.UUID;

import com.fitora.attendance.domain.Visit;
import com.fitora.member.api.MemberPickerItem;
import com.fitora.member.api.MemberSummary;

/**
 * {@code MemberSummary} of docs/api/attendance.md#types.
 *
 * @param phone set on member lookup rows; {@code null} elsewhere until the member module's
 *     summary carries it (Requests in docs/contracts.md)
 * @param photoUrl {@code null} = show initials
 */
public record MemberSummaryResponse(UUID id, String memberNumber, String fullName, String phone,
        String photoUrl) {

    public static MemberSummaryResponse of(MemberSummary member) {
        return new MemberSummaryResponse(member.id(), member.memberNumber(), member.fullName(),
                null, member.photoUrl());
    }

    /** A member lookup row; it has the phone. */
    public static MemberSummaryResponse of(MemberPickerItem item) {
        return new MemberSummaryResponse(item.id(), item.memberNumber(),
                item.firstName() + " " + item.lastName(), item.phone(), item.photoUrl());
    }

    /** The number and name copied at check-in; no phone or photo. */
    public static MemberSummaryResponse of(Visit visit) {
        return new MemberSummaryResponse(visit.getMemberId(), visit.getMemberNumber(),
                visit.getMemberName(), null, null);
    }
}
