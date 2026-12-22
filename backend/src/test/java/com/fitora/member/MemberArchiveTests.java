package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/** {@code POST /api/v1/members/{id}/archive} and {@code /restore}. */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberArchiveTests extends MemberApiTestBase {

    @Test
    void archivesAndRestores() {
        String id = registered(validRegisterBody()).get("id").asText();

        ResponseEntity<JsonNode> archived = post(MEMBERS + "/" + id + "/archive",
                Map.of("reason", "Moved abroad"));

        assertThat(archived.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(archived.getBody().get("status").asText()).isEqualTo("ARCHIVED");
        assertThat(archived.getBody().get("archiveReason").asText()).isEqualTo("Moved abroad");
        assertThat(archived.getBody().get("archivedAt").isNull()).isFalse();

        ResponseEntity<JsonNode> restored = post(MEMBERS + "/" + id + "/restore", null);

        assertThat(restored.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(restored.getBody().get("status").asText()).isEqualTo("ACTIVE");
        assertThat(restored.getBody().get("archivedAt").isNull()).isTrue();
        assertThat(restored.getBody().get("archiveReason").isNull()).isTrue();
    }

    @Test
    void archivesWithoutABody() {
        String id = registered(validRegisterBody()).get("id").asText();

        ResponseEntity<JsonNode> archived = post(MEMBERS + "/" + id + "/archive", null);

        assertThat(archived.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(archived.getBody().get("archiveReason").isNull()).isTrue();
    }

    @Test
    void rejectsAnOverlongReason() {
        String id = registered(validRegisterBody()).get("id").asText();

        JsonNode problem = assertProblem(post(MEMBERS + "/" + id + "/archive", Map.of("reason", "x".repeat(501))),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("reason:TOO_LONG");
    }

    @Test
    void archivingTwiceIsRefused() {
        String id = registered(validRegisterBody()).get("id").asText();
        post(MEMBERS + "/" + id + "/archive", null);

        assertProblem(post(MEMBERS + "/" + id + "/archive", null),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ALREADY_ARCHIVED");
    }

    @Test
    void restoringAnActiveMemberIsRefused() {
        String id = registered(validRegisterBody()).get("id").asText();

        assertProblem(post(MEMBERS + "/" + id + "/restore", null),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_NOT_ARCHIVED");
    }

    @Test
    void anArchivedMembersIdCanBeReRegisteredButThenNotRestored() {
        Map<String, Object> body = validRegisterBody();
        String archivedId = registered(body).get("id").asText();
        post(MEMBERS + "/" + archivedId + "/archive", null);

        JsonNode newcomer = registered(body);
        assertThat(newcomer.get("memberNumber").asText()).isEqualTo("MEM-000002");

        JsonNode problem = assertProblem(post(MEMBERS + "/" + archivedId + "/restore", null),
                HttpStatus.CONFLICT, "ID_NUMBER_ALREADY_EXISTS");
        assertThat(problem.get("existingMemberId").asText()).isEqualTo(newcomer.get("id").asText());
        assertThat(problem.get("existingMemberNumber").asText()).isEqualTo("MEM-000002");
    }
}
