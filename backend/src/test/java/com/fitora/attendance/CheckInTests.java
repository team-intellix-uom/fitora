package com.fitora.attendance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.attendance.domain.AccessReasonCode;
import com.fitora.attendance.support.MembershipSnapshot;

/** {@code POST /check-in} and {@code POST /{visitId}/check-out} (docs/api/attendance.md). */
@EnabledIf("com.fitora.attendance.AttendanceApiTestBase#databaseAvailable")
class CheckInTests extends AttendanceApiTestBase {

    // ---- Granted -----------------------------------------------------------------------------

    @Test
    void scannedCardOpensAVisit() {
        JsonNode result = ok(checkIn(reception(), card("QR-ATLAS-0001")));

        assertThat(result.path("allowed").asBoolean()).isTrue();
        assertThat(result.path("reasonCode").asText()).isEqualTo("OK");
        assertThat(result.path("message").asText()).isEqualTo("Access granted");
        assertThat(result.path("checkedInAt").asText()).isEqualTo(NOW.toString());
        assertThat(result.path("hasHealthWarnings").asBoolean()).isTrue();
        JsonNode member = result.path("member");
        assertThat(member.path("id").asText()).isEqualTo(nimal.id().toString());
        assertThat(member.path("memberNumber").asText()).isEqualTo("MEM-000001");
        assertThat(member.path("fullName").asText()).isEqualTo("Nimal Perera");
        assertThat(member.has("phone")).isTrue();
        assertThat(member.path("phone").isNull()).isTrue();
        assertThat(member.path("photoUrl").isNull()).isTrue();
        JsonNode membership = result.path("membership");
        assertThat(membership.path("planName").asText()).isEqualTo("Monthly Standard");
        assertThat(membership.path("startDate").asText()).isEqualTo("2026-12-01");
        assertThat(membership.path("endDate").asText()).isEqualTo("2026-12-31");
        assertThat(membership.path("daysLeft").asInt()).isEqualTo(7);
        assertThat(membership.path("allowedBranchNames").isArray()).isTrue();
        assertThat(membership.path("allowedHours").isNull()).isTrue();

        Map<String, Object> row = jdbc.queryForMap("SELECT * FROM attendance_visit WHERE id = ?",
                UUID.fromString(result.path("visitId").asText()));
        assertThat(row).containsEntry("tenant_id", ATLAS).containsEntry("branch_id", COLOMBO)
                .containsEntry("member_id", nimal.id()).containsEntry("method", "QR")
                .containsEntry("member_number", "MEM-000001")
                .containsEntry("member_name", "Nimal Perera");
        assertThat(row.get("checked_out_at")).isNull();
        assertThat(accessCheck.asked()).containsExactly(nimal.id());
    }

    @Test
    void memberIdFromASearchIsAManualCheckIn() {
        String visitId = checkedIn(owner(), manual(kasun.id()));

        assertThat(jdbc.queryForObject("SELECT method FROM attendance_visit WHERE id = ?",
                String.class, UUID.fromString(visitId))).isEqualTo("MANUAL");
    }

    @Test
    void allowedHoursAreSentAsLocalTimes() {
        accessCheck.decide(kasun.id(), AccessReasonCode.OUTSIDE_ALLOWED_TIME,
                new MembershipSnapshot("Off-Peak Monthly", LocalDate.of(2026, 12, 10),
                        LocalDate.of(2027, 1, 9), 16, null, List.of("Nugegoda"),
                        new MembershipSnapshot.AllowedHours(LocalTime.of(10, 0),
                                LocalTime.of(16, 0))));

        JsonNode membership = ok(checkIn(reception(), card("QR-ATLAS-0002"))).path("membership");

        assertThat(membership.path("allowedHours").path("from").asText()).isEqualTo("10:00");
        assertThat(membership.path("allowedHours").path("to").asText()).isEqualTo("16:00");
        assertThat(membership.path("allowedBranchNames").get(0).asText()).isEqualTo("Nugegoda");
    }

    // ---- Denied ------------------------------------------------------------------------------

    @Test
    void aDeniedDecisionIsA200AndIsRecorded() {
        accessCheck.decide(kasun.id(), AccessReasonCode.EXPIRED,
                new MembershipSnapshot("Monthly Standard", LocalDate.of(2026, 11, 13),
                        LocalDate.of(2026, 12, 12), 0, null, List.of(), null));

        JsonNode result = ok(checkIn(reception(), card("QR-ATLAS-0002")));

        assertThat(result.path("allowed").asBoolean()).isFalse();
        assertThat(result.path("reasonCode").asText()).isEqualTo("EXPIRED");
        assertThat(result.path("message").asText()).isEqualTo("Membership expired");
        assertThat(result.path("visitId").isNull()).isTrue();
        assertThat(result.path("checkedInAt").isNull()).isTrue();
        assertThat(result.path("membership").path("endDate").asText()).isEqualTo("2026-12-12");
        assertThat(count("attendance_visit")).isZero();
        Map<String, Object> attempt = jdbc.queryForMap("SELECT * FROM attendance_denied_attempt");
        assertThat(attempt).containsEntry("tenant_id", ATLAS).containsEntry("branch_id", COLOMBO)
                .containsEntry("member_id", kasun.id()).containsEntry("reason_code", "EXPIRED")
                .containsEntry("method", "QR");
    }

    @Test
    void anArchivedMemberIsRefusedWithoutAskingForADecision() {
        JsonNode result = ok(checkIn(reception(), manual(hiruni.id())));

        assertThat(result.path("allowed").asBoolean()).isFalse();
        assertThat(result.path("reasonCode").asText()).isEqualTo("MEMBER_ARCHIVED");
        assertThat(result.path("membership").isNull()).isTrue();
        assertThat(accessCheck.asked()).isEmpty();
        assertThat(jdbc.queryForObject("SELECT method FROM attendance_denied_attempt",
                String.class)).isEqualTo("MANUAL");
    }

    // ---- Already checked in ------------------------------------------------------------------

    @Test
    void aSecondCheckInAtTheSameBranchIs409WithTheOpenVisit() {
        String visitId = checkedIn(reception(), card("QR-ATLAS-0001"));
        clock.set(NOW.plus(Duration.ofMinutes(5)));

        JsonNode problem = assertProblem(checkIn(reception(), manual(nimal.id())),
                HttpStatus.CONFLICT, "ALREADY_CHECKED_IN");

        assertThat(problem.path("visitId").asText()).isEqualTo(visitId);
        assertThat(problem.path("checkedInAt").asText()).isEqualTo(NOW.toString());
        assertThat(problem.path("member").path("id").asText()).isEqualTo(nimal.id().toString());
        assertThat(problem.path("member").path("memberNumber").asText()).isEqualTo("MEM-000001");
        assertThat(problem.path("member").path("fullName").asText()).isEqualTo("Nimal Perera");
        assertThat(problem.path("member").has("phone")).isTrue();
        assertThat(count("attendance_visit")).isOne();
        assertThat(count("attendance_denied_attempt")).isZero();
    }

    @Test
    void theSameMemberMayCheckInAtAnotherBranch() {
        checkedIn(owner(), card("QR-ATLAS-0001"));

        checkedIn(owner().at(NUGEGODA), card("QR-ATLAS-0001"));

        assertThat(count("attendance_visit")).isEqualTo(2);
    }

    @Test
    void theDatabaseAllowsOneOpenVisitPerMemberAndBranch() {
        checkedIn(reception(), card("QR-ATLAS-0001"));

        assertThatThrownBy(() -> jdbc.update("INSERT INTO attendance_visit (id, tenant_id,"
                + " branch_id, member_id, member_number, member_name, method, checked_in_at,"
                + " created_at) VALUES (?, ?, ?, ?, 'MEM-000001', 'Nimal Perera', 'QR', now(),"
                + " now())", UUID.randomUUID(), ATLAS, COLOMBO, nimal.id()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    // ---- Unknown member, tenant isolation ----------------------------------------------------

    @Test
    void anUnknownCardIs404() {
        assertProblem(checkIn(reception(), card("QR-NOBODY")), HttpStatus.NOT_FOUND,
                "MEMBER_NOT_FOUND");
        assertProblem(checkIn(reception(), manual(UUID.randomUUID())), HttpStatus.NOT_FOUND,
                "MEMBER_NOT_FOUND");
    }

    @Test
    void anotherGymsMemberIs404() {
        assertProblem(checkIn(reception(), card("QR-PULSE-0001")), HttpStatus.NOT_FOUND,
                "MEMBER_NOT_FOUND");
        assertProblem(checkIn(reception(), manual(sameera.id())), HttpStatus.NOT_FOUND,
                "MEMBER_NOT_FOUND");

        // Their own gym checks them in.
        checkedIn(pulseReception(), card("QR-PULSE-0001"));
        assertThat(jdbc.queryForObject("SELECT tenant_id FROM attendance_visit", UUID.class))
                .isEqualTo(PULSE);
    }

    // ---- Validation, branch, roles -----------------------------------------------------------

    @Test
    void neitherOrBothIdentifiersAre400() {
        assertThat(fieldErrors(assertProblem(checkIn(reception(), Map.of()),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED"))).containsExactly("qrToken:INVALID");
        assertProblem(checkIn(reception(), Map.of("qrToken", "QR-ATLAS-0001",
                "memberId", nimal.id().toString())), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertProblem(checkIn(reception(), Map.of("qrToken", "  ")), HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED");
        assertProblem(checkIn(reception(), null), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertProblem(checkIn(reception(), Map.of("memberId", "not-a-uuid")),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(count("attendance_visit") + count("attendance_denied_attempt")).isZero();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "not-a-uuid", "00000000-0000-0000-0000-0000000000b3",
            "00000000-0000-0000-0000-0000000000b2", "00000000-0000-0000-0000-0000000000ff"})
    void aBranchThatIsNotTheCallersIs400(String branchHeader) {
        // Missing, malformed, Pulse's Kandy, Nugegoda (not this receptionist's), unknown.
        As caller = reception().at(branchHeader.isEmpty() ? null : branchHeader);

        assertProblem(checkIn(caller, card("QR-ATLAS-0001")), HttpStatus.BAD_REQUEST,
                "BRANCH_REQUIRED");
        assertProblem(checkOut(caller, UUID.randomUUID()), HttpStatus.BAD_REQUEST,
                "BRANCH_REQUIRED");
    }

    @ParameterizedTest
    @ValueSource(strings = {"TRAINER", "FINANCE", "MEMBER"})
    void onlyTheFrontDeskChecksMembersInAndOut(String role) {
        String visitId = checkedIn(reception(), card("QR-ATLAS-0001"));

        assertProblem(checkIn(atlas(role), card("QR-ATLAS-0002")), HttpStatus.FORBIDDEN,
                "FORBIDDEN");
        assertProblem(checkOut(atlas(role), visitId), HttpStatus.FORBIDDEN, "FORBIDDEN");
    }

    // ---- Check-out ---------------------------------------------------------------------------

    @Test
    void checkOutClosesTheVisit() {
        String visitId = checkedIn(reception(), card("QR-ATLAS-0001"));
        Instant later = NOW.plus(Duration.ofMinutes(75));
        clock.set(later);

        JsonNode visit = ok(checkOut(reception(), visitId));

        assertThat(visit.path("id").asText()).isEqualTo(visitId);
        assertThat(visit.path("branchId").asText()).isEqualTo(COLOMBO.toString());
        assertThat(visit.path("branchName").asText()).isEqualTo("Colombo");
        assertThat(visit.path("checkedInAt").asText()).isEqualTo(NOW.toString());
        assertThat(visit.path("checkedOutAt").asText()).isEqualTo(later.toString());
        assertThat(visit.path("method").asText()).isEqualTo("QR");
        assertThat(visit.path("member").path("fullName").asText()).isEqualTo("Nimal Perera");
        assertThat(visit.path("member").path("memberNumber").asText()).isEqualTo("MEM-000001");

        assertProblem(checkOut(reception(), visitId), HttpStatus.CONFLICT, "ALREADY_CHECKED_OUT");
        // Out again, so a new visit may start.
        checkedIn(reception(), card("QR-ATLAS-0001"));
    }

    @Test
    void anotherBranchsOrGymsVisitIs404() {
        String visitId = checkedIn(owner(), card("QR-ATLAS-0001"));

        assertProblem(checkOut(owner().at(NUGEGODA), visitId), HttpStatus.NOT_FOUND, "NOT_FOUND");
        assertProblem(checkOut(pulseReception(), visitId), HttpStatus.NOT_FOUND, "NOT_FOUND");
        assertProblem(checkOut(reception(), UUID.randomUUID()), HttpStatus.NOT_FOUND,
                "NOT_FOUND");
        assertProblem(checkOut(reception(), "not-a-uuid"), HttpStatus.NOT_FOUND, "NOT_FOUND");
        assertThat(jdbc.queryForObject("SELECT checked_out_at FROM attendance_visit",
                Instant.class)).isNull();
    }

    // ---- Midnight ----------------------------------------------------------------------------

    @Test
    void aVisitLeftOpenIsClosedAt235959OnItsDay() {
        // 2026-12-23 20:30 in Colombo.
        clock.set(Instant.parse("2026-12-23T15:00:00Z"));
        String visitId = checkedIn(reception(), card("QR-ATLAS-0001"));
        clock.set(NOW);

        assertProblem(checkOut(reception(), visitId), HttpStatus.CONFLICT, "ALREADY_CHECKED_OUT");

        assertThat(jdbc.queryForObject("SELECT checked_out_at FROM attendance_visit WHERE id = ?",
                Instant.class, UUID.fromString(visitId)))
                .isEqualTo(Instant.parse("2026-12-23T18:29:59Z"));
        // Not in the gym any more: a new visit starts.
        checkedIn(reception(), card("QR-ATLAS-0001"));
    }

    @Test
    void todaysOpenVisitsStayOpen() {
        // 00:30 today in Colombo, still 2026-12-23 in UTC.
        clock.set(Instant.parse("2026-12-23T19:00:00Z"));
        checkedIn(reception(), card("QR-ATLAS-0001"));
        clock.set(NOW);

        assertProblem(checkIn(reception(), card("QR-ATLAS-0001")), HttpStatus.CONFLICT,
                "ALREADY_CHECKED_IN");
    }

    @Test
    void closingEarlierDaysLeavesOtherGymsAlone() {
        clock.set(Instant.parse("2026-12-23T15:00:00Z"));
        checkedIn(reception(), card("QR-ATLAS-0001"));
        checkedIn(pulseReception(), card("QR-PULSE-0001"));
        clock.set(NOW);

        checkedIn(reception(), card("QR-ATLAS-0002"));

        assertThat(jdbc.queryForObject("SELECT checked_out_at FROM attendance_visit"
                + " WHERE tenant_id = ?", Instant.class, PULSE)).isNull();
    }
}
