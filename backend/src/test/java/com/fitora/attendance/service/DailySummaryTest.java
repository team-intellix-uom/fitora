package com.fitora.attendance.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

import com.fitora.attendance.domain.CheckInMethod;
import com.fitora.attendance.domain.Visit;
import com.fitora.attendance.service.DailySummary.HourCount;

class DailySummaryTest {

    private static final ZoneId COLOMBO = ZoneId.of("Asia/Colombo");
    private static final LocalDate DAY = LocalDate.of(2026, 12, 24);

    private static Visit at(UUID memberId, String localTime) {
        Instant in = LocalDateTime.parse(DAY + "T" + localTime).atZone(COLOMBO).toInstant();
        return new Visit(UUID.randomUUID(), UUID.randomUUID(), memberId, "MEM-000001", "Nimal",
                CheckInMethod.QR, null, in);
    }

    @Test
    void bucketsCheckInsByLocalHour() {
        UUID a = UUID.randomUUID();
        UUID b = UUID.randomUUID();

        DailySummary summary = DailySummary.of(DAY, List.of(at(a, "00:05"), at(b, "06:10"),
                at(a, "06:59"), at(b, "23:59")), 3, COLOMBO);

        assertThat(summary.date()).isEqualTo(DAY);
        assertThat(summary.totalVisits()).isEqualTo(4);
        assertThat(summary.uniqueMembers()).isEqualTo(2);
        assertThat(summary.deniedAttempts()).isEqualTo(3);
        assertThat(summary.byHour()).hasSize(24).extracting(HourCount::hour)
                .containsExactlyElementsOf(IntStream.range(0, 24).boxed().toList());
        assertThat(summary.byHour().get(0).count()).isOne();
        assertThat(summary.byHour().get(6).count()).isEqualTo(2);
        assertThat(summary.byHour().get(23).count()).isOne();
        assertThat(summary.peakHour()).isEqualTo(6);
    }

    @Test
    void aTieGoesToTheEarliestHour() {
        UUID a = UUID.randomUUID();

        DailySummary summary = DailySummary.of(DAY, List.of(at(a, "18:00"), at(a, "07:30")), 0,
                COLOMBO);

        assertThat(summary.peakHour()).isEqualTo(7);
        assertThat(summary.uniqueMembers()).isOne();
    }

    @Test
    void anEmptyDayHasNoPeak() {
        DailySummary summary = DailySummary.of(DAY, List.of(), 2, COLOMBO);

        assertThat(summary.totalVisits()).isZero();
        assertThat(summary.uniqueMembers()).isZero();
        assertThat(summary.peakHour()).isNull();
        assertThat(summary.byHour()).hasSize(24).allMatch(h -> h.count() == 0);
        assertThat(summary.deniedAttempts()).isEqualTo(2);
    }
}
