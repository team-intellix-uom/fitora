package com.fitora.common.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;

class DateRangeTest {

    private static DateRange range(String from, String to) {
        return new DateRange(LocalDate.parse(from), LocalDate.parse(to));
    }

    private static void assertOverlap(DateRange a, DateRange b, boolean expected) {
        assertThat(a.overlaps(b)).as("%s overlaps %s", a, b).isEqualTo(expected);
        assertThat(b.overlaps(a)).as("%s overlaps %s", b, a).isEqualTo(expected);
    }

    @Test
    void sharingOneEndDayOverlaps() {
        assertOverlap(range("2026-01-01", "2026-01-31"), range("2026-01-31", "2026-02-28"), true);
    }

    @Test
    void adjacentRangesDoNotOverlap() {
        assertOverlap(range("2026-01-01", "2026-01-31"), range("2026-02-01", "2026-02-28"), false);
    }

    @Test
    void separateRangesDoNotOverlap() {
        assertOverlap(range("2026-01-01", "2026-01-10"), range("2026-03-01", "2026-03-10"), false);
    }

    @Test
    void partlyOverlappingRangesOverlap() {
        assertOverlap(range("2026-01-01", "2026-01-20"), range("2026-01-10", "2026-02-10"), true);
    }

    @Test
    void containedAndIdenticalRangesOverlap() {
        DateRange year = range("2026-01-01", "2026-12-31");
        assertOverlap(year, range("2026-06-01", "2026-06-30"), true);
        assertOverlap(year, range("2026-01-01", "2026-12-31"), true);
    }

    @Test
    void singleDayRanges() {
        DateRange day = range("2026-03-15", "2026-03-15");
        assertThat(day.days()).isEqualTo(1);
        assertOverlap(day, range("2026-03-15", "2026-03-15"), true);
        assertOverlap(day, range("2026-03-16", "2026-03-16"), false);
        assertOverlap(day, range("2026-03-01", "2026-03-15"), true);
        assertOverlap(day, range("2026-03-01", "2026-03-14"), false);
    }

    @Test
    void containsBothEnds() {
        DateRange january = range("2026-01-01", "2026-01-31");
        assertThat(january.contains(LocalDate.parse("2026-01-01"))).isTrue();
        assertThat(january.contains(LocalDate.parse("2026-01-31"))).isTrue();
        assertThat(january.contains(LocalDate.parse("2025-12-31"))).isFalse();
        assertThat(january.contains(LocalDate.parse("2026-02-01"))).isFalse();
    }

    @Test
    void countsDaysAcrossALeapFebruary() {
        assertThat(range("2028-02-01", "2028-02-29").days()).isEqualTo(29);
        assertThat(range("2026-01-01", "2026-12-31").days()).isEqualTo(365);
    }

    @Test
    void rejectsReversedOrOpenRanges() {
        assertThatThrownBy(() -> range("2026-02-01", "2026-01-31"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new DateRange(null, LocalDate.parse("2026-01-31")))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> new DateRange(LocalDate.parse("2026-01-01"), null))
                .isInstanceOf(NullPointerException.class);
    }
}
