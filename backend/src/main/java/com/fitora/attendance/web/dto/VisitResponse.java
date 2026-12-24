package com.fitora.attendance.web.dto;

import java.time.Instant;
import java.util.UUID;

import com.fitora.attendance.domain.CheckInMethod;
import com.fitora.attendance.domain.Visit;

/**
 * {@code Visit} of docs/api/attendance.md#types.
 *
 * @param checkedOutAt {@code null} while the member is in the gym
 */
public record VisitResponse(UUID id, MemberSummaryResponse member, UUID branchId,
        String branchName, Instant checkedInAt, Instant checkedOutAt, CheckInMethod method) {

    public static VisitResponse of(Visit visit, String branchName) {
        return new VisitResponse(visit.getId(), MemberSummaryResponse.of(visit),
                visit.getBranchId(), branchName, visit.getCheckedInAt(), visit.getCheckedOutAt(),
                visit.getMethod());
    }
}
