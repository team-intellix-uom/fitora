package com.fitora.attendance.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

import org.springframework.stereotype.Component;

/**
 * "Now" and business-day boundaries for attendance. Days are {@code fitora.default-timezone}
 * (Asia/Colombo), as in docs/api/attendance.md.
 */
@Component
public class AttendanceTime {

    private final Clock clock;
    private final ZoneId zone;

    public AttendanceTime(Clock clock, ZoneId defaultBusinessZone) {
        this.clock = clock;
        this.zone = defaultBusinessZone;
    }

    /** Now, to the microsecond (what PostgreSQL stores). */
    public Instant now() {
        return clock.instant().truncatedTo(ChronoUnit.MICROS);
    }

    public ZoneId zone() {
        return zone;
    }

    public LocalDate today() {
        return LocalDate.now(clock.withZone(zone));
    }

    /** 00:00 of {@code date} in the business zone. */
    public Instant startOf(LocalDate date) {
        return date.atStartOfDay(zone).toInstant();
    }

    /** 00:00 today in the business zone: visits opened before it are closed. */
    public Instant startOfToday() {
        return startOf(today());
    }
}
