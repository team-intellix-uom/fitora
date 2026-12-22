package com.fitora.common.api;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Objects;

/**
 * A run of business dates with both ends included, e.g. a membership from 2026-01-01 to
 * 2026-01-31. A single day has {@code from == to}.
 */
public record DateRange(LocalDate from, LocalDate to) {

    public DateRange {
        Objects.requireNonNull(from, "from");
        Objects.requireNonNull(to, "to");
        if (from.isAfter(to)) {
            throw new IllegalArgumentException("from " + from + " is after to " + to);
        }
    }

    /**
     * Whether the two share at least one day. Ending on the day the other starts overlaps;
     * ending the day before it starts doesn't.
     */
    public boolean overlaps(DateRange other) {
        return !from.isAfter(other.to) && !other.from.isAfter(to);
    }

    public boolean contains(LocalDate date) {
        return !date.isBefore(from) && !date.isAfter(to);
    }

    /** The number of days, both ends included: a single day is 1. */
    public long days() {
        return ChronoUnit.DAYS.between(from, to) + 1;
    }
}
