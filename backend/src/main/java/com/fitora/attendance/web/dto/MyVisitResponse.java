package com.fitora.attendance.web.dto;

import java.time.Instant;
import java.util.UUID;

import com.fitora.attendance.domain.Visit;

/**
 * A row of {@code GET /api/v1/me/attendance} (docs/api/portal.md).
 *
 * @param checkOutAt {@code null} while the member is in the gym
 */
public record MyVisitResponse(UUID id, Instant checkInAt, Instant checkOutAt, String branchName) {

    public static MyVisitResponse of(Visit visit, String branchName) {
        return new MyVisitResponse(visit.getId(), visit.getCheckedInAt(), visit.getCheckedOutAt(),
                branchName);
    }
}
