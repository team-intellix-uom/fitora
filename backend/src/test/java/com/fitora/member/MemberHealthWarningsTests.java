package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/** {@code PUT /api/v1/members/{id}/health-warnings}. */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberHealthWarningsTests extends MemberApiTestBase {

    @Test
    void deactivatingKeepsTheWarningAsHistory() {
        JsonNode member = registered(validRegisterBody());
        String id = member.get("id").asText();
        JsonNode asthma = member.get("healthWarnings").get(0);

        ResponseEntity<JsonNode> response = put(warningsPath(id), List.of(
                warning(asthma.get("id").asText(), "Asthma", "MEDIUM", "Carries an inhaler", false),
                warning(null, "Knee injury", "HIGH", null, true)));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode list = response.getBody();
        assertThat(list).hasSize(2);
        // Active first.
        assertThat(list.get(0).get("condition").asText()).isEqualTo("Knee injury");
        assertThat(list.get(0).get("active").asBoolean()).isTrue();
        JsonNode history = list.get(1);
        assertThat(history.get("id").asText()).isEqualTo(asthma.get("id").asText());
        assertThat(history.get("active").asBoolean()).isFalse();
        assertThat(history.get("createdAt").asText()).isEqualTo(asthma.get("createdAt").asText());

        JsonNode profile = get(MEMBERS + "/" + id).getBody();
        assertThat(profile.get("healthWarnings")).isEqualTo(list);
        assertThat(profile.get("activeHealthWarningCount").asInt()).isEqualTo(1);
        assertThat(profile.get("highestActiveSeverity").asText()).isEqualTo("HIGH");
    }

    @Test
    void anUnchangedWarningKeepsItsUpdatedAt() {
        JsonNode member = registered(validRegisterBody());
        String id = member.get("id").asText();
        JsonNode asthma = member.get("healthWarnings").get(0);

        JsonNode list = put(warningsPath(id), List.of(warning(asthma.get("id").asText(), "Asthma",
                "MEDIUM", "Carries an inhaler", true))).getBody();

        assertThat(list.get(0).get("updatedAt").asText()).isEqualTo(asthma.get("updatedAt").asText());
    }

    @Test
    void activeDefaultsToTrueAndTheListMayBeEmpty() {
        String id = registered(validRegisterBody()).get("id").asText();
        Map<String, Object> noActive = warning(null, "Diabetes", "LOW", " ", null);
        noActive.remove("active");

        JsonNode list = put(warningsPath(id), List.of(noActive)).getBody();
        assertThat(list).hasSize(1);
        assertThat(list.get(0).get("active").asBoolean()).isTrue();
        assertThat(list.get(0).get("notes").isNull()).isTrue();

        ResponseEntity<JsonNode> emptied = put(warningsPath(id), List.of());
        assertThat(emptied.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(emptied.getBody()).isEmpty();
        assertThat(get(MEMBERS + "/" + id).getBody().get("highestActiveSeverity").isNull()).isTrue();
    }

    @Test
    void reportsItemErrorsWithTheirPaths() {
        String id = registered(validRegisterBody()).get("id").asText();
        Map<String, Object> bad = warning(null, "", null, "x".repeat(1001), true);

        JsonNode problem = assertProblem(put(warningsPath(id),
                        List.of(warning(null, "Asthma", "LOW", null, true), bad)),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder(
                "healthWarnings[1].condition:REQUIRED",
                "healthWarnings[1].severity:REQUIRED",
                "healthWarnings[1].notes:TOO_LONG");
    }

    @Test
    void anUnknownSeverityIsAFormatError() {
        String id = registered(validRegisterBody()).get("id").asText();

        JsonNode problem = assertProblem(put(warningsPath(id),
                        List.of(warning(null, "Asthma", "EXTREME", null, true))),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("healthWarnings[0].severity:INVALID_FORMAT");
    }

    @Test
    void refusesAnArchivedMember() {
        String id = registered(validRegisterBody()).get("id").asText();
        post(MEMBERS + "/" + id + "/archive", null);

        assertProblem(put(warningsPath(id), List.of()),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ARCHIVED");
    }

    @Test
    void anotherTenantsMemberIsNotFound() {
        String id = registered(validRegisterBody()).get("id").asText();

        assertProblem(asPulse(HttpMethod.PUT, warningsPath(id), List.of()),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
    }

    private static String warningsPath(String id) {
        return MEMBERS + "/" + id + "/health-warnings";
    }

    private static Map<String, Object> warning(String id, String condition, String severity,
            String notes, Boolean active) {
        Map<String, Object> w = new LinkedHashMap<>();
        w.put("id", id);
        w.put("condition", condition);
        w.put("severity", severity);
        w.put("notes", notes);
        w.put("active", active);
        return w;
    }
}
