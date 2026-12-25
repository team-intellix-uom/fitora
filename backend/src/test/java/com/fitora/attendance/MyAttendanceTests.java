package com.fitora.attendance;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;

import com.fasterxml.jackson.databind.JsonNode;

/** {@code GET /api/v1/me/attendance} (docs/api/portal.md): a member's own visits. */
@EnabledIf("com.fitora.attendance.AttendanceApiTestBase#databaseAvailable")
class MyAttendanceTests extends AttendanceApiTestBase {

    private static final String MINE = "/api/v1/me/attendance";

    private JsonNode mine(UUID tenantId, UUID memberId, String query) {
        return ok(getAsMember("MEMBER", tenantId, memberId, MINE + query));
    }

    @Test
    void listsTheMembersOwnVisitsAtEveryBranchNewestFirst() {
        UUID colomboVisit = visit(nimal, ATLAS, COLOMBO, colombo("2026-12-22", "06:30"),
                colombo("2026-12-22", "07:45"), "QR");
        UUID nugegodaVisit = visit(nimal, ATLAS, NUGEGODA, colombo("2026-12-24", "09:00"), null,
                "MANUAL");
        visit(kasun, ATLAS, COLOMBO, colombo("2026-12-24", "08:00"), null, "QR");

        JsonNode page = mine(ATLAS, nimal.id(), "");

        assertThat(values(page.path("content"), "id"))
                .containsExactly(nugegodaVisit.toString(), colomboVisit.toString());
        assertThat(page.path("totalElements").asLong()).isEqualTo(2);
        JsonNode open = page.path("content").get(0);
        assertThat(open.path("checkInAt").asText())
                .isEqualTo(colombo("2026-12-24", "09:00").toString());
        assertThat(open.path("checkOutAt").isNull()).isTrue();
        assertThat(open.path("branchName").asText()).isEqualTo("Nugegoda");
        JsonNode closed = page.path("content").get(1);
        assertThat(closed.path("checkOutAt").asText())
                .isEqualTo(colombo("2026-12-22", "07:45").toString());
        assertThat(closed.path("branchName").asText()).isEqualTo("Colombo");
        // Exactly the portal shape: no member, method or branch id.
        assertThat(open.size()).isEqualTo(4);
    }

    @Test
    void anOpenVisitFromAnEarlierDayShowsItsCheckOut() {
        visit(nimal, ATLAS, COLOMBO, colombo("2026-12-23", "20:30"), null, "QR");

        JsonNode row = mine(ATLAS, nimal.id(), "").path("content").get(0);

        assertThat(row.path("checkOutAt").asText())
                .isEqualTo(Instant.parse("2026-12-23T18:29:59Z").toString());
    }

    @Test
    void pagesTheList() {
        for (int day = 10; day <= 14; day++) {
            visit(nimal, ATLAS, COLOMBO, colombo("2026-12-" + day, "06:00"),
                    colombo("2026-12-" + day, "07:00"), "QR");
        }

        JsonNode page = mine(ATLAS, nimal.id(), "?page=1&size=2");

        assertThat(page.path("totalElements").asLong()).isEqualTo(5);
        assertThat(page.path("totalPages").asInt()).isEqualTo(3);
        assertThat(page.path("content").get(0).path("checkInAt").asText())
                .isEqualTo(colombo("2026-12-12", "06:00").toString());
    }

    @Test
    void anotherGymNeverShowsTheVisits() {
        visit(nimal, ATLAS, COLOMBO, colombo("2026-12-22", "06:30"), null, "QR");
        visit(sameera, PULSE, KANDY, colombo("2026-12-22", "06:30"), null, "QR");

        // Nimal's id presented to Pulse, and Sameera's to Atlas: nothing.
        assertThat(mine(PULSE, nimal.id(), "").path("totalElements").asLong()).isZero();
        assertThat(mine(ATLAS, sameera.id(), "").path("totalElements").asLong()).isZero();
        assertThat(mine(PULSE, sameera.id(), "").path("totalElements").asLong()).isOne();
    }

    @ParameterizedTest
    @ValueSource(strings = {"OWNER", "RECEPTIONIST", "TRAINER", "FINANCE"})
    void staffAreForbidden(String role) {
        assertProblem(getAsMember(role, ATLAS, nimal.id(), MINE), HttpStatus.FORBIDDEN,
                "FORBIDDEN");
    }

    @Test
    void aMemberWithoutAMemberRecordIsForbidden() {
        assertProblem(getAsMember("MEMBER", ATLAS, null, MINE), HttpStatus.FORBIDDEN,
                "FORBIDDEN");
    }

    @ParameterizedTest
    @ValueSource(strings = {"?page=-1", "?size=0", "?size=101", "?size=x"})
    void badPagingIs400(String query) {
        assertProblem(getAsMember("MEMBER", ATLAS, nimal.id(), MINE + query),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
    }
}
