package com.fitora.attendance.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;

import org.junit.jupiter.api.Test;

class VisitTest {

    private static final ZoneId COLOMBO = ZoneId.of("Asia/Colombo");
    private static final Instant IN = Instant.parse("2026-12-24T04:00:00Z");

    private static Visit visit() {
        return new Visit(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), "MEM-000001",
                "Nimal Perera", CheckInMethod.QR, null, IN);
    }

    @Test
    void aNewVisitIsOpen() {
        Visit visit = visit();

        assertThat(visit.isOpen()).isTrue();
        assertThat(visit.getCheckedInAt()).isEqualTo(IN);
        assertThat(visit.getCheckedOutAt()).isNull();
    }

    @Test
    void checkOutClosesItOnce() {
        Visit visit = visit();
        Instant out = IN.plusSeconds(3600);

        visit.checkOut(out);

        assertThat(visit.isOpen()).isFalse();
        assertThat(visit.getCheckedOutAt()).isEqualTo(out);
        assertThatThrownBy(() -> visit.checkOut(out.plusSeconds(60)))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void checkOutIsNeverBeforeCheckIn() {
        Visit visit = visit();

        visit.checkOut(IN.minusSeconds(5));

        assertThat(visit.getCheckedOutAt()).isEqualTo(IN);
    }

    @Test
    void autoCloseIs235959LocalOnTheCheckInDay() {
        // 20:30 on 2026-12-23 in Colombo.
        assertThat(Visit.autoCloseTime(Instant.parse("2026-12-23T15:00:00Z"), COLOMBO))
                .isEqualTo(Instant.parse("2026-12-23T18:29:59Z"));
        // 00:30 on 2026-12-24 in Colombo, though still 2026-12-23 in UTC.
        assertThat(Visit.autoCloseTime(Instant.parse("2026-12-23T19:00:00Z"), COLOMBO))
                .isEqualTo(Instant.parse("2026-12-24T18:29:59Z"));
    }
}
