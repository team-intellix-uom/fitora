package com.fitora.attendance.web.dto;

import java.time.LocalDate;
import java.util.List;

import com.fitora.attendance.service.DailySummary;

/** {@code DailySummary} of docs/api/attendance.md#types. */
public record DailySummaryResponse(LocalDate date, int totalVisits, int uniqueMembers,
        long deniedAttempts, Integer peakHour, List<HourCount> byHour) {

    public record HourCount(int hour, int count) {
    }

    public static DailySummaryResponse of(DailySummary summary) {
        return new DailySummaryResponse(summary.date(), summary.totalVisits(),
                summary.uniqueMembers(), summary.deniedAttempts(), summary.peakHour(),
                summary.byHour().stream().map(h -> new HourCount(h.hour(), h.count())).toList());
    }
}
