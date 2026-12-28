package com.fitora.attendance.web.dto;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;

import com.fitora.attendance.support.MembershipSnapshot;

/** {@code MembershipSnapshot} of docs/api/attendance.md#types. */
public record MembershipSnapshotResponse(String planName, LocalDate startDate, LocalDate endDate,
        int daysLeft, LocalDate frozenUntil, List<String> allowedBranchNames,
        AllowedHours allowedHours) {

    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    /** Local times {@code "HH:mm"}. */
    public record AllowedHours(String from, String to) {
    }

    /** {@code null} for {@code null}. */
    public static MembershipSnapshotResponse of(MembershipSnapshot snapshot) {
        if (snapshot == null) {
            return null;
        }
        MembershipSnapshot.AllowedHours hours = snapshot.allowedHours();
        return new MembershipSnapshotResponse(snapshot.planName(), snapshot.startDate(),
                snapshot.endDate(), snapshot.daysLeft(), snapshot.frozenUntil(),
                snapshot.allowedBranchNames(),
                hours == null ? null
                        : new AllowedHours(HH_MM.format(hours.from()), HH_MM.format(hours.to())));
    }
}
