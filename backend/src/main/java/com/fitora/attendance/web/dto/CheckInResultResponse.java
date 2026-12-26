package com.fitora.attendance.web.dto;

import java.time.Instant;
import java.util.UUID;

import com.fitora.attendance.domain.AccessReasonCode;
import com.fitora.attendance.domain.Visit;
import com.fitora.attendance.service.CheckInOutcome;

/**
 * {@code CheckInResult} of docs/api/attendance.md#types, for granted and denied check-ins alike.
 *
 * @param visitId set only when allowed
 * @param checkedInAt set only when allowed
 * @param membership {@code null} when there is none to show
 */
public record CheckInResultResponse(boolean allowed, AccessReasonCode reasonCode, String message,
        UUID visitId, Instant checkedInAt, MemberSummaryResponse member,
        MembershipSnapshotResponse membership, boolean hasHealthWarnings) {

    public static CheckInResultResponse of(CheckInOutcome outcome) {
        AccessReasonCode code = outcome.decision().reasonCode();
        Visit visit = outcome.visit();
        return new CheckInResultResponse(code.allowed(), code, code.message(),
                visit == null ? null : visit.getId(),
                visit == null ? null : visit.getCheckedInAt(),
                MemberSummaryResponse.of(outcome.member()),
                MembershipSnapshotResponse.of(outcome.decision().membership()),
                outcome.member().hasActiveHealthWarnings());
    }
}
