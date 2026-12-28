package com.fitora.crm.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

import org.springframework.stereotype.Component;

/**
 * "Now" and business-day boundaries for CRM. Days are {@code fitora.default-timezone}
 * (Asia/Colombo), as on the dashboards.
 */
@Component
public class CrmTime {

    private final Clock clock;
    private final ZoneId zone;

    public CrmTime(Clock clock, ZoneId defaultBusinessZone) {
        this.clock = clock;
        this.zone = defaultBusinessZone;
    }

    /** Now, to the microsecond (what PostgreSQL stores). */
    public Instant now() {
        return clock.instant().truncatedTo(ChronoUnit.MICROS);
    }

    public LocalDate today() {
        return LocalDate.now(clock.withZone(zone));
    }

    /** 00:00 of {@code date} in the business zone. */
    public Instant startOf(LocalDate date) {
        return date.atStartOfDay(zone).toInstant();
    }

    /** 00:00 tomorrow in the business zone: "due" means due before this. */
    public Instant startOfTomorrow() {
        return startOf(today().plusDays(1));
    }
}
