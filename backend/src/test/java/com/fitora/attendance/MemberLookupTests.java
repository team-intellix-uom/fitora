package com.fitora.attendance;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.member.api.MemberApiStatus;

/** {@code GET /attendance/member-lookup} (docs/api/attendance.md). */
@EnabledIf("com.fitora.attendance.AttendanceApiTestBase#databaseAvailable")
class MemberLookupTests extends AttendanceApiTestBase {

    private static final String LOOKUP = ATTENDANCE + "/member-lookup?q=";

    @Test
    void findsMembersByNameNumberOrPhoneWithTheirPhone() {
        JsonNode rows = ok(call(reception(), HttpMethod.GET, LOOKUP + "kasun", null));

        assertThat(rows).hasSize(1);
        JsonNode kasunRow = rows.get(0);
        assertThat(kasunRow.path("id").asText()).isEqualTo(kasun.id().toString());
        assertThat(kasunRow.path("memberNumber").asText()).isEqualTo("MEM-000002");
        assertThat(kasunRow.path("fullName").asText()).isEqualTo("Kasun Silva");
        assertThat(kasunRow.path("phone").asText()).isEqualTo("+94771000002");
        assertThat(kasunRow.path("photoUrl").isNull()).isTrue();

        assertThat(values(ok(call(reception(), HttpMethod.GET, LOOKUP + "MEM-000001", null)),
                "fullName")).containsExactly("Nimal Perera");
        assertThat(values(ok(call(reception(), HttpMethod.GET, LOOKUP + "771000001", null)),
                "fullName")).containsExactly("Nimal Perera");
    }

    @Test
    void leavesOutOtherGymsAndArchivedMembers() {
        // Hiruni (archived, MEM-000003) and Sameera (Pulse, MEM-000001) match too.
        assertThat(values(ok(call(reception(), HttpMethod.GET, LOOKUP + "MEM-00000", null)),
                "fullName")).containsExactly("Nimal Perera", "Kasun Silva");
        assertThat(ok(call(reception(), HttpMethod.GET, LOOKUP + "Sameera", null))).isEmpty();
    }

    @Test
    void returnsAtMostTen() {
        for (int i = 0; i < 12; i++) {
            members.add(ATLAS, "QR-ROW-" + i, String.format("MEM-%06d", 100 + i), "Row",
                    String.format("Member %02d", i), "+9477200000" + (i % 10),
                    MemberApiStatus.ACTIVE, false);
        }

        assertThat(ok(call(reception(), HttpMethod.GET, LOOKUP + "Row", null))).hasSize(10);
    }

    @ParameterizedTest
    @ValueSource(strings = {"k", "%20k%20", ""})
    void needsTwoCharacters(String q) {
        JsonNode problem = assertProblem(call(reception(), HttpMethod.GET, LOOKUP + q, null),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("q:TOO_SHORT");
    }

    @Test
    void isForTheFrontDeskAndNeedsNoBranch() {
        ok(call(owner().at(null), HttpMethod.GET, LOOKUP + "kasun", null));
        ok(call(reception().at(null), HttpMethod.GET, LOOKUP + "kasun", null));
        assertProblem(call(atlas("TRAINER"), HttpMethod.GET, LOOKUP + "kasun", null),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(call(atlas("FINANCE"), HttpMethod.GET, LOOKUP + "kasun", null),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
    }
}
