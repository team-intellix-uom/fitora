package com.fitora.attendance;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * The staff reads of docs/api/attendance.md: occupancy, today, history, export and daily summary.
 * {@link #NOW} is 2026-12-24 09:30 in Asia/Colombo.
 */
@EnabledIf("com.fitora.attendance.AttendanceApiTestBase#databaseAvailable")
class VisitQueryTests extends AttendanceApiTestBase {

    private static final String TODAY = "2026-12-24";

    private JsonNode get(As as, String path) {
        return ok(call(as, HttpMethod.GET, ATTENDANCE + path, null));
    }

    // ---- Occupancy ---------------------------------------------------------------------------

    @Test
    void occupancyCountsOpenVisitsAtTheBranch() {
        visit(nimal, ATLAS, COLOMBO, colombo(TODAY, "08:00"), null, "QR");
        visit(kasun, ATLAS, COLOMBO, colombo(TODAY, "07:00"), colombo(TODAY, "08:00"), "QR");
        visit(kasun, ATLAS, NUGEGODA, colombo(TODAY, "09:00"), null, "QR");
        visit(sameera, PULSE, KANDY, colombo(TODAY, "09:00"), null, "QR");

        JsonNode occupancy = get(reception(), "/occupancy");

        assertThat(occupancy.path("branchId").asText()).isEqualTo(COLOMBO.toString());
        assertThat(occupancy.path("current").asLong()).isOne();
        assertThat(occupancy.path("capacity").isNull()).isTrue();
        assertThat(occupancy.path("asOf").asText()).isEqualTo(NOW.toString());
    }

    @Test
    void yesterdaysOpenVisitIsClosedAndNotCounted() {
        UUID id = visit(nimal, ATLAS, COLOMBO, colombo("2026-12-23", "20:30"), null, "QR");

        assertThat(get(reception(), "/occupancy").path("current").asLong()).isZero();
        assertThat(jdbc.queryForObject("SELECT checked_out_at FROM attendance_visit WHERE id = ?",
                Instant.class, id)).isEqualTo(colombo("2026-12-23", "23:59:59"));
    }

    // ---- Today -------------------------------------------------------------------------------

    @Test
    void todayListsTodaysVisitsAtTheBranchNewestFirst() {
        UUID early = visit(nimal, ATLAS, COLOMBO, colombo(TODAY, "00:05"),
                colombo(TODAY, "01:00"), "MANUAL");
        UUID late = visit(kasun, ATLAS, COLOMBO, colombo(TODAY, "09:00"), null, "QR");
        visit(kasun, ATLAS, COLOMBO, colombo("2026-12-23", "23:55"),
                colombo("2026-12-23", "23:58"), "QR");
        visit(nimal, ATLAS, NUGEGODA, colombo(TODAY, "08:00"), null, "QR");

        JsonNode page = get(reception(), "/today");

        assertThat(values(page.path("content"), "id"))
                .containsExactly(late.toString(), early.toString());
        assertThat(page.path("totalElements").asLong()).isEqualTo(2);
        JsonNode first = page.path("content").get(0);
        assertThat(first.path("branchName").asText()).isEqualTo("Colombo");
        assertThat(first.path("member").path("fullName").asText()).isEqualTo("Kasun Silva");
        assertThat(first.path("checkedOutAt").isNull()).isTrue();
        assertThat(page.path("content").get(1).path("method").asText()).isEqualTo("MANUAL");

        assertThat(values(get(reception(), "/today?status=IN").path("content"), "id"))
                .containsExactly(late.toString());
        assertThat(values(get(reception(), "/today?status=OUT").path("content"), "id"))
                .containsExactly(early.toString());
        JsonNode paged = get(reception(), "/today?page=1&size=1");
        assertThat(values(paged.path("content"), "id")).containsExactly(early.toString());
        assertThat(paged.path("totalPages").asInt()).isEqualTo(2);
        assertThat(paged.path("size").asInt()).isEqualTo(1);
    }

    // ---- History -----------------------------------------------------------------------------

    @Test
    void historyFiltersByLocalDates() {
        UUID dec20 = visit(nimal, ATLAS, COLOMBO, colombo("2026-12-20", "00:10"),
                colombo("2026-12-20", "01:00"), "QR");
        UUID dec21 = visit(nimal, ATLAS, COLOMBO, colombo("2026-12-21", "23:50"),
                colombo("2026-12-21", "23:55"), "QR");
        UUID dec22 = visit(nimal, ATLAS, COLOMBO, colombo("2026-12-22", "06:00"),
                colombo("2026-12-22", "07:00"), "QR");

        assertThat(values(get(reception(), "/visits?from=2026-12-20&to=2026-12-21")
                .path("content"), "id")).containsExactly(dec21.toString(), dec20.toString());
        assertThat(values(get(reception(), "/visits?from=2026-12-21").path("content"), "id"))
                .containsExactly(dec22.toString(), dec21.toString());
        assertThat(values(get(reception(), "/visits?to=2026-12-20").path("content"), "id"))
                .containsExactly(dec20.toString());
        assertThat(values(get(reception(), "/visits?sort=checkedInAt,asc").path("content"), "id"))
                .containsExactly(dec20.toString(), dec21.toString(), dec22.toString());
    }

    @Test
    void historySearchMatchesNameNumberAndPhone() {
        UUID nimals = visit(nimal, ATLAS, COLOMBO, colombo("2026-12-22", "06:00"),
                colombo("2026-12-22", "07:00"), "QR");
        UUID kasuns = visit(kasun, ATLAS, COLOMBO, colombo("2026-12-22", "08:00"),
                colombo("2026-12-22", "09:00"), "MANUAL");

        assertThat(values(get(reception(), "/visits?search=PERERA").path("content"), "id"))
                .containsExactly(nimals.toString());
        assertThat(values(get(reception(), "/visits?search=mem-000002").path("content"), "id"))
                .containsExactly(kasuns.toString());
        assertThat(values(get(reception(), "/visits?search=771000002").path("content"), "id"))
                .containsExactly(kasuns.toString());
        assertThat(values(get(reception(), "/visits?search=100%25").path("content"), "id"))
                .isEmpty();
    }

    @Test
    void historyFiltersByMemberMethodAndStatus() {
        UUID closed = visit(nimal, ATLAS, COLOMBO, colombo("2026-12-22", "06:00"),
                colombo("2026-12-22", "07:00"), "QR");
        UUID open = visit(nimal, ATLAS, COLOMBO, colombo(TODAY, "08:00"), null, "MANUAL");
        UUID other = visit(kasun, ATLAS, COLOMBO, colombo(TODAY, "08:30"), null, "QR");

        assertThat(values(get(reception(), "/visits?memberId=" + nimal.id()).path("content"),
                "id")).containsExactly(open.toString(), closed.toString());
        assertThat(values(get(reception(), "/visits?method=MANUAL").path("content"), "id"))
                .containsExactly(open.toString());
        assertThat(values(get(reception(), "/visits?status=OUT").path("content"), "id"))
                .containsExactly(closed.toString());
        assertThat(values(get(reception(), "/visits?status=IN&method=QR").path("content"), "id"))
                .containsExactly(other.toString());
    }

    @Test
    void historyShowsOnlyTheBranchAndTheGym() {
        UUID colomboVisit = visit(nimal, ATLAS, COLOMBO, colombo(TODAY, "06:00"), null, "QR");
        UUID nugegodaVisit = visit(nimal, ATLAS, NUGEGODA, colombo(TODAY, "07:00"), null, "QR");
        UUID kandyVisit = visit(sameera, PULSE, KANDY, colombo(TODAY, "07:00"), null, "QR");

        assertThat(values(get(reception(), "/visits").path("content"), "id"))
                .containsExactly(colomboVisit.toString());
        assertThat(values(get(owner().at(NUGEGODA), "/visits").path("content"), "id"))
                .containsExactly(nugegodaVisit.toString());
        assertThat(values(get(pulseReception(), "/visits").path("content"), "id"))
                .containsExactly(kandyVisit.toString());
        // Atlas can't read Kandy, nor Pulse its own member's visits through Atlas ids.
        assertProblem(call(owner().at(KANDY), HttpMethod.GET, ATTENDANCE + "/visits", null),
                HttpStatus.BAD_REQUEST, "BRANCH_REQUIRED");
        assertThat(get(pulseReception(), "/visits?memberId=" + nimal.id())
                .path("totalElements").asLong()).isZero();
    }

    @ParameterizedTest
    @ValueSource(strings = {"from=2026-12-22&to=2026-12-21", "from=22-12-2026",
            "method=CARD", "status=GONE", "memberId=x", "size=101", "size=0", "page=-1",
            "sort=memberName", "sort=checkedInAt,up"})
    void badHistoryParametersAre400(String query) {
        assertProblem(call(reception(), HttpMethod.GET, ATTENDANCE + "/visits?" + query, null),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
    }

    @Test
    void fromAfterToNamesTheToField() {
        JsonNode problem = assertProblem(call(reception(), HttpMethod.GET,
                ATTENDANCE + "/visits?from=2026-12-22&to=2026-12-21", null),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("to:INVALID");
    }

    // ---- Export ------------------------------------------------------------------------------

    @Test
    void exportIsACsvOfTheFilteredHistory() {
        visit(nimal, ATLAS, COLOMBO, colombo("2026-12-22", "06:05"),
                colombo("2026-12-22", "07:30"), "QR");
        visit(kasun, ATLAS, COLOMBO, colombo(TODAY, "08:00"), null, "MANUAL");
        visit(kasun, ATLAS, NUGEGODA, colombo(TODAY, "08:00"), null, "QR");

        ResponseEntity<String> response = getText(reception(),
                ATTENDANCE + "/visits/export?from=2026-12-20&to=2026-12-24", "text/csv");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getContentType()).isNotNull()
                .matches(type -> type.isCompatibleWith(MediaType.parseMediaType("text/csv")));
        assertThat(response.getHeaders().getFirst(HttpHeaders.CONTENT_DISPOSITION))
                .contains("attachment").contains("attendance-2026-12-20-2026-12-24.csv");
        assertThat(response.getBody()).isEqualTo("﻿"
                + "Member number,Member name,Branch,Checked in,Checked out,Method\r\n"
                + "MEM-000002,Kasun Silva,Colombo,2026-12-24 08:00,,MANUAL\r\n"
                + "MEM-000001,Nimal Perera,Colombo,2026-12-22 06:05,2026-12-22 07:30,QR\r\n");
    }

    @Test
    void exportWithoutDatesIsNamedAll() {
        ResponseEntity<String> response = getText(reception(),
                ATTENDANCE + "/visits/export?method=QR", "text/csv");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getFirst(HttpHeaders.CONTENT_DISPOSITION))
                .contains("attendance-all-all.csv");
        assertThat(response.getBody()).isEqualTo("﻿"
                + "Member number,Member name,Branch,Checked in,Checked out,Method\r\n");
    }

    @Test
    void exportErrorsAreProblemDetailsEvenWhenTheClientAsksForCsv() {
        ResponseEntity<String> response = getText(reception(),
                ATTENDANCE + "/visits/export?from=2026-12-22&to=2026-12-21", "text/csv");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).contains("VALIDATION_FAILED");
    }

    // ---- Daily summary -----------------------------------------------------------------------

    @Test
    void dailySummaryCountsTheBranchsDay() {
        visit(nimal, ATLAS, COLOMBO, colombo(TODAY, "06:10"), colombo(TODAY, "07:00"), "QR");
        visit(kasun, ATLAS, COLOMBO, colombo(TODAY, "06:50"), null, "QR");
        visit(nimal, ATLAS, COLOMBO, colombo(TODAY, "08:15"), null, "QR");
        visit(kasun, ATLAS, NUGEGODA, colombo(TODAY, "06:00"), null, "QR");
        visit(kasun, ATLAS, COLOMBO, colombo("2026-12-23", "06:00"),
                colombo("2026-12-23", "07:00"), "QR");
        deniedAttempt(hiruni, ATLAS, COLOMBO, colombo(TODAY, "07:00"));
        deniedAttempt(hiruni, ATLAS, NUGEGODA, colombo(TODAY, "07:00"));
        deniedAttempt(hiruni, ATLAS, COLOMBO, colombo("2026-12-23", "07:00"));

        JsonNode summary = get(reception(), "/summary/daily");

        assertThat(summary.path("date").asText()).isEqualTo(TODAY);
        assertThat(summary.path("totalVisits").asInt()).isEqualTo(3);
        assertThat(summary.path("uniqueMembers").asInt()).isEqualTo(2);
        assertThat(summary.path("deniedAttempts").asLong()).isOne();
        assertThat(summary.path("peakHour").asInt()).isEqualTo(6);
        assertThat(summary.path("byHour")).hasSize(24);
        assertThat(summary.path("byHour").get(6).path("count").asInt()).isEqualTo(2);
        assertThat(summary.path("byHour").get(8).path("count").asInt()).isEqualTo(1);

        JsonNode yesterday = get(reception(), "/summary/daily?date=2026-12-23");
        assertThat(yesterday.path("totalVisits").asInt()).isOne();
        assertThat(yesterday.path("deniedAttempts").asLong()).isOne();
    }

    @Test
    void anEmptyDayHasNoPeakHour() {
        JsonNode summary = get(reception(), "/summary/daily?date=2026-12-01");

        assertThat(summary.path("totalVisits").asInt()).isZero();
        assertThat(summary.path("peakHour").isNull()).isTrue();
        assertThat(summary.path("byHour")).hasSize(24);
        assertProblem(call(reception(), HttpMethod.GET, ATTENDANCE + "/summary/daily?date=today",
                null), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
    }

    // ---- Roles and branch --------------------------------------------------------------------

    @ParameterizedTest
    @ValueSource(strings = {"/occupancy", "/today", "/visits", "/summary/daily"})
    void trainersMayReadButFinanceMayNot(String path) {
        get(atlas("TRAINER"), path);
        assertProblem(call(atlas("FINANCE"), HttpMethod.GET, ATTENDANCE + path, null),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(call(atlas("MEMBER"), HttpMethod.GET, ATTENDANCE + path, null),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(call(reception().at(null), HttpMethod.GET, ATTENDANCE + path, null),
                HttpStatus.BAD_REQUEST, "BRANCH_REQUIRED");
    }

    @Test
    void exportFollowsTheReadRoles() {
        assertThat(getText(atlas("TRAINER"), ATTENDANCE + "/visits/export", "text/csv")
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(getText(atlas("FINANCE"), ATTENDANCE + "/visits/export", "text/csv")
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }
}
