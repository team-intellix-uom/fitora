package com.fitora.attendance.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.fitora.attendance.domain.CheckInMethod;
import com.fitora.attendance.domain.Visit;

class VisitCsvTest {

    private static final ZoneId COLOMBO = ZoneId.of("Asia/Colombo");

    private static Visit visit(Instant in) {
        return new Visit(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), "MEM-000101",
                "Nadeesha Perera", CheckInMethod.QR, null, in);
    }

    @Test
    void theHeaderIsTheContracts() {
        assertThat(String.join(",", VisitController.CSV_HEADER))
                .isEqualTo("Member number,Member name,Branch,Checked in,Checked out,Method");
    }

    @Test
    void timesAreLocalToTheMinute() {
        Visit visit = visit(Instant.parse("2026-10-20T00:35:59Z"));
        visit.checkOut(Instant.parse("2026-10-20T02:00:00Z"));

        assertThat(VisitController.csvRow(visit, "Colombo", COLOMBO)).containsExactly(
                "MEM-000101", "Nadeesha Perera", "Colombo", "2026-10-20 06:05",
                "2026-10-20 07:30", "QR");
    }

    @Test
    void anOpenVisitHasAnEmptyCheckOut() {
        assertThat(VisitController.csvRow(visit(Instant.parse("2026-10-19T19:00:00Z")),
                "Colombo", COLOMBO)).containsExactly("MEM-000101", "Nadeesha Perera", "Colombo",
                "2026-10-20 00:30", "", "QR");
    }
}
