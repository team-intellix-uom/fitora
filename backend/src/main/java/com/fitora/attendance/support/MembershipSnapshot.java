package com.fitora.attendance.support;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Objects;

/**
 * The membership behind a check-in decision, for the reception result card
 * (docs/api/attendance.md#types).
 *
 * @param daysLeft from today (business zone) to {@code endDate}; 0 on the last day
 * @param frozenUntil set for {@code FROZEN}, otherwise {@code null}
 * @param allowedBranchNames empty means every branch
 * @param allowedHours local times, or {@code null} for any time
 */
public record MembershipSnapshot(String planName, LocalDate startDate, LocalDate endDate,
        int daysLeft, LocalDate frozenUntil, List<String> allowedBranchNames,
        AllowedHours allowedHours) {

    public MembershipSnapshot {
        Objects.requireNonNull(planName, "planName");
        allowedBranchNames =
                allowedBranchNames == null ? List.of() : List.copyOf(allowedBranchNames);
    }

    /** A plan's daily window, e.g. off-peak 10:00 to 16:00. */
    public record AllowedHours(LocalTime from, LocalTime to) {

        public AllowedHours {
            Objects.requireNonNull(from, "from");
            Objects.requireNonNull(to, "to");
        }
    }
}
