package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberRuleException;

/**
 * Every write to an archived member other than restore is {@code 422 MEMBER_ARCHIVED}
 * (docs/api/members.md), and leaves the member unchanged.
 */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberArchivedWritesTests extends MemberApiTestBase {

    @Autowired
    MemberApi api;

    @Test
    void everyWriteToAnArchivedMemberIsRefused() {
        JsonNode member = registered(validRegisterBody());
        String id = member.get("id").asText();
        String noteId = post(MEMBERS + "/" + id + "/notes", Map.of("body", "Note")).getBody()
                .get("id").asText();
        JsonNode archived = post(MEMBERS + "/" + id + "/archive", Map.of("reason", "Moved")).getBody();
        String base = MEMBERS + "/" + id;

        Map<String, Function<String, ResponseEntity<JsonNode>>> writes = Map.of(
                "update", p -> put(p, updateBodyFrom(member)),
                "emergency contacts", p -> put(p + "/emergency-contacts", List.of(Map.of(
                        "name", "Ravi", "relationship", "Brother", "phone", "+94713334445"))),
                "health warnings", p -> put(p + "/health-warnings", List.of()),
                "trainer", p -> put(p + "/trainer", Map.of("trainerId", UUID.randomUUID())),
                "qr token", p -> post(p + "/qr-token", null),
                "add note", p -> post(p + "/notes", Map.of("body", "New")),
                "edit note", p -> patch(p + "/notes/" + noteId, Map.of("pinned", true)),
                "delete note", p -> delete(p + "/notes/" + noteId));

        writes.forEach((name, write) -> assertThat(write.apply(base))
                .as(name)
                .satisfies(r -> assertProblem(r, HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ARCHIVED")));
        assertThatThrownBy(() -> api.assignTrainer(UUID.fromString(id), null))
                .isInstanceOfSatisfying(MemberRuleException.class,
                        e -> assertThat(e.getCode()).isEqualTo("MEMBER_ARCHIVED"));

        // Archiving again has its own code; restore still works.
        assertProblem(post(base + "/archive", null),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ALREADY_ARCHIVED");
        JsonNode unchanged = get(base).getBody();
        assertThat(unchanged).isEqualTo(archived);
        assertThat(get(base + "/notes").getBody().get("content").get(0).get("pinned").asBoolean())
                .isFalse();
        assertThat(post(base + "/restore", null).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(post(base + "/qr-token", null).getStatusCode()).isEqualTo(HttpStatus.OK);
    }
}
