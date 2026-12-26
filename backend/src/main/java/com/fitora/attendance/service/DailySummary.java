package com.fitora.attendance.service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

import com.fitora.attendance.domain.Visit;

/**
 * One business day of one branch (docs/api/attendance.md#get-attendancesummarydaily).
 *
 * @param peakHour the local hour (0-23) with the most check-ins, the earliest on a tie;
 *     {@code null} when there were none
 * @param byHour 24 entries, hours 0 to 23 local time
 */
public record DailySummary(LocalDate date, int totalVisits, int uniqueMembers,
        long deniedAttempts, Integer peakHour, List<HourCount> byHour) {

    public record HourCount(int hour, int count) {
    }

    /** The summary of {@code visits}, all of them checked in on {@code date} in {@code zone}. */
    public static DailySummary of(LocalDate date, List<Visit> visits, long deniedAttempts,
            ZoneId zone) {
        int[] counts = new int[24];
        visits.forEach(v -> counts[v.getCheckedInAt().atZone(zone).getHour()]++);
        List<HourCount> byHour = new ArrayList<>(24);
        Integer peak = null;
        for (int hour = 0; hour < 24; hour++) {
            byHour.add(new HourCount(hour, counts[hour]));
            if (counts[hour] > 0 && (peak == null || counts[hour] > counts[peak])) {
                peak = hour;
            }
        }
        int unique = (int) visits.stream().map(Visit::getMemberId).distinct().count();
        return new DailySummary(date, visits.size(), unique, deniedAttempts, peak,
                List.copyOf(byHour));
    }
}
