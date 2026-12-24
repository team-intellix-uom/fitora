package com.fitora.attendance.service;

import java.util.LinkedHashMap;
import java.util.Map;

import com.fitora.attendance.domain.Visit;
import com.fitora.common.api.ConflictException;
import com.fitora.member.api.MemberSummary;

/**
 * {@code 409 ALREADY_CHECKED_IN}: the member has an open visit at this branch. The ProblemDetail
 * carries {@code visitId}, {@code checkedInAt} and {@code member} (a {@code MemberSummary} of
 * docs/api/attendance.md), so reception can offer a check-out.
 */
public class AlreadyCheckedInException extends ConflictException {

    public static final String CODE = "ALREADY_CHECKED_IN";

    public AlreadyCheckedInException(Visit open, MemberSummary member) {
        super(CODE, "Already checked in", "Member is already checked in", extensions(open, member));
    }

    private static Map<String, Object> extensions(Visit open, MemberSummary member) {
        // A LinkedHashMap: phone and photoUrl may be null.
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("id", member.id());
        summary.put("memberNumber", member.memberNumber());
        summary.put("fullName", member.fullName());
        summary.put("phone", null);
        summary.put("photoUrl", member.photoUrl());
        return Map.of("visitId", open.getId(), "checkedInAt", open.getCheckedInAt(),
                "member", summary);
    }
}
