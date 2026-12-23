package com.fitora.reporting.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

class DashboardQueryTest {

    @Test
    void previousPeriodHasTheSameLengthJustBefore() {
        DashboardQuery march = new DashboardQuery(LocalDate.of(2026, 3, 1),
                LocalDate.of(2026, 3, 31), null);
        DashboardQuery previous = march.previousPeriod();
        assertThat(previous.from()).isEqualTo(LocalDate.of(2026, 1, 29));
        assertThat(previous.to()).isEqualTo(LocalDate.of(2026, 2, 28));
        assertThat(previous.allBranches()).isTrue();

        DashboardQuery day = new DashboardQuery(LocalDate.of(2026, 3, 1),
                LocalDate.of(2026, 3, 1), List.of(UUID.randomUUID()));
        assertThat(day.previousPeriod().from()).isEqualTo(LocalDate.of(2026, 2, 28));
        assertThat(day.previousPeriod().to()).isEqualTo(LocalDate.of(2026, 2, 28));
        assertThat(day.previousPeriod().branchIds()).isEqualTo(day.branchIds());
    }

    @Test
    void rejectsAnInvertedPeriod() {
        assertThatThrownBy(() -> new DashboardQuery(LocalDate.of(2026, 3, 2),
                LocalDate.of(2026, 3, 1), null)).isInstanceOf(IllegalArgumentException.class);
    }
}
